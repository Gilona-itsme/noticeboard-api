import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import  prisma  from '../../prisma/client.ts';
import { verifyToken, createAccessToken, createRefreshToken } from '../utils/jwt.ts';
import type { RegisterBody, LoginBody, RefreshBody } from '../validators/auth.validator.ts';
import logger from '../logger.ts';

const SALT_ROUNDS = 10;

const publicUserSelect = {
  id: true,
  username: true,
  email: true,
  name: true,
} as const;

export const register = async (req: Request<{}, {}, RegisterBody>, res: Response) => {
  const { username, email, password, name } = req.body;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
  });
  if (existing) {
    res.status(409).json({ message: 'Username or email already taken' });
    return;
  }

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: { username, email, name, password: hashedPassword },
    select: publicUserSelect,
  });

  const accessToken = createAccessToken(user.id);
  const refreshToken = createRefreshToken(user.id);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
    },
  });

  logger.info({ userId: user.id }, 'User registered')

  res.status(201).json({ user, accessToken, refreshToken });
};

export const login = async (req: Request<{}, {}, LoginBody>, res: Response) => {
  const { username, password } = req.body;

  const user = await prisma.user.findUnique({ where: { username } });
  const isValid = user ? await bcrypt.compare(password, user.password) : false;

  if (!user || !isValid) {
    logger.warn({ username }, 'Failed login attempt')
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  const accessToken = createAccessToken(user.id);
  const refreshToken = createRefreshToken(user.id);

  await prisma.refreshToken.upsert({
    where: {
      userId: user.id,
    },
    create: {
      userId: user.id,
      token: refreshToken,
    },
    update: {
      token: refreshToken,
    },
  });

  logger.info({ userId: user.id }, 'User logged in')

  res.status(200).json({
    user: { id: user.id, username: user.username, email: user.email, name: user.name },
    accessToken,
    refreshToken,
  });
};

export const refresh = async (req: Request<{}, {}, RefreshBody>, res: Response) => {
  const { refreshToken: oldRefreshToken } = req.body;

  const { error } = verifyToken(oldRefreshToken, 'refresh');
  if (error) {
    res.status(401).json({ message: 'Refresh token invalid or expired' });
    return;
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { token: oldRefreshToken },
  });
  if (!stored) {
    logger.warn('Refresh attempt with revoked or unknown token');

    res.status(401).json({ message: 'Invalid refresh token' });
    return;
  }

  const accessToken = createAccessToken(stored.userId);
  const refreshToken = createRefreshToken(stored.userId);

  await prisma.$transaction([
    prisma.refreshToken.delete({ where: { id: stored.id } }),
    prisma.refreshToken.create({
      data: {
        userId: stored.userId,
        token: refreshToken,
      },
    }),
  ]);

  logger.debug({ userId: stored.userId }, 'Tokens refreshed');

  res.status(200).json({ accessToken, refreshToken });
};

export const logout = async (req: Request, res: Response) => {
  await prisma.refreshToken.deleteMany({ where: { userId: req.user!.sub } });

  logger.info({ userId: req.user!.sub }, 'User logged out');

  res.status(204).end();
};

export const me = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.sub },
    omit: { password: true },
  });

  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  res.status(200).json(user);
};
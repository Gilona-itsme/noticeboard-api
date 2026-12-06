import { randomUUID } from 'node:crypto';
import prisma from '../prisma/client.ts';
import { createAccessToken } from '../src/utils/jwt.ts';

type UserOverrides = Partial<{
  username: string;
  email: string;
  name: string;
  password: string;
}>;

export const createAuthUser = async (overrides: UserOverrides = {}) => {
  const suffix = randomUUID().slice(0, 8);

  const user = await prisma.user.create({
    data: {
      username: `user_${suffix}`,
      email: `user_${suffix}@example.com`,
      name: 'Test User',
      password: 'not-hashed',
      ...overrides,
    },
    omit: { password: true },
  });

  const token = createAccessToken(user.id);

  return { user, token, authHeader: `Bearer ${token}` };
};


export const createAnnouncementFor = (userId: number, overrides = {}) =>
  prisma.announcement.create({
    data: {
      title: 'Продам велосипед',
      description: 'Trek у відмінному стані, розмір рами L',
      price: 8500,
      category: 'sale',
      userId,
      ...overrides,
    },
  });
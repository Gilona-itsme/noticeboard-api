import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app.ts';
import prisma from '../prisma/client.ts';
import { createAccessToken, createRefreshToken, verifyToken } from '../src/utils/jwt.ts';

const validUser = {
  username: 'ivan_test',
  email: 'ivan@example.com',
  password: 'secret123',
  name: 'Іван',
};

describe('JWT utils (unit)', () => {
  it('createAccessToken creates a token that verifies as access with correct sub', () => {
    const token = createAccessToken(42);

    const { data, error } = verifyToken(token, 'access');

    expect(error).toBeNull();
    expect(data?.sub).toBe('42');
    expect(data?.type).toBe('access');
  });

  it('refresh token cannot be used as access token', () => {
    const refreshToken = createRefreshToken(42);

    const { data, error } = verifyToken(refreshToken, 'access');

    expect(data).toBeNull();
    expect(error?.message).toBe('Invalid token type');
  });
});

describe('POST /auth/register', () => {
  it('returns 201 with token pair, hides password and stores bcrypt hash', async () => {
    const res = await request(app).post('/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      username: validUser.username,
      email: validUser.email,
      name: validUser.name,
    });
    expect(res.body.user).not.toHaveProperty('password');
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));

    const dbUser = await prisma.user.findUnique({ where: { username: validUser.username } });
    expect(dbUser?.password).not.toBe(validUser.password);
    expect(dbUser?.password).toMatch(/^\$2[aby]\$/);

    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: res.body.refreshToken },
    });
    expect(storedToken?.userId).toBe(dbUser?.id);
  });
});

describe('POST /auth/login', () => {
  it('returns 401 with the same message for wrong password and unknown user', async () => {
    await request(app).post('/auth/register').send(validUser);

    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ username: validUser.username, password: 'wrong-password' });

    const unknownUser = await request(app)
      .post('/auth/login')
      .send({ username: 'nobody_here', password: 'secret123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.body.message).toBe('Invalid credentials');
    expect(unknownUser.body.message).toBe(wrongPassword.body.message);
  });
});
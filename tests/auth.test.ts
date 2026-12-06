import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.ts';
import prisma from '../prisma/client.ts';
import { createAuthUser } from './helpers/auth.ts';

const olena = {
  username: 'olena',
  email: 'olena@example.com',
  password: 'secret123',
  name: 'Олена',
};

describe('Auth API', () => {
  describe('POST /auth/register', () => {
    it('реєструє користувача, повертає токени і не повертає password', async () => {
      const response = await request(app).post('/auth/register').send(olena);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body.user.username).toBe('olena');
      expect(response.body.user).not.toHaveProperty('password');
    });

    it('зберігає в базі bcrypt-хеш і refresh token', async () => {
      const response = await request(app).post('/auth/register').send(olena);

      const dbUser = await prisma.user.findUnique({ where: { username: 'olena' } });
      expect(dbUser?.password).not.toBe(olena.password);
      expect(dbUser?.password).toMatch(/^\$2[aby]\$/);

      const storedToken = await prisma.refreshToken.findUnique({
        where: { token: response.body.refreshToken },
      });
      expect(storedToken?.userId).toBe(dbUser?.id);
    });

    it('повертає 409, якщо username вже зайнятий', async () => {
      await prisma.user.create({
        data: { ...olena, email: 'different@example.com', password: 'hash' },
      });

      const response = await request(app)
        .post('/auth/register')
        .send({ ...olena, email: 'another@example.com' });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Username or email already taken');
    });

    it('повертає 409, якщо email вже зайнятий', async () => {
      await prisma.user.create({
        data: { ...olena, username: 'other_olena', password: 'hash' },
      });

      const response = await request(app).post('/auth/register').send(olena);

      expect(response.status).toBe(409);
    });

    it('повертає 400 з деталями при невалідних даних', async () => {
      const response = await request(app).post('/auth/register').send({
        username: 'ok',
        email: 'invalid-email',
        password: '123',
        name: '',
      });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.details).toHaveProperty('username');
      expect(response.body.details).toHaveProperty('email');
      expect(response.body.details).toHaveProperty('password');
      expect(response.body.details).toHaveProperty('name');
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await prisma.user.create({
        data: { ...olena, password: await bcrypt.hash(olena.password, 10) },
      });
    });

    it('повертає токени при правильних credentials', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({ username: 'olena', password: 'secret123' });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body.user.username).toBe('olena');
      expect(response.body.user).not.toHaveProperty('password');
    });

    it('повертає 401 при неправильному паролі', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({ username: 'olena', password: 'wrong_password' });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('повертає 401 з тим самим повідомленням для неіснуючого користувача', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({ username: 'nonexistent', password: 'secret123' });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('замінює старий refresh token новим', async () => {
      const first = await request(app)
        .post('/auth/login')
        .send({ username: 'olena', password: 'secret123' });
      const second = await request(app)
        .post('/auth/login')
        .send({ username: 'olena', password: 'secret123' });

      const tokens = await prisma.refreshToken.findMany();
      expect(tokens).toHaveLength(1);
      expect(tokens[0].token).toBe(second.body.refreshToken);
      expect(tokens[0].token).not.toBe(first.body.refreshToken);
    });
  });

  describe('POST /auth/refresh', () => {
    it('видає нову пару і робить старий refresh token недійсним (rotation)', async () => {
      const registered = await request(app).post('/auth/register').send(olena);
      const oldRefreshToken = registered.body.refreshToken;

      const refreshed = await request(app)
        .post('/auth/refresh')
        .send({ refreshToken: oldRefreshToken });

      expect(refreshed.status).toBe(200);
      expect(refreshed.body.refreshToken).not.toBe(oldRefreshToken);

      const reused = await request(app)
        .post('/auth/refresh')
        .send({ refreshToken: oldRefreshToken });

      expect(reused.status).toBe(401);
    });

    it('повертає 401 для невалідного токена', async () => {
      const response = await request(app)
        .post('/auth/refresh')
        .send({ refreshToken: 'invalid_token_here' });

      expect(response.status).toBe(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('видаляє refresh token і повертає 204 без тіла', async () => {
      const registered = await request(app).post('/auth/register').send(olena);

      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${registered.body.accessToken}`);

      expect(response.status).toBe(204);
      expect(response.body).toEqual({});
      expect(await prisma.refreshToken.count()).toBe(0);
    });

    it('повертає 401 без токена', async () => {
      const response = await request(app).post('/auth/logout');

      expect(response.status).toBe(401);
    });
  });

  describe('GET /auth/me', () => {
    it('повертає профіль поточного користувача без password', async () => {
      const { user, accessToken } = await createAuthUser();

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.id).toBe(user.id);
      expect(response.body).toHaveProperty('createdAt');
      expect(response.body).not.toHaveProperty('password');
    });

    it('повертає 401 з невалідним токеном', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid_token_here');

      expect(response.status).toBe(401);
    });
  });
});

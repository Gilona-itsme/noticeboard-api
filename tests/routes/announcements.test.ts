import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.ts';
import prisma from '../../prisma/client.ts';
import { createAuthUser } from '../helpers/auth.ts';
import { createAnnouncement, validAnnouncement } from '../helpers/announcements.ts';

describe('Announcements API', () => {
  describe('GET /announcements', () => {
    let userId: number;

    beforeEach(async () => {
      const { user } = await createAuthUser();
      userId = user.id;
    });

    it('повертає порожній список, коли в базі немає оголошень', async () => {
      const response = await request(app).get('/announcements');

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([]);
      expect(response.body.pagination).toEqual({
        total: 0,
        page: 1,
        totalPages: 0,
        perPage: 10,
      });
    });

    it('повертає список оголошень з даними автора', async () => {
      await createAnnouncement(userId);

      const response = await request(app).get('/announcements');

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].title).toBe(validAnnouncement.title);
      expect(response.body.data[0].user.username).toBe('testuser');
      expect(response.body.data[0].user).not.toHaveProperty('password');
      expect(response.body.pagination.total).toBe(1);
    });

    it('показує по 10 записів на сторінку', async () => {
      for (let i = 1; i <= 12; i++) {
        await createAnnouncement(userId, { title: `Оголошення ${i}` });
      }

      const page1 = await request(app).get('/announcements?page=1');
      const page2 = await request(app).get('/announcements?page=2');

      expect(page1.body.data).toHaveLength(10);
      expect(page2.body.data).toHaveLength(2);
      expect(page2.body.pagination).toEqual({
        total: 12,
        page: 2,
        totalPages: 2,
        perPage: 10,
      });
    });

    it('шукає по title без урахування регістру', async () => {
      await createAnnouncement(userId, { title: 'Продам НОУТБУК ASUS' });
      await createAnnouncement(userId, { title: 'продам ноутбук Lenovo' });
      await createAnnouncement(userId, { title: 'Продам велосипед' });

      const response = await request(app).get('/announcements').query({ search: 'Ноутбук' });

      expect(response.body.data).toHaveLength(2);
      expect(response.body.pagination.total).toBe(2);
    });

    it('сортує newest за замовчуванням і oldest за параметром', async () => {
      await createAnnouncement(userId, { title: 'Старе оголошення', createdAt: new Date('2025-01-01') });
      await createAnnouncement(userId, { title: 'Нове оголошення', createdAt: new Date('2025-06-01') });

      const newest = await request(app).get('/announcements');
      const oldest = await request(app).get('/announcements?sort=oldest');

      expect(newest.body.data[0].title).toBe('Нове оголошення');
      expect(oldest.body.data[0].title).toBe('Старе оголошення');
    });

    it('повертає 400 для невалідних query-параметрів', async () => {
      const response = await request(app).get('/announcements?page=abc&sort=random');

      expect(response.status).toBe(400);
      expect(response.body.details).toHaveProperty('page');
      expect(response.body.details).toHaveProperty('sort');
    });
  });

  describe('GET /announcements/:id', () => {
    let announcementId: number;

    beforeEach(async () => {
      const { user } = await createAuthUser();
      const announcement = await createAnnouncement(user.id);
      announcementId = announcement.id;
    });

    it('повертає оголошення за існуючим id', async () => {
      const response = await request(app).get(`/announcements/${announcementId}`);

      expect(response.status).toBe(200);
      expect(response.body.id).toBe(announcementId);
      expect(response.body.title).toBe(validAnnouncement.title);
      expect(response.body).toHaveProperty('user');
      expect(response.body.imageUrl).toBeNull();
    });

    it('повертає 404 для неіснуючого id', async () => {
      const response = await request(app).get('/announcements/999999');

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Announcement not found');
    });

    it('повертає 400 для невалідного id', async () => {
      const response = await request(app).get('/announcements/abc');

      expect(response.status).toBe(400);
    });
  });

  describe('POST /announcements', () => {
    let accessToken: string;
    let userId: number;

    beforeEach(async () => {
      const auth = await createAuthUser();
      accessToken = auth.accessToken;
      userId = auth.user.id;
    });

    it('створює оголошення з валідним токеном', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(validAnnouncement);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body.title).toBe(validAnnouncement.title);
      expect(response.body.user.username).toBe('testuser');
      expect(response.body.imageUrl).toBeNull();
    });

    it('бере автора з токена, а не з тіла запиту', async () => {
      const other = await createAuthUser({ username: 'other', email: 'other@example.com' });

      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ...validAnnouncement, userId: other.user.id });

      expect(response.status).toBe(201);
      expect(response.body.user.id).toBe(userId);
    });

    it('повертає 401 без токена', async () => {
      const response = await request(app).post('/announcements').send(validAnnouncement);

      expect(response.status).toBe(401);
    });

    it('повертає 401 з невалідним токеном', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', 'Bearer invalid_token_here')
        .send(validAnnouncement);

      expect(response.status).toBe(401);
    });
  });

  describe('POST /announcements - валідація', () => {
    let accessToken: string;

    beforeEach(async () => {
      const auth = await createAuthUser();
      accessToken = auth.accessToken;
    });

    it('повертає 400 при відсутності обов’язкових полів', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.details).toHaveProperty('title');
      expect(response.body.details).toHaveProperty('description');
      expect(response.body.details).toHaveProperty('price');
    });

    it('повертає 400 при занадто короткому title', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ...validAnnouncement, title: 'Ой' });

      expect(response.status).toBe(400);
      expect(response.body.details).toHaveProperty('title');
      expect(response.body.details).not.toHaveProperty('price');
    });

    it('повертає 400 при невідомій категорії', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ...validAnnouncement, category: 'cars' });

      expect(response.status).toBe(400);
      expect(response.body.details).toHaveProperty('category');
    });
  });

  describe('PATCH /announcements/:id', () => {
    let ownerToken: string;
    let otherUserToken: string;
    let announcementId: number;
    const oldDate = new Date('2025-01-01T00:00:00.000Z');

    beforeEach(async () => {
      const owner = await createAuthUser({ username: 'owner', email: 'owner@example.com' });
      ownerToken = owner.accessToken;

      const other = await createAuthUser({ username: 'other', email: 'other@example.com' });
      otherUserToken = other.accessToken;

      const announcement = await createAnnouncement(owner.user.id, {
        createdAt: oldDate,
        updatedAt: oldDate,
      });
      announcementId = announcement.id;
    });

    it('дозволяє власнику оновити оголошення і оновлює updatedAt', async () => {
      const response = await request(app)
        .patch(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ price: 6500 });

      expect(response.status).toBe(200);
      expect(response.body.price).toBe(6500);
      expect(response.body.title).toBe(validAnnouncement.title); 
      expect(new Date(response.body.updatedAt).getTime()).toBeGreaterThan(oldDate.getTime());
      expect(response.body.createdAt).toBe(oldDate.toISOString());
    });

    it('повертає 403 при спробі оновити чуже оголошення', async () => {
      const response = await request(app)
        .patch(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .send({ price: 1 });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Access denied');

      const unchanged = await prisma.announcement.findUnique({ where: { id: announcementId } });
      expect(unchanged?.price).toBe(validAnnouncement.price);
    });

    it('повертає 404 для неіснуючого id', async () => {
      const response = await request(app)
        .patch('/announcements/999999')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ price: 6500 });

      expect(response.status).toBe(404);
    });

    it('повертає 400 для порожнього тіла без фото', async () => {
      const response = await request(app)
        .patch(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('At least one field or image must be provided');
    });
  });

  describe('DELETE /announcements/:id', () => {
    let ownerToken: string;
    let otherUserToken: string;
    let announcementId: number;

    beforeEach(async () => {
      const owner = await createAuthUser({ username: 'owner', email: 'owner@example.com' });
      ownerToken = owner.accessToken;

      const other = await createAuthUser({ username: 'other', email: 'other@example.com' });
      otherUserToken = other.accessToken;

      const announcement = await createAnnouncement(owner.user.id);
      announcementId = announcement.id;
    });

    it('дозволяє власнику видалити оголошення: 204 без тіла', async () => {
      const response = await request(app)
        .delete(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(response.status).toBe(204);
      expect(response.body).toEqual({});
      expect(await prisma.announcement.findUnique({ where: { id: announcementId } })).toBeNull();
    });

    it('повертає 403 при спробі видалити чуже оголошення', async () => {
      const response = await request(app)
        .delete(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${otherUserToken}`);

      expect(response.status).toBe(403);
      expect(await prisma.announcement.findUnique({ where: { id: announcementId } })).not.toBeNull();
    });

    it('повертає 404 для неіснуючого id', async () => {
      const response = await request(app)
        .delete('/announcements/999999')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(response.status).toBe(404);
    });
  });
});

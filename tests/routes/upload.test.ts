import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import app from '../../app.ts';
import prisma from '../../prisma/client.ts';
import { uploadImage } from '../../src/utils/cloudinary.ts';
import { createAuthUser } from '../helpers/auth.ts';
import { createAnnouncement, validAnnouncement } from '../helpers/announcements.ts';

const { MOCK_URL } = vi.hoisted(() => ({
  MOCK_URL: 'https://res.cloudinary.com/demo/image/upload/v1/announcements/test.jpg',
}));

vi.mock('../../src/utils/cloudinary.ts', () => ({
  uploadImage: vi.fn(async () => MOCK_URL),
}));

const fakeImage = Buffer.from('fake-image-content');
const jpeg = { filename: 'test.jpg', contentType: 'image/jpeg' };


const tempFiles = async () =>
  (await fs.readdir('uploads')).filter((name) => name !== '.gitkeep');

describe('Фото оголошень (multipart/form-data)', () => {
  let ownerToken: string;
  let otherUserToken: string;
  let ownerId: number;

  beforeEach(async () => {
    vi.clearAllMocks();

    const owner = await createAuthUser({ username: 'owner', email: 'owner@example.com' });
    ownerToken = owner.accessToken;
    ownerId = owner.user.id;

    const other = await createAuthUser({ username: 'other', email: 'other@example.com' });
    otherUserToken = other.accessToken;
  });

  describe('POST /announcements', () => {
    it('завантажує фото в Cloudinary, зберігає URL і видаляє тимчасовий файл', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('title', validAnnouncement.title)
        .field('description', validAnnouncement.description)
        .field('price', String(validAnnouncement.price))
        .field('category', validAnnouncement.category)
        .attach('image', fakeImage, jpeg);

      expect(response.status).toBe(201);
      expect(response.body.imageUrl).toBe(MOCK_URL);
      expect(response.body.price).toBe(8500); 

      expect(uploadImage).toHaveBeenCalledOnce();
      expect(uploadImage).toHaveBeenCalledWith(expect.stringContaining('uploads'));

      const dbAnnouncement = await prisma.announcement.findUnique({ where: { id: response.body.id } });
      expect(dbAnnouncement?.imageUrl).toBe(MOCK_URL);

      expect(await tempFiles()).toHaveLength(0);
    });

    it('створює оголошення без фото: imageUrl = null, Cloudinary не викликається', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('title', validAnnouncement.title)
        .field('description', validAnnouncement.description)
        .field('price', String(validAnnouncement.price))
        .field('category', validAnnouncement.category);

      expect(response.status).toBe(201);
      expect(response.body.imageUrl).toBeNull();
      expect(uploadImage).not.toHaveBeenCalled();
    });

    it('повертає 400 для файлу не-зображення', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('title', validAnnouncement.title)
        .field('description', validAnnouncement.description)
        .field('price', String(validAnnouncement.price))
        .field('category', validAnnouncement.category)
        .attach('image', Buffer.from('just text'), { filename: 'note.txt', contentType: 'text/plain' });

      expect(response.status).toBe(400);
      expect(uploadImage).not.toHaveBeenCalled();
      expect(await prisma.announcement.count()).toBe(0);
    });

    it('при помилці валідації не вантажить фото і прибирає тимчасовий файл', async () => {
      const response = await request(app)
        .post('/announcements')
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('title', 'Ой')
        .field('price', '-5')
        .attach('image', fakeImage, jpeg);

      expect(response.status).toBe(400);
      expect(uploadImage).not.toHaveBeenCalled();
      expect(await tempFiles()).toHaveLength(0);
    });
  });

  describe('PATCH /announcements/:id', () => {
    let announcementId: number;

    beforeEach(async () => {
      const announcement = await createAnnouncement(ownerId);
      announcementId = announcement.id;
    });

    it('оновлює лише фото, решта полів без змін', async () => {
      const response = await request(app)
        .patch(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .attach('image', fakeImage, jpeg);

      expect(response.status).toBe(200);
      expect(response.body.imageUrl).toBe(MOCK_URL);
      expect(response.body.title).toBe(validAnnouncement.title);
      expect(uploadImage).toHaveBeenCalledOnce();
    });

    it('403 для чужого оголошення: фото не вантажиться, тимчасовий файл видалено', async () => {
      const response = await request(app)
        .patch(`/announcements/${announcementId}`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .attach('image', fakeImage, jpeg);

      expect(response.status).toBe(403);
      expect(uploadImage).not.toHaveBeenCalled();
      expect(await tempFiles()).toHaveLength(0);

      const unchanged = await prisma.announcement.findUnique({ where: { id: announcementId } });
      expect(unchanged?.imageUrl).toBeNull();
    });

    it('404 для неіснуючого id: фото не вантажиться, тимчасовий файл видалено', async () => {
      const response = await request(app)
        .patch('/announcements/999999')
        .set('Authorization', `Bearer ${ownerToken}`)
        .attach('image', fakeImage, jpeg);

      expect(response.status).toBe(404);
      expect(uploadImage).not.toHaveBeenCalled();
      expect(await tempFiles()).toHaveLength(0);
    });
  });
});

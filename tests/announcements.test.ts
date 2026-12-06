import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import app from '../app.ts';
import prisma from '../prisma/client.ts';
import { uploadImage } from '../src/utils/cloudinary.ts';
import { createAuthUser, createAnnouncementFor } from './helpers.ts';


const { MOCK_URL } = vi.hoisted(() => ({
  MOCK_URL: 'https://res.cloudinary.com/demo/image/upload/v1/announcements/test.jpg',
}));


vi.mock('../src/utils/cloudinary.ts', () => ({
  uploadImage: vi.fn().mockResolvedValue(MOCK_URL),
}));


const fakeImage = Buffer.from('fake-image-content');
const imageOptions = { filename: 'test.jpg', contentType: 'image/jpeg' };


const tempFiles = async () =>
  (await fs.readdir('uploads')).filter((name) => name !== '.gitkeep');

beforeEach(() => {
  vi.clearAllMocks(); 
});

describe('POST /announcements with image', () => {
  it('uploads image to Cloudinary, stores URL and removes temp file', async () => {
    const { user, authHeader } = await createAuthUser();

    const res = await request(app)
      .post('/announcements')
      .set('Authorization', authHeader)
      .field('title', 'Продам велосипед')
      .field('description', 'Trek у відмінному стані, розмір рами L')
      .field('price', '8500')
      .field('category', 'sale')
      .attach('image', fakeImage, imageOptions);

    expect(res.status).toBe(201);
    expect(res.body.imageUrl).toBe(MOCK_URL);
    expect(res.body.price).toBe(8500); 
    expect(res.body.user.id).toBe(user.id);

    expect(uploadImage).toHaveBeenCalledTimes(1);

    const dbAnnouncement = await prisma.announcement.findUnique({ where: { id: res.body.id } });
    expect(dbAnnouncement?.imageUrl).toBe(MOCK_URL);

    expect(await tempFiles()).toHaveLength(0);
  });
});

describe('PATCH /announcements/:id ownership', () => {
  it('returns 403 for foreign announcement, does not upload image and removes temp file', async () => {
    const author = await createAuthUser();
    const stranger = await createAuthUser();
    const announcement = await createAnnouncementFor(author.user.id);

    const res = await request(app)
      .patch(`/announcements/${announcement.id}`)
      .set('Authorization', stranger.authHeader)
      .field('price', '1')
      .attach('image', fakeImage, imageOptions);

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Access denied');

    expect(uploadImage).not.toHaveBeenCalled();

    const unchanged = await prisma.announcement.findUnique({ where: { id: announcement.id } });
    expect(unchanged?.price).toBe(8500);
    expect(unchanged?.imageUrl).toBeNull();

    expect(await tempFiles()).toHaveLength(0);
  });
});
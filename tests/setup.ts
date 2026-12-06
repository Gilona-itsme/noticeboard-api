import { beforeEach, afterAll } from 'vitest';
import prisma from '../prisma/client.ts';

export const cleanDatabase = () =>
  prisma.$executeRawUnsafe(
    'TRUNCATE "Announcement", "RefreshToken", "User" RESTART IDENTITY CASCADE',
  );

beforeEach(cleanDatabase);
afterAll(() => prisma.$disconnect());
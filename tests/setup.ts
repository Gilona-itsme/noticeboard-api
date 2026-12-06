import { beforeEach, afterAll } from 'vitest';
import prisma from '../prisma/client.ts';
import { cleanDatabase } from './helpers/db.ts';


if (!process.env.DATABASE_URL?.includes('_test')) {
  throw new Error(`Refusing to run tests against non-test database: ${process.env.DATABASE_URL}`);
}

beforeEach(async () => {
  await cleanDatabase();
});

afterAll(async () => {
  await cleanDatabase();
  await prisma.$disconnect();
});

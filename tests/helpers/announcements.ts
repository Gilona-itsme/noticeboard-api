import prisma from '../../prisma/client.ts';


export const validAnnouncement = {
  title: 'Продам велосипед',
  description: 'Trek у відмінному стані, розмір рами L',
  price: 8500,
  category: 'sale' as const,
};

export function createAnnouncement(
  userId: number,
  overrides: Partial<{
    title: string;
    description: string;
    price: number;
    category: 'sale' | 'service' | 'job' | 'other';
    imageUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = {},
) {
  return prisma.announcement.create({
    data: { ...validAnnouncement, userId, ...overrides },
  });
}

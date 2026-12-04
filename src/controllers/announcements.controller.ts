import type { Request, Response } from 'express';
import fs from 'node:fs/promises';
import  prisma  from '../../prisma/client.ts';
import { uploadImage } from '../utils/cloudinary.ts';
import type { IdParams } from '../validators/common.validator.ts';
import type {
  ListQuery,
  CreateAnnouncementBody,
  UpdateAnnouncementBody,
} from '../validators/announcements.validator.ts';
import logger from '../logger.ts';

const PER_PAGE = 10;

const includeAuthor = {
  user: { select: { id: true, username: true, email: true, name: true } },
} as const;

const removeTempFile = async (file?: Express.Multer.File) => {
  if (file) await fs.unlink(file.path).catch(() => {});
};

const uploadAnnouncementImage = async (file: Express.Multer.File, userId: number) => {
  const imageUrl = await uploadImage(file.path);
  logger.info({ userId, imageUrl }, 'Image uploaded to Cloudinary');
  return imageUrl;
};

export const getAnnouncements = async (
  _req: Request,
  res: Response<unknown, { query: ListQuery }>,
) =>{
  const { page, search, sort } = res.locals.query;

  const where = search
    ? { title: { contains: search, mode: 'insensitive' as const } }
    : {};

  const [data, total] = await Promise.all([
    prisma.announcement.findMany({
      where,
      include: includeAuthor,
      orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.announcement.count({ where }),
  ]);

  res.status(200).json({
    data,
    pagination: {
      total,
      page,
      totalPages: Math.ceil(total / PER_PAGE),
      perPage: PER_PAGE,
    },
  });
}

export const getAnnouncementById = async(
  _req: Request,
  res: Response<unknown, { params: IdParams }>,
) => {
  const { id } = res.locals.params;

  const announcement = await prisma.announcement.findUnique({
    where: { id },
    include: includeAuthor,
  });

  if (!announcement) {
    res.status(404).json({ message: 'Announcement not found' });
    return;
  }

  res.status(200).json(announcement);
}

export const createAnnouncement = async(req: Request, res: Response) => {
  const body = req.body as CreateAnnouncementBody;
  const userId = req.user!.sub;

  try {
    const imageUrl = req.file ? await uploadAnnouncementImage(req.file, userId) : undefined;

    const announcement = await prisma.announcement.create({
      data: { ...body, imageUrl, userId },
      include: includeAuthor,
    });

    logger.info({ announcementId: announcement.id, userId }, 'Announcement created');

    res.status(201).json(announcement);
  } finally {
    await removeTempFile(req.file);
  }
}

export const updateAnnouncement = async (
  req: Request,
  res: Response<unknown, { params: IdParams }>,
) => {
  const { id } = res.locals.params;
  const body = req.body as UpdateAnnouncementBody;
  const userId = req.user!.sub;

  try {
    if (Object.keys(body).length === 0 && !req.file) {
      res.status(400).json({ message: 'At least one field or image must be provided' });
      return;
    }

    const announcement = await prisma.announcement.findUnique({ where: { id } });
    if (!announcement) {
      res.status(404).json({ message: 'Announcement not found' });
      return;
    }
    if (announcement.userId !== userId) {
      logger.warn({ announcementId: id, userId }, 'Attempt to update foreign announcement');
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    const imageUrl = req.file ? await uploadAnnouncementImage(req.file, userId) : undefined;

    const updated = await prisma.announcement.update({
      where: { id },
      data: { ...body, ...(imageUrl && { imageUrl }) },
      include: includeAuthor,
    });

    logger.info({ announcementId: id, userId }, 'Announcement updated');

    res.status(200).json(updated);
  } finally {
    await removeTempFile(req.file);
  }
};

export const deleteAnnouncement = async (
  req: Request,
  res: Response<unknown, { params: IdParams }>,
) => {
  const { id } = res.locals.params;
   const userId = req.user!.sub;

  const announcement = await prisma.announcement.findUnique({ where: { id } });
  if (!announcement) {
    logger.warn({ announcementId: id, userId }, 'Attempt to delete non-existent announcement');
    res.status(404).json({ message: 'Announcement not found' });
    return;
  }
  if (announcement.userId !== userId) {
    logger.warn({ announcementId: id, userId }, 'Attempt to delete foreign announcement');
    res.status(403).json({ message: 'Access denied' });
    return;
  }

  await prisma.announcement.delete({ where: { id } });
  logger.info({ announcementId: id, userId }, 'Announcement deleted');
  res.status(204).end();
}
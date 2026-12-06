import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import createHttpError from 'http-errors';

const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (_req, file, callback) => {
    callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, 
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      callback(createHttpError(400, 'Only JPEG, PNG and WebP images are allowed'));
      return;
    }
    callback(null, true);
  },
});

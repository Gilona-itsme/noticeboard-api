import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import createHttpError from 'http-errors';

const allowedMimeTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
];

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, callback) => {
            const filename = `${randomUUID()}_${file.originalname}`;
            callback(null, filename);
        },
});

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },         
  fileFilter: (req, file, callback)=> {
        if(!allowedMimeTypes.includes(file.mimetype)) {
            return callback(createHttpError(400, "Allow only .jpg, .jpeg, .png and .webp types"))
        }
        callback(null, true);
    }
});
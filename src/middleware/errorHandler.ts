import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import createHttpError from 'http-errors';
import logger from '../logger.ts';

const prismaErrorMap: Record<string, { status: number; message: string }> = {
  P2025: { status: 404, message: 'No entry found' },
  P2002: { status: 409, message: 'Record with such data already exists' },
  P2003: { status: 400, message: 'Linked record does not exist' },
  P2014: { status: 400, message: 'Error linking records' },
  P2009: { status: 400, message: 'Data validation error' },
};

const multerMessages: Partial<Record<multer.ErrorCode, string>> = {
  LIMIT_FILE_SIZE: 'File is too large. Maximum size is 5 MB',
  LIMIT_UNEXPECTED_FILE: 'Unexpected file field. Use "image"',
  LIMIT_FILE_COUNT: 'Too many files. Only one image is allowed',
};

const errorHandler = (error: Error, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if ('code' in error && typeof error.code === 'string') {
    const mapped = prismaErrorMap[error.code];
    if (mapped) {
      res.status(mapped.status).json({ message: mapped.message, code: error.code });
      return;
    }
  }

  if (error instanceof multer.MulterError) {
    res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      message: multerMessages[error.code] ?? error.message,
      code: error.code,
    });
    return;
  }

  if (error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Invalid JSON in request body' });
    return;
  }

  if (createHttpError.isHttpError(error) && error.status < 500) {
    res.status(error.status).json({ message: error.message });
    return;
  }

  logger.error({ err: error }, 'Unhandled error');
  res.status(500).json({ message: 'Internal server error' });
};

export default errorHandler;
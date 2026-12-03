
import { type Request, type Response, type NextFunction } from "express";
import logger from '../logger.ts';

const errorHandler = (error: Error, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  
  const prismaErrorMap: Record<string, { status: number; message: string }> = {
    P2025: { status: 404, message: 'No entry found' },
    P2002: { status: 409, message: 'Record with such data already exists' },
    P2003: { status: 400, message: 'Linked record does not exist' },
    P2014: { status: 400, message: 'Error linking records' },
    P2009: { status: 400, message: 'Data validation error' },
  }

  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    const mappedError = prismaErrorMap[error.code]
    if (mappedError) {
      const { status, message } = mappedError
      return res.status(status).json({
        message: message,
        code: error.code,
      })
    }
  }

  if (error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'Invalid JSON in request body',
    })
  }

  if ('status' in error && typeof error.status === 'number' && error.status < 500) {
  return res.status(error.status).json({ message: error.message });
}


  logger.error({ err: error }, 'Unhandled error');

  res.status(500).json({
    message: 'Internal server error',
  })
}

export default errorHandler;

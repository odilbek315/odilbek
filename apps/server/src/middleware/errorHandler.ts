import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` },
  });
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }
  // Serializable transaction lost a race (e.g. concurrent last-owner removal): the client may retry.
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
    res.status(409).json({ error: { code: 'CONFLICT', message: 'Concurrent update conflict, please retry' } });
    return;
  }
  // body-parser / http-errors client errors (expose=true): fixed messages, never err.message.
  const { status, expose } = err as { status?: number; expose?: boolean };
  if (status === 413) {
    res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' } });
    return;
  }
  if (status === 400) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Malformed request body' } });
    return;
  }
  if (status === 415) {
    res.status(415).json({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported request encoding' } });
    return;
  }
  if (expose === true && typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ error: { code: 'BAD_REQUEST', message: 'Bad request' } });
    return;
  }
  logger.error({ err, method: req.method, url: req.url }, 'unhandled error');
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
};

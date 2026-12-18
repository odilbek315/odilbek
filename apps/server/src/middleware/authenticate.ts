import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { unauthorized } from '../lib/errors';

/** Verifies `Authorization: Bearer <jwt>` and sets res.locals.userId. */
export const authenticate: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return next(unauthorized());
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.sub !== 'string') return next(unauthorized());
    res.locals.userId = payload.sub;
    next();
  } catch {
    next(unauthorized('Invalid or expired token'));
  }
};

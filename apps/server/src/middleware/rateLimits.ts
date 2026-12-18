import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../lib/errors';

function limiter(max: number): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', 'Too many requests, try again later')),
  });
}

/** Each call creates an independent in-memory counter (one per app instance). */
export const createAuthRateLimit = (max = 10): RequestHandler => limiter(max);
export const createTrackRateLimit = (max = 60): RequestHandler => limiter(max);
/** Endpoints that verify the current password (change password, delete account): 10/min/IP. */
export const createPasswordRateLimit = (max = 10): RequestHandler => limiter(max);
/** Coarse per-IP ceiling for the whole JSON API (dashboard polling stays far below it). */
export const createApiRateLimit = (max = 600): RequestHandler => limiter(max);

/** Default instances: authRateLimit (10/min/IP) for login/register/refresh, trackRateLimit (60/min/IP) for Task 4. */
export const authRateLimit: RequestHandler = createAuthRateLimit();
export const trackRateLimit: RequestHandler = createTrackRateLimit();

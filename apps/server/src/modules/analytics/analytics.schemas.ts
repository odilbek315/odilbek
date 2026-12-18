import type { RequestHandler } from 'express';
import { z } from 'zod';
import { resolvePeriod } from '../../lib/dates';
import { AppError } from '../../lib/errors';

export const analyticsQuery = z.object({
  period: z.string().default('7d'),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

/**
 * Validates period (+ optional limit) and stores `res.locals.period` (ResolvedPeriod) and
 * `res.locals.limit`. Failures are 400 VALIDATION_ERROR via the standard error handler.
 */
export function periodMiddleware(clock: () => Date): RequestHandler {
  return (req, res, next) => {
    const parsed = analyticsQuery.safeParse(req.query);
    if (!parsed.success) {
      return next(
        new AppError(400, 'VALIDATION_ERROR', 'Invalid request', {
          query: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        }),
      );
    }
    try {
      res.locals.period = resolvePeriod(parsed.data, clock());
      res.locals.limit = parsed.data.limit;
      next();
    } catch (e) {
      next(e);
    }
  };
}

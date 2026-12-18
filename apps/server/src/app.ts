import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { asyncHandler } from './lib/http';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { AppError } from './lib/errors';
import { createApiRateLimit, createAuthRateLimit, createPasswordRateLimit, createTrackRateLimit } from './middleware/rateLimits';
import { createTrackerFileHandler, createTrackRouter } from './modules/tracking/tracking.routes';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createUsersRouter } from './modules/users/users.routes';
import { createAnalyticsRouter } from './modules/analytics/analytics.routes';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes';
import { createReportsRouter } from './modules/reports/reports.routes';
import { authenticate } from './middleware/authenticate';
import { requireWebsiteRole } from './middleware/requireWebsiteRole';
import { createWebsitesRouter } from './modules/websites/websites.routes';

export interface AppOptions {
  /** Clock used by analytics/dashboard routes (tests inject a fixed time). */
  clock?: () => Date;
  /** Max login/register/refresh requests per minute per IP (default 10). Tests raise it. */
  authRateLimitMax?: number;
  /** Max /api/track requests per minute per IP (default 60). */
  trackRateLimitMax?: number;
  /** Max password-verifying requests (change password, delete account) per minute per IP (default 10). */
  passwordRateLimitMax?: number;
  /** Max requests per minute per IP across the JSON API, excluding /api/track (default 600). */
  apiRateLimitMax?: number;
  /** Logger for pino-http (tests inject a capturing one). */
  logger?: Logger;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    pinoHttp({
      logger: options.logger ?? logger,
      // public beacon/script traffic is high-volume and identifies visitors: debug level only
      customLogLevel: (req, res, err) => {
        const url = (req as { originalUrl?: string }).originalUrl ?? req.url ?? '';
        if (url === '/tracker.js' || url.startsWith('/api/track')) return 'debug';
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );

  // Public endpoints: own text parser and open CORS, so they sit before the credentialed CORS + JSON parser.
  app.use('/api/track', createTrackRouter(createTrackRateLimit(options.trackRateLimitMax)));
  app.get('/tracker.js', createTrackerFileHandler());

  app.use(
    '/api',
    cors({ origin: env.CLIENT_ORIGIN, credentials: true }),
  );
  app.use('/api', createApiRateLimit(options.apiRateLimitMax));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      try {
        await prisma.$queryRaw`SELECT 1`;
      } catch {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Database unavailable');
      }
      res.json({ status: 'ok', db: 'ok' });
    }),
  );

  // Limiter state is per app instance so tests stay deterministic.
  app.use('/api/auth', createAuthRouter(createAuthRateLimit(options.authRateLimitMax)));
  app.use('/api/users', createUsersRouter(createPasswordRateLimit(options.passwordRateLimitMax)));
  const clock = options.clock ?? (() => new Date());
  const viewer = [authenticate, requireWebsiteRole('VIEWER')];
  app.use('/api/websites/:websiteId/analytics', ...viewer, createAnalyticsRouter(clock));
  app.use('/api/websites/:websiteId/reports', ...viewer, createReportsRouter(clock));
  app.use('/api/websites', createWebsitesRouter());
  app.use('/api/dashboard', createDashboardRouter(clock));

  // Further feature routers are mounted here by later tasks.

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

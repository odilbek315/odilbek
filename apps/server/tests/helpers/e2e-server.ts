/**
 * API entry for the Playwright E2E suite (started by apps/client/e2e/support/start-api.mjs).
 * Identical to src/index.ts except the auth/password rate limits are raised: the suite registers,
 * logs in and reloads (each reload is a /api/auth/refresh) more than 10 times a minute from one IP.
 * The tracking limit (60/min) and every other production setting stay as shipped.
 */
import { createApp } from '../../src/app';
import { env } from '../../src/config/env';
import { logger } from '../../src/lib/logger';
import { prisma } from '../../src/lib/prisma';

const app = createApp({ authRateLimitMax: 1000, passwordRateLimitMax: 1000 });
const server = app.listen(env.PORT, () => {
  logger.warn(`e2e api listening on :${env.PORT} (NODE_ENV=${env.NODE_ENV})`);
});

function shutdown() {
  server.close(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  });
  server.closeAllConnections();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

import { env } from '../config/env';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';

export interface CleanupResult {
  cutoff: Date;
  events: number;
  sessions: number;
}

/**
 * Deletes TrackingEvents (by createdAt) and Sessions (by lastActivityAt) older than `retentionDays`.
 * DailyStats are kept. Events go first so the counts are exact (sessions cascade to remaining events).
 */
export async function cleanupOldData(retentionDays: number, now: Date = new Date()): Promise<CleanupResult> {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
  const events = await prisma.trackingEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  const sessions = await prisma.session.deleteMany({ where: { lastActivityAt: { lt: cutoff } } });
  return { cutoff, events: events.count, sessions: sessions.count };
}

async function main(): Promise<void> {
  const result = await cleanupOldData(env.RETENTION_DAYS);
  logger.info(
    { retentionDays: env.RETENTION_DAYS, cutoff: result.cutoff.toISOString(), events: result.events, sessions: result.sessions },
    'retention cleanup finished',
  );
  // eslint-disable-next-line no-console
  console.log(`cleanup: deleted ${result.events} events and ${result.sessions} sessions older than ${result.cutoff.toISOString()}`);
}

if (typeof require !== 'undefined' && require.main === module) {
  main()
    .catch((err) => {
      logger.error({ err }, 'retention cleanup failed');
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

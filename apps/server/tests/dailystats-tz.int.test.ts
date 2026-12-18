import { vi } from 'vitest';

// Must run before the shared Prisma client is created: force a non-UTC DB session time zone.
const { originalDatabaseUrl } = vi.hoisted(() => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const u = new URL(originalDatabaseUrl as string);
  u.searchParams.set('options', '-c TimeZone=America/New_York');
  process.env.DATABASE_URL = u.toString();
  return { originalDatabaseUrl };
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { ingestEvent } from '../src/modules/tracking/tracking.service';
import { resetDb } from './helpers/db';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
  process.env.DATABASE_URL = originalDatabaseUrl;
});

describe('DailyStats day bucket', () => {
  it('is the UTC day even when the DB session time zone is negative-offset', async () => {
    const tz = await prisma.$queryRaw<{ TimeZone: string }[]>`SHOW TimeZone`;
    expect(tz[0]?.TimeZone).toBe('America/New_York');
    const site = await prisma.website.create({ data: { name: 'W', domain: 'example.com', trackingId: 'pa_tz' } });
    await ingestEvent(
      {
        website: { id: site.id, domain: 'example.com', allowedDomains: [] },
        name: 'pageview', url: 'https://example.com/', referrer: null, screenWidth: 1200, ip: '203.0.113.5', userAgent: 'UA',
      },
      new Date('2026-03-10T00:30:00Z'),
    );
    const rows = await prisma.dailyStats.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.date.toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });
});

import { Prisma } from '@prisma/client';
import { ts } from '../../lib/dates';
import { prisma } from '../../lib/prisma';
import { REALTIME_WINDOW_MS } from '../analytics/analytics.service';

export interface DashboardRow {
  website: { id: string; name: string; domain: string; role: 'OWNER' | 'VIEWER' };
  visitors24h: number;
  pageviews24h: number;
  activeVisitors: number;
}

/** Per member site: last 24 h rolling visitors (sessions started) and pageviews, plus active visitors (last 5 min). */
export async function getDashboard(userId: string, now: Date): Promise<DashboardRow[]> {
  const memberships = await prisma.websiteMember.findMany({
    where: { userId },
    include: { website: true },
    orderBy: [{ website: { name: 'asc' } }, { websiteId: 'asc' }],
  });
  if (memberships.length === 0) return [];
  const ids = Prisma.join(memberships.map((m) => m.websiteId));
  const since24 = new Date(now.getTime() - 24 * 3_600_000);
  const since5 = new Date(now.getTime() - REALTIME_WINDOW_MS);

  const [visitors, pageviews, active] = await Promise.all([
    prisma.$queryRaw<{ websiteId: string; n: number }[]>`
      SELECT "websiteId", COUNT(DISTINCT "visitorId")::int AS n FROM "Session"
      WHERE "websiteId" IN (${ids}) AND "startedAt" > ${ts(since24)}::timestamp AND "startedAt" <= ${ts(now)}::timestamp GROUP BY "websiteId"`,
    prisma.$queryRaw<{ websiteId: string; n: number }[]>`
      SELECT "websiteId", COUNT(*)::int AS n FROM "TrackingEvent"
      WHERE "websiteId" IN (${ids}) AND name = 'pageview' AND "createdAt" > ${ts(since24)}::timestamp AND "createdAt" <= ${ts(now)}::timestamp GROUP BY "websiteId"`,
    prisma.$queryRaw<{ websiteId: string; n: number }[]>`
      SELECT "websiteId", COUNT(DISTINCT "visitorId")::int AS n FROM "TrackingEvent"
      WHERE "websiteId" IN (${ids}) AND "createdAt" > ${ts(since5)}::timestamp AND "createdAt" <= ${ts(now)}::timestamp GROUP BY "websiteId"`,
  ]);
  const toMap = (rows: { websiteId: string; n: number }[]) => new Map(rows.map((r) => [r.websiteId, r.n]));
  const v = toMap(visitors);
  const pv = toMap(pageviews);
  const a = toMap(active);
  return memberships.map((m) => ({
    website: { id: m.website.id, name: m.website.name, domain: m.website.domain, role: m.role },
    visitors24h: v.get(m.websiteId) ?? 0,
    pageviews24h: pv.get(m.websiteId) ?? 0,
    activeVisitors: a.get(m.websiteId) ?? 0,
  }));
}

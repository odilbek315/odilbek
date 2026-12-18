import { DAY_MS, ts, type ResolvedPeriod } from '../../lib/dates';
import { isGeoipEnabled } from '../tracking/geo';
import { prisma } from '../../lib/prisma';
import { conversionRate, percentage } from './metrics';

/**
 * Range semantics (binding): visitors / visits / bounce / duration come from Sessions with startedAt in
 * [from, to); pageviews, page breakdowns, goals and realtime come from TrackingEvents with createdAt in range.
 * Unique visitors are COUNT(DISTINCT visitorId) over the range, never a sum of daily counts.
 * All queries are parameterized tagged templates.
 */

export const REALTIME_WINDOW_MS = 5 * 60_000;

export interface Overview {
  visitors: number;
  visits: number;
  pageviews: number;
  bounceRate: number | null;
  avgDuration: number | null;
}

export async function getOverview(websiteId: string, p: ResolvedPeriod): Promise<Overview> {
  const [s] = await prisma.$queryRaw<
    { visits: number; visitors: number; bounced: number; multi: number; duration: number }[]
  >`
    SELECT COUNT(*)::int AS visits,
           COUNT(DISTINCT "visitorId")::int AS visitors,
           (COUNT(*) FILTER (WHERE "pageviewCount" <= 1))::int AS bounced,
           (COUNT(*) FILTER (WHERE "pageviewCount" > 1))::int AS multi,
           COALESCE(SUM(EXTRACT(EPOCH FROM ("lastActivityAt" - "startedAt"))) FILTER (WHERE "pageviewCount" > 1), 0)::float8 AS duration
    FROM "Session"
    WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp`;
  const [e] = await prisma.$queryRaw<{ pageviews: number }[]>`
    SELECT COUNT(*)::int AS pageviews FROM "TrackingEvent"
    WHERE "websiteId" = ${websiteId} AND name = 'pageview' AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp`;
  return {
    visitors: s?.visitors ?? 0,
    visits: s?.visits ?? 0,
    pageviews: e?.pageviews ?? 0,
    bounceRate: s && s.visits > 0 ? percentage(s.bounced, s.visits) : null,
    avgDuration: s && s.multi > 0 ? Math.round(s.duration / s.multi) : null,
  };
}

export interface TimeseriesPoint {
  date: string;
  visitors: number;
  visits: number;
  pageviews: number;
}

export async function getTimeseries(
  websiteId: string,
  p: ResolvedPeriod,
): Promise<{ interval: 'hour' | 'day'; points: TimeseriesPoint[] }> {
  type SRow = { bucket: Date; visitors: number; visits: number };
  type ERow = { bucket: Date; pageviews: number };
  const hourly = p.interval === 'hour';
  const sessions = hourly
    ? await prisma.$queryRaw<SRow[]>`
        SELECT date_trunc('hour', "startedAt") AS bucket, COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS visits
        FROM "Session" WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
        GROUP BY 1`
    : await prisma.$queryRaw<SRow[]>`
        SELECT date_trunc('day', "startedAt") AS bucket, COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS visits
        FROM "Session" WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
        GROUP BY 1`;
  const events = hourly
    ? await prisma.$queryRaw<ERow[]>`
        SELECT date_trunc('hour', "createdAt") AS bucket, COUNT(*)::int AS pageviews
        FROM "TrackingEvent" WHERE "websiteId" = ${websiteId} AND name = 'pageview' AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp
        GROUP BY 1`
    : await prisma.$queryRaw<ERow[]>`
        SELECT date_trunc('day', "createdAt") AS bucket, COUNT(*)::int AS pageviews
        FROM "TrackingEvent" WHERE "websiteId" = ${websiteId} AND name = 'pageview' AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp
        GROUP BY 1`;
  const sMap = new Map(sessions.map((r) => [r.bucket.getTime(), r]));
  const eMap = new Map(events.map((r) => [r.bucket.getTime(), r.pageviews]));
  const step = hourly ? 3_600_000 : DAY_MS;
  const points: TimeseriesPoint[] = [];
  for (let t = p.from.getTime(); t < p.to.getTime(); t += step) {
    const s = sMap.get(t);
    points.push({
      date: new Date(t).toISOString(),
      visitors: s?.visitors ?? 0,
      visits: s?.visits ?? 0,
      pageviews: eMap.get(t) ?? 0,
    });
  }
  return { interval: p.interval, points };
}

export interface PageRow {
  path: string;
  visitors: number;
  pageviews: number;
}

export function getPages(websiteId: string, p: ResolvedPeriod, limit: number): Promise<PageRow[]> {
  return prisma.$queryRaw<PageRow[]>`
    SELECT path, COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS pageviews
    FROM "TrackingEvent"
    WHERE "websiteId" = ${websiteId} AND name = 'pageview' AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp
    GROUP BY path ORDER BY visitors DESC, path COLLATE "C" ASC LIMIT ${limit}`;
}

/** pageviews = number of sessions entering at that page. */
export function getEntryPages(websiteId: string, p: ResolvedPeriod, limit: number): Promise<PageRow[]> {
  return prisma.$queryRaw<PageRow[]>`
    SELECT "entryPage" AS path, COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS pageviews
    FROM "Session"
    WHERE "websiteId" = ${websiteId} AND "pageviewCount" > 0 AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
    GROUP BY "entryPage" ORDER BY visitors DESC, "entryPage" COLLATE "C" ASC LIMIT ${limit}`;
}

/** pageviews = number of sessions exiting at that page. */
export function getExitPages(websiteId: string, p: ResolvedPeriod, limit: number): Promise<PageRow[]> {
  return prisma.$queryRaw<PageRow[]>`
    SELECT "exitPage" AS path, COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS pageviews
    FROM "Session"
    WHERE "websiteId" = ${websiteId} AND "pageviewCount" > 0 AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
    GROUP BY "exitPage" ORDER BY visitors DESC, "exitPage" COLLATE "C" ASC LIMIT ${limit}`;
}

export interface SourceRow {
  sourceType: string;
  sourceName: string | null;
  visitors: number;
  visits: number;
}

export function getSources(websiteId: string, p: ResolvedPeriod, limit: number): Promise<SourceRow[]> {
  return prisma.$queryRaw<SourceRow[]>`
    SELECT "sourceType"::text AS "sourceType", "sourceName", COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS visits
    FROM "Session"
    WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
    GROUP BY "sourceType", "sourceName" ORDER BY visitors DESC, "sourceName" COLLATE "C" ASC NULLS LAST, "sourceType"::text COLLATE "C" ASC LIMIT ${limit}`;
}

export function getCampaigns(websiteId: string, p: ResolvedPeriod, limit: number) {
  return prisma.$queryRaw<
    { utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; visitors: number }[]
  >`
    SELECT "utmSource", "utmMedium", "utmCampaign", COUNT(DISTINCT "visitorId")::int AS visitors
    FROM "Session"
    WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
      AND ("utmSource" IS NOT NULL OR "utmMedium" IS NOT NULL OR "utmCampaign" IS NOT NULL)
    GROUP BY "utmSource", "utmMedium", "utmCampaign"
    ORDER BY visitors DESC, "utmSource" COLLATE "C" ASC NULLS LAST, "utmMedium" COLLATE "C" ASC NULLS LAST, "utmCampaign" COLLATE "C" ASC NULLS LAST LIMIT ${limit}`;
}

export type BreakdownDimension = 'browser' | 'os' | 'device';
export interface BreakdownRow {
  name: string;
  visitors: number;
  percentage: number;
}

/** Percentage = share of the summed per-value visitors (all values, before `limit`), so rows sum to ~100. */
export async function getBreakdown(
  websiteId: string,
  p: ResolvedPeriod,
  dimension: BreakdownDimension,
  limit: number,
): Promise<BreakdownRow[]> {
  type R = { name: string; visitors: number };
  // One fixed query per dimension: column names are never interpolated.
  const rows =
    dimension === 'browser'
      ? await prisma.$queryRaw<R[]>`
          SELECT browser AS name, COUNT(DISTINCT "visitorId")::int AS visitors FROM "Session"
          WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
          GROUP BY browser ORDER BY visitors DESC, browser COLLATE "C" ASC`
      : dimension === 'os'
        ? await prisma.$queryRaw<R[]>`
          SELECT os AS name, COUNT(DISTINCT "visitorId")::int AS visitors FROM "Session"
          WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
          GROUP BY os ORDER BY visitors DESC, os COLLATE "C" ASC`
        : await prisma.$queryRaw<R[]>`
          SELECT device AS name, COUNT(DISTINCT "visitorId")::int AS visitors FROM "Session"
          WHERE "websiteId" = ${websiteId} AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
          GROUP BY device ORDER BY visitors DESC, device COLLATE "C" ASC`;
  const total = rows.reduce((sum, r) => sum + r.visitors, 0);
  return rows.slice(0, limit).map((r) => ({ ...r, percentage: percentage(r.visitors, total) }));
}

export async function getCountries(websiteId: string, p: ResolvedPeriod, limit: number) {
  const geoipEnabled = await isGeoipEnabled();
  const rows = await prisma.$queryRaw<{ country: string; visitors: number }[]>`
    SELECT country, COUNT(DISTINCT "visitorId")::int AS visitors FROM "Session"
    WHERE "websiteId" = ${websiteId} AND country IS NOT NULL AND "startedAt" >= ${ts(p.from)}::timestamp AND "startedAt" < ${ts(p.to)}::timestamp
    GROUP BY country ORDER BY visitors DESC, country COLLATE "C" ASC LIMIT ${limit}`;
  return { geoipEnabled, rows };
}

export interface GoalRow {
  goalId: string;
  name: string;
  type: string;
  conversions: number;
  conversionRate: number;
}

/** Conversions = distinct visitors with a matching event in range; rate = conversions / distinct visitors with ANY event in range. */
export async function getGoals(websiteId: string, p: ResolvedPeriod): Promise<GoalRow[]> {
  const goals = await prisma.goal.findMany({ where: { websiteId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  if (goals.length === 0) return [];
  const [v] = await prisma.$queryRaw<{ visitors: number }[]>`
    SELECT COUNT(DISTINCT "visitorId")::int AS visitors FROM "TrackingEvent"
    WHERE "websiteId" = ${websiteId} AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp`;
  const visitors = v?.visitors ?? 0;
  return Promise.all(
    goals.map(async (g): Promise<GoalRow> => {
      let conversions = 0;
      if (g.type === 'EVENT' && g.eventName) {
        const [r] = await prisma.$queryRaw<{ n: number }[]>`
          SELECT COUNT(DISTINCT "visitorId")::int AS n FROM "TrackingEvent"
          WHERE "websiteId" = ${websiteId} AND name = ${g.eventName} AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp`;
        conversions = r?.n ?? 0;
      } else if (g.type === 'PAGEVIEW' && g.pathPattern) {
        const wildcard = g.pathPattern.endsWith('*');
        const [r] = wildcard
          ? await prisma.$queryRaw<{ n: number }[]>`
              SELECT COUNT(DISTINCT "visitorId")::int AS n FROM "TrackingEvent"
              WHERE "websiteId" = ${websiteId} AND name = 'pageview' AND starts_with(path, ${g.pathPattern.slice(0, -1)})
                AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp`
          : await prisma.$queryRaw<{ n: number }[]>`
              SELECT COUNT(DISTINCT "visitorId")::int AS n FROM "TrackingEvent"
              WHERE "websiteId" = ${websiteId} AND name = 'pageview' AND path = ${g.pathPattern}
                AND "createdAt" >= ${ts(p.from)}::timestamp AND "createdAt" < ${ts(p.to)}::timestamp`;
        conversions = r?.n ?? 0;
      }
      return { goalId: g.id, name: g.name, type: g.type, conversions, conversionRate: conversionRate(conversions, visitors) };
    }),
  );
}

export async function getRealtime(websiteId: string, now: Date) {
  const since = new Date(now.getTime() - REALTIME_WINDOW_MS);
  const pages = await prisma.$queryRaw<{ path: string; visitors: number }[]>`
    SELECT path, COUNT(DISTINCT "visitorId")::int AS visitors FROM "TrackingEvent"
    WHERE "websiteId" = ${websiteId} AND "createdAt" > ${ts(since)}::timestamp AND "createdAt" <= ${ts(now)}::timestamp
    GROUP BY path ORDER BY visitors DESC, path COLLATE "C" ASC LIMIT 10`;
  const [a] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT COUNT(DISTINCT "visitorId")::int AS n FROM "TrackingEvent"
    WHERE "websiteId" = ${websiteId} AND "createdAt" > ${ts(since)}::timestamp AND "createdAt" <= ${ts(now)}::timestamp`;
  return { activeVisitors: a?.n ?? 0, pages };
}

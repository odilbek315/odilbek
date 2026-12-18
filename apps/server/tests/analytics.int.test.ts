import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { env } from '../src/config/env';
import { resetGeoReader } from '../src/modules/tracking/geo';
import { cleanupOldData } from '../src/scripts/cleanup';
import { clock, hit, NOW, seedAnalytics, UA } from './helpers/analyticsSeed';
import { resetDb } from './helpers/db';
import { auth, signup } from './helpers/users';

const app = createApp({ authRateLimitMax: 1000, clock });

let token: string;
let site: { id: string; domain: string };

beforeEach(async () => {
  await resetDb();
  const owner = await signup(app, 'owner@example.com');
  token = owner.token;
  const res = await request(app).post('/api/websites').set(auth(token)).send({ name: 'Main', domain: 'example.com' });
  site = { id: res.body.data.id, domain: 'example.com' };
  await seedAnalytics(site);
});
afterAll(async () => {
  await prisma.$disconnect();
});

const get = (path: string, q = 'period=7d') =>
  request(app).get(`/api/websites/${site.id}/analytics/${path}?${q}`).set(auth(token));

describe('overview', () => {
  it('7d: visitors deduped across days, visits counted per session (Review Focus 3)', async () => {
    const res = await get('overview');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ visitors: 4, visits: 6, pageviews: 9, bounceRate: 66.7, avgDuration: 90 });
  });
  it('visitor on 3 different days counts once but has 3 visits', async () => {
    const res = await get('overview', 'period=custom&from=2026-12-12&to=2026-12-17');
    expect(res.body.data).toMatchObject({ visitors: 1, visits: 3, pageviews: 5 });
  });
  it('today', async () => {
    expect((await get('overview', 'period=today')).body.data).toEqual({
      visitors: 3, visits: 3, pageviews: 4, bounceRate: 66.7, avgDuration: 60,
    });
  });
  it('yesterday has A only', async () => {
    expect((await get('overview', 'period=yesterday')).body.data).toEqual({
      visitors: 1, visits: 1, pageviews: 1, bounceRate: 100, avgDuration: null,
    });
  });
  it('empty range -> zeros and null rates', async () => {
    expect((await get('overview', 'period=custom&from=2026-01-01&to=2026-01-02')).body.data).toEqual({
      visitors: 0, visits: 0, pageviews: 0, bounceRate: null, avgDuration: null,
    });
  });
  it('validation errors are 400 VALIDATION_ERROR', async () => {
    for (const q of [
      'period=bogus',
      'period=custom',
      'period=custom&from=2026-02-01&to=2026-01-01',
      'period=custom&from=2024-01-01&to=2026-01-01',
      'period=custom&from=bad&to=2026-01-01',
      'limit=0',
      'limit=101',
      'limit=abc',
    ]) {
      const res = await get('pages', q);
      expect(res.status, q).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
  it('requires authentication', async () => {
    expect((await request(app).get(`/api/websites/${site.id}/analytics/overview`)).status).toBe(401);
  });
});

describe('timeseries', () => {
  it('7d zero-filled daily points', async () => {
    const { interval, points } = (await get('timeseries')).body.data;
    expect(interval).toBe('day');
    expect(points).toHaveLength(7);
    expect(points[0]).toEqual({ date: '2026-12-12T00:00:00.000Z', visitors: 1, visits: 1, pageviews: 3 });
    expect(points[1]).toEqual({ date: '2026-12-13T00:00:00.000Z', visitors: 0, visits: 0, pageviews: 0 });
    expect(points[6]).toEqual({ date: '2026-12-18T00:00:00.000Z', visitors: 3, visits: 3, pageviews: 4 });
  });
  it('today is 24 hourly points', async () => {
    const { interval, points } = (await get('timeseries', 'period=today')).body.data;
    expect(interval).toBe('hour');
    expect(points).toHaveLength(24);
    expect(points[9]).toMatchObject({ date: '2026-12-18T09:00:00.000Z', visitors: 1, visits: 1, pageviews: 2 });
    expect(points[11]).toMatchObject({ visitors: 2, visits: 2, pageviews: 2 });
    expect(points[0]).toMatchObject({ visitors: 0, pageviews: 0 });
  });
  it('yesterday 24, 30d 30, custom N days', async () => {
    expect((await get('timeseries', 'period=yesterday')).body.data.points).toHaveLength(24);
    expect((await get('timeseries', 'period=30d')).body.data.points).toHaveLength(30);
    expect((await get('timeseries', 'period=custom&from=2026-12-01&to=2026-12-10')).body.data.points).toHaveLength(10);
  });
});

describe('pages', () => {
  it('top pages sorted by visitors desc then path', async () => {
    const rows = (await get('pages')).body.data;
    expect(rows).toEqual([
      { path: '/pricing', visitors: 3, pageviews: 3 },
      { path: '/', visitors: 2, pageviews: 3 },
      { path: '/blog', visitors: 1, pageviews: 1 },
      { path: '/pricing/a', visitors: 1, pageviews: 1 },
      { path: '/signup', visitors: 1, pageviews: 1 },
    ]);
  });
  it('limit', async () => {
    expect((await get('pages', 'period=7d&limit=2')).body.data).toHaveLength(2);
  });
  it('entry pages (pageviews = sessions)', async () => {
    expect((await get('entry-pages')).body.data).toEqual([
      { path: '/', visitors: 2, pageviews: 3 },
      { path: '/pricing', visitors: 2, pageviews: 2 },
      { path: '/blog', visitors: 1, pageviews: 1 },
    ]);
  });
  it('exit pages (pageviews = sessions)', async () => {
    expect((await get('exit-pages')).body.data).toEqual([
      { path: '/', visitors: 2, pageviews: 2 },
      { path: '/blog', visitors: 1, pageviews: 1 },
      { path: '/pricing', visitors: 1, pageviews: 1 },
      { path: '/pricing/a', visitors: 1, pageviews: 1 },
      { path: '/signup', visitors: 1, pageviews: 1 },
    ]);
  });
});

describe('sources, campaigns, tech', () => {
  it('sources', async () => {
    const rows = (await get('sources')).body.data as { sourceType: string; sourceName: string | null; visitors: number; visits: number }[];
    expect(rows[0]).toMatchObject({ sourceType: 'DIRECT', visitors: 3, visits: 3 });
    expect(rows.find((r) => r.sourceType === 'SEARCH')).toMatchObject({ sourceName: 'Google', visitors: 1, visits: 1 });
    expect(rows.find((r) => r.sourceType === 'SOCIAL')).toMatchObject({ sourceName: 'Facebook', visitors: 1 });
    expect(rows.find((r) => r.sourceType === 'CAMPAIGN')).toMatchObject({ sourceName: 'news', visitors: 1 });
    expect(rows.reduce((s, r) => s + r.visits, 0)).toBe(6);
  });
  it('campaigns only for sessions with utm', async () => {
    expect((await get('campaigns')).body.data).toEqual([
      { utmSource: 'news', utmMedium: 'email', utmCampaign: 'dec', visitors: 1 },
    ]);
  });
  it('browsers / os / devices with percentages ~100', async () => {
    for (const name of ['browsers', 'os', 'devices']) {
      const rows = (await get(name)).body.data as { name: string; visitors: number; percentage: number }[];
      expect(rows.length).toBeGreaterThan(1);
      expect(rows.reduce((s, r) => s + r.percentage, 0)).toBeCloseTo(100, 0);
    }
    expect((await get('browsers')).body.data).toEqual([
      { name: 'Chrome', visitors: 2, percentage: 50 },
      { name: 'Firefox', visitors: 1, percentage: 25 },
      { name: 'Safari', visitors: 1, percentage: 25 },
    ]);
    expect((await get('devices')).body.data[0]).toEqual({ name: 'desktop', visitors: 2, percentage: 50 });
  });
  it('countries without GeoIP', async () => {
    expect((await get('countries')).body.data).toEqual({ geoipEnabled: false, rows: [] });
  });
  it('configured but missing/corrupt GEOIP_DB_PATH still reports geoipEnabled:false', async () => {
    const prev = env.GEOIP_DB_PATH;
    try {
      for (const bogus of ['C:/definitely/not/here.mmdb', path.join(__dirname, '..', 'package.json')]) {
        resetGeoReader();
        (env as { GEOIP_DB_PATH?: string }).GEOIP_DB_PATH = bogus; // missing file, then a non-mmdb file
        expect((await get('countries')).body.data).toEqual({ geoipEnabled: false, rows: [] });
      }
    } finally {
      (env as { GEOIP_DB_PATH?: string }).GEOIP_DB_PATH = prev;
      resetGeoReader();
    }
  });
});

describe('goals', () => {
  it('conversions and rate (percent) per goal', async () => {
    const rows = (await get('goals')).body.data as { name: string }[];
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    expect(byName.Pricing).toMatchObject({ type: 'PAGEVIEW', conversions: 3, conversionRate: 75 });
    expect(byName.Blog).toMatchObject({ type: 'PAGEVIEW', conversions: 1, conversionRate: 25 });
    expect(byName.Signup).toMatchObject({ type: 'EVENT', conversions: 1, conversionRate: 25 });
    expect(typeof (byName.Pricing as unknown as { goalId: string }).goalId).toBe('string');
  });
  it('a goal created via the API as "/pricing/" is normalised and matches a pageview at /pricing', async () => {
    const created = await request(app).post(`/api/websites/${site.id}/goals`).set(auth(token))
      .send({ name: 'Pricing slash', type: 'PAGEVIEW', pathPattern: '/pricing/' });
    expect(created.status).toBe(201);
    expect(created.body.data.pathPattern).toBe('/pricing');
    const rows = (await get('goals')).body.data as { name: string }[];
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    expect(byName['Pricing slash']).toMatchObject({ conversions: 3, conversionRate: 75 });
  });
  it('a session that started before the range but converts inside it stays <= 100 (denominator = visitors with any event in range)', async () => {
    const start = new Date('2026-12-01T10:00:00Z'); // long before the 7d range
    const sess = await prisma.session.create({
      data: { websiteId: site.id, visitorId: 'e'.repeat(32), startedAt: start, lastActivityAt: new Date('2026-12-18T10:00:00Z'), entryPage: '/', exitPage: '/', browser: 'Chrome', os: 'Windows', device: 'desktop' },
    });
    await prisma.trackingEvent.create({
      data: { websiteId: site.id, sessionId: sess.id, visitorId: sess.visitorId, name: 'signup', path: '/signup', createdAt: new Date('2026-12-18T10:00:00Z') },
    });
    const rows = (await get('goals')).body.data as { name: string }[];
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    // visitors with any event in range: A, B, C, D + E = 5
    expect(byName.Signup).toMatchObject({ conversions: 2, conversionRate: 40 });
    expect(byName.Pricing).toMatchObject({ conversions: 3, conversionRate: 60 });
  });
  it('no goals -> []', async () => {
    await prisma.goal.deleteMany();
    expect((await get('goals')).body.data).toEqual([]);
  });
});

describe('realtime', () => {
  it('counts only the last 5 minutes', async () => {
    expect((await get('realtime')).body.data).toEqual({ activeVisitors: 1, pages: [{ path: '/pricing', visitors: 1 }] });
  });
  it('boundary: event exactly 5:00 old is excluded, 4:59 included', async () => {
    await hit({ site, ip: '198.51.100.5', ua: UA.chromeWin, at: '2026-12-18T11:55:00Z', path: '/old' });
    await hit({ site, ip: '198.51.100.6', ua: UA.chromeWin, at: '2026-12-18T11:55:01Z', path: '/new' });
    const d = (await get('realtime')).body.data;
    expect(d.activeVisitors).toBe(2);
    expect(d.pages.map((p: { path: string }) => p.path)).toEqual(['/new', '/pricing']);
  });
});

describe('reports export', () => {
  it('CSV with sections, content type and filename', async () => {
    const res = await request(app).get(`/api/websites/${site.id}/reports/export?period=7d`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename="example.com-2026-12-12-2026-12-18.csv"');
    const lines = res.text.split('\r\n');
    expect(lines).toContain('Metric,Value');
    expect(lines).toContain('Visitors,4');
    expect(lines).toContain('Bounce rate (%),66.7');
    expect(lines).toContain('Path,Visitors,Pageviews');
    expect(lines).toContain('/pricing,3,3');
    expect(lines).toContain('Type,Name,Visitors,Visits');
    expect(lines).toContain('SEARCH,Google,1,1');
  });
  it('escapes formulas, quotes, commas', async () => {
    const evil = { id: (await prisma.website.create({ data: { name: 'E', domain: 'evil.test', allowedDomains: [], trackingId: 'pa_EVILEVILEVILEVIL' } })).id, domain: 'evil.test' };
    await prisma.websiteMember.create({ data: { websiteId: evil.id, userId: (await prisma.user.findFirstOrThrow()).id, role: 'OWNER' } });
    await hit({ site: evil, ip: '198.51.100.9', ua: UA.chromeWin, at: '2026-12-18T10:00:00Z', path: '/x?utm_source=%3DSUM(1%2C2)%22q' });
    const res = await request(app).get(`/api/websites/${evil.id}/reports/export?period=today`).set(auth(token));
    expect(res.text).toContain(`CAMPAIGN,"'=SUM(1,2)""q",1,1`);
  });
  it('bad period -> 400', async () => {
    expect((await request(app).get(`/api/websites/${site.id}/reports/export?period=x`).set(auth(token))).status).toBe(400);
  });
});

describe('dashboard', () => {
  it('lists only member sites with rolling 24h numbers', async () => {
    const other = await signup(app, 'other@example.com');
    const o = await request(app).post('/api/websites').set(auth(other.token)).send({ name: 'Theirs', domain: 'theirs.com' });
    await hit({ site: { id: o.body.data.id, domain: 'theirs.com' }, ip: '203.0.113.1', ua: UA.chromeWin, at: '2026-12-18T11:59:00Z', path: '/' });
    const res = await request(app).get('/api/dashboard').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        website: { id: site.id, name: 'Main', domain: 'example.com', role: 'OWNER' },
        visitors24h: 3,
        pageviews24h: 4,
        activeVisitors: 1,
      },
    ]);
    const theirs = await request(app).get('/api/dashboard').set(auth(other.token));
    expect(theirs.body.data).toHaveLength(1);
    expect(theirs.body.data[0]).toMatchObject({ website: { name: 'Theirs' }, visitors24h: 1, activeVisitors: 1 });
  });
  it('requires authentication', async () => {
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
  });
});

describe('db:cleanup', () => {
  it('deletes only sessions/events older than retention and keeps DailyStats', async () => {
    const dailyBefore = await prisma.dailyStats.count();
    const sessions = await prisma.session.count();
    const events = await prisma.trackingEvent.count();
    // nothing is older than 395 days at NOW
    expect(await cleanupOldData(395, NOW)).toMatchObject({ events: 0, sessions: 0 });
    // 5 days retention at NOW -> cutoff 12-13 12:00: removes A's 12-12 session (3 events) and 12-14? (no, newer)
    const r = await cleanupOldData(5, NOW);
    expect(r.cutoff.toISOString()).toBe('2026-12-13T12:00:00.000Z');
    expect(r).toMatchObject({ events: 3, sessions: 1 });
    expect(await prisma.session.count()).toBe(sessions - 1);
    expect(await prisma.trackingEvent.count()).toBe(events - 3);
    expect(await prisma.dailyStats.count()).toBe(dailyBefore);
  });
  it('purges RefreshTokens expired or revoked more than 1 day ago, keeps the rest', async () => {
    const u = await prisma.user.create({ data: { email: 'rt@example.com', name: 'RT', passwordHash: 'x' } });
    const day = 86_400_000;
    const mk = (n: string, expiresAt: Date, revokedAt: Date | null = null) =>
      prisma.refreshToken.create({ data: { userId: u.id, tokenHash: n, familyId: 'f', expiresAt, revokedAt } });
    await mk('expired-old', new Date(NOW.getTime() - 2 * day));
    await mk('revoked-old', new Date(NOW.getTime() + 10 * day), new Date(NOW.getTime() - 2 * day));
    await mk('expired-recent', new Date(NOW.getTime() - 3_600_000));
    await mk('revoked-recent', new Date(NOW.getTime() + 10 * day), new Date(NOW.getTime() - 3_600_000));
    await mk('live', new Date(NOW.getTime() + 10 * day));
    const before = await prisma.refreshToken.count();
    const r = await cleanupOldData(395, NOW);
    expect(r.refreshTokens).toBe(2);
    expect(await prisma.refreshToken.count()).toBe(before - 2);
    const left = (await prisma.refreshToken.findMany({ where: { userId: u.id } })).map((t) => t.tokenHash).sort();
    expect(left).toEqual(['expired-recent', 'live', 'revoked-recent']);
  });
  it('session is kept when lastActivityAt is within retention even if it started earlier', async () => {
    const s = await prisma.session.findFirstOrThrow({ where: { entryPage: '/blog' } });
    await prisma.session.update({ where: { id: s.id }, data: { startedAt: new Date('2026-01-01T00:00:00Z') } });
    await cleanupOldData(5, NOW);
    expect(await prisma.session.count({ where: { id: s.id } })).toBe(1);
  });
});

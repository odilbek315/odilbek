import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/lib/logger';
import { prisma } from '../src/lib/prisma';
import { ingestEvent } from '../src/modules/tracking/tracking.service';
import { resetDb } from './helpers/db';

const app = createApp({ authRateLimitMax: 1000, trackRateLimitMax: 1000 });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const TID = 'pa_TESTTESTTESTTEST';
let websiteId: string;

beforeEach(async () => {
  await resetDb();
  websiteId = (
    await prisma.website.create({ data: { name: 'W', domain: 'example.com', allowedDomains: ['other.org'], trackingId: TID } })
  ).id;
});
afterAll(() => prisma.$disconnect());

const payload = (over: Record<string, unknown> = {}) => ({
  s: TID, n: 'pageview', u: 'https://example.com/pricing/?utm_source=nl&utm_medium=email', r: 'https://www.google.com/', w: 1440, ...over,
});
const post = (a: typeof app, body: unknown, headers: Record<string, string> = {}) =>
  request(a)
    .post('/api/track')
    .set('Content-Type', 'text/plain;charset=UTF-8')
    .set('User-Agent', UA)
    .set('Origin', 'https://example.com')
    .set(headers)
    .send(typeof body === 'string' ? body : JSON.stringify(body));

describe('POST /api/track', () => {
  it('accepts a pageview and stores session, event and daily stats without raw IP/UA', async () => {
    const res = await post(app, payload());
    expect(res.status).toBe(202);
    expect(res.text).toBe('');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['set-cookie']).toBeUndefined();

    const sessions = await prisma.session.findMany();
    expect(sessions).toHaveLength(1);
    const s = sessions[0]!;
    expect(s).toMatchObject({
      websiteId, entryPage: '/pricing', exitPage: '/pricing', pageviewCount: 1, eventCount: 0,
      sourceType: 'CAMPAIGN', sourceName: 'nl', utmSource: 'nl', utmMedium: 'email', referrerHost: 'google.com',
      browser: 'Chrome', os: 'Windows', device: 'desktop', country: null,
    });
    const events = await prisma.trackingEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ name: 'pageview', path: '/pricing', sessionId: s.id });
    const daily = await prisma.dailyStats.findMany();
    expect(daily).toHaveLength(1);
    expect(daily[0]).toMatchObject({ pageviews: 1, visits: 1, events: 0 });

    const dump = JSON.stringify({ sessions, events, daily });
    expect(dump).not.toContain('127.0.0.1');
    expect(dump).not.toContain('::1');
    expect(dump).not.toContain('Mozilla');
  });

  it('second pageview (after dedupe window) joins the session and updates exitPage', async () => {
    await post(app, payload());
    await prisma.trackingEvent.updateMany({ data: { createdAt: new Date(Date.now() - 10_000) } });
    const res = await post(app, payload({ u: 'https://example.com/about' }));
    expect(res.status).toBe(202);
    const sessions = await prisma.session.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ pageviewCount: 2, exitPage: '/about', entryPage: '/pricing' });
    expect(await prisma.dailyStats.findFirst()).toMatchObject({ pageviews: 2, visits: 1 });
  });

  it('drops an identical event within 2 s', async () => {
    await post(app, payload());
    await post(app, payload());
    expect(await prisma.trackingEvent.count()).toBe(1);
    expect((await prisma.session.findFirst())?.pageviewCount).toBe(1);
  });

  it('custom event increments eventCount, not pageviewCount, and stores props', async () => {
    await post(app, payload());
    const res = await post(app, payload({ n: 'signup', p: { plan: 'pro', seats: 3, trial: true } }));
    expect(res.status).toBe(202);
    const s = await prisma.session.findFirstOrThrow();
    expect(s).toMatchObject({ pageviewCount: 1, eventCount: 1 });
    const ev = await prisma.trackingEvent.findFirstOrThrow({ where: { name: 'signup' } });
    expect(ev.props).toEqual({ plan: 'pro', seats: 3, trial: true });
    expect(await prisma.dailyStats.findFirst()).toMatchObject({ pageviews: 1, events: 1, visits: 1 });
  });

  it('accepts application/json content type too and OPTIONS preflight', async () => {
    const res = await request(app).post('/api/track').set('Content-Type', 'application/json').set('User-Agent', UA).send(payload());
    expect(res.status).toBe(202);
    const pre = await request(app).options('/api/track').set('Origin', 'https://x.com');
    expect(pre.status).toBe(204);
    expect(pre.headers['access-control-allow-origin']).toBe('*');
    expect(pre.headers['access-control-allow-methods']).toContain('POST');
  });

  describe('malformed / abusive input', () => {
    it('non-JSON body -> 400', async () => {
      const res = await post(app, 'not json at all');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.headers['access-control-allow-origin']).toBe('*');
    });
    it('empty body -> 400', async () => {
      expect((await post(app, '')).status).toBe(400);
    });
    it('3 KB body -> 413 with standard error shape', async () => {
      const res = await post(app, payload({ p: { a: 'x'.repeat(100) }, pad: 'y'.repeat(3000) }));
      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });
    it('schema violations -> 400', async () => {
      for (const bad of [
        payload({ s: undefined }), payload({ n: '' }), payload({ n: 'x'.repeat(65) }), payload({ w: -1 }), payload({ w: 1.5 }),
        payload({ p: { a: { nested: 1 } } }), payload({ p: { a: 'x'.repeat(101) } }),
        payload({ p: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, 1])) }), [], 'null',
      ]) {
        expect((await post(app, bad as never)).status, JSON.stringify(bad)).toBe(400);
      }
    });
    it.each(['javascript:alert(1)', 'data:text/html,hi', '/relative/path', 'ftp://example.com/x', 'example.com/x'])('bad url %s -> 400', async (u) => {
      expect((await post(app, payload({ u }))).status).toBe(400);
    });
    it('unknown trackingId -> 404', async () => {
      expect((await post(app, payload({ s: 'pa_nope' }))).status).toBe(404);
    });
    it('URL on a non-allowed domain -> 403; Origin mismatch -> 403', async () => {
      expect((await post(app, payload({ u: 'https://evil.com/' }))).status).toBe(403);
      expect((await post(app, payload(), { Origin: 'https://evil.com' })).status).toBe(403);
      expect((await post(app, payload({ u: 'https://notexample.com/' }))).status).toBe(403);
      expect(await prisma.trackingEvent.count()).toBe(0);
    });
    it('subdomain and allowed domain are accepted', async () => {
      expect((await post(app, payload({ u: 'https://blog.example.com/x' }), { Origin: 'https://blog.example.com' })).status).toBe(202);
      expect((await post(app, payload({ u: 'https://other.org/x' }), { Origin: 'https://other.org' })).status).toBe(202);
    });
    it('localhost is rejected unless explicitly listed', async () => {
      expect((await post(app, payload({ u: 'http://localhost:3000/' }), { Origin: 'http://localhost:3000' })).status).toBe(403);
    });
    it('bot UA -> 202 and nothing stored', async () => {
      const res = await post(app, payload(), { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' });
      expect(res.status).toBe(202);
      expect(await prisma.trackingEvent.count()).toBe(0);
      expect(await prisma.session.count()).toBe(0);
    });
    it('61st request in a minute -> 429 (fresh app instance)', async () => {
      const fresh = createApp({ trackRateLimitMax: 60 });
      for (let i = 0; i < 60; i++) {
        const r = await post(fresh, payload({ s: 'pa_nope' }));
        expect(r.status).toBe(404);
      }
      const res = await post(fresh, payload({ s: 'pa_nope' }));
      expect(res.status).toBe(429);
      expect(res.body.error.code).toBe('RATE_LIMITED');
      expect(res.headers['access-control-allow-origin']).toBe('*');
    });
  });
});

describe('ingestEvent (direct)', () => {
  const site = () => ({ id: websiteId, domain: 'example.com', allowedDomains: [] as string[] });
  const base = { referrer: null, screenWidth: 800, ip: '203.0.113.9', userAgent: UA };

  it('returns stored / duplicate and uses injected time', async () => {
    const t = new Date('2026-03-01T10:00:00Z');
    const a = await ingestEvent({ ...base, website: site(), name: 'pageview', url: 'https://example.com/' }, t);
    const b = await ingestEvent({ ...base, website: site(), name: 'pageview', url: 'https://example.com/' }, new Date(t.getTime() + 1500));
    const c = await ingestEvent({ ...base, website: site(), name: 'pageview', url: 'https://example.com/' }, new Date(t.getTime() + 2500));
    expect([a.status, b.status, c.status]).toEqual(['stored', 'duplicate', 'stored']);
    expect((await prisma.session.findFirstOrThrow()).device).toBe('tablet');
    expect((await prisma.dailyStats.findFirstOrThrow()).date.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });

  it('new session after 30 minutes of inactivity', async () => {
    const t = new Date('2026-03-01T10:00:00Z');
    const mk = (d: Date, url: string) => ingestEvent({ ...base, website: site(), name: 'pageview', url }, d);
    await mk(t, 'https://example.com/a');
    await mk(new Date(t.getTime() + 29 * 60_000 + 59_000), 'https://example.com/b');
    expect(await prisma.session.count()).toBe(1);
    // activity at +29:59 moved lastActivityAt, so +30:01 from t is still inside; go 30:01 after the last event
    await mk(new Date(t.getTime() + 29 * 60_000 + 59_000 + 30 * 60_000 + 1000), 'https://example.com/c');
    expect(await prisma.session.count()).toBe(2);
    expect(await prisma.dailyStats.findFirstOrThrow()).toMatchObject({ visits: 2, pageviews: 3 });
  });

  it('single-page session has pageviewCount 1', async () => {
    await ingestEvent({ ...base, website: site(), name: 'pageview', url: 'https://example.com/' });
    const s = await prisma.session.findFirstOrThrow();
    expect(s.pageviewCount).toBe(1);
    expect(s.lastActivityAt).toEqual(s.startedAt);
  });
});

describe('GET /tracker.js', () => {
  it('serves the built tracker as JavaScript', async () => {
    const res = await request(app).get('/tracker.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/javascript/);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.text.length).toBeGreaterThan(100);
  });
});

describe('concurrency', () => {
  const site = () => ({ id: websiteId, domain: 'example.com', allowedDomains: [] as string[] });
  const base = { referrer: null, screenWidth: 1400, userAgent: UA };

  it('two concurrent different events from the same new visitor create exactly one session', async () => {
    const t = new Date();
    const ip = '203.0.113.50';
    const names = ['pageview', 'signup', 'a', 'b', 'c', 'd'];
    const rs = await Promise.all(
      names.map((name) => ingestEvent({ ...base, ip, website: site(), name, url: 'https://example.com/' }, t)),
    );
    expect(rs.every((r) => r.status === 'stored')).toBe(true);
    expect(await prisma.session.count()).toBe(1);
    expect(await prisma.trackingEvent.count()).toBe(6);
    expect(await prisma.dailyStats.findFirstOrThrow()).toMatchObject({ visits: 1, pageviews: 1, events: 5 });
  });

  it('concurrent first events of the day from different visitors all land in one DailyStats row', async () => {
    const t = new Date();
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) =>
        ingestEvent({ ...base, ip: `198.51.100.${i + 1}`, website: site(), name: 'pageview', url: 'https://example.com/' }, t),
      ),
    );
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(await prisma.dailyStats.count()).toBe(1);
    expect(await prisma.dailyStats.findFirstOrThrow()).toMatchObject({ visits: 8, pageviews: 8 });
  });
});

describe('logging', () => {
  async function capture(level: string): Promise<string[]> {
    const lines: string[] = [];
    const stream = { write: (s: string) => void lines.push(s) };
    const logged = createApp({ trackRateLimitMax: 1000, logger: createLogger(level, stream) });
    await post(logged, payload(), { 'X-Real-IP': '203.0.113.77', 'CF-Connecting-IP': '203.0.113.80' });
    await request(logged).get('/tracker.js').set('User-Agent', UA).set('X-Real-IP', '203.0.113.77');
    return lines;
  }

  it('never writes IP or UA to logs, even at debug', async () => {
    const out = (await capture('debug')).join('');
    expect(out.length).toBeGreaterThan(0);
    for (const secret of ['::ffff:127.0.0.1', '"::1"', 'remoteAddress":"1', '203.0.113.', 'Mozilla', 'Chrome/120']) expect(out).not.toContain(secret);
  });

  it('track and tracker.js requests are logged at debug only', async () => {
    expect(await capture('info')).toEqual([]);
    const lines = (await capture('debug')).map((l) => JSON.parse(l) as { level: number; req?: { url: string } });
    const reqLines = lines.filter((l) => l.req);
    expect(reqLines.length).toBeGreaterThanOrEqual(2);
    expect(reqLines.every((l) => l.level === 20)).toBe(true);
  });
});

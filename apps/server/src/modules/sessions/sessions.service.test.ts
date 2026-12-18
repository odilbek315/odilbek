import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma';
import { resetDb } from '../../../tests/helpers/db';
import { resolveSession, SESSION_TIMEOUT_MS, type SessionLanding } from './sessions.service';

const landing: SessionLanding = {
  entryPage: '/',
  referrerHost: null,
  sourceType: 'DIRECT',
  sourceName: null,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmTerm: null,
  utmContent: null,
  browser: 'Chrome',
  os: 'Linux',
  device: 'desktop',
};
const t0 = new Date('2026-01-01T12:00:00Z');
let websiteId: string;

beforeEach(async () => {
  await resetDb();
  websiteId = (await prisma.website.create({ data: { name: 'W', domain: 'a.com', trackingId: 'pa_test' } })).id;
});
afterAll(() => prisma.$disconnect());

const resolve = (visitorId: string, now: Date, getCountry?: () => Promise<string | null>) =>
  prisma.$transaction((tx) => resolveSession(tx, { websiteId, visitorId, now, landing: { ...landing, getCountry } }));

describe('resolveSession', () => {
  it('timeout is 30 minutes', () => expect(SESSION_TIMEOUT_MS).toBe(30 * 60 * 1000));

  it('creates a session when none exists, with country', async () => {
    const r = await resolve('v1', t0, async () => 'UZ');
    expect(r.isNew).toBe(true);
    expect(r.session.country).toBe('UZ');
    expect(r.session.pageviewCount).toBe(0);
    expect(r.session.startedAt).toEqual(t0);
  });

  it('does not resolve country when reusing a session', async () => {
    const a = await resolve('v1', t0);
    await prisma.session.update({ where: { id: a.session.id }, data: { lastActivityAt: t0 } });
    let called = false;
    const b = await resolve('v1', new Date(t0.getTime() + 60_000), async () => ((called = true), 'XX'));
    expect(b.isNew).toBe(false);
    expect(called).toBe(false);
  });

  it('reuses at +29:59, creates new at +30:01', async () => {
    const a = await resolve('v1', t0);
    const b = await resolve('v1', new Date(t0.getTime() + 29 * 60_000 + 59_000));
    expect(b.isNew).toBe(false);
    expect(b.session.id).toBe(a.session.id);
    const c = await resolve('v1', new Date(t0.getTime() + 30 * 60_000 + 1_000));
    expect(c.isNew).toBe(true);
    expect(c.session.id).not.toBe(a.session.id);
  });

  it('different visitors get different sessions', async () => {
    const a = await resolve('v1', t0);
    const b = await resolve('v2', t0);
    expect(a.session.id).not.toBe(b.session.id);
  });
});

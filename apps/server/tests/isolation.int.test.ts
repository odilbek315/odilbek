import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { clock, seedAnalytics } from './helpers/analyticsSeed';
import { resetDb } from './helpers/db';
import { auth, signup } from './helpers/users';

const app = createApp({ authRateLimitMax: 1000, clock });

afterAll(async () => {
  await prisma.$disconnect();
});

const analytics = [
  'overview', 'timeseries', 'pages', 'entry-pages', 'exit-pages', 'sources', 'campaigns',
  'browsers', 'os', 'devices', 'countries', 'goals', 'realtime',
];

describe('cross-tenant isolation', () => {
  let siteId: string;
  let owner: { token: string };
  let stranger: { token: string };

  beforeEach(async () => {
    await resetDb();
    owner = await signup(app, 'a@example.com');
    stranger = await signup(app, 'b@example.com');
    const res = await request(app).post('/api/websites').set(auth(owner.token)).send({ name: 'A', domain: 'a.com' });
    siteId = res.body.data.id;
    await seedAnalytics({ id: siteId, domain: 'a.com' });
  });

  it('owner can read every analytics endpoint (control)', async () => {
    for (const name of analytics) {
      const res = await request(app).get(`/api/websites/${siteId}/analytics/${name}?period=7d`).set(auth(owner.token));
      expect(res.status, name).toBe(200);
    }
  });

  it('user B gets the same 404 for every analytics and report endpoint of A', async () => {
    const unknown = await request(app).get('/api/websites/doesnotexist/analytics/overview?period=7d').set(auth(stranger.token));
    for (const name of analytics) {
      const res = await request(app).get(`/api/websites/${siteId}/analytics/${name}?period=7d`).set(auth(stranger.token));
      expect(res.status, name).toBe(404);
      expect(res.body).toEqual(unknown.body);
    }
    const csv = await request(app).get(`/api/websites/${siteId}/reports/export?period=7d`).set(auth(stranger.token));
    expect(csv.status).toBe(404);
  });

  it('404 takes precedence over query validation for non-members', async () => {
    const res = await request(app).get(`/api/websites/${siteId}/analytics/overview?period=bogus`).set(auth(stranger.token));
    expect(res.status).toBe(404);
  });

  it('unauthenticated requests get 401', async () => {
    for (const name of analytics) {
      expect((await request(app).get(`/api/websites/${siteId}/analytics/${name}`)).status, name).toBe(401);
    }
    expect((await request(app).get(`/api/websites/${siteId}/reports/export`)).status).toBe(401);
  });

  it('a VIEWER member can read analytics and export', async () => {
    await request(app).post(`/api/websites/${siteId}/members`).set(auth(owner.token)).send({ email: 'b@example.com' });
    expect((await request(app).get(`/api/websites/${siteId}/analytics/overview`).set(auth(stranger.token))).status).toBe(200);
    expect((await request(app).get(`/api/websites/${siteId}/reports/export`).set(auth(stranger.token))).status).toBe(200);
  });

  it('dashboard of B does not include A sites', async () => {
    const res = await request(app).get('/api/dashboard').set(auth(stranger.token));
    expect(res.body.data).toEqual([]);
  });
});

import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDb } from './helpers/db';
import { auth, signup } from './helpers/users';

const app = createApp({ authRateLimitMax: 1000 });

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

async function setup() {
  const owner = await signup(app, 'owner@example.com');
  const viewer = await signup(app, 'viewer@example.com');
  const stranger = await signup(app, 'stranger@example.com');
  const created = await request(app)
    .post('/api/websites')
    .set(auth(owner.token))
    .send({ name: 'My Site', domain: 'https://www.Example.com/' });
  const site = created.body.data as { id: string; trackingId: string };
  await request(app).post(`/api/websites/${site.id}/members`).set(auth(owner.token)).send({ email: viewer.email });
  return { owner, viewer, stranger, site };
}

describe('websites CRUD', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/websites')).status).toBe(401);
    expect((await request(app).post('/api/websites').send({})).status).toBe(401);
  });

  it('creates a website, creator becomes OWNER, trackingId has the right format', async () => {
    const o = await signup(app, 'o@example.com');
    const res = await request(app)
      .post('/api/websites')
      .set(auth(o.token))
      .send({ name: 'Site', domain: 'HTTPS://www.Example.com/path', allowedDomains: ['Shop.Example.org', 'example.com', 'shop.example.org'] });
    expect(res.status).toBe(201);
    expect(res.body.data.trackingId).toMatch(/^pa_[A-Za-z0-9]{16}$/);
    expect(res.body.data.domain).toBe('example.com');
    expect(res.body.data.allowedDomains).toEqual(['shop.example.org']);
    expect(res.body.data.role).toBe('OWNER');
    const m = await prisma.websiteMember.findFirst({ where: { websiteId: res.body.data.id } });
    expect(m).toMatchObject({ userId: o.id, role: 'OWNER' });
  });

  it('allows the same domain for different users', async () => {
    const a = await signup(app, 'a@example.com');
    const b = await signup(app, 'b@example.com');
    const body = { name: 'S', domain: 'example.com' };
    expect((await request(app).post('/api/websites').set(auth(a.token)).send(body)).status).toBe(201);
    expect((await request(app).post('/api/websites').set(auth(b.token)).send(body)).status).toBe(201);
  });

  it('rejects invalid input with 400', async () => {
    const o = await signup(app, 'o@example.com');
    for (const body of [
      { name: '', domain: 'example.com' },
      { name: 'x', domain: '127.0.0.1' },
      { name: 'x', domain: 'nodots' },
      { name: 'x', domain: 'example.com', allowedDomains: ['bad domain'] },
      { name: 'x' },
    ]) {
      const res = await request(app).post('/api/websites').set(auth(o.token)).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('list returns only member sites with the caller role', async () => {
    const { owner, viewer, stranger, site } = await setup();
    const other = await request(app).post('/api/websites').set(auth(stranger.token)).send({ name: 'Other', domain: 'other.com' });
    const o = await request(app).get('/api/websites').set(auth(owner.token));
    expect(o.body.data).toHaveLength(1);
    expect(o.body.data[0]).toMatchObject({ id: site.id, role: 'OWNER' });
    const v = await request(app).get('/api/websites').set(auth(viewer.token));
    expect(v.body.data.map((w: { id: string; role: string }) => [w.id, w.role])).toEqual([[site.id, 'VIEWER']]);
    const s = await request(app).get('/api/websites').set(auth(stranger.token));
    expect(s.body.data.map((w: { id: string }) => w.id)).toEqual([other.body.data.id]);
  });

  it('GET one: owner and viewer ok, stranger 404', async () => {
    const { owner, viewer, stranger, site } = await setup();
    expect((await request(app).get(`/api/websites/${site.id}`).set(auth(owner.token))).status).toBe(200);
    const v = await request(app).get(`/api/websites/${site.id}`).set(auth(viewer.token));
    expect(v.status).toBe(200);
    expect(v.body.data.role).toBe('VIEWER');
    const s = await request(app).get(`/api/websites/${site.id}`).set(auth(stranger.token));
    expect(s.status).toBe(404);
    expect(s.body.error.code).toBe('NOT_FOUND');
    // same response as a truly nonexistent site
    const none = await request(app).get('/api/websites/doesnotexist').set(auth(stranger.token));
    expect(none.status).toBe(404);
    expect(none.body).toEqual(s.body);
  });

  it('PATCH: owner ok (normalizes), viewer 403, stranger 404; trackingId is not changeable', async () => {
    const { owner, viewer, stranger, site } = await setup();
    const ok = await request(app)
      .patch(`/api/websites/${site.id}`)
      .set(auth(owner.token))
      .send({ name: 'Renamed', domain: 'New.com', allowedDomains: ['a.org', 'new.com'] });
    expect(ok.status).toBe(200);
    // unknown fields (e.g. trackingId) are rejected by the strict schema
    const hacked = await request(app).patch(`/api/websites/${site.id}`).set(auth(owner.token)).send({ name: 'x', trackingId: 'pa_hacked' });
    expect(hacked.status).toBe(400);
    expect(ok.body.data).toMatchObject({ name: 'Renamed', domain: 'new.com', allowedDomains: ['a.org'], trackingId: site.trackingId });
    expect((await request(app).patch(`/api/websites/${site.id}`).set(auth(viewer.token)).send({ name: 'x' })).status).toBe(403);
    expect((await request(app).patch(`/api/websites/${site.id}`).set(auth(stranger.token)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).patch(`/api/websites/${site.id}`).set(auth(owner.token)).send({})).status).toBe(400);
  });

  it('DELETE: viewer 403, stranger 404, owner 204 and cascades', async () => {
    const { owner, viewer, stranger, site } = await setup();
    await prisma.goal.create({ data: { websiteId: site.id, name: 'g', type: 'EVENT', eventName: 'x' } });
    expect((await request(app).delete(`/api/websites/${site.id}`).set(auth(viewer.token))).status).toBe(403);
    expect((await request(app).delete(`/api/websites/${site.id}`).set(auth(stranger.token))).status).toBe(404);
    expect(await prisma.website.count()).toBe(1);
    expect((await request(app).delete(`/api/websites/${site.id}`).set(auth(owner.token))).status).toBe(204);
    expect(await prisma.website.count()).toBe(0);
    expect(await prisma.websiteMember.count()).toBe(0);
    expect(await prisma.goal.count()).toBe(0);
  });
});

describe('snippet', () => {
  it('returns trackingId and snippet for members, 404 for strangers', async () => {
    const { viewer, stranger, site } = await setup();
    const res = await request(app).get(`/api/websites/${site.id}/snippet`).set(auth(viewer.token));
    expect(res.status).toBe(200);
    expect(res.body.data.trackingId).toBe(site.trackingId);
    expect(res.body.data.snippet).toBe(
      `<script defer data-site-id="${site.trackingId}" data-api="http://localhost:4100/api/track" src="http://localhost:4100/tracker.js"></script>`,
    );
    expect((await request(app).get(`/api/websites/${site.id}/snippet`).set(auth(stranger.token))).status).toBe(404);
  });
});

describe('members', () => {
  it('lists members (any member), 404 for strangers', async () => {
    const { owner, viewer, stranger, site } = await setup();
    const res = await request(app).get(`/api/websites/${site.id}/members`).set(auth(viewer.token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((m: { email: string; role: string }) => [m.email, m.role]).sort()).toEqual([
      ['owner@example.com', 'OWNER'],
      ['viewer@example.com', 'VIEWER'],
    ]);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect((await request(app).get(`/api/websites/${site.id}/members`).set(auth(stranger.token))).status).toBe(404);
    expect((await request(app).get(`/api/websites/${site.id}/members`).set(auth(owner.token))).status).toBe(200);
  });

  it('adds by email as VIEWER; unknown 404, self 409, duplicate 409, OWNER role 400', async () => {
    const { owner, stranger, site } = await setup();
    const add = (body: object, token = owner.token) =>
      request(app).post(`/api/websites/${site.id}/members`).set(auth(token)).send(body);
    const ok = await add({ email: 'STRANGER@example.com' });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ userId: stranger.id, role: 'VIEWER' });
    expect((await add({ email: 'nobody@example.com' })).status).toBe(404);
    expect((await add({ email: 'owner@example.com' })).status).toBe(409);
    expect((await add({ email: 'stranger@example.com' })).status).toBe(409);
    const other = await signup(app, 'x@example.com');
    expect((await add({ email: other.email, role: 'OWNER' })).status).toBe(400);
    expect((await add({ email: 'not-an-email' })).status).toBe(400);
  });

  it('viewer cannot add (403); stranger gets 404', async () => {
    const { viewer, stranger, site } = await setup();
    const body = { email: 'stranger@example.com' };
    expect((await request(app).post(`/api/websites/${site.id}/members`).set(auth(viewer.token)).send(body)).status).toBe(403);
    expect((await request(app).post(`/api/websites/${site.id}/members`).set(auth(stranger.token)).send(body)).status).toBe(404);
  });

  it('owner removes a member; removed user loses access', async () => {
    const { owner, viewer, site } = await setup();
    expect((await request(app).delete(`/api/websites/${site.id}/members/${viewer.id}`).set(auth(owner.token))).status).toBe(204);
    expect((await request(app).get(`/api/websites/${site.id}`).set(auth(viewer.token))).status).toBe(404);
    expect((await request(app).delete(`/api/websites/${site.id}/members/${viewer.id}`).set(auth(owner.token))).status).toBe(404);
  });

  it('cannot remove the last owner (409)', async () => {
    const { owner, site } = await setup();
    const res = await request(app).delete(`/api/websites/${site.id}/members/${owner.id}`).set(auth(owner.token));
    expect(res.status).toBe(409);
    expect(await prisma.websiteMember.count({ where: { websiteId: site.id, role: 'OWNER' } })).toBe(1);
  });

  it('viewer may leave but cannot remove others', async () => {
    const { owner, viewer, site } = await setup();
    expect((await request(app).delete(`/api/websites/${site.id}/members/${owner.id}`).set(auth(viewer.token))).status).toBe(403);
    expect((await request(app).delete(`/api/websites/${site.id}/members/${viewer.id}`).set(auth(viewer.token))).status).toBe(204);
    expect((await request(app).get(`/api/websites/${site.id}`).set(auth(viewer.token))).status).toBe(404);
  });

  it('stranger cannot remove members (404)', async () => {
    const { stranger, viewer, site } = await setup();
    expect((await request(app).delete(`/api/websites/${site.id}/members/${viewer.id}`).set(auth(stranger.token))).status).toBe(404);
  });
});

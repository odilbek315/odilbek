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
  const mk = async (token: string, domain: string) =>
    (await request(app).post('/api/websites').set(auth(token)).send({ name: 'S', domain })).body.data.id as string;
  const siteId = await mk(owner.token, 'example.com');
  const otherSiteId = await mk(stranger.token, 'other.com');
  await request(app).post(`/api/websites/${siteId}/members`).set(auth(owner.token)).send({ email: viewer.email });
  return { owner, viewer, stranger, siteId, otherSiteId };
}

const pv = { name: 'Pricing', type: 'PAGEVIEW', pathPattern: '/pricing' };
const ev = { name: 'Signup', type: 'EVENT', eventName: 'signup' };

describe('goals', () => {
  it('owner creates PAGEVIEW and EVENT goals; members list them', async () => {
    const { owner, viewer, siteId } = await setup();
    const a = await request(app).post(`/api/websites/${siteId}/goals`).set(auth(owner.token)).send(pv);
    expect(a.status).toBe(201);
    expect(a.body.data).toMatchObject({ name: 'Pricing', type: 'PAGEVIEW', pathPattern: '/pricing', eventName: null, websiteId: siteId });
    const b = await request(app).post(`/api/websites/${siteId}/goals`).set(auth(owner.token)).send(ev);
    expect(b.status).toBe(201);
    expect(b.body.data).toMatchObject({ type: 'EVENT', eventName: 'signup', pathPattern: null });
    const list = await request(app).get(`/api/websites/${siteId}/goals`).set(auth(viewer.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);
  });

  it('validates by type', async () => {
    const { owner, siteId } = await setup();
    const post = (body: object) => request(app).post(`/api/websites/${siteId}/goals`).set(auth(owner.token)).send(body);
    const bad: object[] = [
      { name: 'a', type: 'PAGEVIEW' },
      { name: 'a', type: 'PAGEVIEW', pathPattern: 'pricing' },
      { name: 'a', type: 'PAGEVIEW', pathPattern: '/a*/b' },
      { name: 'a', type: 'PAGEVIEW', pathPattern: '/a', eventName: 'x' },
      { name: 'a', type: 'PAGEVIEW', pathPattern: '/' + 'a'.repeat(512) },
      { name: 'a', type: 'EVENT' },
      { name: 'a', type: 'EVENT', eventName: '' },
      { name: 'a', type: 'EVENT', eventName: 'x', pathPattern: '/a' },
      { name: 'a', type: 'EVENT', eventName: 'x'.repeat(65) },
      { name: '', type: 'EVENT', eventName: 'x' },
      { name: 'n'.repeat(65), type: 'EVENT', eventName: 'x' },
      { name: 'a', type: 'OTHER', eventName: 'x' },
    ];
    for (const body of bad) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await post({ name: 'w', type: 'PAGEVIEW', pathPattern: '/blog/*' })).status).toBe(201);
    expect((await post({ name: 'root', type: 'PAGEVIEW', pathPattern: '/' })).status).toBe(201);
  });

  it('normalises trailing slashes in path patterns like stored paths (root and wildcard preserved)', async () => {
    const { owner, siteId } = await setup();
    const base = `/api/websites/${siteId}/goals`;
    const mk = async (name: string, pathPattern: string) =>
      (await request(app).post(base).set(auth(owner.token)).send({ name, type: 'PAGEVIEW', pathPattern })).body.data;
    expect((await mk('a', '/pricing/')).pathPattern).toBe('/pricing');
    expect((await mk('b', '/docs//')).pathPattern).toBe('/docs');
    expect((await mk('c', '//')).pathPattern).toBe('/');
    expect((await mk('d', '/blog/*')).pathPattern).toBe('/blog/*');
    const g = (await mk('e', '/x')).id;
    const upd = await request(app).patch(`${base}/${g}`).set(auth(owner.token)).send({ pathPattern: '/plans/' });
    expect(upd.body.data.pathPattern).toBe('/plans');
  });

  it('duplicate name per website is 409, same name on another site is fine', async () => {
    const { owner, stranger, siteId, otherSiteId } = await setup();
    expect((await request(app).post(`/api/websites/${siteId}/goals`).set(auth(owner.token)).send(pv)).status).toBe(201);
    expect((await request(app).post(`/api/websites/${siteId}/goals`).set(auth(owner.token)).send(pv)).status).toBe(409);
    expect((await request(app).post(`/api/websites/${otherSiteId}/goals`).set(auth(stranger.token)).send(pv)).status).toBe(201);
  });

  it('viewer mutations are 403; stranger gets 404 for everything', async () => {
    const { owner, viewer, stranger, siteId } = await setup();
    const g = (await request(app).post(`/api/websites/${siteId}/goals`).set(auth(owner.token)).send(pv)).body.data.id;
    const base = `/api/websites/${siteId}/goals`;
    expect((await request(app).post(base).set(auth(viewer.token)).send(ev)).status).toBe(403);
    expect((await request(app).patch(`${base}/${g}`).set(auth(viewer.token)).send({ name: 'x' })).status).toBe(403);
    expect((await request(app).delete(`${base}/${g}`).set(auth(viewer.token))).status).toBe(403);
    expect((await request(app).get(base).set(auth(stranger.token))).status).toBe(404);
    expect((await request(app).post(base).set(auth(stranger.token)).send(ev)).status).toBe(404);
    expect((await request(app).patch(`${base}/${g}`).set(auth(stranger.token)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete(`${base}/${g}`).set(auth(stranger.token))).status).toBe(404);
    expect(await prisma.goal.count()).toBe(1);
  });

  it('PATCH updates fields and re-validates the combination', async () => {
    const { owner, siteId } = await setup();
    const base = `/api/websites/${siteId}/goals`;
    const g = (await request(app).post(base).set(auth(owner.token)).send(pv)).body.data.id;
    const e = (await request(app).post(base).set(auth(owner.token)).send(ev)).body.data.id;
    const ok = await request(app).patch(`${base}/${g}`).set(auth(owner.token)).send({ name: 'Pricing page', pathPattern: '/plans/*' });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ name: 'Pricing page', pathPattern: '/plans/*', type: 'PAGEVIEW' });
    expect((await request(app).patch(`${base}/${g}`).set(auth(owner.token)).send({ eventName: 'x' })).status).toBe(400);
    expect((await request(app).patch(`${base}/${g}`).set(auth(owner.token)).send({ pathPattern: 'nope' })).status).toBe(400);
    expect((await request(app).patch(`${base}/${e}`).set(auth(owner.token)).send({ pathPattern: '/x' })).status).toBe(400);
    expect((await request(app).patch(`${base}/${e}`).set(auth(owner.token)).send({ eventName: 'renamed' })).body.data.eventName).toBe('renamed');
    expect((await request(app).patch(`${base}/${e}`).set(auth(owner.token)).send({ name: 'Pricing page' })).status).toBe(409);
    expect((await request(app).patch(`${base}/${g}`).set(auth(owner.token)).send({})).status).toBe(400);
  });

  it('deletes a goal; unknown goal is 404', async () => {
    const { owner, siteId } = await setup();
    const base = `/api/websites/${siteId}/goals`;
    const g = (await request(app).post(base).set(auth(owner.token)).send(pv)).body.data.id;
    expect((await request(app).delete(`${base}/${g}`).set(auth(owner.token))).status).toBe(204);
    expect((await request(app).delete(`${base}/${g}`).set(auth(owner.token))).status).toBe(404);
  });

  it("a goalId of another website is 404 (no cross-site access)", async () => {
    const { owner, stranger, siteId, otherSiteId } = await setup();
    const foreign = (await request(app).post(`/api/websites/${otherSiteId}/goals`).set(auth(stranger.token)).send(pv)).body.data.id;
    const base = `/api/websites/${siteId}/goals/${foreign}`;
    expect((await request(app).patch(base).set(auth(owner.token)).send({ name: 'hijack' })).status).toBe(404);
    expect((await request(app).delete(base).set(auth(owner.token))).status).toBe(404);
    expect(await prisma.goal.findUnique({ where: { id: foreign } })).toMatchObject({ name: 'Pricing' });
  });
});

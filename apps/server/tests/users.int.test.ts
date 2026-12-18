import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDb } from './helpers/db';

const app = createApp({ authRateLimitMax: 1000 });

async function signup(email = 'alice@example.com', password = 'password123') {
  const res = await request(app).post('/api/auth/register').send({ email, password, name: 'Alice' });
  const cookie = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  return { token: res.body.data.accessToken as string, id: res.body.data.user.id as string, cookie };
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('users/me', () => {
  it('GET returns the profile without the hash', async () => {
    const u = await signup();
    const res = await request(app).get('/api/users/me').set(auth(u.token));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(['createdAt', 'email', 'id', 'name']);
  });

  it('PATCH updates name and email', async () => {
    const u = await signup();
    const res = await request(app).patch('/api/users/me').set(auth(u.token)).send({ name: 'Bob', email: 'Bob@Example.com' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Bob', email: 'bob@example.com' });
  });

  it('PATCH with an email used by another user is 409', async () => {
    await signup('other@example.com');
    const u = await signup();
    const res = await request(app).patch('/api/users/me').set(auth(u.token)).send({ email: 'other@example.com' });
    expect(res.status).toBe(409);
  });

  it('PATCH with an empty body is 400', async () => {
    const u = await signup();
    const res = await request(app).patch('/api/users/me').set(auth(u.token)).send({});
    expect(res.status).toBe(400);
  });
});

describe('password change', () => {
  it('requires the current password', async () => {
    const u = await signup();
    const res = await request(app)
      .post('/api/users/me/password')
      .set(auth(u.token))
      .send({ currentPassword: 'wrongwrong1', newPassword: 'newpassword1' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('changes the password and revokes all refresh tokens', async () => {
    const u = await signup();
    const res = await request(app)
      .post('/api/users/me/password')
      .set(auth(u.token))
      .send({ currentPassword: 'password123', newPassword: 'newpassword1' });
    expect(res.status).toBe(204);
    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', u.cookie);
    expect(refresh.status).toBe(401);
    const old = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'password123' });
    expect(old.status).toBe(401);
    const fresh = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'newpassword1' });
    expect(fresh.status).toBe(200);
  });

  it('rejects a weak new password', async () => {
    const u = await signup();
    const res = await request(app)
      .post('/api/users/me/password')
      .set(auth(u.token))
      .send({ currentPassword: 'password123', newPassword: 'short' });
    expect(res.status).toBe(400);
  });
});

describe('delete account', () => {
  it('requires the correct password', async () => {
    const u = await signup();
    const none = await request(app).delete('/api/users/me').set(auth(u.token)).send({});
    expect(none.status).toBe(400);
    const wrong = await request(app).delete('/api/users/me').set(auth(u.token)).send({ password: 'wrongwrong1' });
    expect(wrong.status).toBe(401);
    expect(await prisma.user.count()).toBe(1);
  });

  it('deletes the user and cascades tokens and memberships', async () => {
    const u = await signup();
    const site = await prisma.website.create({
      data: { name: 'S', domain: 's.test', trackingId: 'pa_testtesttest0001', members: { create: { userId: u.id, role: 'OWNER' } } },
    });
    const res = await request(app).delete('/api/users/me').set(auth(u.token)).send({ password: 'password123' });
    expect(res.status).toBe(204);
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.refreshToken.count()).toBe(0);
    expect(await prisma.websiteMember.count()).toBe(0);
    expect(site.id).toBeTruthy();
  });

  it('deletes sole-owned websites (with data), keeps viewer sites and co-owned sites', async () => {
    const u = await signup();
    const other = await signup('other@example.com');
    const mk = (domain: string, tid: string, members: { userId: string; role: 'OWNER' | 'VIEWER' }[]) =>
      prisma.website.create({ data: { name: domain, domain, trackingId: tid, members: { create: members } } });
    const sole = await mk('sole.test', 'pa_testtesttest0002', [{ userId: u.id, role: 'OWNER' }]);
    const soleWithViewer = await mk('solev.test', 'pa_testtesttest0003', [
      { userId: u.id, role: 'OWNER' },
      { userId: other.id, role: 'VIEWER' },
    ]);
    const shared = await mk('shared.test', 'pa_testtesttest0004', [
      { userId: u.id, role: 'OWNER' },
      { userId: other.id, role: 'OWNER' },
    ]);
    const viewed = await mk('viewed.test', 'pa_testtesttest0005', [
      { userId: other.id, role: 'OWNER' },
      { userId: u.id, role: 'VIEWER' },
    ]);
    await prisma.goal.create({ data: { websiteId: sole.id, name: 'g', type: 'EVENT', eventName: 'x' } });
    const res = await request(app).delete('/api/users/me').set(auth(u.token)).send({ password: 'password123' });
    expect(res.status).toBe(204);
    const ids = (await prisma.website.findMany({ select: { id: true } })).map((w) => w.id).sort();
    expect(ids).toEqual([shared.id, viewed.id].sort());
    expect(ids).not.toContain(sole.id);
    expect(ids).not.toContain(soleWithViewer.id);
    expect(await prisma.goal.count()).toBe(0);
    const members = await prisma.websiteMember.findMany({ where: { websiteId: { in: [shared.id, viewed.id] } } });
    expect(members.map((m) => `${m.websiteId}:${m.userId}:${m.role}`).sort()).toEqual(
      [`${shared.id}:${other.id}:OWNER`, `${viewed.id}:${other.id}:OWNER`].sort(),
    );
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
  });

  it('old access token no longer works after deletion', async () => {
    const u = await signup();
    await request(app).delete('/api/users/me').set(auth(u.token)).send({ password: 'password123' });
    const res = await request(app).get('/api/users/me').set(auth(u.token));
    expect(res.status).toBe(401);
  });
});

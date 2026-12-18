import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { resetDb } from './helpers/db';

// High limit so ordinary tests are never throttled; the 429 test uses the default app.
const app = createApp({ authRateLimitMax: 1000 });
const creds = { email: 'alice@example.com', password: 'password123', name: 'Alice' };

function cookieOf(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const c = raw?.find((x) => x.startsWith('pa_rt='));
  if (!c) throw new Error('no pa_rt cookie');
  return c;
}
const pair = (c: string) => c.split(';')[0];

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('register', () => {
  it('creates a user, returns token and httpOnly cookie, never the hash', async () => {
    const res = await request(app).post('/api/auth/register').send(creds);
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email: creds.email, name: 'Alice' });
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password123|scrypt/);
    const c = cookieOf(res);
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=Strict/i);
    expect(c).toMatch(/Path=\/api\/auth/);
    expect(c).not.toMatch(/Secure/i);
    expect(c).toMatch(/Max-Age=2592000/);
  });

  it('rejects duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(creds);
    const res = await request(app).post('/api/auth/register').send({ ...creds, email: 'ALICE@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('lowercases and trims email', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...creds, email: '  Alice@Example.COM ' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('alice@example.com');
  });

  it('rejects weak passwords with 400', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...creds, password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('login', () => {
  it('logs in with correct credentials', async () => {
    await request(app).post('/api/auth/register').send(creds);
    const res = await request(app).post('/api/auth/login').send({ email: 'ALICE@example.com', password: creds.password });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(creds.email);
    expect(cookieOf(res)).toMatch(/HttpOnly/i);
  });

  it('gives the same generic 401 for wrong password and unknown email', async () => {
    await request(app).post('/api/auth/register').send(creds);
    const wrong = await request(app).post('/api/auth/login').send({ email: creds.email, password: 'nope-nope-1' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'nope-nope-1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body).toEqual(wrong.body);
  });

  it('11th login within a minute from the same IP is 429 RATE_LIMITED', async () => {
    const limited = createApp();
    for (let i = 0; i < 10; i++) {
      const r = await request(limited).post('/api/auth/login').send({ email: 'x@example.com', password: 'whatever12' });
      expect(r.status).toBe(401);
    }
    const res = await request(limited).post('/api/auth/login').send({ email: 'x@example.com', password: 'whatever12' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('access token', () => {
  it('GET /api/users/me without token is 401', async () => {
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('expired token is 401', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const expired = jwt.sign({ sub: reg.body.data.user.id }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: -10 });
    const res = await request(app).get('/api/users/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('valid token works', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const res = await request(app).get('/api/users/me').set('Authorization', `Bearer ${reg.body.data.accessToken}`);
    expect(res.status).toBe(200);
  });
});

describe('refresh and logout', () => {
  it('rotates the refresh token; replaying the old one revokes the family', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const c1 = pair(cookieOf(reg));
    const r1 = await request(app).post('/api/auth/refresh').set('Cookie', c1);
    expect(r1.status).toBe(200);
    expect(typeof r1.body.data.accessToken).toBe('string');
    const c2 = pair(cookieOf(r1));
    expect(c2).not.toBe(c1);

    const replay = await request(app).post('/api/auth/refresh').set('Cookie', c1);
    expect(replay.status).toBe(401);

    // family revoked: the newest token no longer works either
    const afterReuse = await request(app).post('/api/auth/refresh').set('Cookie', c2);
    expect(afterReuse.status).toBe(401);
  });

  it('expired refresh token is 401 and the cookie is cleared', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const c1 = pair(cookieOf(reg));
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await request(app).post('/api/auth/refresh').set('Cookie', c1);
    expect(res.status).toBe(401);
    expect(cookieOf(res)).toMatch(/pa_rt=;/);
  });

  it('concurrent refreshes with the same token: one wins, the other 401s and the family is revoked', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const c1 = pair(cookieOf(reg));
    const [a, b] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Cookie', c1),
      request(app).post('/api/auth/refresh').set('Cookie', c1),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 401]);
    const winner = a.status === 200 ? a : b;
    const after = await request(app).post('/api/auth/refresh').set('Cookie', pair(cookieOf(winner)));
    expect(after.status).toBe(401);
  });

  it('refresh without cookie is 401', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
  });

  it('stores only a hash of the refresh token', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const raw = pair(cookieOf(reg)).split('=')[1];
    const rows = await prisma.refreshToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(raw);
  });

  it('logout revokes the family and clears the cookie', async () => {
    const reg = await request(app).post('/api/auth/register').send(creds);
    const c1 = pair(cookieOf(reg));
    const out = await request(app).post('/api/auth/logout').set('Cookie', c1);
    expect(out.status).toBe(204);
    expect(cookieOf(out)).toMatch(/pa_rt=;/);
    const res = await request(app).post('/api/auth/refresh').set('Cookie', c1);
    expect(res.status).toBe(401);
  });

  it('logout without cookie is still 204', async () => {
    const out = await request(app).post('/api/auth/logout');
    expect(out.status).toBe(204);
  });
});

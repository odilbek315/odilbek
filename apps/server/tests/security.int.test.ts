import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/lib/logger';
import { prisma } from '../src/lib/prisma';
import { errorHandler } from '../src/middleware/errorHandler';
import { resetDb } from './helpers/db';
import { auth, signup } from './helpers/users';

beforeEach(() => resetDb());
afterAll(() => prisma.$disconnect());

const baseEnv = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  VISITOR_HASH_SECRET: 'b'.repeat(40),
};

describe('env hardening', () => {
  it('rejects the documented placeholder secrets in production', () => {
    for (const placeholder of [
      'CHANGE_ME_at_least_32_characters_long_secret',
      'change-me-to-a-random-string-of-at-least-32-chars',
    ]) {
      expect(() => parseEnv({ ...baseEnv, NODE_ENV: 'production', JWT_ACCESS_SECRET: placeholder })).toThrow(
        /JWT_ACCESS_SECRET: .*placeholder/,
      );
      expect(() => parseEnv({ ...baseEnv, NODE_ENV: 'production', VISITOR_HASH_SECRET: placeholder })).toThrow(
        /VISITOR_HASH_SECRET: .*placeholder/,
      );
    }
  });

  it('allows placeholders outside production (local dev convenience)', () => {
    expect(() => parseEnv({ ...baseEnv, NODE_ENV: 'development', JWT_ACCESS_SECRET: 'change-me-'.repeat(4) })).not.toThrow();
  });

  it('reports an invalid TRUST_PROXY in the tidy error list together with other problems', () => {
    let message = '';
    try {
      parseEnv({ ...baseEnv, TRUST_PROXY: 'yes-please', JWT_ACCESS_SECRET: 'short' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('Invalid environment configuration');
    expect(message).toMatch(/- TRUST_PROXY: .*non-negative integer/);
    expect(message).toMatch(/- JWT_ACCESS_SECRET:/);
  });
});

describe('error handler', () => {
  function run(err: unknown) {
    let status = 0;
    let body: unknown;
    const res = {
      status(s: number) {
        status = s;
        return this;
      },
      json(b: unknown) {
        body = b;
        return this;
      },
    } as unknown as Response;
    errorHandler(err, { method: 'GET', url: '/x' } as Request, res, (() => {}) as NextFunction);
    return { status, body };
  }

  it('maps a Prisma serialization failure (P2034) to 409 CONFLICT', () => {
    const err = new Prisma.PrismaClientKnownRequestError('could not serialize access', { code: 'P2034', clientVersion: 'x' });
    const { status, body } = run(err);
    expect(status).toBe(409);
    expect(body).toEqual({ error: { code: 'CONFLICT', message: expect.any(String) } });
  });

  it('never leaks the message or stack of an unexpected error', () => {
    const { status, body } = run(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2'));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toMatch(/ECONNREFUSED|hunter2|at .*\.ts/);
    expect(body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
  });

  it('turns client errors from body-parser (e.g. unsupported charset) into 4xx, not 500', async () => {
    const res = await request(createApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=klingon')
      .send('{"email":"a@b.co","password":"x"}');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});

describe('rate limits', () => {
  it('password-verifying user endpoints are rate limited per IP', async () => {
    const app = createApp({ authRateLimitMax: 1000, passwordRateLimitMax: 3 });
    const u = await signup(app, 'pw@example.com');
    const attempt = () =>
      request(app).post('/api/users/me/password').set(auth(u.token)).send({ currentPassword: 'wrong-guess', newPassword: 'password456' });
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
    const del = await request(app).delete('/api/users/me').set(auth(u.token)).send({ password: 'wrong-guess' });
    expect(del.status).toBe(429);
  });

  it('the authenticated API has a general per-IP limit', async () => {
    const app = createApp({ apiRateLimitMax: 2 });
    expect((await request(app).get('/api/health')).status).toBe(200);
    expect((await request(app).get('/api/health')).status).toBe(200);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('input validation', () => {
  it('PATCH website rejects unknown fields (strict schema)', async () => {
    const app = createApp({ authRateLimitMax: 1000 });
    const u = await signup(app, 'strict@example.com');
    const site = (await request(app).post('/api/websites').set(auth(u.token)).send({ name: 'S', domain: 'strict.com' })).body.data;
    const res = await request(app).patch(`/api/websites/${site.id}`).set(auth(u.token)).send({ name: 'N', trackingId: 'pa_hacked' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('CORS and headers', () => {
  const app = createApp();

  it('credentialed CORS only for CLIENT_ORIGIN', async () => {
    const ok = await request(app).options('/api/auth/login').set('Origin', 'http://localhost:5173').set('Access-Control-Request-Method', 'POST');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    const evil = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).not.toBe('https://evil.example');
    expect(evil.headers['access-control-allow-origin']).not.toBe('*');
  });

  it('/api/track is open (ACAO *) but never credentialed', async () => {
    const res = await request(app).options('/api/track').set('Origin', 'https://any.example');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('helmet headers are present on the API', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects JWTs signed with alg "none"', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'someone', exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
    const res = await request(app).get('/api/users/me').set('Authorization', `Bearer ${header}.${payload}.`);
    expect(res.status).toBe(401);
  });
});

describe('log redaction', () => {
  it('does not log tokens, cookies, passwords or the Referer page URL', async () => {
    const lines: string[] = [];
    const app = createApp({ authRateLimitMax: 1000, logger: createLogger('trace', { write: (s: string) => void lines.push(s) }) });
    const u = await signup(app, 'log@example.com');
    await request(app)
      .post('/api/users/me/password')
      .set(auth(u.token))
      .set('Cookie', 'pa_rt=super-secret-refresh')
      .set('Referer', 'https://site.example/checkout?email=victim%40mail.com')
      .send({ currentPassword: 'password123', newPassword: 'NewSecretPass9' });
    const out = lines.join('');
    expect(out.length).toBeGreaterThan(0);
    for (const s of [u.token, 'super-secret-refresh', 'password123', 'NewSecretPass9', 'victim%40mail.com']) expect(out).not.toContain(s);
  });
});

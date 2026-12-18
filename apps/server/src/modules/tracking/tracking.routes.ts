import { promises as fs } from 'node:fs';
import path from 'node:path';
import express, { Router, type RequestHandler } from 'express';
import { env } from '../../config/env';
import { AppError, badRequest, forbidden, notFound } from '../../lib/errors';
import { asyncHandler } from '../../lib/http';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { isHostAllowed } from '../websites/domain';
import { trackBody } from './tracking.schemas';
import { ingestEvent } from './tracking.service';
import { isBot } from './userAgent';

const cors: RequestHandler = (_req, res, next) => {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  next();
};

/** Origin is client-controlled: this is anti-pollution, not authentication. */
function originAllowed(origin: string | undefined, site: { domain: string; allowedDomains: string[] }): boolean {
  if (origin === undefined) return true;
  try {
    return isHostAllowed(new URL(origin).hostname, site);
  } catch {
    return false; // includes the literal "null" origin
  }
}

/**
 * Mounted before the credentialed CORS and JSON parser. `rateLimit` must be a per-app-instance limiter.
 * Nothing about the client (IP, UA) is logged.
 */
export function createTrackRouter(rateLimit: RequestHandler): Router {
  const router = Router();
  router.use(cors);
  router.options('/', (_req, res) => {
    res.set({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' });
    res.status(204).end();
  });
  router.use(rateLimit);
  router.post(
    '/',
    express.text({ type: '*/*', limit: '2kb' }),
    asyncHandler(async (req, res) => {
      const ua = req.get('user-agent') ?? '';
      if (isBot(ua)) {
        res.status(202).end();
        return;
      }
      if (typeof req.body !== 'string' || req.body === '') throw badRequest('Body must be a JSON payload');
      let raw: unknown;
      try {
        raw = JSON.parse(req.body);
      } catch {
        throw badRequest('Body is not valid JSON');
      }
      const parsed = trackBody.safeParse(raw);
      if (!parsed.success) throw badRequest('Invalid payload', parsed.error.flatten().fieldErrors);
      const body = parsed.data;

      const website = await prisma.website.findUnique({
        where: { trackingId: body.s },
        select: { id: true, domain: true, allowedDomains: true },
      });
      if (!website) throw notFound('Unknown tracking id');

      if (!isHostAllowed(new URL(body.u).hostname, website) || !originAllowed(req.get('origin'), website)) {
        throw forbidden('Host not allowed for this website');
      }

      const result = await ingestEvent({
        website,
        name: body.n,
        url: body.u,
        referrer: body.r || null,
        screenWidth: body.w,
        props: body.p,
        ip: req.ip ?? '',
        userAgent: ua,
      });
      logger.debug({ websiteId: website.id, status: result.status }, 'track');
      res.status(202).end();
    }),
  );
  return router;
}

// apps/server/{src,dist}/modules/tracking -> repo root is 5 levels up
const DEFAULT_TRACKER = path.resolve(__dirname, '../../../../../packages/tracker/dist/tracker.js');
let warnedMissing = false;

export function createTrackerFileHandler(): RequestHandler {
  return asyncHandler(async (_req, res) => {
    const file = env.TRACKER_PATH ?? DEFAULT_TRACKER;
    let code: string;
    try {
      code = await fs.readFile(file, 'utf8');
    } catch {
      if (!warnedMissing) {
        warnedMissing = true;
        logger.warn('tracker bundle not found; run "npm run build -w @pa/tracker" or set TRACKER_PATH');
      }
      throw new AppError(404, 'NOT_FOUND', 'Tracker script not found');
    }
    res.set({
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    res.send(code);
  });
}

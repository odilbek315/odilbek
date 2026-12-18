import { randomUUID } from 'node:crypto';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { insertEvent, isDuplicateEvent } from '../events/events.service';
import { resolveSession } from '../sessions/sessions.service';
import { lookupCountry } from './geo';
import { classifySource } from './source';
import { deviceFromWidth, parseUserAgent } from './userAgent';
import { extractUtm, hostOf, normalizePath } from './url';
import { computeVisitorId } from './visitor';

export interface IngestInput {
  website: { id: string; domain: string; allowedDomains: string[] };
  name: string;
  url: string;
  referrer: string | null;
  screenWidth: number;
  props?: Record<string, string | number | boolean>;
  /** Used only to derive the visitor id (and country); never stored or logged. */
  ip: string;
  userAgent: string;
}

export interface IngestResult {
  status: 'stored' | 'duplicate';
}

const utcDay = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/**
 * Visitor id, dedupe, session resolution, event insert, session update and DailyStats upsert in one
 * transaction. Domain/origin, bot and rate checks happen before this (route layer).
 */
export async function ingestEvent(input: IngestInput, now: Date = new Date()): Promise<IngestResult> {
  const { website, name, url, referrer, screenWidth, props, ip, userAgent } = input;
  const visitorId = computeVisitorId(env.VISITOR_HASH_SECRET, website.id, ip, userAgent);
  const path = normalizePath(url);
  const isPageview = name === 'pageview';

  const utm = extractUtm(url);
  const pageHost = hostOf(url) ?? website.domain;
  const referrerHost = referrer ? hostOf(referrer) : null;
  const { browser, os } = parseUserAgent(userAgent);

  // Country is resolved outside the interactive transaction (may open the mmdb file on first use).
  const country = await lookupCountry(ip);

  return prisma.$transaction(async (tx) => {
    // Serialize ingests of one visitor so concurrent beacons cannot create two sessions or slip past dedupe.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${website.id + ':' + visitorId}))`;
    if (await isDuplicateEvent(tx, { websiteId: website.id, visitorId, name, path, now })) {
      return { status: 'duplicate' };
    }
    const { session, isNew } = await resolveSession(tx, {
      websiteId: website.id,
      visitorId,
      now,
      landing: {
        entryPage: path,
        referrerHost,
        ...classifySource(referrerHost, utm, pageHost),
        utmSource: utm.source,
        utmMedium: utm.medium,
        utmCampaign: utm.campaign,
        utmTerm: utm.term,
        utmContent: utm.content,
        browser,
        os,
        device: deviceFromWidth(screenWidth),
        country,
      },
    });

    await insertEvent(tx, { websiteId: website.id, sessionId: session.id, visitorId, name, path, props, now });

    await tx.session.update({
      where: { id: session.id },
      data: {
        // server time only; never move backwards on out-of-order delivery
        lastActivityAt: now > session.lastActivityAt ? now : session.lastActivityAt,
        ...(isPageview ? { pageviewCount: { increment: 1 }, exitPage: path } : { eventCount: { increment: 1 } }),
      },
    });

    const date = utcDay(now);
    const inc = { pageviews: isPageview ? 1 : 0, visits: isNew ? 1 : 0, events: isPageview ? 0 : 1 };
    // Native upsert: concurrent first events of a day from different visitors must not hit a unique violation.
    await tx.$executeRaw`
      INSERT INTO "DailyStats" ("id", "websiteId", "date", "pageviews", "visits", "events")
      VALUES (${randomUUID()}, ${website.id}, ${date}::date, ${inc.pageviews}, ${inc.visits}, ${inc.events})
      ON CONFLICT ("websiteId", "date") DO UPDATE SET
        "pageviews" = "DailyStats"."pageviews" + EXCLUDED."pageviews",
        "visits" = "DailyStats"."visits" + EXCLUDED."visits",
        "events" = "DailyStats"."events" + EXCLUDED."events"`;
    return { status: 'stored' };
  });
}

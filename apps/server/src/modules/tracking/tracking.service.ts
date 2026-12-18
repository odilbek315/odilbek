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

  return prisma.$transaction(async (tx) => {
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
        getCountry: () => lookupCountry(ip),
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
    await tx.dailyStats.upsert({
      where: { websiteId_date: { websiteId: website.id, date } },
      create: { websiteId: website.id, date, ...inc },
      update: {
        pageviews: { increment: inc.pageviews },
        visits: { increment: inc.visits },
        events: { increment: inc.events },
      },
    });
    return { status: 'stored' };
  });
}

import type { Prisma, Session, SourceType } from '@prisma/client';

export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

export interface SessionLanding {
  entryPage: string;
  referrerHost: string | null;
  sourceType: SourceType;
  sourceName: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  browser: string;
  os: string;
  device: string;
  /** Called only when a new session is created. */
  getCountry?: () => Promise<string | null>;
}

/** Finds the active session (lastActivityAt > now - 30 min) or creates one. Server time only. */
export async function resolveSession(
  tx: Prisma.TransactionClient,
  input: { websiteId: string; visitorId: string; now: Date; landing: SessionLanding },
): Promise<{ session: Session; isNew: boolean }> {
  const { websiteId, visitorId, now, landing } = input;
  const active = await tx.session.findFirst({
    where: { websiteId, visitorId, lastActivityAt: { gt: new Date(now.getTime() - SESSION_TIMEOUT_MS) } },
    orderBy: { lastActivityAt: 'desc' },
  });
  if (active) return { session: active, isNew: false };

  const { getCountry, entryPage, ...rest } = landing;
  const country = getCountry ? await getCountry() : null;
  const session = await tx.session.create({
    data: {
      websiteId,
      visitorId,
      startedAt: now,
      lastActivityAt: now,
      entryPage,
      exitPage: entryPage,
      ...rest,
      country,
    },
  });
  return { session, isNew: true };
}

import type { Prisma } from '@prisma/client';

export const DEDUPE_WINDOW_MS = 2000;

/** True when the same visitor already sent the same event name for the same path within 2 s. */
export async function isDuplicateEvent(
  tx: Prisma.TransactionClient,
  input: { websiteId: string; visitorId: string; name: string; path: string; now: Date },
): Promise<boolean> {
  const { websiteId, visitorId, name, path, now } = input;
  const hit = await tx.trackingEvent.findFirst({
    where: { websiteId, visitorId, name, path, createdAt: { gt: new Date(now.getTime() - DEDUPE_WINDOW_MS) } },
    select: { id: true },
  });
  return hit !== null;
}

export function insertEvent(
  tx: Prisma.TransactionClient,
  input: {
    websiteId: string;
    sessionId: string;
    visitorId: string;
    name: string;
    path: string;
    props?: Record<string, string | number | boolean>;
    now: Date;
  },
) {
  const { props, now, ...rest } = input;
  return tx.trackingEvent.create({
    data: { ...rest, createdAt: now, props: props && Object.keys(props).length ? props : undefined },
  });
}

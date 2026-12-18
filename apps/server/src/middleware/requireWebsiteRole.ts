import type { MemberRole, Website } from '@prisma/client';
import type { RequestHandler } from 'express';
import { forbidden, notFound } from '../lib/errors';
import { asyncHandler } from '../lib/http';
import { prisma } from '../lib/prisma';

/**
 * Tenant isolation gate. Reads `:websiteId`, loads the caller's membership (requires `authenticate`
 * first) and sets res.locals.website / res.locals.role. Non-members and unknown ids both get an
 * identical 404 (never leaks existence); members below `min` get 403.
 */
export function requireWebsiteRole(min: MemberRole): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const websiteId = req.params.websiteId;
    const userId = res.locals.userId as string | undefined;
    if (!websiteId || !userId) throw notFound('Website not found');
    const membership = await prisma.websiteMember.findUnique({
      where: { websiteId_userId: { websiteId, userId } },
      include: { website: true },
    });
    if (!membership) throw notFound('Website not found');
    if (min === 'OWNER' && membership.role !== 'OWNER') throw forbidden('Insufficient role');
    res.locals.website = membership.website satisfies Website;
    res.locals.role = membership.role;
    next();
  });
}

import type { MemberRole, Website } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { conflict, forbidden, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { cleanAllowedDomains, generateTrackingId } from './domain';

export function serializeWebsite(w: Website, role: MemberRole) {
  return {
    id: w.id,
    name: w.name,
    domain: w.domain,
    allowedDomains: w.allowedDomains,
    trackingId: w.trackingId,
    timezone: w.timezone,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
    role,
  };
}

export async function listWebsites(userId: string) {
  const rows = await prisma.websiteMember.findMany({
    where: { userId },
    include: { website: true },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => serializeWebsite(m.website, m.role));
}

export async function createWebsite(userId: string, input: { name: string; domain: string; allowedDomains: string[] }) {
  for (let attempt = 0; ; attempt++) {
    try {
      const website = await prisma.$transaction((tx) =>
        tx.website.create({
          data: {
            name: input.name,
            domain: input.domain,
            allowedDomains: cleanAllowedDomains(input.domain, input.allowedDomains),
            trackingId: generateTrackingId(),
            members: { create: { userId, role: 'OWNER' } },
          },
        }),
      );
      return serializeWebsite(website, 'OWNER');
    } catch (e) {
      // trackingId collision (astronomically unlikely): retry with a fresh id
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && attempt < 3) continue;
      throw e;
    }
  }
}

export async function updateWebsite(
  current: Website,
  input: { name?: string; domain?: string; allowedDomains?: string[] },
) {
  const domain = input.domain ?? current.domain;
  const allowed = cleanAllowedDomains(domain, input.allowedDomains ?? current.allowedDomains);
  const website = await prisma.website.update({
    where: { id: current.id },
    data: { name: input.name ?? current.name, domain, allowedDomains: allowed },
  });
  return serializeWebsite(website, 'OWNER');
}

export async function deleteWebsite(id: string) {
  await prisma.website.delete({ where: { id } });
}

export async function listMembers(websiteId: string) {
  const rows = await prisma.websiteMember.findMany({
    where: { websiteId },
    include: { user: { select: { id: true, email: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => ({
    userId: m.userId,
    email: m.user.email,
    name: m.user.name,
    role: m.role,
    createdAt: m.createdAt,
  }));
}

export async function addMember(websiteId: string, email: string, callerId: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw notFound('User not found');
  if (user.id === callerId) throw conflict('You are already a member');
  try {
    const m = await prisma.websiteMember.create({ data: { websiteId, userId: user.id, role: 'VIEWER' } });
    return { userId: user.id, email: user.email, name: user.name, role: m.role, createdAt: m.createdAt };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw conflict('User is already a member');
    throw e;
  }
}

/** Owners may remove anyone; a viewer may only remove themselves (leave). */
export async function removeMember(websiteId: string, targetUserId: string, callerId: string, callerRole: MemberRole) {
  if (callerRole !== 'OWNER' && targetUserId !== callerId) throw forbidden('Insufficient role');
  await prisma.$transaction(
    async (tx) => {
      const target = await tx.websiteMember.findUnique({
        where: { websiteId_userId: { websiteId, userId: targetUserId } },
      });
      if (!target) throw notFound('Member not found');
      if (target.role === 'OWNER') {
        const owners = await tx.websiteMember.count({ where: { websiteId, role: 'OWNER' } });
        if (owners <= 1) throw conflict('Cannot remove the last owner');
      }
      await tx.websiteMember.delete({ where: { id: target.id } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

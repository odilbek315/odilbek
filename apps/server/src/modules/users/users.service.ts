import { Prisma, type User } from '@prisma/client';
import { hashPassword, verifyPassword } from '../../lib/crypto';
import { AppError, conflict, unauthorized } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { revokeAllForUser, toPublicUser } from '../auth/auth.service';

async function requireUser(userId: string): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw unauthorized(); // token for a deleted account
  return user;
}

async function requirePassword(user: User, password: string): Promise<void> {
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid password');
  }
}

export async function getMe(userId: string) {
  return toPublicUser(await requireUser(userId));
}

export async function updateMe(userId: string, input: { name?: string; email?: string }) {
  await requireUser(userId);
  try {
    return toPublicUser(await prisma.user.update({ where: { id: userId }, data: input }));
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') throw conflict('Email already in use');
    throw err;
  }
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await requireUser(userId);
  await requirePassword(user, currentPassword);
  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  await revokeAllForUser(userId);
}

export async function deleteMe(userId: string, password: string) {
  const user = await requireUser(userId);
  await requirePassword(user, password);
  await prisma.$transaction(
    async (tx) => {
      // Websites where this user is the ONLY owner go away with the account (cascade removes their data).
      const owned = await tx.websiteMember.findMany({ where: { userId, role: 'OWNER' }, select: { websiteId: true } });
      const soleOwned: string[] = [];
      for (const { websiteId } of owned) {
        const otherOwners = await tx.websiteMember.count({ where: { websiteId, role: 'OWNER', userId: { not: userId } } });
        if (otherOwners === 0) soleOwned.push(websiteId);
      }
      if (soleOwned.length > 0) await tx.website.deleteMany({ where: { id: { in: soleOwned } } });
      // Remaining memberships and refresh tokens cascade with the user.
      await tx.user.delete({ where: { id: userId } });
    },
    // Serializable: concurrent co-owner deletions must not both see the other as a remaining owner.
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

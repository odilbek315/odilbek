import type { Prisma, User } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { env } from '../../config/env';
import { hashPassword, randomToken, sha256, verifyPassword } from '../../lib/crypto';
import { AppError, conflict, unauthorized } from '../../lib/errors';
import { prisma } from '../../lib/prisma';

export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type PublicUser = Pick<User, 'id' | 'email' | 'name' | 'createdAt'>;
export const toPublicUser = (u: User): PublicUser => ({ id: u.id, email: u.email, name: u.name, createdAt: u.createdAt });

const invalidCredentials = () => new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

// Verified against when the email is unknown so timing does not reveal account existence.
const dummyHash = hashPassword('dummy-password-for-timing');

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', subject: userId, expiresIn: '15m' });
}

async function issueRefreshToken(
  userId: string,
  familyId: string = randomUUID(),
  db: Prisma.TransactionClient = prisma,
) {
  const token = randomToken();
  const row = await db.refreshToken.create({
    data: { userId, familyId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
  });
  return { token, id: row.id };
}

async function session(user: User) {
  const refresh = await issueRefreshToken(user.id);
  return { user: toPublicUser(user), accessToken: signAccessToken(user.id), refreshToken: refresh.token };
}

export async function register(input: { email: string; password: string; name: string }) {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({ data: { email: input.email, name: input.name, passwordHash } });
    return await session(user);
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') throw conflict('Email already registered');
    throw err;
  }
}

export async function login(input: { email: string; password: string }) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const ok = await verifyPassword(input.password, user ? user.passwordHash : await dummyHash);
  if (!user || !ok) throw invalidCredentials();
  return session(user);
}

export async function refresh(token: string | undefined) {
  if (!token) throw unauthorized('Missing refresh token');
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row) throw unauthorized('Invalid refresh token');
  if (row.revokedAt) {
    // Reuse of a rotated/revoked token: assume theft, kill the whole family.
    await revokeFamily(row.familyId);
    throw unauthorized('Invalid refresh token');
  }
  if (row.expiresAt <= new Date()) throw unauthorized('Refresh token expired');

  // Claim + issue + link in one transaction: a failure leaves the old token usable,
  // and the conditional claim keeps concurrent replays from both rotating.
  const next = await prisma.$transaction(async (tx) => {
    const claimed = await tx.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) return null;
    const issued = await issueRefreshToken(row.userId, row.familyId, tx);
    await tx.refreshToken.update({ where: { id: row.id }, data: { replacedById: issued.id } });
    return issued;
  });
  if (!next) {
    await revokeFamily(row.familyId);
    throw unauthorized('Invalid refresh token');
  }
  return { accessToken: signAccessToken(row.userId), refreshToken: next.token };
}

export async function revokeFamily(familyId: string): Promise<void> {
  await prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function logout(token: string | undefined): Promise<void> {
  if (!token) return;
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (row) await revokeFamily(row.familyId);
}

export async function revokeAllForUser(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

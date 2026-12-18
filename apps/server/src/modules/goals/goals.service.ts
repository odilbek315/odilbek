import type { Goal } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';

type CreateInput =
  | { name: string; type: 'PAGEVIEW'; pathPattern: string }
  | { name: string; type: 'EVENT'; eventName: string };

function mapConflict(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
    throw conflict('A goal with this name already exists');
  }
  throw e;
}

export const listGoals = (websiteId: string) =>
  prisma.goal.findMany({ where: { websiteId }, orderBy: { createdAt: 'asc' } });

export async function createGoal(websiteId: string, input: CreateInput): Promise<Goal> {
  try {
    return await prisma.goal.create({
      data: {
        websiteId,
        name: input.name,
        type: input.type,
        pathPattern: input.type === 'PAGEVIEW' ? input.pathPattern : null,
        eventName: input.type === 'EVENT' ? input.eventName : null,
      },
    });
  } catch (e) {
    return mapConflict(e);
  }
}

/** Always scoped by websiteId: a goalId from another website is a 404. */
async function findGoal(websiteId: string, goalId: string): Promise<Goal> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, websiteId } });
  if (!goal) throw notFound('Goal not found');
  return goal;
}

export async function updateGoal(
  websiteId: string,
  goalId: string,
  input: { name?: string; pathPattern?: string; eventName?: string },
): Promise<Goal> {
  const goal = await findGoal(websiteId, goalId);
  if (goal.type === 'PAGEVIEW' && input.eventName !== undefined) throw badRequest('eventName is not allowed for PAGEVIEW goals');
  if (goal.type === 'EVENT' && input.pathPattern !== undefined) throw badRequest('pathPattern is not allowed for EVENT goals');
  try {
    // updateMany-style scoping via compound where keeps the write inside this website
    const res = await prisma.goal.updateMany({
      where: { id: goal.id, websiteId },
      data: { name: input.name, pathPattern: input.pathPattern, eventName: input.eventName },
    });
    if (res.count === 0) throw notFound('Goal not found');
  } catch (e) {
    return mapConflict(e);
  }
  return findGoal(websiteId, goalId);
}

export async function deleteGoal(websiteId: string, goalId: string): Promise<void> {
  const res = await prisma.goal.deleteMany({ where: { id: goalId, websiteId } });
  if (res.count === 0) throw notFound('Goal not found');
}

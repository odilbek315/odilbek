import type { Website } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../../lib/http';
import { requireWebsiteRole } from '../../middleware/requireWebsiteRole';
import { validate } from '../../middleware/validate';
import { createGoalBody, goalParams, updateGoalBody } from './goals.schemas';
import * as svc from './goals.service';

/** Mounted at /api/websites/:websiteId/goals (after `authenticate`). */
export function createGoalsRouter(): Router {
  const router = Router({ mergeParams: true });

  router.get(
    '/',
    requireWebsiteRole('VIEWER'),
    asyncHandler(async (_req, res) => {
      res.json({ data: await svc.listGoals((res.locals.website as Website).id) });
    }),
  );
  router.post(
    '/',
    requireWebsiteRole('OWNER'),
    validate({ body: createGoalBody }),
    asyncHandler(async (_req, res) => {
      res.status(201).json({ data: await svc.createGoal((res.locals.website as Website).id, res.locals.body) });
    }),
  );
  router.patch(
    '/:goalId',
    requireWebsiteRole('OWNER'),
    validate({ params: goalParams, body: updateGoalBody }),
    asyncHandler(async (_req, res) => {
      const data = await svc.updateGoal((res.locals.website as Website).id, res.locals.params.goalId, res.locals.body);
      res.json({ data });
    }),
  );
  router.delete(
    '/:goalId',
    requireWebsiteRole('OWNER'),
    validate({ params: goalParams }),
    asyncHandler(async (_req, res) => {
      await svc.deleteGoal((res.locals.website as Website).id, res.locals.params.goalId);
      res.status(204).end();
    }),
  );
  return router;
}

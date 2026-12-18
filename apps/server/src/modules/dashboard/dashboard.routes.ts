import { Router } from 'express';
import { asyncHandler } from '../../lib/http';
import { authenticate } from '../../middleware/authenticate';
import { getDashboard } from './dashboard.service';

export function createDashboardRouter(clock: () => Date): Router {
  const router = Router();
  router.get(
    '/',
    authenticate,
    asyncHandler(async (_req, res) => {
      res.json({ data: await getDashboard(res.locals.userId as string, clock()) });
    }),
  );
  return router;
}

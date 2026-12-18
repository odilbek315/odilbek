import { Router } from 'express';
import type { ResolvedPeriod } from '../../lib/dates';
import { asyncHandler } from '../../lib/http';
import { periodMiddleware } from '../analytics/analytics.schemas';
import { buildCsv, exportFilename } from './reports.service';

/** Mounted at /api/websites/:websiteId/reports behind authenticate + requireWebsiteRole('VIEWER'). */
export function createReportsRouter(clock: () => Date): Router {
  const router = Router({ mergeParams: true });
  router.get(
    '/export',
    periodMiddleware(clock),
    asyncHandler(async (_req, res) => {
      const website = res.locals.website as { id: string; domain: string };
      const period = res.locals.period as ResolvedPeriod;
      const csv = await buildCsv(website, period);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${exportFilename(website.domain, period)}"`);
      res.send(csv);
    }),
  );
  return router;
}

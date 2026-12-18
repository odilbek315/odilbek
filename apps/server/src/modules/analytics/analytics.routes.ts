import { Router } from 'express';
import type { ResolvedPeriod } from '../../lib/dates';
import { asyncHandler } from '../../lib/http';
import { periodMiddleware } from './analytics.schemas';
import * as svc from './analytics.service';

/** Mounted at /api/websites/:websiteId/analytics behind authenticate + requireWebsiteRole('VIEWER'). */
export function createAnalyticsRouter(clock: () => Date): Router {
  const router = Router({ mergeParams: true });
  const period = periodMiddleware(clock);
  const wid = (res: { locals: Record<string, unknown> }) => (res.locals.website as { id: string }).id;
  const p = (res: { locals: Record<string, unknown> }) => res.locals.period as ResolvedPeriod;
  const limit = (res: { locals: Record<string, unknown> }) => res.locals.limit as number;

  router.get('/overview', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getOverview(wid(res), p(res)) });
  }));
  router.get('/timeseries', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getTimeseries(wid(res), p(res)) });
  }));
  router.get('/pages', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getPages(wid(res), p(res), limit(res)) });
  }));
  router.get('/entry-pages', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getEntryPages(wid(res), p(res), limit(res)) });
  }));
  router.get('/exit-pages', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getExitPages(wid(res), p(res), limit(res)) });
  }));
  router.get('/sources', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getSources(wid(res), p(res), limit(res)) });
  }));
  router.get('/campaigns', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getCampaigns(wid(res), p(res), limit(res)) });
  }));
  router.get('/browsers', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getBreakdown(wid(res), p(res), 'browser', limit(res)) });
  }));
  router.get('/os', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getBreakdown(wid(res), p(res), 'os', limit(res)) });
  }));
  router.get('/devices', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getBreakdown(wid(res), p(res), 'device', limit(res)) });
  }));
  router.get('/countries', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getCountries(wid(res), p(res), limit(res)) });
  }));
  router.get('/goals', period, asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getGoals(wid(res), p(res)) });
  }));
  // Realtime ignores period/limit.
  router.get('/realtime', asyncHandler(async (_q, res) => {
    res.json({ data: await svc.getRealtime(wid(res), clock()) });
  }));

  return router;
}

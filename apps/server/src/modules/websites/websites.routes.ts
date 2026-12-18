import type { Website } from '@prisma/client';
import { Router } from 'express';
import { env } from '../../config/env';
import { asyncHandler } from '../../lib/http';
import { authenticate } from '../../middleware/authenticate';
import { requireWebsiteRole } from '../../middleware/requireWebsiteRole';
import { validate } from '../../middleware/validate';
import { createGoalsRouter } from '../goals/goals.routes';
import { buildSnippet } from './domain';
import { addMemberBody, createWebsiteBody, memberParams, updateWebsiteBody, websiteParams } from './websites.schemas';
import * as svc from './websites.service';

export function createWebsitesRouter(): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json({ data: await svc.listWebsites(res.locals.userId) });
    }),
  );

  router.post(
    '/',
    validate({ body: createWebsiteBody }),
    asyncHandler(async (_req, res) => {
      res.status(201).json({ data: await svc.createWebsite(res.locals.userId, res.locals.body) });
    }),
  );

  const one = '/:websiteId';
  router.get(
    one,
    requireWebsiteRole('VIEWER'),
    (_req, res) => {
      res.json({ data: svc.serializeWebsite(res.locals.website as Website, res.locals.role) });
    },
  );
  router.patch(
    one,
    requireWebsiteRole('OWNER'),
    validate({ body: updateWebsiteBody }),
    asyncHandler(async (_req, res) => {
      res.json({ data: await svc.updateWebsite(res.locals.website as Website, res.locals.body) });
    }),
  );
  router.delete(
    one,
    requireWebsiteRole('OWNER'),
    asyncHandler(async (_req, res) => {
      await svc.deleteWebsite((res.locals.website as Website).id);
      res.status(204).end();
    }),
  );

  router.get(`${one}/snippet`, requireWebsiteRole('VIEWER'), (_req, res) => {
    const { trackingId } = res.locals.website as Website;
    res.json({ data: { trackingId, snippet: buildSnippet(trackingId, env.PUBLIC_URL) } });
  });

  router.get(
    `${one}/members`,
    requireWebsiteRole('VIEWER'),
    asyncHandler(async (_req, res) => {
      res.json({ data: await svc.listMembers((res.locals.website as Website).id) });
    }),
  );
  router.post(
    `${one}/members`,
    requireWebsiteRole('OWNER'),
    validate({ body: addMemberBody }),
    asyncHandler(async (_req, res) => {
      const member = await svc.addMember((res.locals.website as Website).id, res.locals.body.email, res.locals.userId);
      res.status(201).json({ data: member });
    }),
  );
  // VIEWER passes the gate so they can leave; the service forbids removing anyone else.
  router.delete(
    `${one}/members/:userId`,
    requireWebsiteRole('VIEWER'),
    validate({ params: memberParams }),
    asyncHandler(async (_req, res) => {
      await svc.removeMember(
        (res.locals.website as Website).id,
        res.locals.params.userId,
        res.locals.userId,
        res.locals.role,
      );
      res.status(204).end();
    }),
  );

  router.use(`${one}/goals`, createGoalsRouter());
  return router;
}

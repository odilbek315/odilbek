import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '../../lib/http';
import { authenticate } from '../../middleware/authenticate';
import { validate } from '../../middleware/validate';
import { clearRefreshCookie } from '../auth/auth.routes';
import { changePasswordBody, deleteMeBody, updateMeBody } from './users.schemas';
import * as users from './users.service';

/** `passwordRateLimit` guards the endpoints that verify the current password (per app instance). */
export function createUsersRouter(passwordRateLimit: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/me',
    asyncHandler(async (_req, res) => {
      res.json({ data: await users.getMe(res.locals.userId) });
    }),
  );

  router.patch(
    '/me',
    validate({ body: updateMeBody }),
    asyncHandler(async (_req, res) => {
      res.json({ data: await users.updateMe(res.locals.userId, res.locals.body) });
    }),
  );

  router.post(
    '/me/password',
    passwordRateLimit,
    validate({ body: changePasswordBody }),
    asyncHandler(async (_req, res) => {
      const { currentPassword, newPassword } = res.locals.body;
      await users.changePassword(res.locals.userId, currentPassword, newPassword);
      clearRefreshCookie(res);
      res.status(204).end();
    }),
  );

  router.delete(
    '/me',
    passwordRateLimit,
    validate({ body: deleteMeBody }),
    asyncHandler(async (_req, res) => {
      await users.deleteMe(res.locals.userId, res.locals.body.password);
      clearRefreshCookie(res);
      res.status(204).end();
    }),
  );

  return router;
}

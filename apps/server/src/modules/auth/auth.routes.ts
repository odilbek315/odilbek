import { Router, type CookieOptions, type Response } from 'express';
import type { RequestHandler } from 'express';
import { env } from '../../config/env';
import { asyncHandler } from '../../lib/http';
import { validate } from '../../middleware/validate';
import { loginBody, registerBody } from './auth.schemas';
import * as auth from './auth.service';

export const REFRESH_COOKIE = 'pa_rt';

export const refreshCookieOptions = (nodeEnv: string = env.NODE_ENV): CookieOptions => ({
  httpOnly: true,
  sameSite: 'strict',
  path: '/api/auth',
  secure: nodeEnv === 'production',
});
const cookieOptions = refreshCookieOptions;

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions(), maxAge: auth.REFRESH_TTL_MS });
}
export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}

export function createAuthRouter(rateLimit: RequestHandler): Router {
  const router = Router();

  router.post(
    '/register',
    rateLimit,
    validate({ body: registerBody }),
    asyncHandler(async (_req, res) => {
      const { user, accessToken, refreshToken } = await auth.register(res.locals.body);
      setRefreshCookie(res, refreshToken);
      res.status(201).json({ data: { user, accessToken } });
    }),
  );

  router.post(
    '/login',
    rateLimit,
    validate({ body: loginBody }),
    asyncHandler(async (_req, res) => {
      const { user, accessToken, refreshToken } = await auth.login(res.locals.body);
      setRefreshCookie(res, refreshToken);
      res.json({ data: { user, accessToken } });
    }),
  );

  router.post(
    '/refresh',
    rateLimit,
    asyncHandler(async (req, res) => {
      try {
        const { accessToken, refreshToken } = await auth.refresh(req.cookies?.[REFRESH_COOKIE]);
        setRefreshCookie(res, refreshToken);
        res.json({ data: { accessToken } });
      } catch (err) {
        clearRefreshCookie(res);
        throw err;
      }
    }),
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      await auth.logout(req.cookies?.[REFRESH_COOKIE]);
      clearRefreshCookie(res);
      res.status(204).end();
    }),
  );

  return router;
}

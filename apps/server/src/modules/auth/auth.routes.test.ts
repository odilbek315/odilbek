import { describe, expect, it } from 'vitest';
import { refreshCookieOptions } from './auth.routes';

describe('refreshCookieOptions', () => {
  it('is Secure only in production', () => {
    expect(refreshCookieOptions('production').secure).toBe(true);
    expect(refreshCookieOptions('development').secure).toBe(false);
    expect(refreshCookieOptions('test').secure).toBe(false);
  });
  it('is always httpOnly, SameSite=Strict, scoped to /api/auth', () => {
    expect(refreshCookieOptions('production')).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/api/auth' });
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { isMessageKey, setLocale } from '@/i18n';
import { ApiError } from './api';
import { apiErrorMessage } from './apiErrors';
import { errorMessage } from '@/components/common/states';

afterEach(() => setLocale('en'));

describe('apiErrorMessage', () => {
  it('translates known specific server messages', () => {
    const e = new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    expect(apiErrorMessage(e)).toBe('Invalid email or password');
    setLocale('uz');
    expect(apiErrorMessage(e)).toBe("Email yoki parol noto'g'ri");
    expect(apiErrorMessage(new ApiError(409, 'CONFLICT', 'Email already registered'))).toBe("Bu email allaqachon ro'yxatdan o'tgan");
  });

  it('keeps the specific English server message in English for unmapped messages', () => {
    expect(apiErrorMessage(new ApiError(429, 'RATE_LIMITED', 'Too many requests, try again later'))).toBe('Too many requests, try again later');
  });

  it('maps known codes to a translated generic message in other locales', () => {
    setLocale('uz');
    expect(apiErrorMessage(new ApiError(429, 'RATE_LIMITED', 'Too many requests, try again later'))).toBe(
      "So'rovlar juda ko'p. Biroz kutib, qaytadan urinib ko'ring.",
    );
    expect(apiErrorMessage(new ApiError(400, 'VALIDATION_ERROR', 'Invalid request'))).toMatch(/^Ba'zi ma'lumotlar/);
    expect(apiErrorMessage(new ApiError(404, 'NOT_FOUND', 'Route GET /x not found'))).toBe('Topilmadi.');
  });

  it('falls back to the server message for unknown codes', () => {
    setLocale('uz');
    expect(apiErrorMessage(new ApiError(418, 'TEAPOT', 'I am a teapot'))).toBe('I am a teapot');
  });

  it('uses the generic code message when the server sent no message', () => {
    expect(apiErrorMessage(new ApiError(500, 'INTERNAL_ERROR', ''))).toBe('Server error. Please try again later.');
  });
});

describe('errorMessage', () => {
  it('routes ApiErrors through the code mapping', () => {
    setLocale('uz');
    expect(errorMessage(new ApiError(403, 'FORBIDDEN', 'Insufficient role'))).toBe("Bu amal uchun sizda ruxsat yo'q.");
  });
  it('translates network errors', () => {
    setLocale('uz');
    expect(errorMessage(new TypeError('Failed to fetch'))).toMatch(/^Serverga ulanib/);
  });
});

describe('error code coverage', () => {
  // Every `code` apps/server emits, from:
  //   grep -rhoE "'[A-Z][A-Z_]{3,}'" apps/server/src --include=*.ts
  // (AppError(...) calls, lib/errors.ts helpers, middleware/errorHandler.ts, middleware/rateLimits.ts, app.ts).
  // Update this list when the server adds a code.
  const SERVER_CODES = [
    'BAD_REQUEST',
    'CONFLICT',
    'DB_UNAVAILABLE',
    'FORBIDDEN',
    'INTERNAL_ERROR',
    'INVALID_CREDENTIALS',
    'NOT_FOUND',
    'PAYLOAD_TOO_LARGE',
    'RATE_LIMITED',
    'UNAUTHORIZED',
    'UNSUPPORTED_MEDIA_TYPE',
    'VALIDATION_ERROR',
  ];
  it.each(SERVER_CODES)('%s has an apiError.code.* message', (code) => {
    expect(isMessageKey(`apiError.code.${code}`)).toBe(true);
  });
});

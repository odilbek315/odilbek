/**
 * API client. Access token lives in memory only; the refresh token is an httpOnly cookie
 * handled by the browser. On a 401 we refresh once (single in-flight promise) and retry.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onUnauthorized: (() => void) | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}
export function setAccessToken(token: string | null): void {
  accessToken = token;
}
/** Called when the session can no longer be recovered (refresh failed). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/**
 * Refreshes the access token. Concurrent callers share one request.
 * Resolves null when the session is definitively gone (401/403 from refresh);
 * rejects (token kept) on transient failures such as 5xx or network errors.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
        if (res.status === 401 || res.status === 403) {
          accessToken = null;
          return null;
        }
        if (!res.ok) throw await parseError(res);
        const body = (await res.json()) as { data?: { accessToken?: string } };
        accessToken = body.data?.accessToken ?? null;
        return accessToken;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export type ApiInit = Omit<RequestInit, 'body'> & { body?: unknown };

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: { code?: string; message?: string; details?: unknown } };
    return new ApiError(res.status, body.error?.code ?? 'UNKNOWN', body.error?.message ?? res.statusText, body.error?.details);
  } catch {
    return new ApiError(res.status, 'UNKNOWN', res.statusText || 'Request failed');
  }
}

async function send(path: string, init: ApiInit): Promise<Response> {
  const headers = new Headers(init.headers);
  let body: BodyInit | undefined;
  if (init.body !== undefined && init.body !== null) {
    if (typeof init.body === 'string' || init.body instanceof FormData || init.body instanceof Blob) {
      body = init.body as BodyInit;
    } else {
      body = JSON.stringify(init.body);
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    }
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  return fetch(path, { ...init, headers, body, credentials: 'include' });
}

/** Auth endpoints report their own 401s (bad credentials); never refresh for them. */
const NO_REFRESH = /^\/api\/auth\/(login|register|refresh|logout)/;

export async function apiFetch<T = void>(path: string, init: ApiInit = {}): Promise<T> {
  let res = await send(path, init);
  if (res.status === 401 && !NO_REFRESH.test(path)) {
    const firstError = await parseError(res);
    // Domain 401s (e.g. wrong current password) are not an expired session.
    if (firstError.code === 'INVALID_CREDENTIALS') throw firstError;
    // Rejects on transient refresh failures (5xx/network); the session is left untouched.
    const token = await refreshAccessToken();
    if (!token) {
      onUnauthorized?.();
      throw firstError;
    }
    res = await send(path, init);
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return (JSON.parse(text) as { data: T }).data;
}

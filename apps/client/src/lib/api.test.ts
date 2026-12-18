import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, getAccessToken, refreshAccessToken, setAccessToken, setUnauthorizedHandler } from './api';

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
  });
}

describe('apiFetch', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken(null);
    setUnauthorizedHandler(null);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('unwraps {data} and sends the bearer token', async () => {
    setAccessToken('tok1');
    fetchMock.mockResolvedValueOnce(json(200, { data: { hello: 'world' } }));
    await expect(apiFetch<{ hello: string }>('/api/x')).resolves.toEqual({ hello: 'world' });
    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok1');
  });

  it('returns undefined for 204', async () => {
    fetchMock.mockResolvedValueOnce(json(204));
    await expect(apiFetch('/api/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('throws ApiError with status, code and message', async () => {
    fetchMock.mockResolvedValueOnce(json(400, { error: { code: 'VALIDATION_ERROR', message: 'Bad input' } }));
    const err = await apiFetch('/api/x').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', message: 'Bad input' });
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    setAccessToken('old');
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } }))
      .mockResolvedValueOnce(json(200, { data: { accessToken: 'new' } }))
      .mockResolvedValueOnce(json(200, { data: [1] }));
    await expect(apiFetch<number[]>('/api/x')).resolves.toEqual([1]);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh');
    expect(new Headers(fetchMock.mock.calls[2][1].headers).get('Authorization')).toBe('Bearer new');
    expect(getAccessToken()).toBe('new');
  });

  it('shares a single in-flight refresh between concurrent 401s', async () => {
    setAccessToken('old');
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/auth/refresh') {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { data: { accessToken: 'new' } });
      }
      const auth = new Headers(init?.headers).get('Authorization');
      return auth === 'Bearer new' ? json(200, { data: url }) : json(401, { error: { code: 'UNAUTHENTICATED', message: 'x' } });
    });
    const res = await Promise.all([apiFetch('/api/a'), apiFetch('/api/b'), apiFetch('/api/c')]);
    expect(res).toEqual(['/api/a', '/api/b', '/api/c']);
    expect(refreshCalls).toBe(1);
  });

  it('does not refresh or log out on a domain 401 (INVALID_CREDENTIALS)', async () => {
    setAccessToken('tok');
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Wrong password' } }));
    await expect(apiFetch('/api/users/me/password', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUnauth).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('tok');
  });

  it('keeps the session when refresh fails transiently (5xx)', async () => {
    setAccessToken('tok');
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } }))
      .mockResolvedValueOnce(json(503, { error: { code: 'UNAVAILABLE', message: 'down' } }));
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ status: 503 });
    expect(onUnauth).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('tok');
  });

  it('keeps the session when refresh hits a network error', async () => {
    setAccessToken('tok');
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(apiFetch('/api/x')).rejects.toBeInstanceOf(TypeError);
    expect(onUnauth).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('tok');
  });

  it('refreshAccessToken resolves null on 401 and rejects on 500', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } }));
    await expect(refreshAccessToken()).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(json(500, { error: { code: 'INTERNAL', message: 'boom' } }));
    await expect(refreshAccessToken()).rejects.toMatchObject({ status: 500 });
  });

  it('does not loop: a second 401 after a successful refresh throws without logging out', async () => {
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } }))
      .mockResolvedValueOnce(json(200, { data: { accessToken: 'new' } }))
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'still no' } }));
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onUnauth).not.toHaveBeenCalled();
  });

  it('throws 401 and clears the token when refresh fails', async () => {
    setAccessToken('old');
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } }))
      .mockResolvedValueOnce(json(401, { error: { code: 'UNAUTHENTICATED', message: 'expired' } }));
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBeNull();
    expect(onUnauth).toHaveBeenCalled();
  });

  it('does not try to refresh for login failures', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Wrong' } }));
    await expect(apiFetch('/api/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('serialises object bodies as JSON', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { data: 1 }));
    await apiFetch('/api/x', { method: 'POST', body: { a: 1 } });
    const init = fetchMock.mock.calls[0][1];
    expect(init.body).toBe('{"a":1}');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  });
});

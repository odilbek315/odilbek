import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBody } from '../src/payload';
import { start } from '../src/tracker';

const origPush = history.pushState;
const origReplace = history.replaceState;

function script(attrs: Record<string, string>): HTMLScriptElement {
  const s = document.createElement('script');
  s.src = 'https://stats.example.org/tracker.js';
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  return s;
}

function readBlob(b: Blob): Promise<string> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.readAsText(b);
  });
}

let beacon: ReturnType<typeof vi.fn>;

async function sent(i: number) {
  const [url, blob] = beacon.mock.calls[i] as [string, Blob];
  return { url, type: blob.type, body: JSON.parse(await readBlob(blob)) };
}

beforeEach(() => {
  beacon = vi.fn(() => true);
  Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true, writable: true });
  Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true });
  localStorage.clear();
  history.replaceState(null, '', '/start?x=1#h');
  delete (window as { pa?: unknown }).pa;
});

afterEach(() => {
  history.pushState = origPush;
  history.replaceState = origReplace;
  vi.useRealTimers();
});

describe('tracker hardening', () => {
  it('sends only the referrer origin (document.referrer and SPA previous URL)', async () => {
    Object.defineProperty(document, 'referrer', { value: 'https://ref.example.net/a/b?token=secret#x', configurable: true });
    start(script({ 'data-site-id': 'pa_abc' }));
    expect((await sent(0)).body.r).toBe('https://ref.example.net');
    history.replaceState(null, '', '/tok?token=abc');
    history.pushState(null, '', '/next');
    const m = await sent(1);
    expect(new URL(m.body.r).origin).toBe(location.origin);
    expect(m.body.r).toBe(location.origin);
    expect(m.body.r).not.toContain('token');
    Object.defineProperty(document, 'referrer', { value: '', configurable: true });
  });

  it('keeps the body under 2048 bytes: drops props, then the URL query', async () => {
    history.replaceState(null, '', '/p?' + 'q'.repeat(1000));
    start(script({ 'data-site-id': 'pa_abc' }));
    const props: Record<string, string> = {};
    for (let i = 0; i < 10; i++) props['k' + i] = 'é'.repeat(100);
    window.pa('big', { props });
    const m1 = (beacon.mock.calls[1] as [string, Blob])[1];
    expect(m1.size).toBeLessThan(2048);
    expect((await sent(1)).body.p).toBeUndefined();
  });

  it('buildBody truncates the URL to scheme+host+path when still over 2048 bytes without props', () => {
    const url = 'http://a.example.com/long/path?' + 'é'.repeat(1000);
    const body = buildBody('pa_abc', 'pageview', url, '');
    expect(new TextEncoder().encode(body).length).toBeLessThan(2048);
    expect(JSON.parse(body).u).toBe('http://a.example.com/long/path');
    });

  it('buildBody keeps utm_* params when trimming a long URL, (second stage is a defensive fallback)', () => {
    const junk = '&junk=' + '漢'.repeat(1000);
    const kept = JSON.parse(buildBody('pa_abc', 'pageview', 'http://a.example.com/p?utm_source=nl&utm_medium=email' + junk, ''));
    expect(kept.u).toBe('http://a.example.com/p?utm_source=nl&utm_medium=email');
    const huge = JSON.parse(buildBody('pa_abc', 'pageview', 'http://a.example.com/p?utm_source=' + '漢'.repeat(1000), ''));
    expect(huge.u.length).toBeLessThanOrEqual(1024);
    expect(huge.u.startsWith('http://a.example.com/p?utm_source=')).toBe(true);
  });

  it('no-ops with a warning for a src-less script without data-api', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = document.createElement('script');
    s.setAttribute('data-site-id', 'pa_abc');
    expect(() => start(s)).not.toThrow();
    expect(warn).toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('loading twice does not double-patch history', () => {
    start(script({ 'data-site-id': 'pa_abc' }));
    start(script({ 'data-site-id': 'pa_abc' }));
    history.pushState(null, '', '/once');
    expect(beacon).toHaveBeenCalledTimes(2);
  });
});

describe('tracker', () => {
  it('sends a pageview built from the script attributes', async () => {
    start(script({ 'data-site-id': 'pa_abc', 'data-api': 'https://api.example.org/api/track' }));
    expect(beacon).toHaveBeenCalledTimes(1);
    const m = await sent(0);
    expect(m.url).toBe('https://api.example.org/api/track');
    expect(m.type).toBe('text/plain');
    expect(m.body.s).toBe('pa_abc');
    expect(m.body.n).toBe('pageview');
    expect(m.body.u).toBe(location.href);
    expect(m.body.r).toBeNull();
    expect(typeof m.body.w).toBe('number');
    expect(m.body.p).toBeUndefined();
  });

  it('defaults api to the script origin + /api/track', async () => {
    start(script({ 'data-site-id': 'pa_abc' }));
    expect((await sent(0)).url).toBe('https://stats.example.org/api/track');
  });

  it('is a no-op with a warning when data-site-id is missing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    start(script({}));
    expect(warn).toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('pushState to a new path sends one pageview; same path sends none', async () => {
    start(script({ 'data-site-id': 'pa_abc' }));
    history.pushState(null, '', '/other');
    expect(beacon).toHaveBeenCalledTimes(2);
    const m = await sent(1);
    expect(new URL(m.body.u).pathname).toBe('/other');
    expect(m.body.r).toBe(location.origin);
    history.pushState(null, '', '/other?q=2');
    history.replaceState(null, '', '/other#z');
    expect(beacon).toHaveBeenCalledTimes(2);
  });

  it('replaceState to a new path after the dedupe window sends a pageview', () => {
    start(script({ 'data-site-id': 'pa_abc' }));
    history.pushState(null, '', '/a');
    vi.useFakeTimers();
    vi.advanceTimersByTime(2000);
    history.replaceState(null, '', '/b');
    expect(beacon).toHaveBeenCalledTimes(3);
  });

  it('dedupes pageviews of the same path within 1 s', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    start(script({ 'data-site-id': 'pa_abc' }));
    history.pushState(null, '', '/a');
    history.pushState(null, '', '/');
    history.pushState(null, '', '/a');
    // /start -> /a -> / -> /a within 1 s: second /a suppressed
    expect(beacon).toHaveBeenCalledTimes(3);
  });

  it('custom events with props via window.pa', async () => {
    start(script({ 'data-site-id': 'pa_abc' }));
    window.pa('signup', { props: { plan: 'pro', n: 3, ok: true } });
    const m = await sent(1);
    expect(m.body.n).toBe('signup');
    expect(m.body.p).toEqual({ plan: 'pro', n: 3, ok: true });
  });

  it('processes calls queued in a pre-existing window.pa.q', async () => {
    const stub = Object.assign(() => {}, { q: [['early', { props: { a: 'b' } }]] });
    (window as unknown as { pa: unknown }).pa = stub;
    start(script({ 'data-site-id': 'pa_abc' }));
    expect(beacon).toHaveBeenCalledTimes(2);
    expect((await sent(1)).body.n).toBe('early');
  });

  it('truncates fields to limits', async () => {
    start(script({ 'data-site-id': 'pa_abc' }));
    const props: Record<string, string> = {};
    for (let i = 0; i < 15; i++) props[i + 'k'.repeat(50)] = 'v'.repeat(300);
    window.pa('e'.repeat(200), { props });
    const m = await sent(1);
    expect(m.body.n).toHaveLength(64);
    const keys = Object.keys(m.body.p);
    expect(keys).toHaveLength(10);
    expect(keys.every((k) => k.length <= 40)).toBe(true);
    expect(Object.values(m.body.p as Record<string, string>).every((v) => v.length === 100)).toBe(true);
  });

  it('truncates u to 1024 chars', async () => {
    history.replaceState(null, '', '/p?' + 'a'.repeat(3000));
    start(script({ 'data-site-id': 'pa_abc' }));
    expect((await sent(0)).body.u.length).toBeLessThanOrEqual(1024);
  });

  it('skips when navigator.webdriver is true', () => {
    Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
    start(script({ 'data-site-id': 'pa_abc' }));
    expect(beacon).not.toHaveBeenCalled();
  });

  it('skips when localStorage.pa_ignore is "true"', () => {
    localStorage.setItem('pa_ignore', 'true');
    start(script({ 'data-site-id': 'pa_abc' }));
    expect(beacon).not.toHaveBeenCalled();
  });

  it('falls back to fetch when sendBeacon is missing', async () => {
    Object.defineProperty(navigator, 'sendBeacon', { value: undefined, configurable: true, writable: true });
    const f = vi.fn(() => Promise.resolve(new Response(null, { status: 202 })));
    vi.stubGlobal('fetch', f);
    start(script({ 'data-site-id': 'pa_abc' }));
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://stats.example.org/api/track');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('text/plain');
    expect(JSON.parse(init.body as string).s).toBe('pa_abc');
    vi.unstubAllGlobals();
  });

  it('falls back to fetch when sendBeacon returns false', () => {
    beacon.mockReturnValue(false);
    const f = vi.fn(() => Promise.resolve(new Response(null, { status: 202 })));
    vi.stubGlobal('fetch', f);
    start(script({ 'data-site-id': 'pa_abc' }));
    expect(f).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('does not write cookies or localStorage', () => {
    const set = vi.spyOn(Storage.prototype, 'setItem');
    start(script({ 'data-site-id': 'pa_abc' }));
    window.pa('x');
    expect(set).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
    set.mockRestore();
  });
});

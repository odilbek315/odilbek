import { buildPayload } from './payload';

declare global {
  interface Window {
    pa: PaFn;
  }
}

type PaFn = ((name: string, options?: { props?: Record<string, string | number | boolean> }) => void) & {
  q?: unknown[][];
};

export function start(script: HTMLScriptElement | null): void {
  const siteId = script && script.getAttribute('data-site-id');
  if (!script || !siteId) {
    console.warn('[pa] data-site-id is missing; tracking disabled');
    return;
  }
  const api = script.getAttribute('data-api') || new URL(script.src).origin + '/api/track';
  const queued = window.pa && window.pa.q;

  let ignore = navigator.webdriver || location.protocol === 'file:';
  try {
    if (localStorage.getItem('pa_ignore') === 'true') ignore = true;
  } catch (e) {
    // storage blocked: not ignored
  }

  const send = (name: string, props?: unknown, referrer?: string): void => {
    if (ignore) return;
    const body = JSON.stringify(buildPayload(siteId, name, location.href, referrer ?? document.referrer, props));
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(api, new Blob([body], { type: 'text/plain' }))) return;
    } catch (e) {
      // fall through to fetch
    }
    try {
      fetch(api, {
        method: 'POST',
        body,
        keepalive: true,
        headers: { 'Content-Type': 'text/plain' },
        credentials: 'omit',
      }).catch(() => {});
    } catch (e) {
      // never break the host page
    }
  };

  const pa: PaFn = (name, options) => send(name, options && options.props);
  window.pa = pa;
  if (ignore) return;

  let lastPath = location.pathname;
  let lastHref = location.href;
  const seen: Record<string, number> = { [lastPath]: Date.now() };
  send('pageview');

  const onNav = (): void => {
    const path = location.pathname;
    if (path === lastPath) return;
    const now = Date.now();
    const prevHref = lastHref;
    lastPath = path;
    lastHref = location.href;
    if (now - (seen[path] || -Infinity) < 1000) return;
    seen[path] = now;
    send('pageview', undefined, prevHref);
  };
  for (const m of ['pushState', 'replaceState'] as const) {
    const orig = history[m];
    history[m] = function (this: History, ...args: Parameters<History['pushState']>) {
      const r = orig.apply(this, args);
      onNav();
      return r;
    };
  }
  addEventListener('popstate', onNav);

  if (queued) for (const c of queued) pa(c[0] as string, c[1] as { props?: Record<string, string> });
}

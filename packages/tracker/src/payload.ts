export type Props = Record<string, string | number | boolean>;

export interface Payload {
  s: string;
  n: string;
  u: string;
  r: string | null;
  w: number;
  p?: Props;
}

/** Limits mirror the server schema (see docs/TRACKING.md). */
export function cleanProps(props: unknown): Props | undefined {
  if (!props || typeof props !== 'object') return undefined;
  const out: Props = {};
  let count = 0;
  for (const key of Object.keys(props)) {
    if (count >= 10) break;
    const v = (props as Record<string, unknown>)[key];
    if (typeof v === 'string') out[key.slice(0, 40)] = v.slice(0, 100);
    else if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) out[key.slice(0, 40)] = v;
    else continue;
    count++;
  }
  return count ? out : undefined;
}

const byteLen = (s: string): number => new TextEncoder().encode(s).length;
const MAX_BODY = 2047;

/** Only scheme://host is sent as referrer (the server uses the host only); avoids leaking query tokens. */
export function referrerOrigin(ref: string): string {
  try {
    const u = new URL(ref);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : '';
  } catch (e) {
    return '';
  }
}

/** Serialized JSON body, kept under 2048 bytes: drop props first, then the URL query. */
export function buildBody(siteId: string, name: string, url: string, referrer: string, props?: unknown): string {
  const payload: Payload = {
    s: siteId,
    n: String(name).slice(0, 64),
    u: url.slice(0, 1024),
    r: referrerOrigin(referrer).slice(0, 1024) || null,
    w: Math.round(window.innerWidth || screen.width || 0),
  };
  const p = cleanProps(props);
  if (p) payload.p = p;
  let body = JSON.stringify(payload);
  if (byteLen(body) > MAX_BODY && payload.p) {
    delete payload.p;
    body = JSON.stringify(payload);
  }
  if (byteLen(body) > MAX_BODY) {
    try {
      const l = new URL(url);
      payload.u = (l.origin + l.pathname).slice(0, 1024);
    } catch (e) {
      payload.u = payload.u.split('?')[0] as string;
    }
    body = JSON.stringify(payload);
  }
  return body;
}

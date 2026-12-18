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

/** Serialized JSON body, kept under 2048 bytes: drop props first, then the URL query (utm_* kept first). */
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
    // keep origin + path + utm_* (campaign attribution), then drop the query entirely
    let base = payload.u.split('?')[0] as string;
    let utm = '';
    try {
      const l = new URL(url);
      base = l.origin + l.pathname;
      const keep = new URLSearchParams();
      l.searchParams.forEach((v, k) => {
        if (k.indexOf('utm_') === 0) keep.append(k, v);
      });
      utm = keep.toString();
    } catch (e) {
      // keep base only
    }
    for (const u of utm ? [base + '?' + utm, base] : [base]) {
      payload.u = u.slice(0, 1024);
      body = JSON.stringify(payload);
      if (byteLen(body) <= MAX_BODY) break;
    }
  }
  return body;
}

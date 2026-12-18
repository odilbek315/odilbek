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

export function buildPayload(siteId: string, name: string, url: string, referrer: string, props?: unknown): Payload {
  const payload: Payload = {
    s: siteId,
    n: String(name).slice(0, 64),
    u: url.slice(0, 1024),
    r: referrer ? referrer.slice(0, 1024) : null,
    w: Math.round(window.innerWidth || screen.width || 0),
  };
  const p = cleanProps(props);
  if (p) payload.p = p;
  return payload;
}

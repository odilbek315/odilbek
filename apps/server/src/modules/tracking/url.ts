export interface Utm {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  term: string | null;
  content: string | null;
}

/** Pathname only: no query/hash, trailing slashes removed (root stays "/"), max 512 chars. */
export function normalizePath(url: string): string {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return '/';
  }
  path = path.replace(/\/+$/, '');
  return (path === '' ? '/' : path).slice(0, 512);
}

export function extractUtm(url: string): Utm {
  let params: URLSearchParams;
  try {
    params = new URL(url).searchParams;
  } catch {
    params = new URLSearchParams();
  }
  const get = (k: string): string | null => params.get(k)?.trim().slice(0, 200) || null;
  return {
    source: get('utm_source'),
    medium: get('utm_medium'),
    campaign: get('utm_campaign'),
    term: get('utm_term'),
    content: get('utm_content'),
  };
}

/** Lowercase hostname without a leading "www."; null when not parseable. */
export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

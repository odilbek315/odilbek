import { randomInt } from 'node:crypto';
import { z } from 'zod';

const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Reduces user input (URL or hostname) to a bare lowercase hostname: strips scheme, credentials-free
 * path/query/hash, port, trailing dot and a leading `www.`. Rejects IP literals; `localhost` is
 * accepted, any other name needs at least one dot. Throws Error on invalid input.
 */
export function normalizeDomain(input: string): string {
  let s = input.trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#]/, 1)[0] ?? '';
  if (s === '' || s.includes('@') || s.startsWith('[')) throw new Error('Invalid domain');
  s = s.replace(/:\d*$/, '');
  s = s.replace(/\.$/, '');
  s = s.replace(/^www\./, '');
  if (s.length === 0 || s.length > 253) throw new Error('Invalid domain');
  const labels = s.split('.');
  if (!labels.every((l) => l.length <= 63 && LABEL.test(l))) throw new Error('Invalid domain');
  if (/^\d+$/.test(labels[labels.length - 1] ?? '')) throw new Error('IP addresses are not allowed');
  if (s !== 'localhost' && labels.length < 2) throw new Error('Invalid domain');
  return s;
}

/** Zod wrapper around normalizeDomain. */
export const domainSchema = z.string().transform((value, ctx) => {
  try {
    return normalizeDomain(value);
  } catch {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid domain' });
    return z.NEVER;
  }
});

/** Normalizes the list, drops duplicates and entries equal to the primary domain. */
export const allowedDomainsSchema = z.array(domainSchema).max(20);

export function cleanAllowedDomains(primary: string, list: string[]): string[] {
  return [...new Set(list)].filter((d) => d !== primary);
}

/** True when host equals, or is a subdomain of, the primary or any allowed domain. */
export function isHostAllowed(host: string, website: { domain: string; allowedDomains: string[] }): boolean {
  const h = host.trim().toLowerCase().replace(/\.$/, '');
  if (h === '') return false;
  return [website.domain, ...website.allowedDomains].some((d) => h === d || h.endsWith(`.${d}`));
}

export function generateTrackingId(): string {
  let id = 'pa_';
  for (let i = 0; i < 16; i++) id += BASE62[randomInt(BASE62.length)];
  return id;
}

export function buildSnippet(trackingId: string, publicUrl: string): string {
  const base = publicUrl.replace(/\/+$/, '');
  return `<script defer data-site-id="${trackingId}" data-api="${base}/api/track" src="${base}/tracker.js"></script>`;
}

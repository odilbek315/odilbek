import { createHmac } from 'node:crypto';

/**
 * Pseudonymous visitor id: HMAC-SHA256(secret, websiteId|ip|ua), first 32 hex chars.
 * Stable per website, not linkable across websites; raw IP/UA are never stored.
 */
export function computeVisitorId(secret: string, websiteId: string, ip: string, userAgent: string): string {
  return createHmac('sha256', secret).update(`${websiteId}|${ip}|${userAgent}`).digest('hex').slice(0, 32);
}

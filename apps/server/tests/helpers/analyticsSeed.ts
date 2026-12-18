import { prisma } from '../../src/lib/prisma';
import { ingestEvent } from '../../src/modules/tracking/tracking.service';

export const NOW = new Date('2026-12-18T12:00:00Z');
export const clock = () => NOW;

export const UA = {
  chromeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 13; Mobile; rv:120.0) Gecko/120.0 Firefox/120.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
};

export interface Hit {
  site: { id: string; domain: string };
  ip: string;
  ua: string;
  at: string;
  path: string;
  name?: string;
  referrer?: string | null;
  width?: number;
  host?: string;
}

/** Ingests one event through the real pipeline with an injected clock. */
export async function hit(h: Hit) {
  return ingestEvent(
    {
      website: { id: h.site.id, domain: h.site.domain, allowedDomains: [] },
      name: h.name ?? 'pageview',
      url: `https://${h.host ?? h.site.domain}${h.path}`,
      referrer: h.referrer ?? null,
      screenWidth: h.width ?? 1440,
      ip: h.ip,
      userAgent: h.ua,
    },
    new Date(h.at),
  );
}

/**
 * Fixed dataset (clock NOW = 2026-12-18T12:00Z):
 *  A  chrome/win desktop, 3 sessions: 12-12 [/ (google), /pricing, /pricing/a], 12-14 [/blog utm], 12-17 [/]
 *  B  firefox/android mobile, 12-18 09:00 [/pricing (facebook), /signup, signup event]
 *  C  safari/mac tablet, 12-18 11:57 [/pricing]
 *  D  chrome/win desktop, 12-18 11:50 [/]
 */
export async function seedAnalytics(site: { id: string; domain: string }) {
  const a = { site, ip: '198.51.100.1', ua: UA.chromeWin };
  await hit({ ...a, at: '2026-12-12T10:00:00Z', path: '/', referrer: 'https://www.google.com/search?q=x' });
  await hit({ ...a, at: '2026-12-12T10:01:00Z', path: '/pricing' });
  await hit({ ...a, at: '2026-12-12T10:02:00Z', path: '/pricing/a' });
  await hit({ ...a, at: '2026-12-14T10:00:00Z', path: '/blog?utm_source=news&utm_medium=email&utm_campaign=dec' });
  await hit({ ...a, at: '2026-12-17T10:00:00Z', path: '/' });
  const b = { site, ip: '198.51.100.2', ua: UA.firefoxAndroid, width: 400 };
  await hit({ ...b, at: '2026-12-18T09:00:00Z', path: '/pricing', referrer: 'https://www.facebook.com/' });
  await hit({ ...b, at: '2026-12-18T09:00:30Z', path: '/signup' });
  await hit({ ...b, at: '2026-12-18T09:01:00Z', path: '/signup', name: 'signup' });
  await hit({ site, ip: '198.51.100.3', ua: UA.safariMac, width: 800, at: '2026-12-18T11:57:00Z', path: '/pricing' });
  await hit({ site, ip: '198.51.100.4', ua: UA.chromeWin, at: '2026-12-18T11:50:00Z', path: '/' });
  await prisma.goal.createMany({
    data: [
      { websiteId: site.id, name: 'Pricing', type: 'PAGEVIEW', pathPattern: '/pricing' },
      { websiteId: site.id, name: 'Blog', type: 'PAGEVIEW', pathPattern: '/blog*' },
      { websiteId: site.id, name: 'Signup', type: 'EVENT', eventName: 'signup' },
    ],
  });
}

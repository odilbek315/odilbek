export type SourceType = 'DIRECT' | 'SEARCH' | 'SOCIAL' | 'REFERRAL' | 'CAMPAIGN';

const SEARCH: Record<string, string> = {
  google: 'Google', bing: 'Bing', yandex: 'Yandex', duckduckgo: 'DuckDuckGo',
  yahoo: 'Yahoo', baidu: 'Baidu', ecosia: 'Ecosia',
};
// Matched against registrable-ish labels (everything but the TLD), so google.co.uk and l.facebook.com work.
const SOCIAL: Record<string, string> = {
  facebook: 'Facebook', instagram: 'Instagram', telegram: 'Telegram', twitter: 'Twitter',
  linkedin: 'LinkedIn', youtube: 'YouTube', reddit: 'Reddit', tiktok: 'TikTok', vk: 'VK',
};
const SOCIAL_HOSTS: Record<string, string> = { 't.me': 'Telegram', 'x.com': 'Twitter', 't.co': 'Twitter' };

const strip = (h: string): string => h.trim().toLowerCase().replace(/^www\./, '');

export function classifySource(
  referrerHost: string | null,
  utm: { source: string | null },
  pageHost: string,
): { sourceType: SourceType; sourceName: string | null } {
  if (utm.source) return { sourceType: 'CAMPAIGN', sourceName: utm.source };
  const host = referrerHost ? strip(referrerHost) : '';
  if (host === '' || host === strip(pageHost)) return { sourceType: 'DIRECT', sourceName: null };

  for (const [h, name] of Object.entries(SOCIAL_HOSTS)) {
    if (host === h || host.endsWith(`.${h}`)) return { sourceType: 'SOCIAL', sourceName: name };
  }
  const labels = host.split('.').slice(0, -1);
  for (const l of labels) {
    if (SEARCH[l]) return { sourceType: 'SEARCH', sourceName: SEARCH[l] };
    if (SOCIAL[l]) return { sourceType: 'SOCIAL', sourceName: SOCIAL[l] };
  }
  return { sourceType: 'REFERRAL', sourceName: host };
}

export type Device = 'mobile' | 'tablet' | 'desktop';

export function parseUserAgent(ua: string): { browser: string; os: string } {
  let browser = 'Other';
  if (/Edg(e|A|iOS)?\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser\//.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\/|CriOS\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = 'Safari';

  let os = 'Other';
  if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/Linux|X11/.test(ua)) os = 'Linux';
  return { browser, os };
}

export function deviceFromWidth(width: number): Device {
  if (width < 576) return 'mobile';
  if (width < 992) return 'tablet';
  return 'desktop';
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview/i;
export const isBot = (ua: string): boolean => BOT.test(ua);

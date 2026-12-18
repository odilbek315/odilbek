import { intlLocale, t } from '@/i18n';

const DASH = '—';

/** Intl formatters are costly to build; cache them per (locale, options). */
const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

function numberFormat(options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const locale = intlLocale();
  const id = `n|${locale}|${JSON.stringify(options ?? {})}`;
  let f = cache.get(id) as Intl.NumberFormat | undefined;
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, options);
    } catch {
      f = new Intl.NumberFormat('en-US', options);
    }
    cache.set(id, f);
  }
  return f;
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const locale = intlLocale();
  const id = `d|${locale}|${JSON.stringify(options)}`;
  let f = cache.get(id) as Intl.DateTimeFormat | undefined;
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(locale, options);
    } catch {
      f = new Intl.DateTimeFormat('en-US', options);
    }
    cache.set(id, f);
  }
  return f;
}

/** Seconds -> "Xm Ys" (localized units); null -> em dash. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return DASH;
  const s = Math.max(0, Math.round(seconds));
  return t('format.duration', { m: Math.floor(s / 60), s: s % 60 });
}

/** Percent value (already 0-100) -> "42.5%" / "42,5%"; null -> em dash. */
export function formatPercent(value: number | null): string {
  return value === null ? DASH : `${numberFormat({ maximumFractionDigits: 2 }).format(value)}%`;
}

export function formatNumber(value: number): string {
  return numberFormat().format(value);
}

/** 1234 -> "1.2K" / "1,2 ming"; pair with `formatNumber` in a `title` for the exact value. */
export function formatCompact(value: number): string {
  return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** Formats a date in the active locale. Always UTC: the server buckets by UTC day/hour. */
export function formatDate(value: string | number | Date, options: Omit<Intl.DateTimeFormatOptions, 'timeZone'>): string {
  return dateFormat({ ...options, timeZone: 'UTC' }).format(new Date(value));
}

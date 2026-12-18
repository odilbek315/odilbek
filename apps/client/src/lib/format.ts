import { getLocale, intlLocale, t, type Locale } from '@/i18n';

const DASH = '—';

// ---- fallback when the runtime has no CLDR data for a locale ----

/**
 * Built-in patterns (taken from CLDR) for runtimes whose Intl lacks a locale's data. Chromium, for one, ships no
 * Uzbek data: `Intl` accepts "uz-Latn-UZ" but formats with root data ("M12 5", "1,234.5").
 */
export interface FormatFallback {
  decimal: string;
  group: string;
  /** en-US compact suffix -> localized suffix (with its leading space). */
  compact: Record<string, string>;
  monthsShort: readonly string[];
  /** `{day}`, `{month}`, `{year}` templates. */
  dayMonth: string;
  dayMonthYear: string;
}

const FALLBACKS: Partial<Record<Locale, FormatFallback>> = {
  uz: {
    decimal: ',',
    group: ' ',
    compact: { K: ' ming', M: ' mln', B: ' mlrd', T: ' trln' },
    monthsShort: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'],
    dayMonth: '{day}-{month}',
    dayMonthYear: '{day}-{month}, {year}',
  },
};

export function fallbackFor(locale: Locale): FormatFallback | undefined {
  return FALLBACKS[locale];
}

/** Root-locale month names come out as "M01".."M12". */
export function looksLikeRootData(month: string): boolean {
  return /^M\d{1,2}$/.test(month.trim());
}

const dataCache = new Map<string, boolean>();
/** Whether `Intl` has real data for this tag (not just the root-locale fallback). */
export function hasIntlData(tag: string): boolean {
  let ok = dataCache.get(tag);
  if (ok === undefined) {
    try {
      ok = !looksLikeRootData(new Intl.DateTimeFormat(tag, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 15)));
    } catch {
      ok = false;
    }
    dataCache.set(tag, ok);
  }
  return ok;
}

/** Formats with en-US data, then swaps in the locale's separators and compact suffixes. */
export function fallbackNumber(value: number, fb: FormatFallback, options?: Intl.NumberFormatOptions): string {
  const raw = new Intl.NumberFormat('en-US', options).format(value);
  const m = /^(.*?)([KMBT])$/.exec(raw);
  const [num, suffix] = m ? [m[1]!, fb.compact[m[2]!] ?? m[2]!] : [raw, ''];
  return num.replace(/[,.]/g, (c) => (c === ',' ? fb.group : fb.decimal)) + suffix;
}

/** Day + short month (+ year), always in UTC. */
export function fallbackDay(date: Date, fb: FormatFallback, withYear: boolean): string {
  const vars: Record<string, string> = {
    day: String(date.getUTCDate()),
    month: fb.monthsShort[date.getUTCMonth()]!,
    year: String(date.getUTCFullYear()),
  };
  return (withYear ? fb.dayMonthYear : fb.dayMonth).replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

/** The fallback to use for the active locale, or undefined when Intl can do it properly. */
function activeFallback(): FormatFallback | undefined {
  const fb = FALLBACKS[getLocale()];
  return fb && !hasIntlData(intlLocale()) ? fb : undefined;
}

// ---- Intl formatters (cached per locale + options) ----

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

function number(value: number, options?: Intl.NumberFormatOptions): string {
  const fb = activeFallback();
  return fb ? fallbackNumber(value, fb, options) : numberFormat(options).format(value);
}

// ---- public API ----

/** Seconds -> "Xm Ys" (localized units); null -> em dash. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return DASH;
  const s = Math.max(0, Math.round(seconds));
  return t('format.duration', { m: Math.floor(s / 60), s: s % 60 });
}

/** Percent value (already 0-100) -> "42.5%" / "42,5%"; null -> em dash. */
export function formatPercent(value: number | null): string {
  return value === null ? DASH : `${number(value, { maximumFractionDigits: 2 })}%`;
}

export function formatNumber(value: number): string {
  return number(value);
}

/** 1234 -> "1.2K" / "1,2 ming"; pair with `formatNumber` in a `title` for the exact value. */
export function formatCompact(value: number): string {
  return number(value, { notation: 'compact', maximumFractionDigits: 1 });
}

/** "Mar 5" / "5-mar" (or with the year), in the active locale. Always UTC: the server buckets by UTC day. */
export function formatDay(value: string | number | Date, withYear = false): string {
  const date = new Date(value);
  const fb = activeFallback();
  if (fb) return fallbackDay(date, fb, withYear);
  return dateFormat({ month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(date);
}

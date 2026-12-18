import { en, type MessageKey } from './en';
import { uz } from './uz';

export type { MessageKey };
export type MessageVars = Record<string, string | number>;

/**
 * Supported UI languages. To add one: create `<code>.ts` typed `Record<MessageKey, string>`,
 * register it in DICTIONARIES and LOCALES below (see docs/ARCHITECTURE.md, "Localization").
 */
export type Locale = 'en' | 'uz';

export interface LocaleInfo {
  code: Locale;
  /** Short label for compact controls ("EN"). */
  short: string;
  /** Name of the language in that language ("O'zbekcha"). */
  nativeName: string;
  /** BCP 47 tags passed to `Intl`, most specific first. */
  intl: string[];
}

export const LOCALES: readonly LocaleInfo[] = [
  { code: 'en', short: 'EN', nativeName: 'English', intl: ['en-US'] },
  { code: 'uz', short: 'UZ', nativeName: "O'zbekcha", intl: ['uz-Latn-UZ', 'uz-Latn', 'uz'] },
];

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { en, uz };

export const LOCALE_STORAGE_KEY = 'pa-locale';

function isLocale(v: unknown): v is Locale {
  return v === 'en' || v === 'uz';
}

/** Saved choice wins; else a browser language starting with "uz"; else English. */
export function detectLocale(saved: string | null | undefined, navigatorLanguage: string | null | undefined): Locale {
  if (isLocale(saved)) return saved;
  if (navigatorLanguage && navigatorLanguage.toLowerCase().startsWith('uz')) return 'uz';
  return 'en';
}

export function readInitialLocale(): Locale {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode / blocked) */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language : undefined;
  return detectLocale(saved, nav);
}

// ---- store (read by t() and subscribed to by React via useSyncExternalStore) ----

let current: Locale = readInitialLocale();
const listeners = new Set<() => void>();

function applyDocumentLang(locale: Locale) {
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}
applyDocumentLang(current);

export function getLocale(): Locale {
  return current;
}

export function setLocale(next: Locale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  applyDocumentLang(next);
  if (next === current) return;
  current = next;
  for (const l of listeners) l();
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const intlCache = new Map<Locale, string>();

/** The BCP 47 tag `Intl` should use for the active locale (first one this runtime supports). */
export function intlLocale(locale: Locale = current): string {
  const cached = intlCache.get(locale);
  if (cached) return cached;
  const tags = LOCALES.find((l) => l.code === locale)?.intl ?? ['en-US'];
  let chosen = 'en-US';
  try {
    chosen = Intl.NumberFormat.supportedLocalesOf(tags)[0] ?? 'en-US';
  } catch {
    /* Intl without locale data: keep the English fallback */
  }
  intlCache.set(locale, chosen);
  return chosen;
}

// ---- messages ----

/** Replaces `{name}` placeholders. Unknown placeholders are left untouched. */
export function formatMessage(message: string, vars?: MessageVars): string {
  if (!vars) return message;
  return message.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

export function isMessageKey(value: string): value is MessageKey {
  return Object.prototype.hasOwnProperty.call(en, value);
}

/** Translate a message key in the active locale (falls back to English, then to the key itself). */
export function t(key: MessageKey, vars?: MessageVars): string {
  const message = (DICTIONARIES[current] as Record<string, string>)[key] ?? (en as Record<string, string>)[key];
  return message === undefined ? key : formatMessage(message, vars);
}

/** Validation schemas store message keys; translate them at display time so they follow the active locale. */
export function translateMaybe(message: string | undefined): string | undefined {
  return message !== undefined && isMessageKey(message) ? t(message) : message;
}

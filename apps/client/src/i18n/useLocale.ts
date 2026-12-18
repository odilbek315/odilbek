import { useSyncExternalStore } from 'react';
import { getLocale, setLocale, subscribeLocale, type Locale } from './index';

export interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

/**
 * Active locale + setter; re-renders the calling component on a switch. App.tsx calls it at the root, so the whole
 * tree re-renders and plain `t()` calls pick up the new language. Anything memoized (React.memo, useMemo,
 * useCallback) that calls `t()` or a formatter must list `useLocale().locale` as a dependency.
 */
export function useLocale(): LocaleState {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return { locale, setLocale };
}

import { Fragment, cloneElement, createElement, isValidElement, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { getLocale, setLocale, subscribeLocale, type Locale } from './index';

export interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

/** Active locale + setter. Subscribes the calling component; works with or without LocaleProvider. */
export function useLocale(): LocaleState {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return { locale, setLocale };
}

/**
 * Returns a structurally identical copy of a JSX tree with fresh element objects (same types, keys and refs,
 * so nothing remounts). React skips re-rendering an element it has seen before; fresh elements defeat that
 * bail-out all the way down, including through components that only forward `children` or element props.
 */
function refresh(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(refresh);
  if (!isValidElement(node)) return node;
  const el = node as ReactElement<Record<string, unknown>>;
  const next: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(el.props)) {
    if (name !== 'children' && (isValidElement(value) || (Array.isArray(value) && value.some(isValidElement))))
      next[name] = refresh(value as ReactNode);
  }
  const children = el.props.children as ReactNode;
  if (children === undefined) return cloneElement(el, next);
  // Static JSX siblings arrive as an array; pass them back as separate arguments so React keeps treating them
  // as static children (no key warnings). Real `.map()` arrays stay arrays and keep their own keys.
  return Array.isArray(children) ? cloneElement(el, next, ...children.map(refresh)) : cloneElement(el, next, refresh(children));
}

/**
 * Re-renders the whole tree when the locale changes, so every plain `t()` call picks up the new language
 * without a reload or remount (form state, focus and queries survive). Mount it once at the root.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  useLocale();
  return Array.isArray(children) ? createElement(Fragment, null, ...children.map(refresh)) : <>{refresh(children)}</>;
}

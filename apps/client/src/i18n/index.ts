import { en, type MessageKey } from './en';

export type { MessageKey };
export type MessageVars = Record<string, string | number>;

/** Replaces `{name}` placeholders. Unknown placeholders are left untouched. */
export function formatMessage(message: string, vars?: MessageVars): string {
  if (!vars) return message;
  return message.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

/** Translate a message key (English only for now; add locales by swapping the dictionary). */
export function t(key: MessageKey, vars?: MessageVars): string {
  const message = (en as Record<string, string>)[key];
  return message === undefined ? key : formatMessage(message, vars);
}

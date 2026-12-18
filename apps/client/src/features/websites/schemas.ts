import { z } from 'zod';
import type { MessageKey } from '@/i18n';

/** Messages are i18n keys, translated at display time by <Field> so they follow the active locale. */
const k = (key: MessageKey) => key;

/** Best-effort client-side hostname check; the server normalises and is authoritative. */
export function isPlausibleDomain(input: string): boolean {
  let s = input.trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = (s.split(/[/?#]/, 1)[0] ?? '').replace(/:\d*$/, '').replace(/\.$/, '');
  if (!s || s.length > 253) return false;
  const labels = s.split('.');
  if (!labels.every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) return false;
  if (/^\d+$/.test(labels[labels.length - 1] ?? '')) return false;
  return s === 'localhost' || labels.length >= 2;
}

export function parseDomainList(text: string): string[] {
  return text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const websiteFormSchema = z.object({
  name: z.string().trim().min(1, k('validation.required')).max(100, k('validation.nameMax')),
  domain: z.string().trim().min(1, k('validation.required')).refine(isPlausibleDomain, k('validation.domain')),
  allowedDomains: z
    .string()
    .refine((v) => parseDomainList(v).every(isPlausibleDomain), k('validation.domain'))
    .refine((v) => parseDomainList(v).length <= 20, k('validation.domainsMax')),
});
export type WebsiteFormValues = z.infer<typeof websiteFormSchema>;

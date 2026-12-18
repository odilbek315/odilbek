import { z } from 'zod';
import { t } from '@/i18n';

/** Mirrors the server rules: PAGEVIEW needs a path starting with "/" and "*" only as the last character; EVENT needs an event name. */
export const goalFormSchema = z
  .object({
    name: z.string().trim().min(1, t('goals.validation.name')).max(64, t('goals.validation.name')),
    type: z.enum(['PAGEVIEW', 'EVENT']),
    pathPattern: z.string(),
    eventName: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'PAGEVIEW') {
      if (!v.pathPattern.startsWith('/')) ctx.addIssue({ code: 'custom', path: ['pathPattern'], message: t('goals.validation.pathStart') });
      else if (v.pathPattern.length > 512) ctx.addIssue({ code: 'custom', path: ['pathPattern'], message: t('goals.validation.pathMax') });
      else if (v.pathPattern.slice(0, -1).includes('*'))
        ctx.addIssue({ code: 'custom', path: ['pathPattern'], message: t('goals.validation.pathWildcard') });
    } else if (v.eventName.length < 1 || v.eventName.length > 64) {
      ctx.addIssue({ code: 'custom', path: ['eventName'], message: t('goals.validation.eventName') });
    }
  });
export type GoalFormValues = z.infer<typeof goalFormSchema>;

/** Mirrors the server: stored paths have no trailing slash, so "/pricing/" becomes "/pricing" ("/" and "/blog/*" are kept). */
export function normalizePathPattern(p: string): string {
  if (p.endsWith('*')) return p;
  const stripped = p.replace(/\/+$/, '');
  return stripped === '' ? '/' : stripped;
}

/** Request body for create (includes type) or update (type is immutable, so it is left out). */
export function goalBody(v: GoalFormValues, includeType: boolean) {
  const target = v.type === 'PAGEVIEW' ? { pathPattern: normalizePathPattern(v.pathPattern) } : { eventName: v.eventName };
  return includeType ? { name: v.name, type: v.type, ...target } : { name: v.name, ...target };
}

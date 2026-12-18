import { z } from 'zod';

/** Strips trailing slashes except for the root "/"; wildcard patterns (ending in "*") are untouched. */
export function normalizePattern(p: string): string {
  if (p.endsWith('*')) return p;
  const stripped = p.replace(/\/+$/, '');
  return stripped === '' ? '/' : stripped;
}

const name = z.string().trim().min(1).max(64);
// Starts with "/", max 512, "*" only allowed as the final character.
const pathPattern = z
  .string()
  .max(512)
  .refine((p) => p.startsWith('/'), 'Must start with "/"')
  .refine((p) => !p.slice(0, -1).includes('*'), '"*" is only allowed as the last character')
  // Stored paths never end in "/" (see normalizePath), so patterns are normalised the same way:
  // "/pricing/" -> "/pricing", "//" -> "/". A wildcard pattern such as "/blog/*" is kept as is.
  .transform(normalizePattern);
const eventName = z.string().trim().min(1).max(64);

export const createGoalBody = z.discriminatedUnion('type', [
  z.object({ name, type: z.literal('PAGEVIEW'), pathPattern }).strict(),
  z.object({ name, type: z.literal('EVENT'), eventName }).strict(),
]);

/** Goal type is immutable; only the fields valid for the goal's type may be sent. */
export const updateGoalBody = z
  .object({ name: name.optional(), pathPattern: pathPattern.optional(), eventName: eventName.optional() })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field' });

export const goalParams = z.object({ websiteId: z.string().min(1).max(64), goalId: z.string().min(1).max(64) });

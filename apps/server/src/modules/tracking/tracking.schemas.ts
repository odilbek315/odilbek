import { z } from 'zod';

const propValue = z.union([z.string().max(100), z.number().finite(), z.boolean()]);

const props = z
  .record(propValue)
  .superRefine((p, ctx) => {
    const keys = Object.keys(p);
    if (keys.length > 10) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'At most 10 props' });
    if (keys.some((k) => k.length === 0 || k.length > 40)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Prop keys must be 1-40 chars' });
    }
  });

/** Absolute http(s) URL only (rejects javascript:, data:, relative). */
const pageUrl = z
  .string()
  .max(1024)
  .refine((u) => {
    try {
      const p = new URL(u).protocol;
      return p === 'http:' || p === 'https:';
    } catch {
      return false;
    }
  }, 'Must be an absolute http(s) URL');

export const trackBody = z.object({
  s: z.string().min(1).max(64),
  n: z.string().min(1).max(64),
  u: pageUrl,
  r: z.string().max(1024).nullish(),
  w: z.number().int().min(0).max(20000),
  p: props.optional(),
});

export type TrackBody = z.infer<typeof trackBody>;

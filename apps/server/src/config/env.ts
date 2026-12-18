import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

// Load apps/server/.env without overriding variables already set (tests/CI).
loadDotenv({ path: path.resolve(__dirname, '../../.env') });

const baseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  VISITOR_HASH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  PUBLIC_URL: z.string().url().default('http://localhost:4100'),
  // "false" | "true" | hop count (e.g. "1" behind Nginx)
  TRUST_PROXY: z
    .string()
    .default('false')
    .transform((v, ctx): boolean | number => {
      if (v === 'true') return true;
      if (v === 'false' || v === '') return false;
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0) return n;
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be true, false or a non-negative integer' });
      return z.NEVER;
    }),
  RETENTION_DAYS: z.coerce.number().int().min(1).default(395),
  GEOIP_DB_PATH: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() !== '' ? v : undefined)),
  // Override location of the built tracker bundle (default: packages/tracker/dist/tracker.js)
  TRACKER_PATH: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() !== '' ? v : undefined)),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

// The shipped example files use these markers; a production server must never run with them, since a
// known JWT secret lets anyone mint access tokens for any user.
const PLACEHOLDER = /change[-_ ]?me/i;

const schema = baseSchema.superRefine((v, ctx) => {
  if (v.NODE_ENV !== 'production') return;
  for (const key of ['JWT_ACCESS_SECRET', 'VISITOR_HASH_SECRET'] as const) {
    if (PLACEHOLDER.test(v[key])) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: 'still the example placeholder; generate a random secret' });
    }
  }
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);

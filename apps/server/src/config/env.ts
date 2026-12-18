import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

// Load apps/server/.env without overriding variables already set (tests/CI).
loadDotenv({ path: path.resolve(__dirname, '../../.env') });

const schema = z.object({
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
    .transform((v): boolean | number => {
      if (v === 'true') return true;
      if (v === 'false' || v === '') return false;
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0) return n;
      throw new Error('TRUST_PROXY must be true, false or a non-negative integer');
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

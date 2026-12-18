import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

// Load test env before any module reads process.env.
config({ path: fileURLToPath(new URL('./.env.test', import.meta.url)), override: true });

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // Integration tests share one database: run files serially.
    fileParallelism: false,
    hookTimeout: 30000,
  },
});

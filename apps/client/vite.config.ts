/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';

// API the dev server proxies to (the E2E suite points it at its own API port).
const apiTarget = process.env.PA_API_PROXY_TARGET ?? 'http://localhost:4100';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  // Never inline fonts as data: URIs; the production CSP (default-src 'self', no font-src) only allows same-origin files.
  build: { assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined) },
  server: {
    port: 5173,
    proxy: {
      '/api': apiTarget,
      '/tracker.js': apiTarget,
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Playwright specs live in e2e/ and run with `npm run test:e2e`, not vitest.
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
});

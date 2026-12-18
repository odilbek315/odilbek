import { execFileSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end suite: real API (dedicated `analytics_e2e` DB, `prisma migrate deploy` on start; set E2E_DB_RESET=1 for a `migrate reset` wipe), Vite dev client on :5173
 * proxying /api + /tracker.js to the API, and a separate-origin test site on :5180.
 *
 * The API prefers port 4100 and falls back to 4102 when 4100 is taken (e.g. by a dev server); the
 * choice is stored in process.env so Playwright workers (which re-read this file) agree with it.
 */
function pickApiPort(): string {
  if (process.env.E2E_API_PORT) return process.env.E2E_API_PORT;
  const probe =
    "const s=require('net').createServer();s.once('error',()=>process.exit(1));s.listen(4100,()=>s.close(()=>process.exit(0)))";
  let port = '4102';
  try {
    execFileSync(process.execPath, ['-e', probe], { stdio: 'ignore' });
    port = '4100';
  } catch {
    // 4100 busy
  }
  process.env.E2E_API_PORT = port;
  return port;
}

const apiPort = pickApiPort();
const apiUrl = `http://localhost:${apiPort}`;

export default defineConfig({
  testDir: './e2e',
  // One shared database and one test site: run serially for determinism.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/support/start-api.mjs',
      url: `${apiUrl}/api/health`,
      env: { E2E_API_PORT: apiPort },
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'npx vite --port 5173 --strictPort',
      url: 'http://localhost:5173',
      env: { PA_API_PROXY_TARGET: apiUrl },
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: 'node e2e/support/static-site.mjs',
      url: 'http://localhost:5180/__health',
      timeout: 30_000,
      reuseExistingServer: false,
    },
  ],
});

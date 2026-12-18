import { execFileSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end suite: real API (dedicated `analytics_e2e` DB, `prisma migrate deploy` on start; set E2E_DB_RESET=1 for a `migrate reset` wipe), Vite dev client
 * proxying /api + /tracker.js to the API, and a separate-origin test site on :5180.
 *
 * The API prefers port 4100 (fallback 4102) and the client prefers 5173 (fallback 5174-5179), so the
 * suite also runs next to dev servers. The choices are stored in process.env so Playwright workers
 * (which re-read this file) and the specs agree with them.
 */
function pickPort(envKey: string, candidates: number[]): string {
  const preset = process.env[envKey];
  if (preset) return preset;
  const fallback = String(candidates[candidates.length - 1]);
  let port = fallback;
  for (const candidate of candidates) {
    // Free only if it binds on the wildcard address and on both loopbacks (a dev server may hold just one).
    const probe = `const net=require('net');const hosts=[undefined,'127.0.0.1','::1'];
      const next=(i)=>{if(i===hosts.length)process.exit(0);const s=net.createServer();
        s.once('error',(e)=>process.exit(i===2&&(e.code==='EADDRNOTAVAIL'||e.code==='EAFNOSUPPORT')?0:1));
        s.listen({port:${candidate},host:hosts[i],exclusive:true},()=>s.close(()=>next(i+1)));};next(0);`;
    try {
      execFileSync(process.execPath, ['-e', probe], { stdio: 'ignore' });
      port = String(candidate);
      break;
    } catch {
      // busy, try the next one
    }
  }
  process.env[envKey] = port;
  return port;
}

const apiPort = pickPort('E2E_API_PORT', [4100, 4102]);
const apiUrl = `http://localhost:${apiPort}`;
const clientPort = pickPort('E2E_CLIENT_PORT', [5173, 5174, 5175, 5176, 5177, 5178, 5179]);
const clientUrl = `http://localhost:${clientPort}`;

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
    baseURL: clientUrl,
    trace: 'retain-on-failure',
    // The specs use English text selectors; pin the browser language so the client defaults to English.
    locale: 'en-US',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/support/start-api.mjs',
      url: `${apiUrl}/api/health`,
      env: { E2E_API_PORT: apiPort, E2E_CLIENT_PORT: clientPort },
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      // --bypass-lock: Vite 8's command lock would abort when the user's own dev server is already running.
      command: `npx vite --port ${clientPort} --strictPort --bypass-lock`,
      url: clientUrl,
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

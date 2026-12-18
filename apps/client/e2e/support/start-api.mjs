// Playwright webServer command for the API: builds the tracker, migrates the dedicated E2E database (`prisma migrate deploy`; E2E_DB_RESET=1 resets it first)
// and starts the server with freshly generated secrets. Cross-platform (plain Node, no shell vars).
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const serverDir = path.join(root, 'apps/server');

/** E2E_DATABASE_URL, or the test DB URL from apps/server/.env.test with the database swapped to analytics_e2e. */
function databaseUrl() {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  let text;
  try {
    text = readFileSync(path.join(serverDir, '.env.test'), 'utf8');
  } catch {
    throw new Error('Set E2E_DATABASE_URL or create apps/server/.env.test (its DATABASE_URL is reused with db analytics_e2e)');
  }
  const line = text.split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='));
  if (!line) throw new Error('DATABASE_URL missing in apps/server/.env.test');
  const url = new URL(line.slice('DATABASE_URL='.length).trim().replace(/^["']|["']$/g, ''));
  url.pathname = '/analytics_e2e';
  return url.toString();
}

const port = process.env.E2E_API_PORT ?? '4100';
const clientUrl = `http://localhost:${process.env.E2E_CLIENT_PORT ?? '5173'}`;
const env = {
  ...process.env,
  NODE_ENV: 'production', // exercise production cookie flags + error handling
  PORT: port,
  DATABASE_URL: databaseUrl(),
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  VISITOR_HASH_SECRET: randomBytes(32).toString('hex'),
  CLIENT_ORIGIN: clientUrl,
  // Snippet points at the Vite dev server, which proxies /tracker.js and /api to this API: the same
  // single-origin layout as production behind Nginx. The test site on :5180 is a different origin.
  PUBLIC_URL: clientUrl,
  TRUST_PROXY: 'false',
  LOG_LEVEL: 'warn',
  GEOIP_DB_PATH: '',
  TRACKER_PATH: '',
};

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) {
    console.error(`[e2e] "${cmd} ${args.join(' ')}" failed with exit code ${r.status}`);
    process.exit(r.status ?? 1);
  }
}

run('npm', ['run', 'build', '-w', '@pa/tracker'], root);
// Default: non-destructive `migrate deploy` (specs use unique emails/ids, so leftover rows from earlier
// runs cannot affect them). E2E_DB_RESET=1 wipes the E2E database first with `migrate reset`; Prisma
// refuses that command when it detects an AI agent, so a human opts in to it.
if (process.env.E2E_DB_RESET === '1') {
  run('npx', ['prisma', 'migrate', 'reset', '--force', '--skip-seed', '--skip-generate'], serverDir);
} else {
  run('npx', ['prisma', 'migrate', 'deploy'], serverDir);
}

const child = spawn('npx', ['tsx', 'tests/helpers/e2e-server.ts'], {
  cwd: serverDir,
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));

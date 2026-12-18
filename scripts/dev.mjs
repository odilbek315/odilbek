#!/usr/bin/env node
// Starts the API server and the Vite client together, picking free ports.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findFreePort } from './lib/ports.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

function readEnvFilePort() {
  try {
    const text = readFileSync(join(root, 'apps/server/.env'), 'utf8');
    const m = text.match(/^\s*PORT\s*=\s*"?(\d+)"?\s*(?:#.*)?$/m);
    return m ? Number(m[1]) : undefined;
  } catch {
    return undefined;
  }
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.pid === undefined) return;
  if (isWin) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try { child.kill('SIGTERM'); } catch { /* already gone */ }
    }
  }
}

function pipeWithPrefix(stream, prefix, target) {
  let buf = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buf += chunk;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    for (const line of lines) target.write(`${prefix} ${line}\n`);
  });
  stream.on('end', () => {
    if (buf) target.write(`${prefix} ${buf}\n`);
  });
}

function run(name, args, env) {
  const child = spawn(isWin ? [npm, ...args].join(' ') : npm, isWin ? [] : args, {
    cwd: root,
    env: { ...process.env, ...env },
    shell: isWin,
    detached: !isWin,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  pipeWithPrefix(child.stdout, `[${name}]`, process.stdout);
  pipeWithPrefix(child.stderr, `[${name}]`, process.stderr);
  return child;
}

// 1. tracker build
if (!existsSync(join(root, 'packages/tracker/dist/tracker.js'))) {
  console.log('[dev] packages/tracker/dist/tracker.js missing, building tracker...');
  const r = spawnSync(npm, ['run', 'build', '-w', '@pa/tracker'], { cwd: root, stdio: 'inherit', shell: isWin });
  if (r.status !== 0) {
    console.error('[dev] tracker build failed');
    process.exit(r.status ?? 1);
  }
}

// 2. ports
const wantedApi = Number(process.env.PORT) || readEnvFilePort() || 4100;
const wantedClient = 5173;
const apiPort = await findFreePort(wantedApi);
const clientPort = await findFreePort(wantedClient);
const apiUrl = `http://localhost:${apiPort}`;
const clientUrl = `http://localhost:${clientPort}`;

// 3. spawn
const server = run('server', ['run', 'dev', '-w', '@pa/server'], {
  PORT: String(apiPort),
  PUBLIC_URL: apiUrl,
  CLIENT_ORIGIN: clientUrl,
});
const client = run('client', ['run', 'dev', '-w', '@pa/client', '--', '--port', String(clientPort), '--strictPort', '--bypass-lock'], {
  PA_API_PROXY_TARGET: apiUrl,
});

// 4. banner
const lines = [
  '',
  '  Private Analytics dev',
  `  Client : ${clientUrl}   <- open this`,
  `  API    : ${apiUrl}`,
  '  Stop   : Ctrl+C',
];
if (apiPort !== wantedApi) lines.push(`  Note   : API port ${wantedApi} was busy, using ${apiPort}`);
if (clientPort !== wantedClient) lines.push(`  Note   : client port ${wantedClient} was busy, using ${clientPort}`);
console.log(lines.join('\n') + '\n');

// 5. shutdown
let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  killTree(server);
  killTree(client);
  setTimeout(() => process.exit(code), 300);
}
for (const [name, child] of [['server', server], ['client', client]]) {
  child.on('exit', (code, signal) => {
    if (!stopping) console.error(`[dev] ${name} exited (${signal ?? code}), stopping the other process`);
    shutdown(code ?? 1);
  });
  child.on('error', (err) => {
    console.error(`[dev] failed to start ${name}: ${err.message}`);
    shutdown(1);
  });
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

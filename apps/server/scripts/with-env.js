// Usage: node scripts/with-env.js <envfile> <command> [args...]
// Loads the env file (overriding existing vars) then runs the command. Cross-platform.
const { config } = require('dotenv');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const [file, cmd, ...args] = process.argv.slice(2);
config({ path: path.resolve(__dirname, '..', file), override: true });
const r = spawnSync(cmd, args, { stdio: 'inherit', shell: true, env: process.env });
process.exit(r.status ?? 1);

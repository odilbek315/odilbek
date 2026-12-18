# Deployment

> **Docker status: written but NOT executed.** The author's machine does not have Docker installed, so `docker-compose.yml`, `docker/*.Dockerfile`, `docker/server-entrypoint.sh` and `docker/nginx/nginx.conf` have **never been built or run**. Treat the Docker instructions below as unverified: they follow the files in this repository, but expect to debug them on first use. The local-development path (Node + PostgreSQL) is the one that was run and tested.

## Local development

Prerequisites: Node 24, npm 11, PostgreSQL 16 or newer (a running instance and two empty databases, e.g. `analytics_dev` and `analytics_test`; a third, `analytics_e2e`, is used by the E2E suite).

```bash
npm install
cp .env.example apps/server/.env      # then edit (see below)
npm run build -w @pa/tracker          # needed so /tracker.js exists
npm run db:migrate                    # apply migrations (prisma migrate deploy)
npm run db:seed                       # optional demo data
npm run dev                           # server (tsx watch) + client (vite), Ctrl+C stops both
```

| Service | URL |
|---|---|
| API server | `http://localhost:4100` (`PORT`, default 4100); next free port if busy |
| Client (Vite) | `http://localhost:5173` (next free port if busy), proxies `/api` and `/tracker.js` to the API |

`npm run dev` runs `scripts/dev.mjs`: it builds the tracker if `packages/tracker/dist/tracker.js` is missing, finds a free API port (starting at `PORT` from `apps/server/.env`) and a free client port (starting at 5173) by binding them, starts both with consistent `PORT`, `PUBLIC_URL`, `CLIENT_ORIGIN` and proxy target, prefixes output with `[server]` / `[client]`, and prints the real URLs plus a note when a port fell back. Ctrl+C (or either process exiting) stops both; only the processes it started are killed. To run one alone: `npm run dev -w @pa/server` or `npm run dev -w @pa/client`. The tracker has no dev script; rebuild it with `npm run build -w @pa/tracker`.

Demo login after `db:seed`: `demo@example.com` / `demo12345` (demo data only; never seed a production database).

### Environment variables (`apps/server/.env`)

Parsed and validated at startup by `apps/server/src/config/env.ts` (the process exits with a list of problems if invalid).

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `production` makes the refresh cookie `Secure` and **refuses to start** if `JWT_ACCESS_SECRET` or `VISITOR_HASH_SECRET` still contains the example placeholder (`change-me` / `CHANGE_ME`) |
| `PORT` | `4100` | |
| `DATABASE_URL` | required | PostgreSQL connection URL |
| `JWT_ACCESS_SECRET` | required | at least 32 chars |
| `VISITOR_HASH_SECRET` | required | at least 32 chars; **rotating it resets visitor identities** |
| `CLIENT_ORIGIN` | `http://localhost:5173` | the only origin allowed credentialed CORS |
| `PUBLIC_URL` | `http://localhost:4100` | used to build the embed snippet |
| `TRUST_PROXY` | `false` | `true`, `false` or hop count (`1` behind nginx); an invalid value is reported in the startup error list |
| `RETENTION_DAYS` | `395` | see [DATABASE.md](DATABASE.md) |
| `GEOIP_DB_PATH` | unset | MaxMind `.mmdb`; see [TRACKING.md](TRACKING.md) |
| `TRACKER_PATH` | `packages/tracker/dist/tracker.js` | override tracker bundle location |
| `LOG_LEVEL` | `info` | `fatal` ... `trace`, `silent` |

Generate secrets with e.g. `openssl rand -hex 32` (or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

### Scripts

Root scripts (`package.json`):

| Command | Effect |
|---|---|
| `npm run dev` | API server + client via `scripts/dev.mjs` (auto port fallback) |
| `npm run build` | builds tracker, then every workspace with a `build` script |
| `npm test` | tests of all workspaces (root `pretest` builds the tracker first) |
| `npm run typecheck` | `tsc --noEmit` in each workspace |
| `npm run db:migrate` / `db:migrate:dev` / `db:seed` | forwarded to `@pa/server` |

| `npm run db:cleanup` | retention cleanup via `tsx` (local development) |
| `npm run test:e2e` | Playwright suite, defined in `@pa/client` (see below) |

Workspace-only scripts (use `-w @pa/server`): `db:migrate:test`, `db:generate`, `db:cleanup:prod` (`node dist/scripts/cleanup.js`, needs `build` first), `start` (`node dist/index.js` after `build`). There is no `lint` script.

### Tests

Server integration tests need `apps/server/.env.test` pointing at a **dedicated test database**: the test helper runs `TRUNCATE ... CASCADE` on every table in that database. Never point it at real data.

```bash
npm run db:migrate:test -w @pa/server
npm test
```

### End-to-end tests

`npm run test:e2e` runs the Playwright suite in `apps/client/e2e` (Chromium). One-time browser install: `npx playwright install chromium`. It needs a PostgreSQL server reachable through `E2E_DATABASE_URL`, or through the credentials in `apps/server/.env.test` (the database name is swapped to `analytics_e2e`, which must exist: `CREATE DATABASE analytics_e2e`). The runner builds the tracker, applies migrations with `prisma migrate deploy` (non-destructive; the specs use unique emails, so leftover rows are harmless), starts the API (port 4100, or 4102 if 4100 is taken), the Vite client on 5173 and a separate-origin test site on 5180. Set `E2E_DB_RESET=1` to run `prisma migrate reset` on the E2E database first (a human must opt in: Prisma refuses that command when it detects an AI agent).

## Docker Compose (unverified, see warning above)

Services in `docker-compose.yml`:

| Service | Image / build | Role |
|---|---|---|
| `postgres` | `postgres:18-alpine`, volume `pgdata` | database, `pg_isready` health check |
| `server` | `docker/server.Dockerfile` | Node 24 Alpine, runs as user `node`; migrates then starts on port 4100 (internal only) |
| `client` | `docker/client.Dockerfile` | builds the SPA, serves it with nginx 1.27 and reverse-proxies `/api/` and `/tracker.js` to `server:4100`; the only published port (`80:80`) |

The nginx reverse proxy lives inside the `client` service (there is no separate `nginx` service).

```bash
cp .env.docker.example .env.docker     # replace every CHANGE_ME
docker compose --env-file .env.docker up -d --build
```

`.env.docker` variables: `POSTGRES_USER`, `POSTGRES_PASSWORD` (URL-safe: it is embedded in `DATABASE_URL`), `POSTGRES_DB`, `JWT_ACCESS_SECRET`, `VISITOR_HASH_SECRET`, `CLIENT_ORIGIN`, `PUBLIC_URL` (both are the public URL users type, no trailing slash, e.g. `http://localhost`), and optional `TRUST_PROXY` (keep `1`), `RETENTION_DAYS`, `LOG_LEVEL`, `GEOIP_DB_PATH`. Compose refuses to start if required ones are missing. Then open `http://localhost`.

**Migrations run automatically** every time the `server` container starts (`docker/server-entrypoint.sh` runs `prisma migrate deploy`, then `node dist/index.js`). To run things manually:

```bash
docker compose --env-file .env.docker exec -w /app/apps/server server /app/node_modules/.bin/prisma migrate deploy --schema prisma/schema.prisma
docker compose --env-file .env.docker exec -w /app/apps/server server npm run db:cleanup:prod   # retention cleanup (compiled script)
docker compose --env-file .env.docker logs -f server
```

The Prisma CLI is a lockfile-pinned production dependency of `@pa/server`, installed in the image at `/app/node_modules/.bin/prisma` (there is no global `prisma` binary). The image contains only `apps/server/package.json`, not the root workspace manifest, so run `npm run` from `/app/apps/server` (`docker compose --env-file .env.docker exec -w`), not with npm's `-w @pa/server`. The runtime image has no `tsx`, so the local `npm run db:cleanup` is replaced by `db:cleanup:prod`, which runs `node dist/scripts/cleanup.js`. If `npm run` is unavailable in your setup, the equivalent is `docker compose --env-file .env.docker exec -w /app/apps/server server node dist/scripts/cleanup.js`. These paths follow `docker/server.Dockerfile` and `docker/server-entrypoint.sh` but were not executed. There is no seed in the image; do not seed production.

GeoIP: uncomment the `volumes` entry of the `server` service (`./geoip:/data:ro`) and set `GEOIP_DB_PATH=/data/<file>.mmdb` in `.env.docker`. The Country database (`GeoLite2-Country.mmdb`) is the intended one, see [TRACKING.md](TRACKING.md).

## nginx and HTTPS

`docker/nginx/nginx.conf` (inside the `client` container):

- serves the SPA with an `index.html` fallback; `/assets/` cached 1 year immutable; `index.html` never cached
- proxies `/api/` and `/tracker.js` with `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`
- `client_max_body_size 100k`, gzip, `server_tokens off`
- SPA responses carry CSP (`default-src 'self'; script-src 'self'; ...; frame-ancestors 'none'`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`

HTTPS is **off by default**. To enable it, follow `docker/nginx/ssl/README.md`: place `fullchain.pem` and `privkey.pem` in `docker/nginx/ssl/` (never commit them), uncomment the redirect and `listen 443 ssl` servers in `nginx.conf` (copy the location blocks in), uncomment `"443:443"` and the `ssl` volume in the `client` service, set `CLIENT_ORIGIN` and `PUBLIC_URL` to the `https://` URL, then `docker compose --env-file .env.docker up -d --build client`. The commented block also suggests adding `Strict-Transport-Security` to the SPA locations once HTTPS works. The refresh cookie is `Secure` in production, so **login over plain HTTP will not persist the session** in a production container accessed through a non-localhost HTTP URL; use HTTPS for any real deployment.

## Operations

| Topic | Notes |
|---|---|
| `TRUST_PROXY` | Number of proxy hops in front of the server. Bundled nginx = `1`. With `false` behind a proxy, every visitor appears to come from the proxy IP (rate limits shared, visitors with the same UA merged). Too high a value, or `true` when clients can reach the server directly, lets clients spoof `X-Forwarded-For`. |
| Health check | `GET /api/health` returns `{ "status": "ok", "db": "ok" }` or 503. Docker `HEALTHCHECK`s: server probes `/api/health`, client probes `/`, postgres uses `pg_isready`. |
| Logging | pino JSON to stdout; `LOG_LEVEL` controls verbosity; compose uses the `json-file` driver (10 MB x 3 files). Auth headers, cookies, IP, User-Agent and forwarding headers are redacted; request bodies are not logged; `/api/track` and `/tracker.js` log at `debug` only. |
| Restart policy | `restart: unless-stopped` on all three services. `server` waits for a healthy `postgres`. |
| Retention | schedule the cleanup job (see below) and [DATABASE.md](DATABASE.md). Nothing runs it automatically. |
| Graceful shutdown | the server handles `SIGINT`/`SIGTERM`: stops accepting connections, closes idle connections, then disconnects Prisma. If connections hang, it force-exits after 10 s. |

### Scheduling the retention cleanup

The cleanup deletes events and sessions older than `RETENTION_DAYS`, and refresh tokens that expired or were revoked more than a day ago. Run it once a day (the job is idempotent):

| Setup | Command |
|---|---|
| Local / bare metal (from the repo root) | `npm run db:cleanup` (tsx), or after `npm run build`: `npm run db:cleanup:prod -w @pa/server` |
| Docker Compose | `docker compose --env-file .env.docker exec -T -w /app/apps/server server npm run db:cleanup:prod` |

Example crontab on the Docker host (03:15 daily; adjust the path; not tested here):

```cron
15 3 * * * cd /opt/private-analytics && docker compose --env-file .env.docker exec -T -w /app/apps/server server npm run db:cleanup:prod >> /var/log/pa-cleanup.log 2>&1
```

### Backups

All state is in PostgreSQL (volume `pgdata`). Suggested nightly dump (adjust names; not tested here):

```bash
docker compose --env-file .env.docker exec -T postgres pg_dump -U analytics -d analytics -Fc > backup-$(date +%F).dump
# restore into an empty database:
docker compose --env-file .env.docker exec -T postgres pg_restore -U analytics -d analytics --clean --if-exists < backup-YYYY-MM-DD.dump
```

Keep `VISITOR_HASH_SECRET` and `JWT_ACCESS_SECRET` backed up separately; losing the former resets visitor identities, losing the latter only logs everyone out.

### Upgrading

1. Back up the database.
2. `git pull`.
3. `docker compose --env-file .env.docker up -d --build` (the server container applies new migrations on start). Without Docker: `npm install`, `npm run build`, `npm run db:migrate`, restart the server process (`npm run start -w @pa/server`), and serve `apps/client/dist` with any static server that proxies `/api` and `/tracker.js`.
4. Check `GET /api/health` and the logs.

Rolling back a migration is not automated: restore the backup.

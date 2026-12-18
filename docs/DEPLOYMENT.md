# Deployment

> **Docker status: written but NOT executed.** The author's machine does not have Docker installed, so `docker-compose.yml`, `docker/*.Dockerfile`, `docker/server-entrypoint.sh` and `docker/nginx/nginx.conf` have **never been built or run**. Treat the Docker instructions below as unverified: they follow the files in this repository, but expect to debug them on first use. The local-development path (Node + PostgreSQL) is the one that was run and tested.

## Local development

Prerequisites: Node 24, npm, PostgreSQL (a running instance and two empty databases, e.g. `analytics_dev` and `analytics_test`).

```bash
npm install
cp .env.example apps/server/.env      # then edit (see below)
npm run build -w @pa/tracker          # needed so /tracker.js exists
npm run db:migrate                    # apply migrations (prisma migrate deploy)
npm run db:seed                       # optional demo data
npm run dev                           # server (tsx watch) + client (vite)
```

| Service | URL |
|---|---|
| API server | `http://localhost:4100` (`PORT`, default 4100) |
| Client (Vite) | `http://localhost:5173`, proxies `/api` and `/tracker.js` to `http://localhost:4100` |

`npm run dev` runs the `dev` script of every workspace that has one (server and client). To run one: `npm run dev -w @pa/server` or `npm run dev -w @pa/client`. The tracker has no dev script; rebuild it with `npm run build -w @pa/tracker`.

Demo login after `db:seed`: `demo@example.com` / `demo12345` (demo data only; never seed a production database).

### Environment variables (`apps/server/.env`)

Parsed and validated at startup by `apps/server/src/config/env.ts` (the process exits with a list of problems if invalid).

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `production` makes the refresh cookie `Secure` |
| `PORT` | `4100` | |
| `DATABASE_URL` | required | PostgreSQL connection URL |
| `JWT_ACCESS_SECRET` | required | at least 32 chars |
| `VISITOR_HASH_SECRET` | required | at least 32 chars; **rotating it resets visitor identities** |
| `CLIENT_ORIGIN` | `http://localhost:5173` | the only origin allowed credentialed CORS |
| `PUBLIC_URL` | `http://localhost:4100` | used to build the embed snippet |
| `TRUST_PROXY` | `false` | `true`, `false` or hop count (`1` behind nginx) |
| `RETENTION_DAYS` | `395` | see [DATABASE.md](DATABASE.md) |
| `GEOIP_DB_PATH` | unset | MaxMind `.mmdb`; see [TRACKING.md](TRACKING.md) |
| `TRACKER_PATH` | `packages/tracker/dist/tracker.js` | override tracker bundle location |
| `LOG_LEVEL` | `info` | `fatal` ... `trace`, `silent` |

Generate secrets with e.g. `openssl rand -hex 32` (or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

### Scripts

Root scripts (`package.json`):

| Command | Effect |
|---|---|
| `npm run dev` | dev servers of all workspaces that define `dev` |
| `npm run build` | builds tracker, then every workspace with a `build` script |
| `npm test` | tests of all workspaces (root `pretest` builds the tracker first) |
| `npm run typecheck` | `tsc --noEmit` in each workspace |
| `npm run db:migrate` / `db:migrate:dev` / `db:seed` | forwarded to `@pa/server` |

Workspace-only scripts (use `-w @pa/server`): `db:migrate:test`, `db:cleanup`, `db:generate`, `start` (`node dist/index.js` after `build`). `lint` and `test:e2e` are forwarded by the root with `--if-present` but no workspace defines them at the time of writing.

### Tests

Server integration tests need `apps/server/.env.test` pointing at a **dedicated test database**: the test helper runs `TRUNCATE ... CASCADE` on every table in that database. Never point it at real data.

```bash
npm run db:migrate:test -w @pa/server
npm test
```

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
docker compose exec server prisma migrate deploy --schema apps/server/prisma/schema.prisma
docker compose exec server node apps/server/dist/scripts/cleanup.js   # retention cleanup
docker compose logs -f server
```

The runtime image contains production dependencies only (no `tsx`), so `npm run db:cleanup` is replaced by running the compiled script; the exact `exec` working directory and paths above were not tested. There is no seed in the image; do not seed production.

GeoIP: uncomment the `volumes` entry of the `server` service (`./geoip:/data:ro`) and set `GEOIP_DB_PATH=/data/<file>.mmdb` in `.env.docker`. (The compose comment mentions a City file name; the Country database is the intended one, see [TRACKING.md](TRACKING.md).)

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
| Retention | schedule `db:cleanup` (cron or systemd timer); see [DATABASE.md](DATABASE.md). Nothing runs it automatically. |
| Graceful shutdown | the server handles `SIGINT`/`SIGTERM`: stops accepting connections, then disconnects Prisma. |

### Backups

All state is in PostgreSQL (volume `pgdata`). Suggested nightly dump (adjust names; not tested here):

```bash
docker compose exec -T postgres pg_dump -U analytics -d analytics -Fc > backup-$(date +%F).dump
# restore into an empty database:
docker compose exec -T postgres pg_restore -U analytics -d analytics --clean --if-exists < backup-YYYY-MM-DD.dump
```

Keep `VISITOR_HASH_SECRET` and `JWT_ACCESS_SECRET` backed up separately; losing the former resets visitor identities, losing the latter only logs everyone out.

### Upgrading

1. Back up the database.
2. `git pull`.
3. `docker compose --env-file .env.docker up -d --build` (the server container applies new migrations on start). Without Docker: `npm install`, `npm run build`, `npm run db:migrate`, restart the server process (`npm run start -w @pa/server`), and serve `apps/client/dist` with any static server that proxies `/api` and `/tracker.js`.
4. Check `GET /api/health` and the logs.

Rolling back a migration is not automated: restore the backup.

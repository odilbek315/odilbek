# Private Web Analytics

A self-hosted, privacy-focused web analytics platform in the spirit of Plausible Analytics, built as a course project. You register, add a website, paste one `<script>` tag into it, and watch visitors, pageviews, sources, devices and goals appear in a dashboard. All data stays in your own PostgreSQL database.

## Features

- Accounts with short-lived JWT access tokens and rotating, reuse-detecting refresh tokens
- Multiple websites per account, with OWNER and VIEWER roles and strict per-website isolation
- Cookie-less tracking script (pageviews, SPA navigation, UTM campaigns, custom events)
- Sessions (30-minute inactivity), bounce rate, average visit duration, unique visitors over any date range
- Top, entry and exit pages; sources and campaigns; browsers, OS and devices; countries (optional GeoIP)
- Goals (path or custom event) with conversion counts and rates
- Realtime "active visitors" badge (polling, every 5 s)
- CSV export, dark/light theme, retention cleanup job
- English and Uzbek (O'zbekcha, Latin script) UI with an in-app language switcher; numbers and dates follow the language

## Localization

The dashboard ships in **English** (`en`) and **Uzbek** (`uz`, O'zbekcha, Latin script).

- Switch languages from the globe menu (`EN` / `UZ`) in the top bar, or in the corner of the login and register pages. The page updates in place, without a reload.
- The choice is saved in `localStorage` (`pa-locale`). Without a saved choice, a browser language starting with `uz` selects Uzbek; anything else selects English. `<html lang>` follows the active language.
- Numbers, compact numbers, percentages, durations, chart axis dates and country names use `Intl` with `uz-Latn-UZ` for Uzbek (falling back to `en-US` when the runtime lacks the data). Chart buckets are still shown in UTC.
- API errors are mapped from their server codes (for example `INVALID_CREDENTIALS`, `CONFLICT`, `RATE_LIMITED`) to translated messages, falling back to the server's English text.
- Product and technical names (Private Analytics, CSV, UTM, GeoIP, URL, code snippets) are not translated.

Adding a language is described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#localization-i18n).

## Tech stack

| Area | Technology |
|---|---|
| Client | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), TanStack Query, React Router, Recharts |
| Server | Node.js 24, Express 4, TypeScript, Prisma 6, Zod, JWT, pino |
| Database | PostgreSQL |
| Tracker | TypeScript, bundled with esbuild into one small IIFE script |
| Tests | Vitest, Supertest, Testing Library, Playwright |
| Deployment | Docker, Docker Compose, nginx |

It is a modular monolith in an npm-workspaces monorepo. No Redis, queues or ClickHouse.

## Architecture at a glance

```
visitor's browser --tracker.js--> POST /api/track --+
                                                    +--> Express API --> PostgreSQL
owner's browser --React SPA (JSON + Bearer JWT)-----+
```

Events are validated, assigned a pseudonymous visitor ID and a session, and stored in one transaction. Dashboards run parameterized SQL over the raw tables. Details, diagrams and design trade-offs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Prerequisites

- Node.js 24
- npm 11
- PostgreSQL 16 or newer, running locally

## Installation

```bash
npm install
```

Create the environment files from the examples and edit them (secrets must be at least 32 characters; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`):

```bash
cp .env.example apps/server/.env
cp .env.example apps/server/.env.test     # then point DATABASE_URL at a separate test database
```

Create the databases (names are examples; match them in `DATABASE_URL`):

```bash
createdb analytics_dev
createdb analytics_test
```

Apply the migrations, and optionally load demo data:

```bash
npm run db:migrate
npm run db:seed        # optional
```

`db:seed` creates the login `demo@example.com` / `demo12345` and a demo site with generated sessions. It is for local demos only; never seed a production database.

## Running in development

```bash
npm run dev
```

`npm run dev` (`scripts/dev.mjs`) starts both processes together: the API server (`npm run dev -w @pa/server`, `tsx watch`) and the Vite client (`npm run dev -w @pa/client`). Output is prefixed `[server]` and `[client]`. It also builds the tracker first if `packages/tracker/dist/tracker.js` is missing, so `/tracker.js` works.

Ports: the API starts at `PORT` from `apps/server/.env` (or the `PORT` environment variable; default 4100) and the client at 5173. If a port is busy, the next free one is used automatically and a note is printed. The script then passes matching `PORT`, `PUBLIC_URL`, `CLIENT_ORIGIN` (CORS) and the Vite proxy target to the children, so everything stays consistent. A banner prints the real URLs; open the `Client` URL (normally `http://localhost:5173`).

Stop with Ctrl+C: both processes are stopped. If either one exits, the other is stopped too. Other processes using those ports are never touched.

## Environment variables

Server variables, validated at startup by `apps/server/src/config/env.ts` (the process exits with a list of problems if something is invalid). Read from `apps/server/.env`.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production`. In production the refresh cookie is `Secure`, and the server refuses placeholder secrets (`change-me`) |
| `PORT` | `4100` | API port |
| `DATABASE_URL` | required | PostgreSQL connection URL |
| `JWT_ACCESS_SECRET` | required | Access-token signing secret, at least 32 characters |
| `VISITOR_HASH_SECRET` | required | HMAC secret for visitor IDs, at least 32 characters. Rotating it resets visitor identities |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The one origin allowed credentialed CORS |
| `PUBLIC_URL` | `http://localhost:4100` | Public base URL used to build the embed snippet |
| `TRUST_PROXY` | `false` | `true`, `false` or a hop count (`1` behind the bundled nginx) |
| `RETENTION_DAYS` | `395` | Age after which the cleanup job deletes events and sessions |
| `GEOIP_DB_PATH` | unset | Path to a MaxMind GeoLite2 Country `.mmdb` file (optional) |
| `TRACKER_PATH` | `packages/tracker/dist/tracker.js` | Location of the built tracker bundle |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` |

Docker Compose uses a separate `.env.docker` (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

## Database migration

| Command | Purpose |
|---|---|
| `npm run db:migrate` | Apply committed migrations (`prisma migrate deploy`) |
| `npm run db:migrate:dev` | Create and apply a migration after editing `schema.prisma` (development only) |
| `npm run db:migrate:test -w @pa/server` | Apply migrations to the database in `apps/server/.env.test` |
| `npm run db:seed` | Demo data |
| `npm run db:cleanup` | Retention cleanup: deletes events and sessions older than `RETENTION_DAYS` and stale refresh tokens. Schedule it daily (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)) |

Schema, enums and cascade rules: [docs/DATABASE.md](docs/DATABASE.md).

## Tests

Unit and integration tests (server integration tests use the database in `apps/server/.env.test`, which is **truncated on every run**, so never point it at real data):

```bash
npm run db:migrate:test -w @pa/server
npm test
npm run typecheck
npm run build
```

End-to-end tests (Playwright, real API plus the Vite client plus a separate-origin test site; register, add a website, install the snippet, send events, see them on the dashboard):

```bash
npx playwright install chromium     # once
npm run test:e2e
```

The E2E suite needs a database named `analytics_e2e` on the same server as `apps/server/.env.test` (or set `E2E_DATABASE_URL`). By default it runs `prisma migrate deploy` there; set `E2E_DB_RESET=1` to wipe it first with `prisma migrate reset`. It uses API port 4100, or 4102 if 4100 is busy.

## Tracking SDK

Add the snippet shown on the website's page in the dashboard (the exact text comes from the server's `PUBLIC_URL`):

```html
<script defer data-site-id="pa_XXXXXXXXXXXXXXXX" data-api="https://analytics.example.com/api/track" src="https://analytics.example.com/tracker.js"></script>
```

Pageviews, single-page-app navigation (`history.pushState`), referrer and UTM parameters are tracked automatically. Custom events:

```js
window.pa('signup', { props: { plan: 'pro' } });
```

To queue events fired before the deferred script loads, add `<script>window.pa = window.pa || function () { (window.pa.q = window.pa.q || []).push(arguments); };</script>` first. Create goals in the dashboard; they are evaluated over stored events. The website's domain (or `allowedDomains`) must match the page that sends events (`localhost` only if listed explicitly). To exclude yourself: `localStorage.setItem('pa_ignore', 'true')`. Full details: [docs/TRACKING.md](docs/TRACKING.md).

## API summary

All JSON responses are `{ "data": ... }` or `{ "error": { "code", "message" } }`. Authenticated routes need `Authorization: Bearer <access token>`. Full reference: [docs/API.md](docs/API.md).

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `/login`, `/refresh`, `/logout` |
| Users | `GET`, `PATCH`, `DELETE /api/users/me`; `POST /api/users/me/password` |
| Websites | `GET`, `POST /api/websites`; `GET`, `PATCH`, `DELETE /api/websites/:id`; `GET .../snippet`; members under `.../members` |
| Goals | `GET`, `POST .../goals`; `PATCH`, `DELETE .../goals/:goalId` |
| Analytics | `GET /api/websites/:id/analytics/{overview,timeseries,pages,entry-pages,exit-pages,sources,campaigns,browsers,os,devices,countries,goals,realtime}?period=today\|yesterday\|7d\|30d\|custom` |
| Reports | `GET /api/websites/:id/reports/export` (CSV) |
| Dashboard | `GET /api/dashboard` |
| Tracking (public) | `POST /api/track`, `GET /tracker.js` |
| Health | `GET /api/health` |

## Docker Compose quick start (unverified)

> **Not verified.** Docker is not installed on the author's machine, so the Dockerfiles, `docker-compose.yml` and the nginx configuration were written from the code but have **never been built or run**. Expect to debug on first use.

```bash
cp .env.docker.example .env.docker      # replace every CHANGE_ME
docker compose --env-file .env.docker up -d --build
```

Then open `http://localhost`. Migrations run automatically when the server container starts. HTTPS, GeoIP, backups and cleanup scheduling: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project structure

```
.
├── apps/
│   ├── server/              Express + Prisma API
│   │   ├── prisma/          schema, migrations, seed
│   │   ├── src/             config, lib, middleware, modules/<feature>, scripts/cleanup.ts
│   │   └── tests/           integration tests
│   └── client/              React SPA
│       ├── src/             features, components, lib, i18n
│       └── e2e/             Playwright suite
├── packages/
│   └── tracker/             browser tracking script (esbuild)
├── docker/                  Dockerfiles, entrypoint, nginx config
├── docker-compose.yml
└── docs/                    ARCHITECTURE, DATABASE, API, TRACKING, DEPLOYMENT, SECURITY, SPEC
```

## Privacy notes

- No cookies or browser storage identifiers are set on tracked sites.
- The raw IP address and User-Agent are never stored and never logged. They are used in memory to compute the visitor ID, parse browser and OS, and (optionally) the country.
- The visitor ID is an HMAC of site, IP and User-Agent. It is **pseudonymous, not anonymous**: whoever holds `VISITOR_HASH_SECRET` can confirm a guess, so protect that secret. This design does not claim legal compliance (GDPR and similar); assess your own obligations.
- Only the pathname is stored (no query string or hash); only UTM values are extracted from queries; the referrer is reduced to its host.

Security controls and the audit log: [docs/SECURITY.md](docs/SECURITY.md).

## Known limitations and external configuration

- **GeoIP needs a MaxMind file.** Without a GeoLite2 Country `.mmdb` (free account and license from MaxMind, not bundled) and `GEOIP_DB_PATH`, countries stay empty and the Geography page says so. Countries are never guessed.
- **Docker is unverified** (see above).
- **HTTPS needs your certificates.** The bundled nginx serves HTTP; follow `docker/nginx/ssl/README.md` to enable TLS. Over plain HTTP on a non-localhost host, the `Secure` refresh cookie is not stored and login will not persist.
- **UTC-only buckets.** Days and hours are UTC; "today" does not follow the site owner's local midnight (the `timezone` column is unused).
- **Retention cleanup is not scheduled automatically.** Run it from cron.
- **In-memory rate limits** are per process. Visitor counts are approximate (shared IPs merge, changing IPs split). The tracking endpoint is public, so a determined attacker can inject fake events.
- Known dependency advisories (zod 3, react-router 6, Prisma 6 tooling) need major upgrades; none was judged exploitable here (see [docs/SECURITY.md](docs/SECURITY.md)).
- Account deletion also deletes websites the user solely owns, with their data.

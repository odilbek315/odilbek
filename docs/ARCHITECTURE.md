# Architecture

A self-hosted, privacy-focused web analytics platform. One Express API, one PostgreSQL database, a React SPA and a small browser tracker. It is a **modular monolith**: one deployable server process whose code is split into feature modules with explicit boundaries.

## Overview

```mermaid
flowchart LR
  subgraph VB["Visitor's browser (any site)"]
    T["tracker.js<br/>(packages/tracker)"]
  end
  subgraph OB["Site owner's browser"]
    SPA["React SPA<br/>(apps/client)"]
  end
  subgraph Edge["Nginx (client container)"]
    N["static SPA + reverse proxy<br/>/api/*, /tracker.js"]
  end
  subgraph Server["Express API (apps/server)"]
    TR["tracking"]
    AN["analytics / reports / dashboard"]
    AU["auth / users / websites / goals"]
  end
  DB[("PostgreSQL<br/>Prisma")]

  T -- "POST /api/track (text/plain JSON)" --> N
  SPA -- "JSON + Bearer JWT, refresh cookie" --> N
  N --> TR
  N --> AN
  N --> AU
  TR -- "ingest transaction" --> DB
  AN -- "raw SQL aggregates" --> DB
  AU --> DB
```

No Redis, message queue, ClickHouse, WebSockets or microservices. Live data is delivered by polling.

## Workspace layout

npm workspaces (`apps/*`, `packages/*`):

| Path | Package | Role |
|---|---|---|
| `apps/server` | `@pa/server` | Express + Prisma API, ingest, analytics queries, retention script |
| `apps/client` | `@pa/client` | React SPA (Vite, Tailwind, shadcn/Radix UI, TanStack Query, Recharts) |
| `packages/tracker` | `@pa/tracker` | Browser script, bundled by esbuild to `dist/tracker.js` (IIFE, minified, ES2017) |
| `docker/`, `docker-compose.yml` | - | Dockerfiles, entrypoint, nginx config |
| `docs/` | - | This documentation |

The server serves the tracker bundle at `GET /tracker.js` (read from `packages/tracker/dist/tracker.js`, or `TRACKER_PATH`). The root `pretest` script builds the tracker first.

## Server modules

All under `apps/server/src/modules/<name>/`, mostly `*.routes.ts` (HTTP), `*.schemas.ts` (Zod), `*.service.ts` (logic and DB).

| Module | Responsibility |
|---|---|
| `auth` | register, login, refresh rotation, logout; scrypt hashing helpers in `lib/crypto.ts`; refresh cookie |
| `users` | profile, change password (revokes all refresh tokens), delete account |
| `websites` | website CRUD, tracking ID and snippet generation, domain normalisation and host matching (`domain.ts`), members (OWNER/VIEWER) |
| `goals` | per-website goals (PAGEVIEW path pattern / EVENT name) CRUD; router is mounted under `websites` |
| `tracking` | public `POST /api/track`, `GET /tracker.js`, visitor ID (HMAC), UA parsing, source classification, URL/UTM extraction, optional GeoIP; orchestrates the ingest transaction |
| `events` | duplicate suppression (2 s window) and event insert (used by ingest) |
| `sessions` | 30-minute session resolution: find active or create (used by ingest) |
| `analytics` | period resolution and 12 read endpoints implemented as parameterized raw SQL; metric helpers in `metrics.ts` |
| `reports` | CSV export (overview, top pages, top sources) with a formula-injection guard |
| `dashboard` | per-user cross-site summary (24 h visitors/pageviews, active visitors) |

Cross-cutting code: `config/env.ts` (Zod-validated env), `lib/` (`prisma`, `logger`, `errors`, `http`, `crypto`, `dates`), `middleware/` (`authenticate`, `requireWebsiteRole`, `validate`, `rateLimits`, `errorHandler`).

## Request lifecycle and middleware order

Order in `createApp()` (`apps/server/src/app.ts`):

1. `trust proxy` set from `TRUST_PROXY`; `x-powered-by` disabled.
2. `helmet()` defaults.
3. `pino-http` request logging (secrets and client identity redacted; `/tracker.js` and `/api/track` log at `debug` only).
4. **Public routes, before credentialed CORS and the JSON parser:** the `/api/track` router (open CORS `*`, `OPTIONS` handler, per-IP rate limit, `express.text` 2 KB) and `GET /tracker.js`.
5. `cors({ origin: CLIENT_ORIGIN, credentials: true })` on `/api`.
6. General per-IP rate limit on `/api` (600/min; tracking is mounted before it and keeps its own 60/min), then `express.json({ limit: '100kb' })`, `cookie-parser`.
7. `GET /api/health`.
8. Routers: `/api/auth` (10/min limiter), `/api/users` (10/min limiter on change-password and delete-account), `/api/websites/:websiteId/analytics`, `/api/websites/:websiteId/reports`, `/api/websites` (includes goals, members, snippet), `/api/dashboard`.
9. `notFoundHandler` (404 JSON), `errorHandler` (maps `AppError`; Prisma `P2034` to 409; body-parser 413/400/415 and other exposed 4xx to fixed-message 4xx; everything else to 500 `INTERNAL_ERROR` without leaking the message).

Typical authenticated website route: `authenticate` (verify Bearer JWT, set `res.locals.userId`) -> `requireWebsiteRole(min)` (load membership, 404 if none, 403 if role too low, set `res.locals.website`/`role`) -> `validate({params, query, body})` (Zod, 400 `VALIDATION_ERROR`) -> handler via `asyncHandler` -> `{ "data": ... }`.

## Client structure

`apps/client/src`:

| Path | Content |
|---|---|
| `main.tsx`, `App.tsx` | root (subscribes to the locale) and providers: theme, TanStack Query, router, auth, toaster |
| `routes.tsx` | route table; protected routes render inside `AppShell` |
| `components/layout` | shell: `AppShell`, `Sidebar`, `UserMenu`, `ThemeToggle`, `LanguageSwitcher`, `ProtectedRoute` |
| `components/ui`, `components/common` | shadcn/Radix primitives; shared states, copy button, form field |
| `features/auth`, `dashboard`, `websites`, `settings`, `profile`, `goals` | pages: login/register, cross-site dashboard, website list/new/settings (members, delete), profile, goals CRUD |
| `features/analytics` | website pages: overview (stat cards + traffic chart), pages, sources, technology, geography, plus the realtime badge |
| `lib/api.ts` | fetch wrapper: access token in memory only, `credentials: 'include'`, on 401 one shared refresh call then one retry; typed `ApiError` |
| `lib/auth.tsx`, `theme.tsx`, `queryClient.ts` | auth context, dark/light theme, query defaults |
| `i18n/` | `t(key, vars)` over flat dictionaries (`en.ts`, `uz.ts`), a persisted locale store, `useLocale()`; see [Localization](#localization-i18n) |
| `lib/format.ts`, `lib/apiErrors.ts` | `Intl` number/date formatting in the active locale (UTC); API error code to message mapping |

Routes: `/login`, `/register`, `/` (dashboard), `/websites`, `/websites/new`, `/websites/:websiteId` (+ `pages`, `sources`, `technology`, `geography`, `goals`, `settings`), `/profile`. In development Vite (port 5173) proxies `/api` and `/tracker.js` to the server on 4100. In Docker, nginx serves the built SPA and proxies the same paths.

### Localization (i18n)

- **Messages.** `i18n/en.ts` is the source of truth: a flat `as const` object whose keys form `MessageKey`. Every other locale is typed `Record<MessageKey, string>`, so a missing key fails `tsc`. Placeholders are `{name}`; `uz.test.ts` checks that every locale has the same keys and placeholder sets as English.
- **Reactivity.** `t()` reads the active locale from a small module store (`getLocale` / `setLocale` / `subscribeLocale`). `App` calls `useLocale()` (a `useSyncExternalStore` subscription) and builds the whole provider tree itself, so a switch re-renders the root and cascades through every component, portals included, and plain `t()` calls update in place. Nothing remounts: form state, focus and cached queries are kept. Values computed outside render (toasts already on screen) keep their language.
- **Memoization rule.** The cascade stops at memoized work. Any `React.memo` component, `useMemo` or `useCallback` that calls `t()` or a `lib/format.ts` helper must depend on `useLocale().locale` (see `TrafficChart`'s summary), or it keeps the old language until its other inputs change.
- **Validation and errors.** Zod schemas emit message keys and `<Field>` translates them at render. Forms keep the caught error object and call `errorMessage()` at render. For an `ApiError` that tries the exact server message (for detail the coarse codes lack), then the error code, then the raw server text (see `lib/apiErrors.ts`).
- **Formatting.** `lib/format.ts` caches `Intl` formatters per locale; `intlLocale()` picks the first tag the runtime supports (`uz-Latn-UZ`, `uz-Latn`, `uz`) and falls back to `en-US`. Dates are always formatted with `timeZone: 'UTC'`.
- **Persistence and default.** `localStorage['pa-locale']` (accessed in try/catch), else `navigator.language` starting with `uz`, else `en`. `document.documentElement.lang` follows the locale; `public/theme-init.js` (external, CSP-safe) already sets it from the saved choice before first paint.
- **Server values.** Device types (`desktop` / `mobile` / `tablet`) are translated through `device.*` keys (`deviceRows` in `features/analytics/rows.ts`); unknown values are shown as sent.

**Adding a language** (for example Russian, `ru`):

1. Create `apps/client/src/i18n/ru.ts` exporting `export const ru: Record<MessageKey, string> = { … }` with every key from `en.ts`, keeping each `{placeholder}`.
2. Register it in `i18n/index.ts`: add `'ru'` to the `Locale` union and `isLocale` (and to the allow-list in `public/theme-init.js`), add it to `DICTIONARIES`, and add a `LOCALES` entry (`short: 'RU'`, `nativeName: 'Русский'`, `intl: ['ru-RU', 'ru']`). The switcher lists `LOCALES` automatically.
3. Optionally extend `detectLocale` so a matching `navigator.language` selects it by default.
4. Copy `uz.test.ts` (or parametrize it) for the new dictionary, then run `npm run typecheck` and `npm test -w @pa/client`.

## Data flow: tracker to dashboard

```mermaid
sequenceDiagram
  participant V as Visitor browser
  participant N as Nginx
  participant S as Server (tracking)
  participant D as PostgreSQL
  participant O as Owner SPA
  V->>N: POST /api/track {s,n,u,r,w,p} (text/plain)
  N->>S: proxy (X-Forwarded-For)
  S->>S: rate limit, bot UA drop, JSON + Zod, site lookup, host/Origin check
  S->>S: visitorId = HMAC(secret, websiteId|ip|ua)
  S->>D: BEGIN; advisory lock (site + visitor)
  S->>D: 2 s duplicate check
  S->>D: find active session (30 min) or create
  S->>D: insert TrackingEvent, update Session, upsert DailyStats
  S->>D: COMMIT
  S-->>V: 202 (empty)
  O->>N: GET /api/websites/:id/analytics/overview?period=7d (Bearer)
  N->>S: proxy
  S->>D: raw SQL over Session / TrackingEvent
  S-->>O: { data: ... }
```

1. The tracker sends a small JSON body as `text/plain` (no CORS preflight) via `sendBeacon`, falling back to `fetch(keepalive)`.
2. The server validates and, in one Prisma `$transaction`, takes a per-visitor Postgres advisory lock, drops duplicates, resolves or creates the session, inserts the event, updates session counters and `lastActivityAt`, and upserts the `DailyStats` row for the UTC day.
3. Dashboards query the raw `Session` and `TrackingEvent` tables directly with `COUNT(DISTINCT ...)`.
4. The realtime badge polls `analytics/realtime` every 5 s through TanStack Query (`refetchInterval: 5000`, paused while the tab is in the background).

## Key design decisions and trade-offs

| Decision | Why | Trade-off |
|---|---|---|
| **UTC buckets everywhere** (day/hour buckets, "today", period ranges) | One unambiguous rule; DB columns are naive UTC timestamps; simple, testable SQL | "Today" and daily buckets do not follow the site owner's local midnight. `Website.timezone` exists in the schema but is not used for bucketing. |
| **Stable per-site HMAC visitor ID** `HMAC-SHA256(VISITOR_HASH_SECRET, websiteId\|ip\|ua)`, first 32 hex chars | The same visitor keeps the same ID across days, so unique visitors over a *range* are `COUNT(DISTINCT visitorId)`, not a sum of daily uniques. Not linkable across sites. No cookie, no raw IP/UA stored | Pseudonymous, not anonymous. Visitors behind one NAT with the same UA collapse into one; a changed IP or browser update looks like a new visitor. Rotating the secret resets all identities. |
| **Raw tables over pre-aggregation** | Exact range de-duplication of visitors, flexible breakdowns, simple code; indexes `(websiteId, startedAt)` and `(websiteId, createdAt)` are enough at course-project scale | Query cost grows with data volume; mitigated by retention cleanup. `DailyStats` is maintained on ingest as a cheap counter that survives cleanup, but no endpoint reads it yet. |
| **Polling (5 s) instead of WebSockets** | No extra infrastructure or connection state; works behind any proxy | Up to 5 s latency and steady request load from open dashboards. |
| **Single process, in-memory rate limits** | Zero dependencies | Limits are per process; not shared across replicas. |
| **Ingest in one transaction with an advisory lock** | Concurrent beacons from one visitor cannot create two sessions or slip past duplicate suppression | Serializes events of the same visitor (negligible contention). |
| **Website isolation via 404** | Non-members cannot distinguish "missing" from "forbidden" | Slightly harder debugging for legitimate users. |

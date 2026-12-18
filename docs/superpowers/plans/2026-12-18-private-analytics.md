# Private Web Analytics Platform — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Use superpowers:test-driven-development inside each task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A self-hosted, privacy-focused web analytics platform (Plausible-like): users register, add websites, embed a tracker script, and see real statistics on a dashboard.

**Architecture:** npm-workspaces monorepo. `apps/server` is an Express modular monolith (one folder per module: routes → service → Prisma) on PostgreSQL. `apps/client` is a React SPA talking to `/api`. `packages/tracker` is a dependency-free browser script built to `tracker.js` and served by the server.

**Tech Stack:** React 18, TS 5, Vite, Tailwind, shadcn/ui, TanStack Query v5, React Router v6, Recharts · Node 24, Express 4, Prisma 6, Zod, jsonwebtoken, Pino, helmet, express-rate-limit, cookie-parser · PostgreSQL 18 · Vitest, Supertest, Playwright · esbuild (tracker) · Docker, Compose, Nginx.

**Spec:** `docs/SPEC.md` (read it; section numbers below refer to it).

## Global Constraints

- OS is Windows 11; shell PowerShell 5.1 or Git Bash. Scripts in package.json must be cross-platform (no `rm -rf`, no `VAR=x cmd`; use `cross-env`/`rimraf` only if unavoidable — prefer Node APIs/tool flags).
- Local PostgreSQL 18 at `localhost:5432`, user `postgres`, password `0715`. Dev DB `analytics_dev`, test DB `analytics_test` (both exist). Put these only in `.env` / `.env.test` (git-ignored) and `.env.example` with placeholder password.
- Docker is NOT installed: write Docker files, but never claim `docker compose up` was verified.
- Package names: `@pa/server`, `@pa/client`, `@pa/tracker`. Server port `4000`, client dev port `5173` (Vite proxy `/api` and `/tracker.js` → `http://localhost:4000`).
- TypeScript `strict: true` everywhere; no `any` except at proven library boundaries (comment why).
- No Redis, ClickHouse, WebSockets, microservices. No dependency beyond the stack list + ones named in this plan.
- API JSON shape — success: `{ "data": ... }`; error: `{ "error": { "code": "SNAKE_CASE", "message": "...", "details"?: ... } }`. HTTP codes: 400 validation, 401 unauthenticated, 403 forbidden-role, 404 not found **or not a member** (never leak existence), 409 conflict, 413 too large, 429 rate limited.
- All dates/day buckets are UTC (documented limitation).
- UI copy is English, all strings through `t()` from `apps/client/src/i18n` (see Task 7).
- Git: repo initialized at root; each task ends with a commit (conventional message) ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Key Decisions (all tasks must follow)

- **Passwords:** `node:crypto` `scrypt` (N=16384,r=8,p=1, 16-byte salt, 64-byte key), stored `scrypt$<saltB64>$<hashB64>`, compare with `timingSafeEqual`. Min length 8, max 128.
- **Tokens:** access JWT HS256, 15 min, `Authorization: Bearer`, claims `{sub:userId}`, secret `JWT_ACCESS_SECRET` (≥32 chars, Zod-validated env). Refresh token = 32 random bytes base64url, stored **SHA-256 hashed** in `RefreshToken` with `familyId`, `expiresAt` (30 d), `revokedAt`, `replacedById`. Sent as httpOnly cookie `pa_rt`, `SameSite=Strict`, `Path=/api/auth`, `Secure` when `NODE_ENV=production`. Rotation on every refresh; reuse of a revoked token revokes the whole family. Client keeps access token in memory only; on 401 calls `/api/auth/refresh` once (single in-flight promise) then retries.
- **Roles:** `WebsiteMember{role: OWNER|VIEWER}`; creator becomes OWNER in the same transaction as website creation. OWNER: edit/delete website, manage goals and members. VIEWER: read analytics/goals only. Middleware `requireWebsiteRole(minRole)` loads membership by `(websiteId, userId)`; missing → 404.
- **Tracking ID:** `Website.trackingId` unique, format `pa_` + 16 chars base62 random. Public identifier, not a secret.
- **Embed snippet (one format everywhere):**
  `<script defer data-site-id="pa_XXXX" data-api="https://ANALYTICS_HOST/api/track" src="https://ANALYTICS_HOST/tracker.js"></script>`
  `data-api` optional (defaults to origin of `src` + `/api/track`).
- **Track payload** (JSON sent as `text/plain;charset=UTF-8` to avoid CORS preflight; ≤ 2 KB body): `{ s: trackingId, n: eventName ("pageview" or custom, ≤ 64 chars), u: full page URL (≤ 1024), r: referrer|null (≤ 1024), w: screen width int, p?: props Record<string,string|number|boolean> (≤ 10 keys, key ≤ 40, string value ≤ 100) }`. Server: `express.text({type:'*/*', limit:'2kb'})` on that route only, then `JSON.parse` + Zod. Response `202` empty body on accept; `400` invalid; `403` origin/domain mismatch; `404` unknown trackingId; `429` rate limited. Route sets `Access-Control-Allow-Origin: *` (no credentials). Also `OPTIONS /api/track` → 204.
- **Domain policy:** `Website.domain` (primary, hostname) + `allowedDomains String[]`. Accept if hostname of `u` AND hostname of `Origin` header (when present) each equal or are a subdomain of one allowed entry (primary always allowed). `localhost` accepted only when explicitly listed. Documented: Origin is client-controlled, this is anti-pollution not authentication.
- **Abuse controls on /api/track:** rate limit 60 req/min per IP (express-rate-limit, memory store), body limit 2 KB, bot UA regex (`bot|crawl|spider|slurp|headless|lighthouse|preview` case-insensitive) → 202 but dropped, max 1 identical event per visitor+url+name within 2 s dropped server-side.
- **Visitor ID:** `HMAC-SHA256(VISITOR_HASH_SECRET, websiteId + "|" + ip + "|" + userAgent)` hex, first 32 chars. Stable per website (needed so range-unique-visitors can be deduplicated, spec §9); not cross-site linkable; raw IP and UA never stored. Documented as *pseudonymous*, not anonymous; rotating the secret resets identities. `trust proxy` set from env `TRUST_PROXY` (default `false`; `1` behind Nginx).
- **UA parsing:** own tiny parser `parseUserAgent(ua) → {browser, os}` (Chrome, Edge, Firefox, Safari, Opera, Samsung Internet, Other / Windows, macOS, iOS, Android, Linux, ChromeOS, Other). No third-party UA lib (license/size). Device from screen width: `<576 mobile`, `<992 tablet`, else `desktop`.
- **Source classification** `classifySource(referrerHost, utm) → {sourceType: DIRECT|SEARCH|SOCIAL|REFERRAL|CAMPAIGN, sourceName}`: utm_source present → CAMPAIGN (name = utm_source); no referrer or referrer host == page host → DIRECT; search list (google, bing, yandex, duckduckgo, yahoo, baidu, ecosia) → SEARCH; social list (facebook, instagram, t.me/telegram, twitter, x.com, t.co, linkedin, youtube, reddit, tiktok, vk) → SOCIAL; else REFERRAL (name = host without `www.`).
- **Session:** active = same website+visitor with `lastActivityAt > now − 30 min`. New session stores entry page, referrer host, source, utm_source/medium/campaign/term/content (from landing URL), browser, os, device, country. Every event updates `lastActivityAt`; pageviews increment `pageviewCount` and set `exitPage`. Duration = `lastActivityAt − startedAt` **only for sessions with pageviewCount > 1**; avg duration = mean over those, `null` if none. Bounce = sessions with pageviewCount ≤ 1 / total sessions (0 sessions → `null`).
- **Ingest** is one Prisma `$transaction`: find/create session → insert TrackingEvent → update session → upsert DailyStats (`pageviews`, `visits` on new session, `events`) for `(websiteId, date UTC)`.
- **DailyStats** purpose: cheap per-day counters that survive raw-data retention cleanup. Analytics queries for the dashboard read raw `Session`/`TrackingEvent` (exact range-dedupe). Retention: `RETENTION_DAYS` env (default 395); `npm run db:cleanup -w @pa/server` deletes sessions/events older than that. Deleting Website/User cascades everything.
- **Path normalization:** store `pathname` only (no query/hash, trailing slash removed except root, ≤ 512). Query string never stored except extracted UTM values.
- **GeoIP:** optional `GEOIP_DB_PATH` (MaxMind GeoLite2-Country .mmdb) read with `maxmind` package; if unset/unreadable → country `null`, `/countries` returns `{ geoipEnabled:false, rows:[] }`. Never guess from locale/timezone.
- **Periods:** query `period=today|yesterday|7d|30d|custom` (+ `from`,`to` as `YYYY-MM-DD` for custom, max 366 days, `from ≤ to`). `7d` = today and previous 6 days. Range is `[startOfDay(from), startOfDay(to)+1d)` UTC. Timeseries buckets: hourly for today/yesterday, daily otherwise, zero-filled.
- **Goals:** `Goal{type: PAGEVIEW|EVENT, name, pathPattern?, eventName?}`. PAGEVIEW matches pathname exactly or with trailing `*` wildcard prefix; EVENT matches event name. Conversions = distinct visitors matching in range; conversion rate = conversions / unique visitors (0 visitors → 0).
- **Realtime:** `GET .../realtime` → `{ activeVisitors, pages:[{path,visitors}] }` = distinct visitorId with events in last 5 min. Client polls every 5000 ms with TanStack Query `refetchInterval`, `refetchIntervalInBackground:false`, only on mounted website pages; query cancellation prevents overlapping.
- **Logging:** pino-http with redaction of `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, body never logged; track route logs at debug level only.

## File Structure

```
package.json            (workspaces: apps/*, packages/*; scripts: dev, build, test, typecheck, lint, db:migrate, db:seed, test:e2e)
tsconfig.base.json  .gitignore  .env.example  README.md
apps/server/
  package.json tsconfig.json vitest.config.ts .env(.test)
  prisma/schema.prisma  prisma/migrations/  prisma/seed.ts
  src/index.ts (listen)  src/app.ts (createApp: middleware, routes, error handler)
  src/config/env.ts (Zod env)  src/lib/{prisma,logger,errors,http,crypto,dates}.ts
  src/middleware/{authenticate,requireWebsiteRole,validate,rateLimits,errorHandler}.ts
  src/modules/<module>/{<module>.routes.ts,<module>.service.ts,<module>.schemas.ts,*.test.ts}
     modules: auth users websites tracking events sessions analytics goals reports dashboard
  src/scripts/cleanup.ts
  tests/ (integration: helpers/db.ts resets DB, *.int.test.ts)
packages/tracker/ package.json build.mjs (esbuild → dist/tracker.js, iife, minified) src/{index,payload,spa,utm}.ts tests/*.test.ts (jsdom)
apps/client/
  vite.config.ts tailwind.config.ts components.json index.html
  src/main.tsx src/App.tsx src/routes.tsx
  src/i18n/{en.ts,index.ts}  src/lib/{api.ts,auth.tsx,queryClient.ts,period.ts,format.ts}
  src/components/ui/* (shadcn)  src/components/{layout,charts,stats,common}/*
  src/features/{auth,websites,analytics,goals,settings,profile}/*
  e2e/*.spec.ts  playwright.config.ts
docker/ server.Dockerfile client.Dockerfile nginx/nginx.conf nginx/ssl/README.md
docker-compose.yml
docs/ ARCHITECTURE.md DATABASE.md API.md TRACKING.md DEPLOYMENT.md SECURITY.md
```

## API Surface (contract between server and client)

Auth (`/api/auth`): `POST /register {email,password,name}` → 201 `{user,accessToken}` + cookie · `POST /login` → 200 same · `POST /refresh` → `{accessToken}` (rotates cookie) · `POST /logout` → 204 (revokes family, clears cookie).
Users: `GET /api/users/me` · `PATCH /api/users/me {name?,email?}` · `POST /api/users/me/password {currentPassword,newPassword}` (revokes all refresh tokens) · `DELETE /api/users/me {password}`.
Websites: `GET /api/websites` (with `role`) · `POST /api/websites {name,domain,allowedDomains?}` · `GET/PATCH/DELETE /api/websites/:websiteId` · `GET /api/websites/:websiteId/snippet` → `{trackingId, snippet}` · `GET/POST /api/websites/:websiteId/members` `DELETE .../members/:userId` (OWNER only; invite existing user by email as VIEWER).
Goals: `GET/POST /api/websites/:websiteId/goals`, `PATCH/DELETE .../goals/:goalId`.
Analytics (`/api/websites/:websiteId/analytics/…`, any member, period query): `overview` → `{visitors,visits,pageviews,bounceRate,avgDuration}` · `timeseries` → `{interval:'hour'|'day', points:[{date,visitors,visits,pageviews}]}` · `pages|entry-pages|exit-pages` → `[{path,visitors,pageviews}]` (limit param ≤100, default 10) · `sources` → `[{sourceType,sourceName,visitors,visits}]` · `campaigns` → `[{utmSource,utmMedium,utmCampaign,visitors}]` · `browsers|os|devices` → `[{name,visitors,percentage}]` · `countries` → `{geoipEnabled,rows:[{country,visitors}]}` · `goals` → `[{goalId,name,conversions,conversionRate}]` · `realtime`.
Reports: `GET /api/websites/:websiteId/reports/export?period=…` → CSV (`text/csv`) of overview + top pages + sources.
Dashboard: `GET /api/dashboard` → `[{website{id,name,domain,role}, visitors24h, pageviews24h, activeVisitors}]`.
Track: `POST /api/track`. Static: `GET /tracker.js` (Cache-Control 1h). Health: `GET /api/health` → `{status:'ok', db:'ok'}` (503 if DB down).

## Review Focus

1. **Cross-tenant access** — user B requesting any `/api/websites/<A's id>/…` (analytics, goals, members, snippet, export) must get 404; VIEWER must get 403 on edit/delete/goal/member mutation. Owner: Task 3 (generic) + Task 5 (analytics routes) integration tests.
2. **Session boundary at exactly 30 min** — event at +29:59 continues session, +30:01 creates new; events out of order (client clock irrelevant, server time used). Owner: Task 4 unit tests with injected `now`.
3. **Range unique visitors** — same visitor on 3 different days in a 7d range counts once, while 3 visits. Owner: Task 5 unit/integration test.
4. **Malformed/abusive track input** — non-JSON body, 3 KB body, unknown trackingId, URL on non-allowed domain, `javascript:` URL, bot UA, 61st request in a minute. Owner: Task 4 integration tests.
5. **Refresh token reuse** — replaying an already-rotated refresh token revokes the family and returns 401; logout makes refresh fail. Owner: Task 2 integration tests.

---

### Task 1: Foundation + database schema

**Files:** root `package.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`; `apps/server/{package.json,tsconfig.json,vitest.config.ts,.env,.env.test}`; `apps/server/prisma/schema.prisma`, first migration, `prisma/seed.ts`; `apps/server/src/{index.ts,app.ts,config/env.ts,lib/*,middleware/errorHandler.ts}`; `apps/server/tests/helpers/db.ts`, `tests/health.int.test.ts`.

**Interfaces — Produces:**
- `createApp(): express.Express` (`src/app.ts`) — helmet, json limit `100kb` (except track route, mounted before), cookie-parser, pino-http, CORS for `CLIENT_ORIGIN` with credentials on `/api` (except `/api/track`), routers, 404 handler, `errorHandler`.
- `env` (Zod-parsed): `NODE_ENV, PORT, DATABASE_URL, JWT_ACCESS_SECRET, VISITOR_HASH_SECRET, CLIENT_ORIGIN, TRUST_PROXY, RETENTION_DAYS, GEOIP_DB_PATH?, LOG_LEVEL`. Startup fails fast with a readable message if invalid.
- `prisma` singleton; `logger`; `AppError(status, code, message, details?)` + helpers `notFound()`, `forbidden()`, `badRequest()`, `conflict()`, `unauthorized()`; `asyncHandler`; `validate({body?,query?,params?})` middleware storing parsed values in `res.locals`.
- `resetDb()` test helper truncating all tables (`TRUNCATE ... CASCADE`). Vitest server config: `fileParallelism: false` for `*.int.test.ts`, loads `.env.test`.
- Root scripts: `dev` (server+client concurrently via `npm run dev --workspaces --if-present` is acceptable), `build`, `test`, `typecheck`, `db:migrate` (`prisma migrate deploy`), `db:migrate:dev`, `db:seed`.
- Prisma models (cuid ids, `createdAt`, `updatedAt` where mutable): `User{email unique, passwordHash, name}`; `Website{name, domain, allowedDomains String[], trackingId unique, timezone default "UTC"}`; `WebsiteMember{websiteId,userId,role} @@unique([websiteId,userId])`; `Session{websiteId, visitorId, startedAt, lastActivityAt, entryPage, exitPage, pageviewCount Int, eventCount Int, referrerHost?, sourceType enum, sourceName?, utmSource?, utmMedium?, utmCampaign?, utmTerm?, utmContent?, browser, os, device, country?}` indexes `[websiteId,visitorId,lastActivityAt]`, `[websiteId,startedAt]`; `TrackingEvent{websiteId, sessionId, visitorId, name, path, props Json?, createdAt}` indexes `[websiteId,createdAt]`, `[websiteId,name,createdAt]`, `[sessionId]`; `Goal{websiteId,name,type,pathPattern?,eventName?} @@unique([websiteId,name])`; `RefreshToken{userId, tokenHash unique, familyId, expiresAt, revokedAt?, replacedById?}` index `[familyId]`; `DailyStats{websiteId, date @db.Date, pageviews, visits, events} @@unique([websiteId,date])`. All child FKs `onDelete: Cascade`.
- Seed: demo user `demo@example.com` / `demo12345`, one website `demo.local` with ~14 days of generated sessions/events — seed only, never used by production code paths.

- [ ] Write `tests/health.int.test.ts`: `GET /api/health` → 200 `{status:'ok',db:'ok'}`; unknown route → 404 `{error:{code:'NOT_FOUND'}}`. Run → fails.
- [ ] Implement foundation; `npx prisma migrate dev --name init` against analytics_dev; apply to test DB with `prisma migrate deploy` via `.env.test`.
- [ ] Run `npm run typecheck` and `npm test -w @pa/server` → pass. `npm run db:seed` → succeeds.
- [ ] `git init` (if needed), commit.

### Task 2: Auth + users modules

**Files:** `src/modules/auth/*`, `src/modules/users/*`, `src/lib/crypto.ts` (hashPassword/verifyPassword/sha256/randomToken), `src/middleware/{authenticate.ts,rateLimits.ts}`; tests `crypto.test.ts`, `tests/auth.int.test.ts`, `tests/users.int.test.ts`.

**Interfaces — Consumes:** Task 1 app, prisma, errors, validate. **Produces:** `authenticate` middleware setting `res.locals.userId: string`; `authRateLimit` (10 req/min/IP on login/register/refresh); `trackRateLimit` (60/min/IP) exported for Task 4.

- [ ] Tests: register (201, cookie `pa_rt` httpOnly, password not in response; duplicate email 409; email lowercased/trimmed; weak password 400) · login wrong password 401 generic `INVALID_CREDENTIALS` (same for unknown email) · `/me` without token 401, with expired token 401 · refresh rotates (old cookie then fails 401 and revokes family — Review Focus 5) · logout then refresh 401 · password change revokes tokens · PATCH me email conflict 409 · DELETE me requires password and cascades · 11th login in a minute 429.
- [ ] Implement per Key Decisions. Run tests + typecheck → pass. Commit.

### Task 3: Websites + members + goals CRUD

**Files:** `src/modules/websites/*`, `src/modules/goals/*`, `src/middleware/requireWebsiteRole.ts`; tests `tests/websites.int.test.ts`, `tests/goals.int.test.ts`, `src/modules/websites/domain.test.ts`.

**Interfaces — Produces:** `requireWebsiteRole(min: 'VIEWER'|'OWNER')` (reads `:websiteId`, sets `res.locals.website`, `res.locals.role`); `normalizeDomain(input): string` (lowercase hostname, strips scheme/path/port/`www.`? — keep `www.` stripped, reject IPs except localhost, Zod error otherwise); `isHostAllowed(host, website): boolean`; `generateTrackingId()`; `buildSnippet(trackingId, publicUrl)` where `publicUrl` = env `PUBLIC_URL` (add to env, default `http://localhost:4000`).

- [ ] Tests: create → creator OWNER, trackingId format `/^pa_[A-Za-z0-9]{16}$/`; list returns only member sites; PATCH/DELETE by VIEWER 403, by stranger 404 (Review Focus 1); snippet contains `data-site-id`; add member by email (unknown email 404, self 409, duplicate 409); remove member; owner cannot remove last owner; goals CRUD with validation (PAGEVIEW requires pathPattern starting with `/`, EVENT requires eventName); `isHostAllowed` subdomain cases (`blog.example.com` allowed for `example.com`; `evil-example.com` not).
- [ ] Implement. Tests + typecheck pass. Commit.

### Task 4: Tracking SDK + ingest pipeline (tracking, events, sessions modules)

**Files:** `packages/tracker/**`; server `src/modules/tracking/{tracking.routes.ts,tracking.service.ts,tracking.schemas.ts,userAgent.ts,source.ts,visitor.ts,url.ts,geo.ts}`, `src/modules/sessions/sessions.service.ts`, `src/modules/events/events.service.ts`; unit tests beside each; `tests/track.int.test.ts`; static `GET /tracker.js` serving `packages/tracker/dist/tracker.js`.

**Interfaces — Produces:** `computeVisitorId(secret, websiteId, ip, ua): string`; `parseUserAgent`, `deviceFromWidth`, `classifySource`, `normalizePath(url)`, `extractUtm(url)`; `resolveSession(tx, {websiteId, visitorId, now, landing}) → {session, isNew}` with `SESSION_TIMEOUT_MS = 30*60*1000`; `ingestEvent(input, now = new Date())`; `lookupCountry(ip): string|null`. Tracker global API: `window.pa(eventName: string, options?: {props?: Record<string,string|number|boolean>})`, plus queue support `window.pa.q` for calls made before load.

Tracker behavior: read `document.currentScript` attrs; skip when `navigator.webdriver`, `localStorage.pa_ignore==="true"`, or protocol `file:`; send pageview on load; SPA: patch `history.pushState`/`replaceState` + `popstate` listener, send pageview only when pathname changed (dedupe same path within 1 s); `sendBeacon(api, new Blob([json], {type:'text/plain'}))`, fallback `fetch(api,{method:'POST',body:json,keepalive:true,headers:{'Content-Type':'text/plain'},credentials:'omit'})`; truncate fields to limits; no cookies/localStorage writes. Build: esbuild iife, minified, target es2017, output ≤ 3 KB gzip (assert in a build test). Tracker package `test` runs vitest with jsdom.

- [ ] Tracker tests: payload built correctly from currentScript; pushState to new path sends one pageview, same path sends none; custom event with props; truncation; webdriver skip; beacon fallback to fetch when `sendBeacon` missing/returns false.
- [ ] Server unit tests: visitor ID deterministic, differs per website/IP/UA; UA parser table; device thresholds; source classification table incl. UTM precedence and self-referral; session: new when none, reuse at +29:59, new at +30:01 (Review Focus 2); single-page session leaves duration undefined (pageviewCount 1).
- [ ] Integration `track.int.test.ts`: valid pageview → 202, rows in Session/TrackingEvent/DailyStats, no raw IP/UA in any column; second pageview same visitor → same session, pageviewCount 2, exitPage updated; Review Focus 4 cases; custom event increments eventCount not pageviewCount; no `Set-Cookie` in response; `/tracker.js` served with JS content-type.
- [ ] Implement; build tracker; tests + typecheck pass. Commit.

### Task 5: Analytics engine, realtime, reports, dashboard modules

**Files:** `src/lib/dates.ts` (`resolvePeriod(query, now) → {from: Date, to: Date, interval}`), `src/modules/analytics/{analytics.routes.ts,analytics.service.ts,metrics.ts,analytics.schemas.ts}`, `src/modules/reports/*`, `src/modules/dashboard/*`, `src/scripts/cleanup.ts`; tests `metrics.test.ts`, `dates.test.ts`, `tests/analytics.int.test.ts`, `tests/isolation.int.test.ts`.

**Interfaces:** pure helpers in `metrics.ts`: `bounceRate(sessions: {pageviewCount:number}[]): number|null`, `averageDuration(sessions: {pageviewCount, startedAt, lastActivityAt}[]): number|null` (seconds), `conversionRate(conv, visitors): number`. Service queries use Prisma `groupBy`/`count({distinct})` or `$queryRaw` tagged templates (parameterized only, never `$queryRawUnsafe`). Visitors in a range = `COUNT(DISTINCT visitorId)` over sessions started in range. Pageviews = TrackingEvent name='pageview' in range. Percentages rounded to 1 decimal.

- [ ] Unit tests: `resolvePeriod` for each period incl. custom validation (from>to 400, >366 days 400, bad format 400); bounce/duration with 0 sessions → null, mix of 1- and 3-page sessions exact values; Review Focus 3 (seed visitor on 3 days → visitors 1, visits 3).
- [ ] Integration: seed fixed data via `ingestEvent` with injected `now`; assert overview, timeseries zero-fill length (7 for 7d, 24 for today), top/entry/exit pages, sources, campaigns, browsers/os/devices percentages sum ≈100, countries `geoipEnabled:false`, goals conversions + rate, realtime counts only last 5 min, CSV export has header row and correct content-type, `/api/dashboard` lists only member sites; isolation: user B gets 404 on every analytics/report endpoint for A's site.
- [ ] Implement; `db:cleanup` script deletes only rows older than RETENTION_DAYS (test it). Tests + typecheck pass. Commit.

### Task 6: Client foundation — auth flow, layout, websites, settings, profile

Use skills `ui-ux-pro-max` and `artifact`-free frontend practice; shadcn/ui components generated into `src/components/ui`.

**Files:** `apps/client/**` scaffold (Vite React TS, Tailwind, shadcn init with `components.json`), `src/lib/api.ts` (`apiFetch<T>(path, init)` unwraps `{data}`, throws `ApiError{status,code,message}`, handles 401 → refresh once), `src/lib/auth.tsx` (`AuthProvider`, `useAuth(): {user, login, register, logout, status}`; on boot tries `/api/auth/refresh`), `src/i18n/en.ts` (flat keyed messages) + `t(key, vars?)`, theme provider (`light|dark|system`, class strategy, persisted in localStorage with try/catch), toast (shadcn `sonner`), `ProtectedRoute`, app shell (sidebar with website selector, top bar with theme toggle + user menu, mobile drawer), pages: Login, Register, Dashboard (`/api/dashboard` cards), Websites list, Add website (form → shows snippet + install instructions with copy button), Website Settings (edit name/domains, snippet, members, danger-zone delete with confirm), Profile (name/email, change password, delete account).

**Interfaces — Produces:** routes `/login`, `/register`, `/`, `/websites`, `/websites/new`, `/websites/:websiteId` (overview), `/websites/:websiteId/{pages,sources,technology,geography,goals,settings}`, `/profile`. `useWebsites()`, `useWebsite(id)` hooks in `src/features/websites/api.ts`.

- [ ] Vitest + Testing Library tests: `apiFetch` refresh-once logic (mock fetch); `t()` interpolation; Login form validation errors render.
- [ ] Implement; every data view has loading skeleton, empty state, error state with retry. `npm run build -w @pa/client` and typecheck pass. Commit.

### Task 7: Client analytics pages + realtime

**Files:** `src/lib/period.ts` (`Period` type, URL search-param sync `?period=7d&from&to`), `src/components/common/DateRangePicker.tsx`, `src/components/stats/{StatCards,BreakdownTable}.tsx`, `src/components/charts/TrafficChart.tsx` (Recharts area/line, theme-aware colors via CSS vars), `src/features/analytics/{api.ts,OverviewPage.tsx,PagesPage.tsx,SourcesPage.tsx,TechnologyPage.tsx,GeographyPage.tsx,RealtimeBadge.tsx}`, `src/features/goals/GoalsPage.tsx` (list with conversions, create/edit/delete for OWNER only).

Use the `dataviz` skill for chart/stat-tile design.

- [ ] Tests: `period.ts` parse/serialize round-trip and invalid custom range fallback to 7d; BreakdownTable empty state; RealtimeBadge uses `refetchInterval: 5000`.
- [ ] Implement overview (5 stat cards, chart with visitors/pageviews toggle, top pages, sources, countries, devices, browsers panels), detail pages with tabs (pages: top/entry/exit; sources: sources/campaigns; technology: browsers/os/devices), Geography shows "GeoIP not configured" notice when `geoipEnabled:false`. Duration formatted `Xm Ys`, null → "—". Build + typecheck pass. Commit.

### Task 8: Security hardening + E2E

**Files:** review pass over server; `apps/client/playwright.config.ts` (webServer: build tracker, start server on 4000 with `.env.test` DB after `migrate reset --force --skip-seed`, start client via `vite preview` or dev on 5173), `apps/client/e2e/{auth,website-tracking}.spec.ts`, `apps/client/e2e/fixtures/test-site.html` served by Playwright route or a tiny static server.

Use skills `security:vibesec` and `security:vibe-security` for the audit; record findings + fixes in `docs/SECURITY.md` draft.

- [ ] E2E: register → logout → login → add website (domain `localhost`, allowedDomains incl. `localhost`) → copy snippet visible → load test page containing snippet (served from a different origin port, e.g. 5180) → navigate SPA route → open overview → visitors ≥1 and pageviews ≥2 visible (poll/reload until present, ≤15 s) → realtime shows ≥1.
- [ ] Audit checklist: helmet CSP for client served by Nginx; no secrets in logs; Zod on every input; `$queryRaw` only tagged; cookie flags; CORS origins; error handler hides stack in production; tracker endpoint limits. Fix gaps with tests.
- [ ] `npm test` (all workspaces), `npm run test:e2e`, typecheck, build all pass. Commit.

### Task 9: Docker, docs, final verification

**Files:** `docker/server.Dockerfile` (multi-stage: install, prisma generate, build server + tracker, runtime `node:24-alpine`, non-root, `HEALTHCHECK` on `/api/health`, entrypoint runs `prisma migrate deploy` then node), `docker/client.Dockerfile` (build → nginx static), `docker/nginx/nginx.conf` (proxy `/api` and `/tracker.js` to server, SPA fallback, gzip, security headers, commented HTTPS server block + `docker/nginx/ssl/README.md`), `docker-compose.yml` (postgres:18-alpine with volume + healthcheck, server, client/nginx on 80/443, `restart: unless-stopped`, env from `.env`), `.dockerignore`; docs: README.md + 6 docs files per spec §16.

- [ ] Root `db:migrate` documented both for local (`npm run db:migrate`) and Docker (`docker compose exec server npx prisma migrate deploy` — automatic on start).
- [ ] Docs accurately describe implemented behavior only; every command in README actually run locally except Docker ones, which are marked "not verified on the author's machine (Docker not installed)".
- [ ] Final: `npm install` clean, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build` — capture outputs into the final report. Commit.

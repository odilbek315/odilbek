# Security

Describes the controls that exist in the code, and their limits. Nothing here is a claim of certification or legal compliance.

## Authentication

| Aspect | Implementation |
|---|---|
| Password hashing | Node `crypto.scrypt`, N=16384, r=8, p=1, 16-byte random salt, 64-byte key; stored as `scrypt$<saltB64>$<hashB64>`; input NFKC-normalised; compared with `timingSafeEqual`. Length 8-128 on set. |
| Unknown email on login | a dummy scrypt hash is verified so response time does not reveal whether the account exists; error is the generic `INVALID_CREDENTIALS` |
| Access token | JWT HS256, `sub` = user id, **15 min** lifetime, signed with `JWT_ACCESS_SECRET` (>= 32 chars); verification pins `algorithms: ['HS256']`; sent as `Authorization: Bearer`; kept in memory by the SPA (never in localStorage) |
| Refresh token | 32 random bytes (base64url), stored only as SHA-256 hash in `RefreshToken`; 30-day expiry |
| Cookie | `pa_rt`, `httpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` when `NODE_ENV=production`, `maxAge` 30 days |
| Rotation | every `/refresh` revokes the presented token and issues a successor in the same family, in one transaction; a conditional update stops two concurrent replays both succeeding |
| Reuse detection | presenting an already revoked token revokes **the whole family** and returns 401 |
| Logout | revokes the token's family and clears the cookie |
| Password change | revokes all of the user's refresh tokens |
| CSRF | state-changing API calls need the Bearer token (not a cookie); the only cookie-authenticated endpoints are `/api/auth/refresh` and `/logout`, protected by `SameSite=Strict` |

## Authorization and website isolation

- `requireWebsiteRole(min)` loads the membership by `(websiteId, userId)`. A non-member and a nonexistent website produce the **same 404**; insufficient role on a known website gives 403.
- Roles: OWNER manages the website, goals and members; VIEWER reads analytics, goals, members, snippet and may leave.
- Sub-resources are always scoped by `websiteId` (a goal id from another website is a 404; analytics queries filter by the website resolved from the membership, never by client-supplied ids in the body).
- The dashboard lists only the caller's memberships.
- The last OWNER cannot be removed through the members endpoint (serializable transaction).

## Input validation and injection

- **Zod** validates env, params, query and bodies (`validate` middleware, goals use `.strict()` schemas); failures are 400 `VALIDATION_ERROR` with field paths only.
- **SQL injection:** all raw SQL uses Prisma tagged templates (`prisma.$queryRaw\`...\``), so values are bound parameters. Column choice for breakdowns uses one fixed query per dimension; no string-built SQL or `$queryRawUnsafe` in application code (the only `$executeRawUnsafe` is in the test helper that truncates tables). Timestamps are bound as ISO strings with `::timestamp` casts.
- **CSV injection:** the export prefixes cells starting with `= + - @`, tab or CR with `'` and applies RFC 4180 quoting.
- Tracking input: only absolute `http(s)` URLs; pathname/UTM extraction; sizes and prop counts capped (see TRACKING.md).

## XSS

- React escapes rendered values; the client does not use `dangerouslySetInnerHTML` for user data (tracked paths, sources, names are rendered as text).
- nginx serves the SPA with `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. No inline scripts (the theme bootstrap is the external file `theme-init.js`). `style-src 'unsafe-inline'` is a known concession to UI libraries.
- The CSP covers only responses served by the bundled nginx. When running the SPA another way, set equivalent headers yourself.

## CORS

- `/api/*` (except tracking): `Access-Control-Allow-Origin` = exactly `CLIENT_ORIGIN`, `credentials: true`.
- `/api/track` and `/tracker.js`: `Access-Control-Allow-Origin: *` with **no credentials**; the tracker sends `credentials: 'omit'`. These routes are mounted before the credentialed CORS middleware so the two policies never mix.

## Security headers

- Express: `helmet()` defaults on everything (CSP, HSTS, `nosniff`, etc. as provided by helmet's defaults), `x-powered-by` disabled; tracking responses add `Cross-Origin-Resource-Policy: cross-origin`.
- nginx: `server_tokens off`; for the SPA: CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`. For `/api/` and `/tracker.js`: only `nosniff` and `Referrer-Policy` (so they work cross-origin). **HSTS is not enabled** by default; the commented HTTPS block suggests adding it once HTTPS works.

## Rate limits and payload limits

| Control | Value |
|---|---|
| login / register / refresh (`/api/auth/*`) | 10 per minute per IP |
| change password, delete account (`POST /api/users/me/password`, `DELETE /api/users/me`; both verify the current password with scrypt) | 10 per minute per IP |
| `/api/track` | 60 per minute per IP |
| rest of the JSON API (general ceiling on `/api`, including analytics queries and logout; registered after the track router, so tracking keeps its own limit) | 600 per minute per IP |
| JSON body | 100 KB (Express) and `client_max_body_size 100k` (nginx) |
| `/api/track` body | 2 KB |

Each limiter has its own counter, so a request counts against the general ceiling and, where it applies, its specific limit. Limiters are in-memory and per process (see Known limitations). The Playwright E2E entry raises the auth and password limits to 1000/min because one browser session makes many auth calls from a single IP; production limits are covered by integration tests.

## Tracking endpoint abuse controls

`POST /api/track` is public by design (it must work from any visitor's browser), so:

| Control | Detail |
|---|---|
| Rate limit | 60/min/IP |
| Size | 2 KB body, bounded field lengths, max 10 props |
| Validation | strict Zod schema; `http(s)` URLs only |
| Domain policy | hostname of `u` and of `Origin` (if sent) must match the website's `domain` / `allowedDomains` |
| Bot filter | UA regex; matching requests are dropped with 202 |
| Duplicate suppression | same visitor + event + path within 2 s dropped |
| Logging | not logged above `debug`; no IP/UA in any log |

**Limits, stated plainly:** the `trackingId` is public (it is in every page's HTML). `Origin` and `u` can be forged by any non-browser client, which can also omit `Origin` and rotate IPs. The controls above stop accidental misuse and low-effort spam; they cannot stop a determined attacker from injecting fake events into a website's statistics. Mitigations beyond the app: nginx/WAF rate limiting, deleting and recreating the website (new tracking ID), and retention cleanup. Injected data never gives read access to anything.

## Privacy

- The raw IP address and User-Agent are **never stored and never logged**. They are used transiently to compute the HMAC visitor ID, parse browser/OS, and (optionally) the country.
- Visitor IDs are **pseudonymous, not anonymous** (see TRACKING.md). Protect `VISITOR_HASH_SECRET`; rotating it unlinks past and future data.
- No cookies or local storage identifiers are set on tracked sites. Paths are stored without query strings; only UTM values are extracted from queries.
- Log redaction (pino `redact`, censor `[Redacted]`): `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.headers["user-agent"]`, `req.headers["x-forwarded-for"]`, `req.headers["x-real-ip"]`, `req.headers["cf-connecting-ip"]`, `req.headers.forwarded`, `req.headers.referer` (for a beacon the Referer is the visitor's page URL, whose query string may carry personal data), `req.remoteAddress`, `req.remotePort`. Request bodies are not logged. `/api/track` and `/tracker.js` request logs are `debug` only.
- Account deletion (`DELETE /api/users/me`) runs in one transaction: it deletes every website of which the user is the **only OWNER** (with all its sessions, events, goals, members and daily stats), then the user (their other memberships and refresh tokens cascade). Websites with another OWNER, and websites where the user is only a VIEWER, are untouched. A sole-owned website that also has VIEWER members is deleted too. The client asks for the password and confirmation before deleting.

## Secrets

All secrets come from environment variables (`JWT_ACCESS_SECRET`, `VISITOR_HASH_SECRET`, `DATABASE_URL`, `POSTGRES_PASSWORD`); the server refuses to start if the two secrets are shorter than 32 chars. With `NODE_ENV=production` it also refuses to start when `JWT_ACCESS_SECRET` or `VISITOR_HASH_SECRET` still contains the example placeholder (`change-me` / `CHANGE_ME`, case-insensitive, also with `_` or space): the shipped example files use values longer than 32 characters, and a deployment that forgot to edit them would otherwise run with a publicly known JWT secret (forgeable tokens). An invalid `TRUST_PROXY` is reported in the same startup error list. `.env`, `.env.test` and `.env.docker` are git-ignored and excluded from Docker build contexts; only `*.example` files are committed. Never commit TLS keys (`docker/nginx/ssl/`). Seed credentials (`demo@example.com` / `demo12345`) are for local demo data only.

## Known limitations

- **Access JWT outlives password change and logout:** a stolen access token stays valid for up to 15 minutes after a password change, logout or account deletion (refresh tokens are revoked immediately; access tokens are stateless). For deleted users, website routes fail because no membership exists.
- **Email change needs no password re-check:** `PATCH /api/users/me { email }` works with only a valid access token (the password itself can only be changed with `currentPassword`). There is no email-based recovery flow, so impact is limited to a stolen token's 15-minute window.
- **Account deletion removes sole-owned websites** together with their analytics data. This is intentional (otherwise ownerless, unreachable websites would remain), but it is irreversible; there is no ownership transfer (only VIEWER can be invited), so export the data first if it should survive.
- **Account enumeration on register:** `POST /api/auth/register` returns 409 for an existing email (rate limited to 10/min/IP). Owners adding a member also learn whether an email is registered (404 vs 201/409).
- **Rate limiter is in-memory and per process:** counters reset on restart and are not shared between replicas; behind multiple instances the effective limit multiplies. A shared store (Redis) is not part of this project.
- **Trust-proxy configuration matters:** limits and visitor IDs use `req.ip`. `TRUST_PROXY=false` behind a proxy collapses all clients to one IP; a hop count that is too high (or `true`) while clients can reach the server directly allows `X-Forwarded-For` spoofing, which bypasses the rate limits and lets clients choose their visitor ID. Use the exact hop count (`1` for the bundled nginx) and do not publish the server port.
- No account lockout, MFA or email verification; no password-reset flow.
- Authenticated endpoints have only the coarse 600/min/IP ceiling (analytics queries are not individually limited).
- Expired or revoked refresh tokens are removed by the retention cleanup job (older than 1 day), which must be scheduled; see [DATABASE.md](DATABASE.md).
- HSTS (when HTTPS is enabled) does not include `includeSubDomains`; the `/api` path without a trailing slash is served by the SPA fallback in the bundled nginx.
- HTTPS is not enabled by default in the bundled nginx; without it the production `Secure` refresh cookie is not stored by browsers on non-localhost HTTP origins.
- The Docker setup is unverified (see DEPLOYMENT.md).

### Dependency audit (`npm audit`, 2026-12-18)

7 advisories (6 high, 1 moderate). `npm audit fix` without `--force` fixes none: every fix is a semver-major upgrade. None was judged exploitable in this deployment, and none was changed:

| Package | Advisory | Why it is not exploitable here | Plan |
|---|---|---|---|
| `zod` < 4.6.6 (high) | memory exhaustion validating oversized constrained collections | request bodies are capped (100 KB JSON, 2 KB track, nginx 100k) and arrays and objects are size-limited in the schemas | zod 4 migration (breaking API; `@hookform/resolvers` peers) |
| `react-router` / `react-router-dom` 6.x (high, moderate) | open redirect via crafted paths in `<Link>`/`useNavigate`/`redirect()`, SSR `deserializeErrors`, `matchPath` ReDoS | navigation targets are app constants or API ids; the post-login return path is history state (another origin cannot set it); no SSR or data routers; route patterns are static | v7 upgrade |
| `prisma` CLI -> `@prisma/config` -> `deepmerge-ts`, `effect` (high) | stack exhaustion, ReDoS | only process the operator's own schema/config at `migrate deploy` time, never request data | Prisma 7 (config-file migration) |

## Audit log

### 2026-12-18: Task 8 security review

Scope: every server route (authN/authZ, website isolation), input validation, raw SQL, cookies, CORS,
security headers, error handling, log redaction, rate/payload limits, secrets handling, dependencies,
SPA CSP vs. the built client. Method: manual review guided by the vibesec / vibe-security checklists,
fixes test-first (`apps/server/tests/security.int.test.ts`), plus a Playwright E2E suite
(`apps/client/e2e`) covering auth, cross-tenant isolation and real cross-origin tracking.

Verified (no change needed): `authenticate` (HS256 pinned; `alg:none` rejected) on all private routes;
`requireWebsiteRole` on every `/:websiteId` route (404 for non-members, 403 for viewer mutations);
Zod on every body/params/query; all raw SQL is tagged `$queryRaw` (no `$queryRawUnsafe`/`Prisma.raw`);
refresh cookie httpOnly + SameSite=Strict + Path=/api/auth + Secure in production; credentialed CORS only
for `CLIENT_ORIGIN`, `/api/track` and `/tracker.js` open (`*`) without credentials; helmet on the API;
500 responses never include messages or stacks; built SPA has no inline scripts or external origins, so
the nginx CSP (`script-src 'self'`, `connect-src 'self'`) holds; no `dangerouslySetInnerHTML`.

Fixed:

| Severity | Issue | Fix |
|---|---|---|
| High | Example placeholder secrets (`CHANGE_ME…`, `change-me…`) are ≥ 32 chars and passed validation; an unedited `.env.docker` would run production with a publicly known JWT secret (forgeable tokens). | In `NODE_ENV=production` the server refuses to start if `JWT_ACCESS_SECRET` or `VISITOR_HASH_SECRET` contains `change-me`/`CHANGE_ME`. |
| Medium | Change-password and delete-account verify the current password but were not rate limited (online guessing with a stolen access token; scrypt CPU cost). | 10 requests/min/IP on `POST /api/users/me/password` and `DELETE /api/users/me`. |
| Low | No rate limit on authenticated API endpoints (expensive analytics queries). | 600 requests/min/IP ceiling on the JSON API (`/api/track` keeps its own 60/min). |
| Low | `Referer` header logged; for beacons it is the visitor's page URL (query strings may carry personal data). | Redacted in request logs. |
| Low | Unsupported body charset (415) and other client errors from the body parser surfaced as 500. | Mapped to 415 `UNSUPPORTED_MEDIA_TYPE` / generic 4xx. |
| Low | Concurrent last-owner removal could fail with a serialization error (500). | Prisma `P2034` → 409 `CONFLICT` (client may retry). |
| Low | `PATCH /api/websites/:id` silently ignored unknown fields. | Strict schema: unknown fields → 400. |
| Info | Invalid `TRUST_PROXY` crashed with a raw error instead of the startup error list. | Reported with the other env problems. |

Operational: the Docker runtime now runs the lockfile-pinned Prisma CLI from `node_modules` (no
separately pinned global install); shutdown force-exits after 10 s if connections hang.

Current rate limits: login/register/refresh 10/min/IP · change password/delete account 10/min/IP ·
`/api/track` 60/min/IP · rest of the JSON API 600/min/IP. Body limits: JSON 100 KB, track 2 KB, nginx 100k.

Dependency audit (`npm audit`, 2026-12-18): 7 advisories (6 high, 1 moderate), none fixable without a
major upgrade; none reachable in this deployment:
- `zod` < 4.6.6 (memory exhaustion on oversized constrained collections): request bodies are capped
  (100 KB / 2 KB) and arrays/objects are size-limited in the schemas. Planned: zod 4 migration.
- `react-router(-dom)` 6.x (open redirect via `<Link>`/`useNavigate` with crafted paths, SSR
  `deserializeErrors`, `matchPath` ReDoS): navigation targets are app constants or API ids, the post-login
  return path comes from history state (not the URL), no SSR, static route patterns. Planned: v7.
- `prisma` CLI → `@prisma/config` → `deepmerge-ts`, `effect` (stack exhaustion, ReDoS): only processes
  the operator's own schema/config at migrate time, never request data. Planned: Prisma 7.

Accepted / open (see Known limitations): register 409 and member-invite 404 reveal whether an email is
registered; access JWTs stay valid ≤ 15 min after logout/password change; email change does not require
the current password; in-memory per-process rate limits; Origin/host checks on `/api/track` are
anti-pollution only; HSTS (when HTTPS is enabled) lacks `includeSubDomains`.

### 2026-12-18: follow-up data-policy fixes (documentation pass)

- Account deletion now removes websites of which the user is the sole OWNER, in one transaction, instead of leaving ownerless websites.
- The retention cleanup also purges refresh tokens that expired or were revoked more than one day ago (previously never purged).
- Goal conversion rate is now distinct converting visitors divided by distinct visitors with any event in range (never above 100, no cap needed).
- Password-verifying endpoints were already rate limited by the Task 8 fix above (the earlier doc statement "no rate limit" was stale and has been corrected).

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
| login / register / refresh | 10 per minute per IP |
| `/api/track` | 60 per minute per IP |
| JSON body | 100 KB (Express) and `client_max_body_size 100k` (nginx) |
| `/api/track` body | 2 KB |
| Other endpoints | no rate limit (including password change and account deletion, which run scrypt) |

Limiters are in-memory and per process (see Known limitations).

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
- Log redaction (pino `redact`, censor `[Redacted]`): `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.headers["user-agent"]`, `req.headers["x-forwarded-for"]`, `req.headers["x-real-ip"]`, `req.headers["cf-connecting-ip"]`, `req.headers.forwarded`, `req.remoteAddress`, `req.remotePort`. Request bodies are not logged. `/api/track` and `/tracker.js` request logs are `debug` only.
- Account deletion removes the user, memberships and refresh tokens. Websites owned by the user are not deleted automatically.

## Secrets

All secrets come from environment variables (`JWT_ACCESS_SECRET`, `VISITOR_HASH_SECRET`, `DATABASE_URL`, `POSTGRES_PASSWORD`); the server refuses to start if the two secrets are shorter than 32 chars. `.env`, `.env.test` and `.env.docker` are git-ignored and excluded from Docker build contexts; only `*.example` files are committed. Never commit TLS keys (`docker/nginx/ssl/`). Seed credentials (`demo@example.com` / `demo12345`) are for local demo data only.

## Known limitations

- **Access JWT outlives password change and logout:** a stolen access token stays valid for up to 15 minutes after a password change, logout or account deletion (refresh tokens are revoked immediately; access tokens are stateless). For deleted users, website routes fail because no membership exists.
- **Account enumeration on register:** `POST /api/auth/register` returns 409 for an existing email (rate limited to 10/min/IP). Owners adding a member also learn whether an email is registered (404 vs 201/409).
- **Rate limiter is in-memory and per process:** counters reset on restart and are not shared between replicas; behind multiple instances the effective limit multiplies. A shared store (Redis) is not part of this project.
- **Trust-proxy configuration matters:** limits and visitor IDs use `req.ip`. `TRUST_PROXY=false` behind a proxy collapses all clients to one IP; a hop count that is too high (or `true`) while clients can reach the server directly allows `X-Forwarded-For` spoofing, which bypasses the rate limits and lets clients choose their visitor ID. Use the exact hop count (`1` for the bundled nginx) and do not publish the server port.
- No account lockout, MFA or email verification; no password-reset flow.
- No rate limit on authenticated endpoints.
- Expired/revoked refresh tokens are not purged from the database.
- HTTPS is not enabled by default in the bundled nginx; without it the production `Secure` refresh cookie is not stored by browsers on non-localhost HTTP origins.
- The Docker setup is unverified (see DEPLOYMENT.md).

## Audit log

<!-- Placeholder. To be filled by the security-audit task. -->

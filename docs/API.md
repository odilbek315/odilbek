# API reference

Base path `/api`. Server dev port 4100 (Docker: behind nginx on port 80/443). Derived from the route, schema and service code in `apps/server/src`.

## Conventions

- Success: `{ "data": ... }` (204 responses have no body; `/api/track` returns 202 with no body; CSV export returns `text/csv`).
- Error: `{ "error": { "code": "SNAKE_CASE", "message": "...", "details"?: ... } }`.
- Request bodies are JSON (`Content-Type: application/json`, max 100 KB) except `/api/track`.
- Auth: `Authorization: Bearer <access JWT>` (HS256, 15 min). The refresh token is an httpOnly cookie `pa_rt` (`SameSite=Strict`, `Path=/api/auth`, `Secure` in production, 30 days).
- Roles per website: `OWNER` (everything) and `VIEWER` (read analytics, goals, members list, snippet; may leave the website).
- Dates in responses are ISO 8601 UTC strings.

### Error format and status codes

| Status | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Zod validation failed on params/query/body (including unknown fields in `PATCH /api/websites/:id` and in goal bodies, which use strict schemas); `details` = `{ body\|query\|params: [{path, message}] }` |
| 400 | `BAD_REQUEST` | malformed JSON body; invalid `/api/track` payload (`details` = Zod field errors); goal field not allowed for goal type |
| 401 | `UNAUTHORIZED` | missing/invalid/expired access token; missing/invalid/expired/reused refresh token |
| 401 | `INVALID_CREDENTIALS` | wrong email/password on login; wrong current password on password change / account deletion |
| 403 | `FORBIDDEN` | member lacks the required role; `/api/track` host or Origin not allowed |
| 404 | `NOT_FOUND` | unknown route; unknown resource; **website that does not exist or the caller is not a member of** (identical response); unknown tracking id; unknown user when adding a member |
| 409 | `CONFLICT` | email already registered / in use; goal name exists; member already exists; removing the last owner; a concurrent update lost a serializable-transaction race (Prisma `P2034`, e.g. two simultaneous last-owner removals; safe to retry) |
| 413 | `PAYLOAD_TOO_LARGE` | body over the parser limit (100 KB JSON, 2 KB on `/api/track`) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | request body in an unsupported charset/encoding (from the body parser; previously a 500). Other client errors raised by the body parser map to 400/4xx `BAD_REQUEST` with a fixed message |
| 429 | `RATE_LIMITED` | rate limit exceeded |
| 500 | `INTERNAL_ERROR` | unhandled error (details are logged, not returned) |
| 503 | `DB_UNAVAILABLE` | `/api/health` cannot reach the database |

### Rate limits

In-memory, per process, keyed by client IP (`TRUST_PROXY` decides which IP), fixed 60 s window. Responses carry the IETF draft-7 `RateLimit` / `RateLimit-Policy` headers; legacy `X-RateLimit-*` headers are off.

| Scope | Limit |
|---|---|
| `POST /api/auth/register`, `/login`, `/refresh` | 10 / min / IP |
| `POST /api/track` | 60 / min / IP (applies to POST only; the `OPTIONS` preflight handler is registered before the limiter) |
| `POST /api/users/me/password`, `DELETE /api/users/me` (verify the current password) | 10 / min / IP |
| every other `/api` route (JSON API, including analytics, reports, dashboard, logout) | 600 / min / IP general ceiling |

`/api/track` is mounted before the general ceiling, so tracking requests only count against their own 60/min limit. Exceeding a limit returns `429 RATE_LIMITED`.

## Health and static

| Method, path | Auth | Response |
|---|---|---|
| `GET /api/health` | none | `200 { "status": "ok", "db": "ok" }`; `503 DB_UNAVAILABLE` when `SELECT 1` fails. Note: not wrapped in `data`. |
| `GET /tracker.js` | none | tracker bundle, `Cache-Control: public, max-age=3600`, CORS `*`; `404` if the bundle was not built |

## Auth

| Endpoint | Auth | Request body | Response |
|---|---|---|---|
| `POST /api/auth/register` | none, rate limited | `{ email, password, name }` | `201 { data: { user, accessToken } }` + sets `pa_rt` |
| `POST /api/auth/login` | none, rate limited | `{ email, password }` | `200 { data: { user, accessToken } }` + sets `pa_rt` |
| `POST /api/auth/refresh` | cookie `pa_rt`, rate limited | none | `200 { data: { accessToken } }` + rotated `pa_rt`; on failure the cookie is cleared |
| `POST /api/auth/logout` | cookie (optional) | none | `204`; revokes the token's whole family, clears the cookie. Always succeeds. |

Validation: `email` trimmed, lowercased, valid, max 254; `password` 8-128 chars (login: 1-128); `name` trimmed 1-100. `user` = `{ id, email, name, createdAt }`.

Refresh semantics: each use rotates the token. Presenting an already-rotated/revoked token revokes the entire family and returns 401.

## Users

All require `Authorization`.

| Endpoint | Body | Response |
|---|---|---|
| `GET /api/users/me` | - | `200 { data: user }` |
| `PATCH /api/users/me` | `{ name?, email? }` (at least one) | `200 { data: user }`; `409` if email taken |
| `POST /api/users/me/password` | `{ currentPassword, newPassword }` (new: 8-128) | `204`; revokes all refresh tokens, clears cookie. `401 INVALID_CREDENTIALS` if wrong |
| `DELETE /api/users/me` | `{ password }` | `204`; in one transaction deletes every website where the user is the **only OWNER** (with all its data), then the user (cascade: remaining memberships, refresh tokens); clears cookie. Websites with another OWNER are kept. `401 INVALID_CREDENTIALS` if wrong |

## Websites

All require `Authorization`. `:websiteId` routes return 404 to non-members.

`Website` object: `{ id, name, domain, allowedDomains, trackingId, timezone, createdAt, updatedAt, role }`.

| Endpoint | Min role | Body / notes | Response |
|---|---|---|---|
| `GET /api/websites` | any (own memberships) | - | `200 { data: Website[] }` (oldest membership first) |
| `POST /api/websites` | any user | `{ name (1-100), domain, allowedDomains? (max 20) }` | `201 { data: Website }` (caller becomes OWNER in the same transaction) |
| `GET /api/websites/:websiteId` | VIEWER | - | `200 { data: Website }` |
| `PATCH /api/websites/:websiteId` | OWNER | `{ name?, domain?, allowedDomains? }` (at least one; strict: any other field, e.g. `trackingId`, is 400) | `200 { data: Website }` |
| `DELETE /api/websites/:websiteId` | OWNER | - | `204`; cascades all website data |
| `GET /api/websites/:websiteId/snippet` | VIEWER | - | `200 { data: { trackingId, snippet } }` built from `PUBLIC_URL` |
| `GET /api/websites/:websiteId/members` | VIEWER | - | `200 { data: [{ userId, email, name, role, createdAt }] }` |
| `POST /api/websites/:websiteId/members` | OWNER | `{ email, role?: "VIEWER" }` (only VIEWER can be invited) | `201 { data: member }`; `404` unknown user; `409` already a member (or yourself) |
| `DELETE /api/websites/:websiteId/members/:userId` | VIEWER (only to remove self) / OWNER (anyone) | - | `204`; `403` if a VIEWER targets someone else; `404` member not found; `409` last owner |

`domain` and each `allowedDomains` entry are normalised: scheme, path, query, port, trailing dot and leading `www.` stripped, lowercased; IP literals and dotless names (other than `localhost`) are rejected with 400. Duplicates and entries equal to the primary domain are dropped.

## Goals

Mounted at `/api/websites/:websiteId/goals`. `Goal`: `{ id, websiteId, name, type, pathPattern, eventName, createdAt, updatedAt }`.

| Endpoint | Min role | Body | Response |
|---|---|---|---|
| `GET /goals` | VIEWER | - | `200 { data: Goal[] }` (oldest first) |
| `POST /goals` | OWNER | PAGEVIEW: `{ name, type: "PAGEVIEW", pathPattern }`; EVENT: `{ name, type: "EVENT", eventName }` (strict; unknown keys rejected) | `201 { data: Goal }`; `409` duplicate name |
| `PATCH /goals/:goalId` | OWNER | `{ name?, pathPattern?, eventName? }` (strict, at least one; field must match the goal's type, type is immutable) | `200 { data: Goal }` |
| `DELETE /goals/:goalId` | OWNER | - | `204` |

Limits: `name` 1-64, `eventName` 1-64, `pathPattern` max 512, must start with `/`, `*` allowed only as the last character. A `goalId` from another website is a 404.

## Analytics

`GET /api/websites/:websiteId/analytics/<name>`: any member (VIEWER or OWNER). Subject to the general 600/min/IP API ceiling (see Rate limits); there is no per-endpoint limit.

### Period query

| Param | Rules |
|---|---|
| `period` | `today`, `yesterday`, `7d`, `30d`, `custom`. **Default `7d`** when omitted. Anything else is 400. |
| `from`, `to` | required for `custom`, format `YYYY-MM-DD`, must be real calendar dates, `from <= to`, span at most **366 days** inclusive. Ignored for other periods. |
| `limit` | integer 1-100, default 10. Used by list endpoints; ignored by `overview`, `timeseries`, `goals`, `realtime`. |

Resolved range is half-open UTC `[from, to)`:

| period | from | to | interval |
|---|---|---|---|
| `today` | 00:00 UTC today | +1 day | hour |
| `yesterday` | 00:00 UTC yesterday | 00:00 UTC today | hour |
| `7d` | today - 6 days | tomorrow 00:00 | day |
| `30d` | today - 29 days | tomorrow 00:00 | day |
| `custom` | `from` 00:00 | `to` + 1 day | day |

Validation failures: `400 VALIDATION_ERROR` with `details.query = [{ path, message }]`.

### Range semantics

- **Sessions** are selected by `startedAt` in range: visitors, visits, bounce rate, avg duration, entry/exit pages, sources, campaigns, browsers, OS, devices, countries, and the denominator of conversion rate. A session that started before the range but continues into it is not counted.
- **Events** are selected by `createdAt` in range: pageviews, `pages`, goal conversions, realtime.
- Unique visitors are always `COUNT(DISTINCT visitorId)` over the whole range, never a sum of daily counts.

### Metric definitions

| Metric | Definition |
|---|---|
| visitors | distinct `visitorId` among sessions started in range |
| visits | number of sessions started in range |
| pageviews | `TrackingEvent` rows with `name = 'pageview'` in range |
| bounceRate | percent (1 decimal) of sessions with `pageviewCount <= 1`; `null` when there are no sessions |
| avgDuration | whole seconds, mean of `lastActivityAt - startedAt` over sessions with `pageviewCount > 1` **only**; `null` if there are none (single-page sessions have unknown duration) |
| percentage (browsers/os/devices) | share of the **sum of per-value visitors** across all values (before `limit`), 1 decimal. Because one visitor can appear under several values, this is not a share of unique visitors; rows sum to about 100 |
| conversions (goal) | distinct visitors with a matching event in range (PAGEVIEW: `pageview` with `path` equal to the pattern, or starting with the prefix when it ends in `*`; EVENT: event `name` equal) |
| conversionRate | `conversions / activeVisitors * 100`, 1 decimal, where `activeVisitors` = distinct `visitorId` with **any** event (`createdAt`) in range, i.e. the same event basis as the numerator. The numerator is a subset of the denominator, so the rate never exceeds 100 and needs no cap; `0` when there are no visitors. (This can differ from the overview `visitors`, which counts sessions started in range.) |
| realtime window | last 5 minutes: `createdAt > now-5min AND <= now`, any event name |

### Endpoints

| Endpoint | Response `data` |
|---|---|
| `overview` | `{ visitors, visits, pageviews, bounceRate, avgDuration }` |
| `timeseries` | `{ interval: "hour"\|"day", points: [{ date (ISO UTC bucket start), visitors, visits, pageviews }] }`, zero-filled for every bucket. Per-bucket visitors are distinct within the bucket (buckets do not sum to the range total). |
| `pages` | `[{ path, visitors, pageviews }]` by pageview events |
| `entry-pages` | `[{ path, visitors, pageviews }]`; `pageviews` = number of sessions entering at `path` (sessions with `pageviewCount > 0`) |
| `exit-pages` | same shape; `pageviews` = number of sessions exiting at `path` |
| `sources` | `[{ sourceType, sourceName, visitors, visits }]` |
| `campaigns` | `[{ utmSource, utmMedium, utmCampaign, visitors }]` (only sessions with at least one of the three set) |
| `browsers`, `os`, `devices` | `[{ name, visitors, percentage }]` |
| `countries` | `{ geoipEnabled, rows: [{ country (ISO alpha-2), visitors }] }`; `geoipEnabled` is true only when a GeoIP database is configured and loads, otherwise `rows` is empty |
| `goals` | `[{ goalId, name, type, conversions, conversionRate }]` (no goals -> `[]`) |
| `realtime` | `{ activeVisitors, pages: [{ path, visitors }] }` (top 10 paths); ignores `period`/`limit` |

All list endpoints sort by visitors descending with a deterministic tie-break.

## Reports

| Endpoint | Min role | Response |
|---|---|---|
| `GET /api/websites/:websiteId/reports/export?period=...` | VIEWER | `200 text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="<domain>-<from>-<to>.csv"`. Same period query as analytics (`limit` is validated but the export always uses top 50). Sections: header (website, from, to), Overview, Top pages (50), Top sources (50). CRLF line endings. Cells starting with `= + - @`, tab or CR are prefixed with `'` (CSV formula-injection guard). |

## Dashboard

| Endpoint | Auth | Response |
|---|---|---|
| `GET /api/dashboard` | any user | `[{ website: { id, name, domain, role }, visitors24h, pageviews24h, activeVisitors }]` for every website the caller is a member of, sorted by name. `visitors24h`: distinct visitors of sessions started in the last 24 h (rolling); `pageviews24h`: pageview events in the last 24 h; `activeVisitors`: distinct visitors with any event in the last 5 min. |

## Tracking endpoint

`POST /api/track` is public (no auth, no cookies). Full behaviour, payload format and limits are in [TRACKING.md](TRACKING.md). Summary:

| Aspect | Value |
|---|---|
| Request | body (any content type, parsed as text, max 2 KB) containing JSON `{ s, n, u, r?, w, p? }` |
| Success | `202`, empty body (also for bot user agents and for suppressed duplicates, which are silently dropped) |
| Errors | `400 BAD_REQUEST` (empty, not JSON, invalid payload), `403 FORBIDDEN` (host/Origin), `404 NOT_FOUND` (unknown tracking id), `413 PAYLOAD_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE` (unsupported charset), `429 RATE_LIMITED` |
| CORS | `Access-Control-Allow-Origin: *`, no credentials; `OPTIONS /api/track` returns `204` with `Allow-Methods: POST`, `Allow-Headers: Content-Type`, `Max-Age: 86400` |

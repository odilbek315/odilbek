# Database

PostgreSQL (the Docker setup uses `postgres:18-alpine`) accessed with Prisma 6. Schema: `apps/server/prisma/schema.prisma`; migrations: `apps/server/prisma/migrations/` (currently one: `20261218032800_init`).

All IDs are `cuid()` strings. All `DateTime` columns are `timestamp(3)` **without time zone** and hold UTC values (see Timezone notes).

## ER diagram

```mermaid
erDiagram
  User ||--o{ WebsiteMember : "has"
  User ||--o{ RefreshToken : "owns"
  Website ||--o{ WebsiteMember : "has"
  Website ||--o{ Session : "has"
  Website ||--o{ TrackingEvent : "has"
  Website ||--o{ Goal : "has"
  Website ||--o{ DailyStats : "has"
  Session ||--o{ TrackingEvent : "contains"

  User {
    string id PK
    string email UK
    string passwordHash
    string name
  }
  Website {
    string id PK
    string name
    string domain
    string_array allowedDomains
    string trackingId UK
    string timezone
  }
  WebsiteMember {
    string id PK
    string websiteId FK
    string userId FK
    enum role
  }
  Session {
    string id PK
    string websiteId FK
    string visitorId
    datetime startedAt
    datetime lastActivityAt
    int pageviewCount
    enum sourceType
  }
  TrackingEvent {
    string id PK
    string websiteId FK
    string sessionId FK
    string visitorId
    string name
    string path
    json props
  }
  Goal {
    string id PK
    string websiteId FK
    string name
    enum type
  }
  RefreshToken {
    string id PK
    string userId FK
    string tokenHash UK
    string familyId
  }
  DailyStats {
    string id PK
    string websiteId FK
    date date
    int pageviews
  }
```

## Enums

| Enum | Values |
|---|---|
| `MemberRole` | `OWNER`, `VIEWER` |
| `SourceType` | `DIRECT`, `SEARCH`, `SOCIAL`, `REFERRAL`, `CAMPAIGN` |
| `GoalType` | `PAGEVIEW`, `EVENT` |

## Models

### User
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| email | String | **unique**; trimmed and lowercased by validation |
| passwordHash | String | `scrypt$<saltB64>$<hashB64>` |
| name | String | |
| createdAt, updatedAt | DateTime | |

Relations: `memberships` (WebsiteMember[]), `refreshTokens` (RefreshToken[]).

### Website
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| name | String | |
| domain | String | primary hostname, normalised (no scheme/port/`www.`) |
| allowedDomains | String[] | extra hostnames accepted by `/api/track` (subdomains match too) |
| trackingId | String | **unique**, `pa_` + 16 base62 chars; public identifier, not a secret |
| timezone | String | default `"UTC"`; stored and returned by the API but **not used** for bucketing |
| createdAt, updatedAt | DateTime | |

Relations: `members`, `sessions`, `events`, `goals`, `dailyStats`.

### WebsiteMember
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| websiteId, userId | String | FKs |
| role | MemberRole | |
| createdAt | DateTime | |

Unique `(websiteId, userId)`; index `(userId)`. Cascade: deleting the Website or the User deletes the membership.

### Session
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| websiteId | String | FK |
| visitorId | String | 32 hex chars (HMAC), no FK |
| startedAt, lastActivityAt | DateTime | default `now()`; set from server time |
| entryPage, exitPage | String | pathname only |
| pageviewCount, eventCount | Int | default 0 (pageviews and custom events are counted separately) |
| referrerHost | String? | |
| sourceType | SourceType | default `DIRECT` |
| sourceName | String? | |
| utmSource, utmMedium, utmCampaign, utmTerm, utmContent | String? | from the landing URL, each max 200 chars |
| browser, os, device | String | parsed server-side; device from viewport width |
| country | String? | only when GeoIP is configured |

Indexes: `(websiteId, visitorId, lastActivityAt)` (active-session lookup), `(websiteId, startedAt)` (range queries). Cascade: Website delete.

### TrackingEvent
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| websiteId, sessionId | String | FKs |
| visitorId | String | denormalised from the session for `COUNT(DISTINCT)` |
| name | String | `pageview` or a custom event name (max 64) |
| path | String | pathname only, max 512 |
| props | Json? | custom event properties, only when non-empty |
| createdAt | DateTime | server time |

Indexes: `(websiteId, createdAt)`, `(websiteId, name, createdAt)`, `(sessionId)`. Cascade: Website delete and Session delete.

### Goal
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| websiteId | String | FK |
| name | String | max 64 |
| type | GoalType | immutable after creation |
| pathPattern | String? | PAGEVIEW goals; starts with `/`, optional trailing `*` |
| eventName | String? | EVENT goals |
| createdAt, updatedAt | DateTime | |

Unique `(websiteId, name)`. Cascade: Website delete.

### RefreshToken
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| userId | String | FK |
| tokenHash | String | **unique**, SHA-256 hex of the token (the token itself is never stored) |
| familyId | String | rotation chain id |
| expiresAt | DateTime | 30 days from issue |
| revokedAt | DateTime? | set on rotation, logout, family revocation |
| replacedById | String? | id of the successor token (no FK) |
| createdAt | DateTime | |

Indexes: `(familyId)`, `(userId)`. Cascade: User delete.

### DailyStats
| Field | Type | Notes |
|---|---|---|
| id | String | PK |
| websiteId | String | FK |
| date | Date (`@db.Date`) | UTC day |
| pageviews, visits, events | Int | default 0; incremented on ingest |

Unique `(websiteId, date)`. Written with a native `INSERT ... ON CONFLICT DO UPDATE`. Not deleted by retention cleanup. **No API endpoint reads it at the moment**; analytics use the raw tables.

## Cascade rules

| Deleting | Also deletes |
|---|---|
| Website | WebsiteMember, Session, TrackingEvent, Goal, DailyStats |
| User | their WebsiteMember rows, RefreshToken |
| Session | its TrackingEvents |

### Account deletion policy

`DELETE /api/users/me` (service `deleteMe`) runs in one transaction: first it deletes every website for which the user is the **only OWNER** (the cascade above removes all of that website's members, sessions, events, goals and daily stats), then it deletes the user (their remaining memberships and refresh tokens cascade). Consequences:

- Websites with another OWNER are kept; only the user's membership disappears.
- Websites where the user is only a VIEWER are untouched.
- A sole-owned website that also has VIEWER members is deleted as well (the rule is "no other OWNER").
- No ownerless website can result from account deletion. The data loss is irreversible. There is no ownership transfer (only the VIEWER role can be invited), so download the CSV export first if the data matters.

## Migrations workflow

Script names (from the `package.json` files); run from the repository root:

| Command | What it does |
|---|---|
| `npm run db:migrate` | `prisma migrate deploy` in `@pa/server`: apply committed migrations (prod/CI) |
| `npm run db:migrate:dev` | `prisma migrate dev`: create/apply a migration from schema changes (dev only) |
| `npm run db:migrate:test -w @pa/server` | loads `apps/server/.env.test`, then `prisma migrate deploy` (test database) |
| `npm run db:seed` | `tsx prisma/seed.ts`: demo user `demo@example.com` / `demo12345`, site `demo.local` with generated sessions and events. Demo data only. |
| `npm run db:generate -w @pa/server` | `prisma generate` |
| `npm run db:cleanup` | retention cleanup via `tsx` (below); in the production image use `npm run db:cleanup:prod` (compiled `node dist/scripts/cleanup.js`) from `apps/server` |

`db:migrate:test`, `db:generate` and `db:cleanup:prod` exist only in the server workspace, hence `-w @pa/server` (`db:cleanup` also has a root alias). The server reads `DATABASE_URL` from `apps/server/.env`.

Typical schema change: edit `schema.prisma`, run `npm run db:migrate:dev`, review the generated SQL in `prisma/migrations/`, commit both. In Docker, `prisma migrate deploy` runs automatically every time the server container starts.

## Retention policy

- `RETENTION_DAYS` (default `395`, minimum 1) in the server env.
- `npm run db:cleanup` deletes, with `cutoff = now - RETENTION_DAYS`:
  - `TrackingEvent` rows with `createdAt < cutoff`
  - `Session` rows with `lastActivityAt < cutoff` (any remaining events cascade)
  - `RefreshToken` rows whose `expiresAt` **or** `revokedAt` is more than 1 day in the past (a fixed 1-day grace, independent of `RETENTION_DAYS`; live tokens are kept)
- **Kept:** `DailyStats`, users, websites, members, goals, and live refresh tokens.
- Prints `cleanup: deleted N events and M sessions older than <cutoff>, K stale refresh tokens` (and logs the same counts, including `refreshTokens`).
- It is a one-shot script. **Nothing schedules it**: run it from cron or a systemd timer (examples in [DEPLOYMENT.md](DEPLOYMENT.md)).
- After cleanup, ranges older than the cutoff return empty analytics because the raw data is gone.

## Timezone notes

- Columns are `timestamp(3)` (naive). Prisma writes UTC, so stored values are UTC wall-clock times.
- Raw SQL must not bind JS `Date` objects: the driver would send them as `timestamptz` and compare them in the DB session time zone. The code binds **ISO strings** with an explicit cast (`${ts(date)}::timestamp`; `ts()` is in `lib/dates.ts`), which is independent of the server's time zone.
- `DailyStats.date` is written from the UTC day string (`'YYYY-MM-DD'::date`).
- Day/hour buckets use `date_trunc('day'|'hour', ...)` on the naive UTC values.

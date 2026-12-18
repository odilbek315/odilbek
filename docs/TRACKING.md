# Tracking

How the browser tracker works, what it sends, and how the server turns requests into visitors, sessions and sources. Code: `packages/tracker/src`, `apps/server/src/modules/tracking`.

## Embed snippet

Get the exact snippet for a website from the UI or `GET /api/websites/:websiteId/snippet`:

```html
<script defer data-site-id="pa_XXXXXXXXXXXXXXXX" data-api="https://ANALYTICS_HOST/api/track" src="https://ANALYTICS_HOST/tracker.js"></script>
```

| Attribute | Meaning |
|---|---|
| `data-site-id` | the website's `trackingId` (`pa_` + 16 chars). Required; without it the script logs a console warning and does nothing. It is public, not a secret. |
| `data-api` | optional; endpoint URL. Defaults to `<origin of src>/api/track`. |
| `src` | `GET /tracker.js` of your analytics host (cached 1 h). |

The host used in the generated snippet is the server's `PUBLIC_URL`.

## What is collected (and what is not)

Per event the tracker sends: tracking ID, event name, the full current page URL (`location.href`), the referrer **origin only** (`scheme://host`, no path or query), and the viewport width. The server additionally sees the request's IP and User-Agent.

| Stored | Not stored / not collected |
|---|---|
| pathname (no query, no hash, trailing slash removed, max 512) | full URL, query string (except the five UTM values), hash |
| `utm_source/medium/campaign/term/content` from the session's landing URL (max 200 chars each) | IP address, User-Agent string (used transiently to compute the visitor ID, browser/OS and country) |
| referrer host | referrer path/query |
| browser, OS (parsed from UA), device class | cookies, localStorage identifiers, canvas/font fingerprints, screen resolution, language, timezone |
| country (only with a GeoIP database) | city, coordinates |
| custom event name and props | anything not explicitly passed by the site owner |
| pseudonymous visitor ID (below) | user accounts of the tracked site |

The tracker sets **no cookies** and writes nothing to storage; it only reads `localStorage.pa_ignore`.

## SPA support

The tracker patches `history.pushState` and `history.replaceState` and listens to `popstate`. A pageview is sent when `location.pathname` changes. Query-only and hash-only changes do not count. A pageview for the same path seen less than 1 s ago is suppressed. The script ignores a second load (`window.pa.started`).

## Custom events and goals

```js
window.pa('signup', { props: { plan: 'pro', seats: 3, trial: true } });
```

`window.pa(name, { props })` sends an event with that name. `name` max 64 chars. The name `pageview` is the built-in pageview event; do not use it for custom events.

Because the script is loaded with `defer`, add this stub before it (or anywhere early) so calls made before the script loads are queued and replayed:

```html
<script>window.pa = window.pa || function () { (window.pa.q = window.pa.q || []).push(arguments); };</script>
```

**Goals** are defined per website in the dashboard (OWNER only) and evaluated at query time over stored events:

| Type | Matches |
|---|---|
| `PAGEVIEW` | pageview whose path equals `pathPattern`, or starts with the prefix when the pattern ends in `*` (e.g. `/blog/*`) |
| `EVENT` | custom event with exactly `eventName` |

Goals apply to data already collected; creating a goal does not require changing the embed code.

## Payload format and limits

The body is JSON sent with content type `text/plain` (so no CORS preflight):

```json
{ "s": "pa_XXXXXXXXXXXXXXXX", "n": "pageview", "u": "https://example.com/pricing?utm_source=x", "r": "https://google.com", "w": 1280, "p": { "plan": "pro" } }
```

| Field | Rule (server Zod schema) |
|---|---|
| `s` | tracking ID, 1-64 chars |
| `n` | event name, 1-64 chars |
| `u` | absolute `http(s)` URL, max 1024 (`javascript:`, `data:`, relative are rejected) |
| `r` | string max 1024, or null/absent |
| `w` | integer 0-20000 |
| `p` | optional object, at most 10 keys, key length 1-40, values: string (max 100), finite number, or boolean |

The whole body is limited to **2 KB** (`express.text({ limit: '2kb' })`, i.e. 2048 bytes; larger returns 413). The tracker keeps its body to at most 2047 bytes by trimming in this order:

1. Drop `p` (props) entirely.
2. Reduce `u` to origin + path + `utm_*` parameters only (campaign attribution is kept).
3. Reduce `u` to origin + path.

The tracker also pre-clamps props (first 10 keys, key 40 chars, string values 100 chars) and event name (64) and URL (1024).

Responses: `202` accepted (empty body), `400` invalid, `403` host/Origin not allowed, `404` unknown tracking ID, `413` too large, `415` unsupported charset, `429` rate limited. The tracker ignores all responses.

## Transport

`navigator.sendBeacon(endpoint, Blob(text/plain))` first; if unavailable or it returns false, `fetch(endpoint, { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } })`. Errors are swallowed so the host page is never affected. Because the content type is a CORS-safelisted `text/plain` and no credentials are sent, browsers make a "simple" request with no preflight. The server nonetheless answers `OPTIONS /api/track` with 204 for clients that preflight.

## Opt-out

The tracker does nothing (no pageviews, `window.pa` becomes a no-op) when any of these is true:

- `localStorage.getItem('pa_ignore') === 'true'` (set with `localStorage.setItem('pa_ignore', 'true')` in the browser console; useful for site owners to exclude themselves)
- `navigator.webdriver` is truthy (automated browsers)
- the page is opened from `file:`

If `localStorage` is blocked, the opt-out cannot be read and tracking proceeds.

## Device classification

The tracker sends `w = window.innerWidth` (falling back to `screen.width` only if `innerWidth` is 0/unavailable). It is the **viewport** width, not `screen.width`, so a resized desktop window can be classed as tablet or mobile. The server maps it:

| `w` | device |
|---|---|
| < 576 | mobile |
| 576 - 991 | tablet |
| >= 992 | desktop |

Browser and OS come from a small built-in User-Agent parser (Chrome, Edge, Firefox, Safari, Opera, Samsung Internet, Other / Windows, macOS, iOS, Android, Linux, ChromeOS, Other). It is heuristic, and unknown agents are `Other`.

## Visitor identification (pseudonymous, not anonymous)

```
visitorId = first 32 hex chars of HMAC-SHA256(VISITOR_HASH_SECRET, websiteId + "|" + ip + "|" + userAgent)
```

- Stable per website, so a returning visitor with the same IP and User-Agent counts once across a date range.
- Different per website: the same person on two sites gets unrelated IDs.
- The raw IP and User-Agent are **never stored or logged**; only the HMAC output is.
- This is **pseudonymous data, not anonymous**: whoever holds `VISITOR_HASH_SECRET` and a candidate IP/UA can recompute and confirm an ID. Treat the secret accordingly, and consider your local privacy regulations (the design avoids cookies and raw identifiers, but it does not claim legal compliance).
- **Rotating `VISITOR_HASH_SECRET` resets all identities**: every returning visitor appears as new, and range-unique counts spanning the rotation overstate visitors.
- Accuracy limits: shared IPs with the same UA merge visitors; IP changes (mobile networks, VPN) or UA updates split one person into several.

## Sessions

A session is the set of events of one visitor on one website:

- An event continues the visitor's session if its previous activity (`lastActivityAt`) is **less than 30 minutes** before the server time of the new event; otherwise a new session starts (exactly 30:00 starts a new one). Server time only; the client clock is never used.
- A new session records entry page, referrer host, source, UTM values, browser, OS, device and country from its first event (UTM and referrer of later events are ignored).
- Every event updates `lastActivityAt` (never backwards). Pageviews increment `pageviewCount` and set `exitPage`; custom events increment `eventCount`.
- A session can start with a custom event (then `pageviewCount` is 0).
- Duplicate suppression: an event with the same visitor, name and **path** as one stored within the last 2 s is dropped (still answered 202).

## Source classification

Evaluated once per session from the first event:

| Order | Rule | Result |
|---|---|---|
| 1 | `utm_source` present in the landing URL | `CAMPAIGN`, name = `utm_source` |
| 2 | no referrer host, or referrer host equals the page host (ignoring `www.`) | `DIRECT` |
| 3 | host is `t.me`, `x.com`, `t.co` (or a subdomain) | `SOCIAL` (Telegram / Twitter) |
| 4 | a non-TLD label of the host is a known search engine: google, bing, yandex, duckduckgo, yahoo, baidu, ecosia | `SEARCH`, name = display name |
| 5 | a non-TLD label is a known social site: facebook, instagram, telegram, twitter, linkedin, youtube, reddit, tiktok, vk | `SOCIAL`, name = display name |
| 6 | otherwise | `REFERRAL`, name = host without `www.` |

Because the tracker sends only the referrer origin, and because browsers often strip referrers, `DIRECT` includes any visit whose referrer was hidden. Label matching is loose (e.g. `google.evil.example` would match `google`); the referrer is client-supplied anyway.

## Bot filtering

If the User-Agent matches `/bot|crawl|spider|slurp|headless|lighthouse|preview/i`, the server answers `202` and drops the event silently. The tracker itself also stays inactive for `navigator.webdriver`. This is a heuristic: bots with ordinary UAs are counted, and legitimate agents containing those substrings are not.

## Domain and Origin policy

For every event the server checks:

1. The hostname of `u` equals, or is a subdomain of, the website's `domain` or one of its `allowedDomains`.
2. If an `Origin` header is present, its hostname passes the same check (the literal `null` origin or an unparsable one is rejected). A missing `Origin` is accepted.

Failure returns `403`. `localhost` is accepted only when explicitly listed (as the primary domain or in `allowedDomains`). Lookalikes (`evil-example.com`, `example.com.evil.io`) do not match.

**Limits:** `Origin` and `u` are client-controlled. Any non-browser client can send a matching `u` and omit `Origin`, and the tracking ID is public. This policy prevents accidental pollution (tracker pasted on the wrong site) and casual abuse, **not** a determined attacker. See [SECURITY.md](SECURITY.md).

## GeoIP (optional)

Country is stored only when a MaxMind GeoLite2 database is configured. The code reads `country.iso_code`, so the GeoLite2 **Country** database is the intended one (a City database also carries this field).

1. Obtain a free GeoLite2 Country `.mmdb` from MaxMind (account and license terms required; it is not bundled).
2. Set `GEOIP_DB_PATH` to its path (Docker: mount it into the server container and set the in-container path; see [DEPLOYMENT.md](DEPLOYMENT.md)).
3. Restart the server. The file is opened lazily on first use; if it is unreadable a warning is logged and country stays `null`.

Without a database, `country` is `null` and `GET .../analytics/countries` returns `{ "geoipEnabled": false, "rows": [] }`. Country is **never guessed** from language, timezone or anything else. The IP used for lookup is not stored or logged. For correct results behind a proxy, set `TRUST_PROXY` properly.

## Building the tracker

```bash
npm run build -w @pa/tracker     # esbuild: src/index.ts -> packages/tracker/dist/tracker.js (IIFE, minified, ES2017)
npm run test -w @pa/tracker      # vitest (jsdom)
```

The server serves `packages/tracker/dist/tracker.js` at `/tracker.js` (override with `TRACKER_PATH`). If the file is missing, `/tracker.js` returns 404 and the server logs a warning once. The root `npm run build` and `npm test` build the tracker first; in Docker the server image builds it.

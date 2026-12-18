import { expect, test, type Page, type Response } from '@playwright/test';
import { addWebsite, login, logout, register, statValue, toNumber, uniqueEmail } from './helpers';

const SITE = 'http://localhost:5180';
// The dashboard's port (picked in playwright.config.ts); the snippet points at it.
const CLIENT_PORT = process.env.E2E_CLIENT_PORT ?? '5173';
// A regular desktop Chrome UA: Playwright's default "HeadlessChrome" UA is dropped by the server's bot filter.
const VISITOR_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const trackAccepted = (page: Page) =>
  page.waitForResponse((r: Response) => r.url().endsWith('/api/track') && r.request().method() === 'POST' && r.status() === 202);

test('register → add website → snippet on a separate-origin page → events → dashboard shows real stats', async ({
  page,
  browser,
  request,
}) => {
  // --- account: register, log out, log back in
  const email = uniqueEmail('tracker');
  await register(page, 'Site Owner', email);
  await logout(page);
  await login(page, email);

  // --- add website, copy the snippet shown in the UI
  const { id, snippet } = await addWebsite(page, { name: 'E2E Shop', domain: 'localhost', allowedDomains: ['localhost'] });
  expect(snippet).toMatch(
    new RegExp(
      `^<script defer data-site-id="pa_[A-Za-z0-9]{16}" data-api="http://localhost:${CLIENT_PORT}/api/track" src="http://localhost:${CLIENT_PORT}/tracker\\.js"></script>$`,
    ),
  );

  // --- embed that exact snippet into the third-party test site (different origin: :5180)
  expect((await request.put(`${SITE}/__snippet`, { data: snippet, headers: { 'Content-Type': 'text/plain' } })).status()).toBe(204);

  const visitorCtx = await browser.newContext({ userAgent: VISITOR_UA, viewport: { width: 1280, height: 800 } });
  // The tracker (deliberately) ignores automated browsers via navigator.webdriver; present as a real visitor.
  await visitorCtx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    // Record beacon payloads (Playwright cannot read Blob bodies); the call itself is passed through unchanged.
    const w = window as unknown as { __paBeacons: Promise<string>[] };
    w.__paBeacons = [];
    const original = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      if (data instanceof Blob) w.__paBeacons.push(data.text());
      return original(url, data);
    };
  });
  const visitor = await visitorCtx.newPage();

  const firstPageview = trackAccepted(visitor);
  await visitor.goto(`${SITE}/`);
  await firstPageview;

  // SPA navigation (history.pushState) → second pageview
  const secondPageview = trackAccepted(visitor);
  await visitor.getByRole('button', { name: 'Go to docs' }).click();
  await expect(visitor).toHaveURL(`${SITE}/docs/getting-started`);
  await secondPageview;

  // custom event through window.pa
  const customEvent = trackAccepted(visitor);
  await visitor.getByRole('button', { name: 'Sign up' }).click();
  await customEvent;
  const sent = await visitor.evaluate(() =>
    Promise.all((window as unknown as { __paBeacons: Promise<string>[] }).__paBeacons).then((b) => b.map((x) => JSON.parse(x) as unknown)),
  );
  expect(sent).toEqual([
    expect.objectContaining({ n: 'pageview', u: `${SITE}/` }),
    expect.objectContaining({ n: 'pageview', u: `${SITE}/docs/getting-started` }),
    expect.objectContaining({ n: 'signup', p: { plan: 'pro' } }),
  ]);

  // --- dashboard: overview shows the visit (reload until the numbers are there, ≤ 15 s)
  await page.goto(`/websites/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(async () => {
    await page.reload();
    expect(toNumber(await statValue(page, 'Unique visitors').textContent({ timeout: 5_000 }))).toBeGreaterThanOrEqual(1);
    expect(toNumber(await statValue(page, 'Pageviews').textContent({ timeout: 5_000 }))).toBeGreaterThanOrEqual(2);
  }).toPass({ timeout: 15_000 });

  // realtime badge (polled every 5 s)
  const realtime = page.getByRole('status').filter({ hasText: /current visitors?$/ });
  await expect.poll(async () => toNumber(await realtime.textContent()), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);

  // Pages tab lists both paths
  await page.getByRole('link', { name: 'Pages', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/websites/${id}/pages`));
  const table = page.getByRole('table', { name: 'Page' });
  await expect(table.getByRole('cell', { name: '/', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: '/docs/getting-started', exact: true })).toBeVisible();

  await visitorCtx.close();
});

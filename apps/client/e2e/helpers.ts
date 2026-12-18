import { expect, type Locator, type Page } from '@playwright/test';

export const PASSWORD = 'e2e-password-123';

/** Unique per run so the suite also works against a DB that was not reset. */
export const uniqueEmail = (who: string) => `${who}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.test`;

export async function register(page: Page, name: string, email: string): Promise<void> {
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
}

export async function login(page: Page, email: string, opts: { navigate?: boolean } = {}): Promise<void> {
  if (opts.navigate !== false) await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  // Lands on the page that bounced to /login, or the dashboard.
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
  await expect(page).not.toHaveURL(/\/login$/);
}

export async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
}

/** Creates a website through the UI; returns its id (from the "Go to website" link) and the snippet shown. */
export async function addWebsite(
  page: Page,
  input: { name: string; domain: string; allowedDomains?: string[] },
): Promise<{ id: string; snippet: string }> {
  await page.goto('/websites/new');
  await page.getByLabel('Name', { exact: true }).fill(input.name);
  await page.getByLabel('Domain', { exact: true }).fill(input.domain);
  if (input.allowedDomains) await page.getByLabel('Additional allowed domains').fill(input.allowedDomains.join('\n'));
  await page.getByRole('button', { name: 'Create website' }).click();

  const snippetBox = page.getByLabel('Tracking snippet');
  await expect(snippetBox).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy snippet' })).toBeVisible();
  const snippet = (await snippetBox.textContent())?.trim() ?? '';
  const href = await page.getByRole('link', { name: 'Go to website' }).getAttribute('href');
  const id = href?.split('/').pop() ?? '';
  expect(id).not.toBe('');
  return { id, snippet };
}

/** Numeric value of a stat card ("Unique visitors", "Pageviews", …) in the overview. */
export function statValue(page: Page, label: string): Locator {
  return page
    .locator('dl[aria-label="Key metrics"] > div')
    .filter({ has: page.locator('dt').getByText(label, { exact: true }) })
    .locator('dd');
}

export const toNumber = (text: string | null): number => Number((text ?? '').replace(/[^\d]/g, '') || 'NaN');

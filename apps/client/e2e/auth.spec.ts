import { expect, test } from '@playwright/test';
import { addWebsite, login, logout, register, uniqueEmail } from './helpers';

test('register → logout → login', async ({ page }) => {
  const email = uniqueEmail('auth');
  await register(page, 'Auth User', email);
  await logout(page);

  // Logged out for real: protected pages bounce to /login (refresh cookie was revoked + cleared).
  await page.goto('/websites');
  await expect(page).toHaveURL(/\/login$/);

  // Log in from the bounce: the app returns to the page that was requested.
  await login(page, email, { navigate: false });
  await expect(page).toHaveURL(/\/websites$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Websites' })).toBeVisible();

  // The session survives a full reload through the httpOnly refresh cookie.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Websites' })).toBeVisible();
  await expect(page).toHaveURL(/\/websites$/);
});

test("a second user cannot open the first user's website", async ({ browser }) => {
  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  await register(owner, 'Owner', uniqueEmail('owner'));
  const { id } = await addWebsite(owner, { name: 'Private site', domain: 'private-site.example' });
  await owner.goto(`/websites/${id}`);
  await expect(owner.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(owner.getByRole('main').getByText('private-site.example')).toBeVisible();

  const otherCtx = await browser.newContext();
  const other = await otherCtx.newPage();
  await register(other, 'Intruder', uniqueEmail('intruder'));
  await other.goto(`/websites/${id}`);
  await expect(other.getByRole('alert').getByRole('heading', { name: 'We could not find what you were looking for.' })).toBeVisible();
  await expect(other.getByText('private-site.example')).toHaveCount(0);

  await ownerCtx.close();
  await otherCtx.close();
});

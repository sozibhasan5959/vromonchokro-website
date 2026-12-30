import { expect, test } from './fixtures';

test('home river photos open in the lightbox and step with the arrow keys', async ({ page }) => {
  await page.goto('/');
  const shots = page.locator('[data-zoom]');
  expect(await shots.count()).toBeGreaterThan(1);
  await shots.first().scrollIntoViewIfNeeded();
  await shots.first().click();
  const dialog = page.locator('dialog[data-lightbox][open]');
  await expect(dialog).toBeVisible();
  const counter = dialog.getByText(/^1 \/ \d+$/);
  await expect(counter).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText(/^2 \/ \d+$/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[data-lightbox][open]')).toHaveCount(0);
});

test('package page uses the minimal view, opens photos, and lists inclusions once', async ({ page }) => {
  await page.goto('/bn/tours/sajek-trip-every-thursday');
  await expect(page.locator('[data-package-view] h1')).toContainText('সাজেক');
  await expect(page.getByText('খাগড়াছড়িতে ফ্রেশ হওয়ার জন্য রুম সুবিধা')).toHaveCount(1);
  await page.getByTestId('hb-gallery').getByRole('button').first().click();
  await expect(page.locator('dialog[data-lightbox][open]')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/tours/padma-mawa-river-cruising-day-long');
  await page.getByTestId('hb-all-photos').click();
  await expect(page.locator('dialog[data-lightbox][open]')).toBeVisible();
});

test('the team signs in at /admin; the website and robots.txt do not advertise it', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('a[href*="/erp"], a[href*="/admin"]')).toHaveCount(0);
  expect(await (await request.get('/robots.txt')).text()).not.toContain('erp');
  const res = await request.get('/admin', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toMatch(/\/erp$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/erp\/login/);
});

import { test as base, expect } from '@playwright/test';
import { test } from './fixtures';
import { STATE, db } from './db';

const TITLE = 'E2E Popup: Bandarban 15% off';

base.afterAll(async () => {
  const conn = await db();
  await conn.execute("DELETE FROM offers WHERE title_en LIKE 'E2E Popup%'");
  await conn.end();
});

test.describe.serial('offer popup after the logo intro', () => {
  test('staff switch an offer on as popup in the ERP', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/r/offers/new');
    await page.locator('#f-title_bn').fill('E2E পপআপ: বান্দরবানে ১৫% ছাড়');
    await page.getByRole('tab', { name: 'English' }).click();
    await page.locator('#f-title_en').fill(TITLE);
    await page.locator('#f-subtitle_en').fill('Two nights in the hills, this month only.');
    await page.locator('#f-badge_en').fill('15% OFF');
    await page.locator('#f-link_url').fill('/tours');
    await page.getByLabel('Show as popup after the logo intro').check();
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.waitForURL(/\/erp\/r\/offers\/\d+$/);
    await expect(page.getByLabel('Show as popup after the logo intro')).toBeChecked();
    await ctx.close();
  });
});

base('first visit: popup appears after the intro, links to the offer, and does not come back', async ({ page }) => {
  await page.goto('/');
  const popup = page.getByTestId('offer-popup');
  // Not while the intro is playing.
  await page.waitForTimeout(800);
  await expect(popup).toHaveCount(0);
  await expect(popup).toBeVisible({ timeout: 8000 });
  await expect(popup.getByRole('dialog')).toContainText(TITLE);
  await expect(popup).toContainText('15% OFF');
  await expect(popup.getByTestId('offer-popup-cta')).toHaveAttribute('href', '/tours');
  await popup.getByTestId('offer-popup-close').click();
  await expect(popup).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(5000);
  await expect(popup).toHaveCount(0);
});

base('popup closes by itself after the set seconds, and Escape closes it', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/bn');
  const popup = page.getByTestId('offer-popup');
  await expect(popup).toBeVisible({ timeout: 8000 });
  await expect(popup.getByTestId('offer-popup-cta')).toHaveAttribute('href', '/bn/tours');
  await expect(popup).toHaveCount(0, { timeout: 11_000 });
  await ctx.close();

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto('/');
  await expect(p2.getByTestId('offer-popup')).toBeVisible({ timeout: 8000 });
  await p2.keyboard.press('Escape');
  await expect(p2.getByTestId('offer-popup')).toHaveCount(0);
  await ctx2.close();
});

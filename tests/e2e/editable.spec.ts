import crypto from 'node:crypto';
import fs from 'node:fs';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

/** Home page copy and the site logo are editable from the ERP (Website text, Settings > Logo & intro). */
test.describe.serial('editable from the ERP', () => {
  let admin: APIRequestContext;
  let uiText: unknown = {};
  let appearance: Record<string, unknown> = {};

  test.beforeAll(async ({ baseURL }) => {
    const conn = await db();
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    const [rows] = await conn.query<RowDataPacket[]>("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('ui_text', 'appearance')");
    await conn.end();
    for (const r of rows) {
      if (r.setting_key === 'ui_text') uiText = JSON.parse(r.setting_value || '{}');
      else appearance = JSON.parse(r.setting_value || '{}');
    }
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
  });

  test.afterAll(async () => {
    await admin.put('/api/erp/site-text', { data: { bn: {}, en: {}, ...(uiText as object) } });
    await admin.put('/api/erp/settings/appearance', { data: { site_logo: String(appearance.site_logo || '') } });
    await admin.dispose();
  });

  test('a home page heading changed in Website text shows on the site', async ({ page, browser }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Find your perfect getaway' })).toBeVisible();
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto('/erp/site-text');
    await erp.getByLabel('Search text').fill('homeToursTitle');
    await erp.getByLabel('homeToursTitle en').fill('E2E pick your next trip');
    await erp.getByRole('button', { name: 'Save all' }).click();
    await expect(erp.getByText('Website text saved.')).toBeVisible();
    await ctx.close();
    await expect(async () => {
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'E2E pick your next trip' })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    // Bengali keeps its default when only English was changed.
    await page.goto('/bn');
    await expect(page.getByRole('heading', { name: 'আপনার পছন্দের ভ্রমণ খুঁজুন' })).toBeVisible();
  });

  test('a website logo set in Settings replaces the built-in logo', async ({ page }) => {
    const logo = 'https://res.cloudinary.com/e2e/image/upload/logo.png';
    const res = await admin.put('/api/erp/settings/appearance', { data: { site_logo: logo } });
    expect(res.ok()).toBeTruthy();
    await expect(async () => {
      await page.goto('/about');
      await expect(page.locator('header img').first()).toHaveAttribute('src', logo, { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole('contentinfo').locator(`img[src="${logo}"]`)).toHaveCount(1);
  });
});

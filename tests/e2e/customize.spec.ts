import { expect, test } from './fixtures';
import { STATE, db } from './db';
import { customizeConfig, themeCss } from '../../src/lib/theme';

test('the logo colours are the default theme; an old saved default follows them', async ({ page }) => {
  expect(customizeConfig({}).theme).toBe('logo');
  expect(customizeConfig({ theme: 'forest' })).toMatchObject({ theme: 'logo', primary: '#1d2142', accent: '#ed1c24' });
  expect(customizeConfig({ theme: 'forest', theme_chosen: true }).theme).toBe('forest');
  expect(themeCss(customizeConfig({}))).toBe('');
  await page.goto('/');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('header')!).backgroundColor)).toBe('rgb(29, 33, 66)');
});

test.describe.serial('ERP customize: colours and header buttons', () => {
  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM settings WHERE setting_key = 'customize'");
    await conn.end();
  });

  test('pick a colour theme, rename and relink the header button, hide My booking', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } });
    const erp = await ctx.newPage();
    await erp.goto('/erp/customize');
    // A too-light custom colour cannot be saved.
    await erp.locator('#c-primary').fill('#f5f5f0');
    await expect(erp.getByText('Too light for white text')).toBeVisible();
    await expect(erp.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

    await erp.getByRole('radio', { name: 'River blue' }).click();
    await erp.getByLabel('Main button label (English)').fill('E2E Plan my trip');
    await erp.getByLabel('Main button link').fill('/offers');
    await erp.getByRole('button', { name: 'Hide My booking link' }).click();
    if (process.env.SHOTS_DIR) await erp.screenshot({ path: `${process.env.SHOTS_DIR}/erp-customize.png`, fullPage: true });
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(erp.getByText('Saved. The website now uses')).toBeVisible();
    await ctx.close();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const cta = page.locator('header').getByRole('link', { name: 'E2E Plan my trip' }).first();
    await expect(cta).toHaveAttribute('href', '/offers');
    await expect(cta).toHaveCSS('background-color', 'rgb(196, 64, 42)');
    await expect(page.locator('style#vc-theme')).toHaveCount(1);
    expect(await page.locator('style#vc-theme').innerHTML()).toContain('--color-forest-800:#0f4459');
    await expect(page.locator('header').getByRole('link', { name: 'My booking' })).toHaveCount(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/site-river-theme.png` });

    // Bangla page keeps the default Bangla label (none was set).
    await page.goto('/bn');
    await expect(page.locator('header').getByRole('link', { name: 'ট্রিপ বুক করুন' }).first()).toHaveAttribute('href', '/bn/offers');
  });

  test('back to the original theme removes the override', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto('/erp/customize');
    await erp.getByRole('radio', { name: 'Logo navy (brand)' }).click();
    await erp.getByRole('button', { name: 'Show My booking link' }).click();
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(erp.getByText('Saved. The website now uses')).toBeVisible();
    await ctx.close();
    await page.setViewportSize({ width: 1800, height: 900 });
    await page.goto('/');
    await expect(page.locator('style#vc-theme')).toHaveCount(0);
    await expect(page.locator('header').getByRole('link', { name: 'My booking' })).toBeVisible();
  });
});

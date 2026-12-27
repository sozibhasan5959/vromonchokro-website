import crypto from 'node:crypto';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { STATE, db } from './db';

// ERP > Logo animation & popup: every choice is made on the page, saved, and then checked as a visitor.
let was = '';
/** Settings change straight through the ERP's API, with the session's own security token. */
async function put(ctx: BrowserContext, baseURL: string, data: object) {
  const token = (await ctx.cookies()).find((x) => x.name === 'vc_erp')!.value;
  const c = await db();
  const [r] = await c.query('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(token).digest('hex')]);
  await c.end();
  return ctx.request.put('/api/erp/settings/appearance', { headers: { Origin: baseURL, 'X-CSRF-Token': (r as { csrf_token: string }[])[0].csrf_token }, data });
}
base.beforeAll(async () => {
  const c = await db(); const [r] = await c.query("SELECT setting_value FROM settings WHERE setting_key = 'appearance'"); was = (r as { setting_value: string }[])[0]?.setting_value || '{}'; await c.end();
});
base.afterAll(async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: STATE });
  // Through the API first, so the site's cache is refreshed too; then the exact old row.
  const back = await put(ctx, baseURL!, { intro_mode: 'every_load', intro_seconds: '', intro_style: '', intro_pages: '', popup_mode: 'auto', popup_seconds: '', popup_delay: '', popup_repeat: '', popup_pages: '', ...JSON.parse(was) });
  expect(back.ok()).toBeTruthy();
  await ctx.close();
  const c = await db(); await c.query("UPDATE settings SET setting_value = ? WHERE setting_key = 'appearance'", [was]); await c.end();
});

const hideMs = async (page: Page) => page.evaluate(() => new Promise<number>((res) => {
  const d = document.documentElement; const end = () => res(performance.now());
  if (d.classList.contains('vc-intro-seen')) return end();
  new MutationObserver(() => { if (d.classList.contains('vc-intro-seen')) end(); }).observe(d, { attributes: true });
}));

base.describe.serial('logo animation and popup settings', () => {
  base('seconds, look and pages of the logo animation; preview; off', async ({ browser }) => {
    const erp = await (await browser.newContext({ storageState: STATE })).newPage();
    await erp.addInitScript(() => { try { sessionStorage.setItem('vc-alerts-off', '1'); } catch {} });
    await erp.goto('/erp/welcome');
    const logo = erp.getByRole('region', { name: 'Logo animation' });
    await logo.locator('#w-intro').fill('40');
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(logo.getByText('Write a number from 1 to 15')).toBeVisible();
    await logo.locator('#w-intro').fill('1.5');
    await logo.getByRole('button', { name: 'Preview logo animation' }).click();
    await expect(erp.getByTestId('intro-preview').locator('.vc-walker')).toBeVisible();
    await expect(erp.getByTestId('intro-preview')).toHaveCount(0, { timeout: 4000 });
    await logo.getByLabel('Simple logo').check();
    await logo.getByLabel('Only the homepage').check();
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(erp.getByText('Saved. The website uses it now.')).toBeVisible();
    await erp.reload();
    await expect(logo.locator('#w-intro')).toHaveValue('1.5');

    const v = await (await browser.newContext()).newPage();
    await v.goto('/', { waitUntil: 'commit' });
    await expect(v.locator('#vc-intro')).toHaveAttribute('data-look', 'simple');
    await expect(v.locator('#vc-intro .vc-bird')).toHaveCount(0);
    expect(await hideMs(v)).toBeGreaterThan(1400);
    await expect(v.locator('#vc-intro')).toBeHidden();
    await v.goto('/tours');
    await expect(v.locator('html')).toHaveClass(/vc-intro-seen/);
    expect(await hideMs(v)).toBeLessThan(6000);

    // Longer than usual: still there after 4 seconds, gone after 6.
    await logo.getByRole('button', { name: '5 sec' }).click();
    await logo.getByLabel('Full animation').check();
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(erp.getByText('Saved. The website uses it now.').last()).toBeVisible();
    await expect.poll(async () => (await v.request.get('/')).text()).toContain('--vi:5s');
    await v.goto('/');
    await v.waitForTimeout(3300);
    await expect(v.locator('#vc-intro')).toBeVisible();
    await expect(v.locator('#vc-intro')).toBeHidden({ timeout: 4000 });

    await logo.getByRole('switch').click();
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await v.request.get('/')).text()).not.toContain('id="vc-intro"');
  });

  base('popup: seconds, wait, how often, pages and off', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.addInitScript(() => { try { sessionStorage.setItem('vc-alerts-off', '1'); } catch {} });
    await erp.goto('/erp/welcome');
    const box = erp.getByRole('region', { name: 'Popup' });
    await box.getByLabel('Only packages').check();
    await box.locator('#w-popup').fill('4');
    await box.locator('#w-delay').fill('2');
    await box.getByLabel('Every time the site is opened or refreshed').check();
    await box.getByRole('button', { name: 'Preview popup' }).click();
    const prev = erp.getByTestId('offer-popup');
    await expect(prev).toBeVisible();
    await prev.getByTestId('offer-popup-cta').click();
    await expect(prev).toHaveCount(0);
    await expect(erp).toHaveURL(/\/erp\/welcome$/);
    await erp.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(erp.getByText('Saved. The website uses it now.')).toBeVisible();

    const v = await (await browser.newContext()).newPage();
    const pop = v.getByTestId('offer-popup');
    await v.goto('/tours');
    await v.waitForTimeout(1000);
    await expect(pop).toHaveCount(0); // logo is off, so only the 2 second wait is left
    await expect(pop).toBeVisible({ timeout: 4000 });
    const at = Date.now();
    await expect(pop).toHaveCount(0, { timeout: 7000 });
    expect(Date.now() - at).toBeGreaterThan(3000);
    await v.reload();
    await expect(pop).toBeVisible({ timeout: 5000 }); // every time

    expect((await put(ctx, baseURL!, { popup_repeat: 'day', popup_pages: 'home', popup_seconds: 0, popup_delay: 0 })).ok()).toBeTruthy();
    expect((await put(ctx, baseURL!, { popup_seconds: 2 })).status()).toBe(422);
    const w = await (await browser.newContext()).newPage();
    const p2 = w.getByTestId('offer-popup');
    await w.goto('/contact');
    await w.waitForTimeout(1500);
    await expect(p2).toHaveCount(0);
    await w.goto('/');
    await expect(p2).toBeVisible({ timeout: 4000 });
    await w.keyboard.press('Escape');
    await expect(p2).toHaveCount(0);
    const again = await w.context().newPage(); // a new tab is a new visit, but the same day
    await again.goto('/');
    await again.waitForTimeout(1500);
    await expect(again.getByTestId('offer-popup')).toHaveCount(0);

    expect((await put(ctx, baseURL!, { popup_mode: 'off', popup_repeat: 'every' })).ok()).toBeTruthy();
    await w.goto('/');
    await w.waitForTimeout(1500);
    await expect(p2).toHaveCount(0);
  });
});

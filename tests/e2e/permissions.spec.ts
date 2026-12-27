import type { Browser, Page } from '@playwright/test';
import bcrypt from 'bcryptjs';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

const run = Date.now().toString(36);
const who = { a: `E2E Perm A ${run}`, b: `E2E Perm B ${run}` };
const mail = (k: string) => `e2e-perm-${k}-${run}@example.test`;

async function signIn(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { sessionStorage.setItem('vc-intro-off', '1'); sessionStorage.setItem('vc-alerts-off', '1'); } catch {} });
  await page.goto('/erp/login?method=email');
  await page.fill('#email', email); await page.fill('#password', process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/erp(\/|$)(?!login)/);
  return page;
}
const csrf = async (p: Page) => (await p.evaluate(() => document.documentElement.innerHTML)).match(/\\?"csrf\\?":\\?"([^"\\]+)/)![1];
const call = async (p: Page, path: string, method: string, data: object) => { const token = await csrf(p); return p.request.fetch(path, { method, data, headers: { 'X-CSRF-Token': token, origin: new URL(p.url()).origin } }); };

test.describe.serial('one section per person', () => {
  const ids = { a: 0, b: 0 };
  let a: Page;
  test.beforeAll(async () => {
    const c = await db();
    const hash = await bcrypt.hash(process.env.E2E_PASSWORD!, 10);
    for (const k of ['a', 'b'] as const) { const [r] = await c.query<ResultSetHeader>("INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, 'support', 1)", [who[k], mail(k), hash]); ids[k] = r.insertId; }
    await c.end();
  });
  test.afterAll(async () => { await a?.context().close(); });

  test('the super admin opens only dream tours for one person', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE }); const page = await ctx.newPage();
    await page.goto('/erp/users');
    await page.getByTestId(`permissions-${ids.a}`).click();
    await page.getByTestId('pick-sections').check();
    const boxes = page.locator('[data-testid^="sec-"]');
    for (let i = 0; i < (await boxes.count()); i++) { const on = (await boxes.nth(i).getAttribute('data-testid')) === 'sec-custom_tours'; if ((await boxes.nth(i).isChecked()) !== on) await boxes.nth(i).locator('xpath=ancestor::label').click(); }
    await page.getByTestId('save-permissions').click();
    await expect(page.getByRole('status').first()).toBeVisible();
    await ctx.close();
  });

  test('that person sees and reaches only that section', async ({ browser }) => {
    a = await signIn(browser, mail('a'));
    const nav = a.getByRole('navigation').first();
    await expect(nav.getByRole('link', { name: /Dream tour requests/ })).toBeVisible();
    for (const n of ['Bookings', 'Enquiries', 'Payments', 'Staff & permissions', 'Settings', 'Customers']) await expect(a.locator('aside, nav').getByRole('link', { name: n, exact: true })).toHaveCount(0);
    await a.goto('/erp/custom-tours');
    await expect(a.getByRole('heading', { name: 'Dream tour requests' })).toBeVisible();
    for (const p of ['bookings', 'enquiries', 'payments', 'users', 'settings', 'customers', 'access', 'logs', 'backup']) {
      await a.goto(`/erp/${p}`);
      await expect(a.getByRole('heading', { level: 1 }), p).not.toHaveText(/Bookings|Enquiries|Payments|Staff|Settings|Customers|Open sections|log|Backup/i);
    }
    await a.goto('/erp/custom-tours');
    expect((await call(a, '/api/erp/enquiries/1', 'PATCH', { status: 'closed' })).status()).toBe(403);
    expect((await call(a, '/api/erp/bookings/1', 'PATCH', { status: 'confirmed' })).status()).toBe(403);
    expect((await call(a, `/api/erp/users/${ids.a}`, 'PATCH', { role: 'super_admin' })).status()).toBeGreaterThanOrEqual(400);
    expect((await call(a, `/api/erp/access/${ids.b}`, 'PATCH', { section: 'custom_tours', on: true })).status()).toBe(403);
  });

  test('PIN and password are changed by the super admin only, and nobody else sees that', async () => {
    await a.goto('/erp/account');
    // Staff see no PIN or password fields, only a button to ask the super admin for new ones.
    await expect(a.locator('input[type=password], [name=pin], [name=next]')).toHaveCount(0);
    await expect(a.getByTestId('forgot-password')).toHaveCount(0);
    await expect(a.getByRole('button', { name: 'Ask for a new PIN or password' })).toBeVisible();
    expect((await call(a, '/api/erp/account/pin', 'POST', { pin: '482915', password: process.env.E2E_PASSWORD })).status()).toBe(403);
    expect((await call(a, '/api/erp/account/password', 'POST', { current: process.env.E2E_PASSWORD, password: 'Another-pass-2468!' })).status()).toBe(403);
  });

  test('giving work to others needs its own permission', async () => {
    const c = await db();
    const [r] = await c.query<ResultSetHeader>("INSERT INTO tour_requests (reference, name, phone, stops) VALUES (?, 'E2E Perm guest', '01700000000', '[]')", [`DT-${run}`]);
    await a.goto(`/erp/custom-tours/${r.insertId}`);
    // Nobody has it yet: this person may take it, but gets no list of colleagues to give it to.
    await expect(a.locator('#req-assign')).toHaveText('Take it');
    expect((await call(a, `/api/erp/custom-tours/${r.insertId}`, 'PATCH', { assigned_to: ids.b })).status()).toBe(403);
    expect((await call(a, `/api/erp/custom-tours/${r.insertId}`, 'PATCH', { status: 'planning' })).status()).toBe(200);
    // The super admin lets this person give work to others, and hand out only this one section.
    await c.query("UPDATE users SET sections = '[\"custom_tours\",\"assign\"]', `grants` = '[\"custom_tours\"]' WHERE id = ?", [ids.a]);
    expect((await call(a, `/api/erp/custom-tours/${r.insertId}`, 'PATCH', { assigned_to: ids.b })).status()).toBe(200);
    const [[row]] = await c.query<RowDataPacket[]>('SELECT assigned_to FROM tour_requests WHERE id = ?', [r.insertId]); await c.end();
    expect(row.assigned_to).toBe(ids.b);
  });

  test('a helper hands out only the sections given to them', async () => {
    await a.goto('/erp/access');
    await expect(a.getByRole('heading', { level: 1 })).toHaveText(/Open sections/i);
    expect((await call(a, `/api/erp/access/${ids.b}`, 'PATCH', { section: 'custom_tours', on: true })).status()).toBe(200);
    expect((await call(a, `/api/erp/access/${ids.b}`, 'PATCH', { section: 'payments', on: true })).status()).toBe(403);
    expect((await call(a, `/api/erp/access/${ids.a}`, 'PATCH', { section: 'payments', on: true })).status()).toBeGreaterThanOrEqual(400);
    await a.goto('/erp/users');
    await expect(a.getByRole('heading', { level: 1 })).not.toHaveText(/Staff/);
  });
});

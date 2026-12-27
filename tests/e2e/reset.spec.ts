import type { Browser, Page } from '@playwright/test';
import bcrypt from 'bcryptjs';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db } from './db';

const run = Date.now().toString(36);
const owner = { name: `E2E Reset Owner ${run}`, email: `e2e-reset-owner-${run}@example.test` };
const staff = { name: `E2E Reset Staff ${run}`, email: `e2e-reset-staff-${run}@example.test`, phone: `018${String(Date.now()).slice(-8)}` };

async function signIn(browser: Browser, email: string, password: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { sessionStorage.setItem('vc-intro-off', '1'); sessionStorage.setItem('vc-alerts-off', '1'); } catch {} });
  await page.goto('/erp/login?method=email');
  await page.fill('#email', email); await page.fill('#password', password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  return page;
}
const inErp = (p: Page) => p.waitForURL(/\/erp(\/|$)(?!login)/);
const call = async (p: Page, path: string, data: object) => {
  const token = (await p.evaluate(() => document.documentElement.innerHTML)).match(/\\?"csrf\\?":\\?"([^"\\]+)/)![1];
  return p.request.post(path, { data, headers: { 'X-CSRF-Token': token, origin: new URL(p.url()).origin } });
};

test.describe.serial('forgotten PIN and password', () => {
  const ids = { owner: 0, staff: 0 };
  let boss: Page, worker: Page;
  test.beforeAll(async () => {
    const c = await db(); const hash = await bcrypt.hash(process.env.E2E_PASSWORD!, 10);
    const [a] = await c.query<ResultSetHeader>("INSERT INTO users (name, email, password_hash, role, is_active, alert_seen_id) VALUES (?, ?, ?, 'super_admin', 1, (SELECT COALESCE(MAX(x.id), 0) FROM staff_alerts x))", [owner.name, owner.email, hash]);
    const [b] = await c.query<ResultSetHeader>("INSERT INTO users (name, email, phone, password_hash, role, is_active, alert_seen_id) VALUES (?, ?, ?, ?, 'support', 1, (SELECT COALESCE(MAX(x.id), 0) FROM staff_alerts x))", [staff.name, staff.email, staff.phone, hash]);
    ids.owner = a.insertId; ids.staff = b.insertId; await c.end();
  });
  test.afterAll(async () => {
    await boss?.context().close(); await worker?.context().close();
    const c = await db();
    await c.query('DELETE FROM reset_requests WHERE user_id IN (?, ?)', [ids.owner, ids.staff]);
    await c.query('DELETE FROM staff_alerts WHERE user_id IN (?, ?) OR actor_id IN (?, ?)', [ids.owner, ids.staff, ids.owner, ids.staff]);
    await c.query('DELETE FROM users WHERE id IN (?, ?)', [ids.owner, ids.staff]);
    await c.end();
  });

  test('the signed-in super admin sets a new password and PIN without the old ones', async ({ browser }) => {
    const other = await signIn(browser, owner.email, process.env.E2E_PASSWORD!); await inErp(other);
    boss = await signIn(browser, owner.email, process.env.E2E_PASSWORD!); await inErp(boss);
    await boss.goto('/erp/account');
    const pw = boss.locator('form').filter({ hasText: 'New password' });
    await pw.getByTestId('forgot-password').click();
    await expect(pw.locator('[name=current]')).toHaveCount(0);
    await pw.locator('[name=next]').fill(`Fresh-pass-${run}-1`); await pw.locator('[name=confirm]').fill(`Fresh-pass-${run}-1`);
    await pw.getByRole('button', { name: 'Set new password' }).click();
    await expect(boss.getByText('Password changed. Other devices were signed out.')).toBeVisible();
    await other.goto('/erp/account'); await expect(other).toHaveURL(/\/erp\/login/); await other.context().close();
    const pin = boss.locator('form').filter({ hasText: 'New PIN' });
    await pin.getByTestId('forgot-PIN').click();
    await pin.locator('[name=pin]').fill(`pin-${run}-own`); await pin.locator('[name=confirm]').fill(`pin-${run}-own`);
    await pin.getByRole('button', { name: 'Set new PIN' }).click();
    await expect(boss.getByText('PIN saved.')).toBeVisible();
    // A wrong current password is still refused when it is not a reset.
    expect((await call(boss, '/api/erp/account/password', { current: 'nope', next: `Other-pass-${run}-2` })).status()).toBe(422);
    const again = await signIn(browser, owner.email, `Fresh-pass-${run}-1`); await inErp(again); await again.context().close();
  });

  test('staff cannot reset anything themselves, only ask', async ({ browser }) => {
    worker = await signIn(browser, staff.email, process.env.E2E_PASSWORD!); await inErp(worker);
    for (const [p, d] of [['/api/erp/account/password', { reset: true, next: 'Hacked-pass-12345' }], ['/api/erp/account/pin', { reset: true, pin: 'hacked-pin-99' }], ['/api/erp/users/requests/1', { pin: 'hacked-pin-99' }]] as const) expect((await call(worker, p, d)).status(), p).toBe(403);
    await worker.goto('/erp/account');
    await expect(worker.getByTestId('forgot-password')).toHaveCount(0);
    await worker.locator('[name=note]').fill('I forgot my PIN');
    await worker.getByRole('button', { name: 'Ask for a new PIN or password' }).click();
    await expect(worker.getByTestId('reset-waiting')).toBeVisible();
  });

  test('the sign-in page takes the request too, and says the same for a stranger', async ({ page }) => {
    for (const who of [staff.phone, 'Nobody At All 123']) {
      await page.goto('/erp/login'); await page.getByTestId('forgot-open').click();
      await page.fill('#who', who); await page.getByRole('button', { name: 'Send request to the admin' }).click();
      await expect(page.getByTestId('forgot-sent')).toContainText('If we found your account');
    }
    const c = await db();
    const [r] = await c.query<RowDataPacket[]>("SELECT via FROM reset_requests WHERE user_id = ? AND status = 'pending'", [ids.staff]);
    const [a] = await c.query<RowDataPacket[]>("SELECT user_id FROM staff_alerts WHERE kind = 'reset' AND actor_id = ?", [ids.staff]);
    const [o] = await c.query<RowDataPacket[]>("SELECT id FROM users WHERE role = 'super_admin' AND is_active = 1");
    await c.end();
    expect(r).toHaveLength(1); // one open request per person
    expect(a.map((x) => x.user_id).sort()).toEqual(o.map((x) => x.id).sort()); // super admins only
  });

  test('the super admin accepts, hands over the new PIN, and it works', async ({ browser }) => {
    expect((await (await boss.request.get('/api/erp/notify/feed')).json()).items.map((i: { title: string }) => i.title).join()).toContain(staff.name);
    await boss.goto('/erp/users');
    const row = boss.getByTestId(`reset-${ids.staff}`);
    await expect(row).toContainText('I forgot my PIN');
    if (await row.getByRole('button', { name: 'Accept' }).count()) await row.getByRole('button', { name: 'Accept' }).click();
    await row.getByTestId('reset-make').click();
    const pin = await row.getByTestId('reset-value').inputValue();
    expect(pin).toMatch(/^[a-z][2-9][a-z2-9]{6}$/);
    if (process.env.SHOTS_DIR) await boss.screenshot({ path: `${process.env.SHOTS_DIR}/reset-accept.png` });
    await row.getByRole('button', { name: 'Set and close request' }).click();
    await expect(boss.getByTestId('reset-done')).toContainText(pin);
    await expect(row).toHaveCount(0);
    await worker.goto('/erp/account'); await expect(worker).toHaveURL(/\/erp\/login/); // old sessions end
    await worker.goto('/erp/login'); await worker.fill('#pin', pin);
    await worker.getByRole('button', { name: 'Sign in', exact: true }).click(); await inErp(worker);
  });
});

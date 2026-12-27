import type { Browser, Page } from '@playwright/test';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

const run = Date.now().toString(36);
const phone = (n: number) => `017${String(Date.now()).slice(-7)}${n}`;
const names = { a: `E2E Staff A ${run}`, b: `E2E Staff B ${run}` };
const mail = (k: string) => `e2e-own-${k}-${run}@example.test`;
const ids = { a: 0, b: 0, bookB: 0, bookFree: 0, enqB: 0, reqB: 0, planB: 0, payB: 0, task: 0 };
let a: Page, admin: Page;

const csrf = async (p: Page) => (await p.evaluate(() => document.documentElement.innerHTML)).match(/\\?"csrf\\?":\\?"([^"\\]+)/)![1];
const call = async (p: Page, path: string, method: string, data?: object) => { const token = await csrf(p); return p.request.fetch(path, { method, data, headers: { 'X-CSRF-Token': token, origin: new URL(p.url()).origin } }); };
async function signIn(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { sessionStorage.setItem('vc-alerts-off', '1'); } catch {} });
  await page.goto('/erp/login?method=email');
  await page.fill('#email', email); await page.fill('#password', process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/erp$/);
  return page;
}
const one = async (sql: string, args: unknown[] = []) => { const c = await db(); const [r] = await c.query<RowDataPacket[]>(sql, args); await c.end(); return r[0]; };

test.describe.serial('staff see only their own work', () => {
  test.beforeAll(async ({ browser }) => {
    const c = await db();
    const hash = await bcrypt.hash(process.env.E2E_PASSWORD!, 10);
    const ins = async (sql: string, args: unknown[]) => (await c.query<ResultSetHeader>(sql, args))[0].insertId;
    for (const k of ['a', 'b'] as const) ids[k] = await ins("INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, 'reservations', 1)", [names[k], mail(k), hash]);
    const book = (n: string, to: number | null, total: number, paid: number) => ins(
      "INSERT INTO bookings (invoice_no, token, status, payment_status, item_type, item_title, name, phone, check_in, adults, total, paid_amount, source, assigned_to, received_by) VALUES (?, ?, 'confirmed', 'partial', 'tour', 'E2E Own Tour', ?, ?, CURDATE() + INTERVAL 3 DAY, 2, ?, ?, 'website', ?, ?)",
      [`VO-${n}-${run}`.slice(0, 20), crypto.randomBytes(16).toString('hex'), `E2E Own ${n} ${run}`, phone(n === 'B' ? 1 : 2), total, paid, to, to]);
    ids.bookB = await book('B', ids.b, 10000, 4000);
    ids.bookFree = await book('Free', null, 5000, 0);
    ids.payB = await ins("INSERT INTO booking_payments (booking_id, amount, method, status, submitted_by, recorded_by, received_by, confirmed_by, confirmed_at) VALUES (?, 4000, 'cash', 'verified', 'staff', ?, ?, ?, NOW())", [ids.bookB, ids.b, ids.b, ids.b]);
    ids.enqB = await ins("INSERT INTO enquiries (reference, kind, name, phone, assigned_to) VALUES (?, 'custom', ?, ?, ?)", [`EO${run}`, `E2E Own Enq ${run}`, phone(3), ids.b]);
    ids.reqB = await ins("INSERT INTO tour_requests (reference, name, phone, stops, assigned_to) VALUES (?, ?, ?, '[]', ?)", [`DO-${run}`, `E2E Own Dream ${run}`, phone(4), ids.b]);
    ids.planB = await ins("INSERT INTO tour_plans (plan_no, token, title, name, phone, data, created_by, updated_by) VALUES (?, ?, ?, 'x', 'x', '{}', ?, ?)", [`TO-${run}`, crypto.randomBytes(16).toString('hex'), `E2E Own Plan ${run}`, ids.b, ids.b]);
    await c.end();
    a = await signIn(browser, mail('a'));
    admin = await (await browser.newContext({ storageState: STATE })).newPage();
  });
  test.afterAll(async () => {
    await a?.context().close(); await admin?.context().close();
    const c = await db();
    await c.query('DELETE FROM bookings WHERE name LIKE ?', [`E2E Own%${run}`]);
    await c.query('DELETE FROM enquiries WHERE name LIKE ?', [`E2E %${run}`]);
    await c.query('DELETE FROM tour_requests WHERE id = ?', [ids.reqB]); await c.query('DELETE FROM tour_plans WHERE id = ?', [ids.planB]);
    await c.query('DELETE FROM tasks WHERE title LIKE ?', [`E2E %${run}`]);
    await c.query('DELETE FROM users WHERE id IN (?, ?)', [ids.a, ids.b]);
    await c.end();
  });

  test('lists and exports leave out a colleague and keep the free ones', async () => {
    for (const [path, secret] of [[`/erp/bookings?q=${run}`, `E2E Own B ${run}`], [`/erp/payments?q=${run}`, `E2E Own B ${run}`], [`/erp/enquiries?q=E2E`, `E2E Own Enq ${run}`], ['/erp/custom-tours', `E2E Own Dream ${run}`], ['/erp/plans', `E2E Own Plan ${run}`], [`/erp/customers?q=${run}`, `E2E Own B ${run}`], ['/erp', `E2E Own B ${run}`]]) {
      await a.goto(path);
      await expect(a.getByRole('heading', { level: 1 }), path).toBeVisible();
      await expect(a.getByRole('main').getByText(secret), path).toHaveCount(0);
      await admin.goto(path);
      if (path !== '/erp') await expect(admin.getByRole('main').getByText(secret).first(), path).toBeVisible();
    }
    await a.goto(`/erp/bookings?q=${run}`);
    await expect(a.getByRole('main').getByText(`E2E Own Free ${run}`)).toBeVisible();
    for (const [p, secret] of [['bookings', 'E2E Own B'], ['enquiries', 'E2E Own Enq']]) {
      const r = await a.request.get(`/api/erp/${p}/export`);
      expect(r.status()).toBe(200);
      expect(await r.text()).not.toContain(`${secret} ${run}`);
      expect(await (await admin.request.get(`/api/erp/${p}/export`)).text()).toContain(`${secret} ${run}`);
    }
  });

  test("a colleague's records cannot be opened or changed", async () => {
    for (const p of [`bookings/${ids.bookB}`, `bookings/${ids.bookB}/invoice`, `enquiries/${ids.enqB}`, `custom-tours/${ids.reqB}`, `custom-tours/new?edit=${ids.reqB}`, `plans/${ids.planB}`, `team/${ids.b}`]) {
      await a.goto(`/erp/${p}`);
      await expect(a.getByText(run).filter({ hasNotText: names.a }), p).toHaveCount(0);
    }
    await a.goto('/erp/tasks');
    const tries: [string, string, object?][] = [
      [`bookings/${ids.bookB}`, 'PATCH', { status: 'cancelled' }], [`bookings/${ids.bookB}/payments`, 'POST', { amount: 100, method: 'cash' }], [`bookings/${ids.bookB}/notes`, 'POST', { note: 'x y z' }],
      [`bookings/${ids.bookB}/release`, 'POST', { on: true }], [`bookings/${ids.bookB}/documents`, 'GET'], [`enquiries/${ids.enqB}`, 'PATCH', { status: 'cancelled' }], [`enquiries/${ids.enqB}/notes`, 'POST', { note: 'x y z' }],
      [`enquiries/${ids.enqB}/convert`, 'POST', {}], [`custom-tours/${ids.reqB}`, 'PATCH', { status: 'closed' }], [`custom-tours/${ids.reqB}/notes`, 'POST', { note: 'x y z' }], [`plans/${ids.planB}`, 'PATCH', { status: 'sent' }], [`plans/${ids.planB}`, 'DELETE'],
      ['plans', 'POST', { copy_of: ids.planB }], ['plans', 'POST', { request_id: ids.reqB }], ['tasks', 'POST', { title: 'E2E peek', assigned_to: ids.a, link_type: 'booking', link_id: ids.bookB }],
    ];
    for (const [p, m, d] of tries) expect([403, 404, 405], `${m} ${p}`).toContain((await call(a, `/api/erp/${p}`, m, d)).status());
    expect((await one('SELECT status FROM bookings WHERE id = ?', [ids.bookB])).status).toBe('confirmed');
    expect((await one('SELECT status FROM enquiries WHERE id = ?', [ids.enqB])).status).toBe('new');
  });

  test('taking a free booking makes it theirs; giving it away is refused', async () => {
    await a.goto(`/erp/bookings?q=${run}`);
    expect((await call(a, `/api/erp/bookings/${ids.bookFree}`, 'PATCH', { assigned_to: ids.b })).status()).toBe(403);
    await a.locator('tr').filter({ hasText: `E2E Own Free ${run}` }).getByTestId('take-it').click();
    await expect(a.getByTestId('take-it')).toHaveCount(0);
    expect((await one('SELECT assigned_to FROM bookings WHERE id = ?', [ids.bookFree])).assigned_to).toBe(ids.a);
  });

  test('a lead they bring counts in their own results, not in a colleague’s', async () => {
    await a.goto('/erp');
    await expect(a.getByTestId('money-panel')).toHaveCount(0);
    await expect(a.getByTestId('score-table')).toHaveCount(0);
    await expect(a.getByTestId('score-leads')).toHaveText('0');
    await a.getByTestId('add-lead').click();
    await a.getByTestId('lead-form').getByLabel('Name').fill(`E2E Lead ${run}`);
    await a.getByTestId('lead-form').getByLabel('Phone / WhatsApp').fill(phone(5));
    await a.getByTestId('lead-save').click();
    await a.waitForURL(/\/erp\/enquiries\/\d+$/);
    await expect(a.getByText(`Written down by ${names.a}`)).toBeVisible();
    await a.goto('/erp/team');
    await expect(a).toHaveURL(new RegExp(`/erp/team/${ids.a}$`));
    await expect(a.getByTestId('score-leads')).toHaveText('1');
    await expect(a.getByTestId('score-received')).toHaveText('৳0');
    await a.goto('/erp/performance');
    await expect(a.getByTestId('score-table')).toHaveCount(0);
    await admin.goto('/erp/performance');
    const row = admin.getByTestId(`score-${ids.b}`);
    await expect(row).toContainText('৳10,000'); await expect(row).toContainText('৳4,000');
  });

  test('the owner sees who received how much, and what is due', async () => {
    await admin.goto('/erp?r=today');
    await expect(admin.getByTestId(`collector-${ids.b}`)).toContainText('৳4,000');
    const num = async (id: string) => Number((await admin.getByTestId(id).innerText()).replace(/[^\d]/g, ''));
    const now = await one("SELECT COALESCE(SUM(total),0) AS t, COALESCE(SUM(LEAST(paid_amount,total)),0) AS p, COALESCE(SUM(GREATEST(total-paid_amount,0)),0) AS d FROM bookings WHERE awaiting_payment = 0 AND status <> 'cancelled' AND created_at >= CURDATE()");
    expect(await num('money-booked')).toBe(Math.round(Number(now.t))); expect(await num('money-paid')).toBe(Math.round(Number(now.p))); expect(await num('money-due')).toBe(Math.round(Number(now.d)));
    // Money entered by A is written to A.
    await a.goto(`/erp/bookings/${ids.bookFree}`);
    const r = await call(a, `/api/erp/bookings/${ids.bookFree}/payments`, 'POST', { amount: 1500, method: 'cash' });
    expect(r.ok()).toBeTruthy();
    expect((await one('SELECT received_by FROM booking_payments WHERE booking_id = ?', [ids.bookFree])).received_by).toBe(ids.a);
    await admin.reload();
    await expect(admin.getByTestId(`collector-${ids.a}`)).toContainText('৳1,500');
  });

  test('work is given by area, handed in, sent back with a note, and approved', async () => {
    const title = `E2E Banner ${run}`;
    await admin.goto('/erp/tasks');
    const res = await call(admin, '/api/erp/tasks', 'POST', { title, assigned_to: ids.a, area: 'marketing' });
    expect(res.ok()).toBeTruthy();
    ids.task = (await one('SELECT id FROM tasks WHERE title = ?', [title])).id;
    await a.goto(`/erp/tasks/${ids.task}`);
    await expect(a.getByText('Marketing & social media').first()).toBeVisible();
    await expect(a.getByRole('button', { name: 'Mark done' })).toHaveCount(0);
    await expect(a.getByTestId('task-finish')).toBeDisabled();
    await a.locator('#task-note').fill('Posted three banners');
    await a.getByTestId('task-finish').click();
    await expect(a.getByTestId('waiting-check')).toBeVisible();
    await expect(a.getByTestId('task-review')).toHaveCount(0);
    await a.waitForLoadState('networkidle');
    // The person who did the work cannot approve it.
    await call(a, `/api/erp/tasks/${ids.task}`, 'PATCH', { status: 'done' });
    expect((await one('SELECT status FROM tasks WHERE id = ?', [ids.task])).status).toBe('review');
    expect((await call(a, `/api/erp/tasks/${ids.task}`, 'PATCH', { action: 'send_back', note: 'fine' })).status()).toBe(403);

    await admin.goto('/erp/tasks?view=check');
    await admin.getByRole('link', { name: title }).click();
    await admin.getByTestId('needs-changes').click();
    await admin.getByTestId('fix-note').fill('Wrong price on the second banner, use 6500');
    await admin.getByTestId('send-back').click();
    await expect(admin.getByTestId('fix-this')).toContainText('use 6500');
    await a.reload();
    await expect(a.getByTestId('fix-this')).toContainText('use 6500');
    await a.locator('#task-note').fill('Fixed the price');
    await a.getByTestId('task-finish').click();
    await expect(a.getByTestId('waiting-check')).toBeVisible();
    await admin.reload();
    await admin.getByTestId('approve').click();
    await expect(admin.getByTestId('task-review')).toHaveCount(0);
    const t = await one('SELECT status, sent_back, fix_note FROM tasks WHERE id = ?', [ids.task]);
    expect(t).toMatchObject({ status: 'done', sent_back: 1, fix_note: null });
    await a.goto('/erp');
    await expect(a.getByTestId('score-tasks')).toHaveText('1');
  });

  test('help opens on the page', async () => {
    await a.goto('/erp/bookings');
    await a.getByTestId('page-help').getByRole('button').click();
    await expect(a.getByTestId('page-help')).toContainText('সব বুকিং আর ইনভয়েস');
  });
});

import type { Page } from '@playwright/test';
import crypto from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, E2E_EDITOR, STATE } from './db';

const run = Date.now().toString(36);
const ins = async (sql: string, args: unknown[]) => { const c = await db(); const [r] = await c.query<ResultSetHeader>(sql, args); await c.end(); return r.insertId; };
const count = async (sql: string, args: unknown[] = []) => { const c = await db(); const [r] = await c.query<RowDataPacket[]>(sql, args); await c.end(); return Number(r[0].n); };
const booking = (n: string, day = 'NOW()') => ins(`INSERT INTO bookings (invoice_no, token, status, payment_status, item_type, item_title, name, phone, adults, total, paid_amount, source, created_at) VALUES (?, ?, 'confirmed', 'partial', 'tour', 'T', ?, '01700000321', 1, 9000, 3000, 'website', ${day})`, [`CL${n}${run}`.slice(0, 20), crypto.randomBytes(16).toString('hex'), `E2E Clean ${n} ${run}`]);
const pay = (b: number, n: number) => ins("INSERT INTO booking_payments (booking_id, amount, method, status, submitted_by, confirmed_at) VALUES (?, ?, 'cash', 'verified', 'staff', NOW())", [b, n]);
const confirm = async (page: Page, pw = process.env.E2E_PASSWORD!) => { await page.getByTestId('confirm-password').fill(pw); await page.getByTestId('confirm-delete').click(); };

test.describe.serial('deleting test data', () => {
  let page: Page;
  test.beforeAll(async ({ browser }) => { page = await (await browser.newContext({ storageState: STATE })).newPage(); });
  test.afterAll(async () => { await page.context().close(); const c = await db(); await c.query('DELETE FROM bookings WHERE name LIKE ?', [`E2E Clean%${run}`]); await c.end(); });

  test('a payment is deleted from the payments list and the due is counted again', async () => {
    const b = await booking('Pay'); const p = await pay(b, 1000); await pay(b, 2000);
    await page.goto(`/erp/payments?q=${encodeURIComponent(run)}`);
    await page.getByTestId(`delete-payments-${p}`).click();
    await confirm(page, 'wrong-password');
    await expect(page.getByTestId('password-dialog').getByRole('alert')).toContainText('Wrong password');
    expect(await count('SELECT COUNT(*) AS n FROM booking_payments WHERE id = ?', [p])).toBe(1);
    await confirm(page);
    await expect(page.getByTestId('password-dialog')).toHaveCount(0);
    await expect(page.getByTestId(`delete-payments-${p}`)).toHaveCount(0);
    expect(await count('SELECT paid_amount AS n FROM bookings WHERE id = ?', [b])).toBe(2000);
    await page.goto(`/erp/bookings/${b}`);
    await expect(page.getByText(/Payment deleted: 1000\.00 via cash/)).toBeVisible();
  });

  test('several bookings are ticked and deleted together', async () => {
    const x = await booking('One'), y = await booking('Two'), z = await booking('Stay'); await pay(x, 3000);
    await page.goto(`/erp/bookings?q=${encodeURIComponent(run)}`);
    await page.getByTestId(`pick-${x}`).check(); await page.getByTestId(`pick-${y}`).check();
    await expect(page.getByTestId('bulk-bar')).toContainText('2 selected');
    await page.getByTestId('bulk-delete').click();
    await confirm(page);
    await expect(page.getByTestId(`pick-${x}`)).toHaveCount(0);
    await expect(page.getByTestId(`pick-${z}`)).toBeVisible();
    expect(await count('SELECT COUNT(*) AS n FROM bookings WHERE id IN (?, ?)', [x, y])).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM booking_payments WHERE booking_id = ?', [x])).toBe(0);
  });

  test('an enquiry is deleted from its page', async () => {
    const e = await ins("INSERT INTO enquiries (reference, kind, name, phone) VALUES (?, 'custom', ?, '01700000654')", [`CE${run}`, `E2E Clean Enq ${run}`]);
    await page.goto(`/erp/enquiries/${e}`);
    await page.getByTestId(`delete-enquiries-${e}`).click();
    await confirm(page);
    await page.waitForURL(/\/erp\/enquiries$/);
    expect(await count('SELECT COUNT(*) AS n FROM enquiries WHERE id = ?', [e])).toBe(0);
  });

  test('clear test data up to a day keeps newer records and asks for DELETE and the password', async () => {
    const old = await booking('Old', "'2001-02-03 10:00:00'"), now = await booking('New');
    await page.goto('/erp/cleanup');
    await page.getByLabel(/Only until this day/).fill('04/02/2001');
    await page.getByLabel(/Only until this day/).press('Tab');
    await expect(page.getByTestId('count-bookings')).toHaveText('1');
    await page.getByTestId('clear-bookings').check();
    await expect(page.getByTestId('cleanup-go')).toBeDisabled();
    await page.getByTestId('cleanup-word').fill('DELETE');
    await page.getByTestId('cleanup-password').fill(process.env.E2E_PASSWORD!);
    await page.getByTestId('cleanup-go').click();
    await expect(page.getByTestId('count-bookings')).toHaveText('0');
    expect(await count('SELECT COUNT(*) AS n FROM bookings WHERE id = ?', [old])).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM bookings WHERE id = ?', [now])).toBe(1);
  });

  test('other staff cannot delete, not even by hand-made requests', async ({ browser }) => {
    const b = await booking('Guard'); const p = await pay(b, 500);
    const s = await (await browser.newContext()).newPage();
    await s.goto('/erp/login?method=email');
    await s.fill('#email', E2E_EDITOR); await s.fill('#password', process.env.E2E_PASSWORD!);
    await s.getByRole('button', { name: 'Sign in', exact: true }).click(); await s.waitForURL(/\/erp$/);
    const token = (await s.evaluate(() => document.documentElement.innerHTML)).match(/\\?"csrf\\?":\\?"([^"\\]+)/)![1];
    const headers = { 'X-CSRF-Token': token, origin: new URL(s.url()).origin };
    const password = process.env.E2E_PASSWORD;
    expect((await s.request.post('/api/erp/cleanup', { headers, data: { type: 'bookings', ids: [b], password } })).status()).toBe(403);
    expect((await s.request.post('/api/erp/cleanup', { headers, data: { clear: ['bookings'], word: 'DELETE', password } })).status()).toBe(403);
    expect((await s.request.delete(`/api/erp/payments/${p}`, { headers, data: { password } })).status()).toBe(403);
    await s.goto('/erp/bookings');
    await expect(s.getByTestId('pick-all')).toHaveCount(0);
    await s.goto('/erp/cleanup');
    await expect(s.getByTestId('cleanup-form')).toHaveCount(0);
    expect(await count('SELECT COUNT(*) AS n FROM booking_payments WHERE id = ?', [p])).toBe(1);
    await s.context().close();
  });
});

import crypto from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { test, expect } from './fixtures';
import { db, E2E_EDITOR, STATE } from './db';

// Editing from the list, and deleting a booking: master admin only, password required.
test.describe.configure({ mode: 'serial' });

let id = 0;
let invoice = '';

test.beforeAll(async () => {
  const conn = await db();
  await conn.execute("DELETE FROM bookings WHERE name = 'E2E Delete Guest'");
  invoice = `VC-E2E-D${Date.now() % 100000}`;
  const [r] = await conn.execute<ResultSetHeader>(
    `INSERT INTO bookings (invoice_no, token, status, payment_status, item_type, item_title, name, phone, adults, total, paid_amount, source)
     VALUES (?, ?, 'pending', 'partial', 'tour', 'E2E Delete Tour', 'E2E Delete Guest', '01700000888', 2, 9000, 1000, 'phone')`,
    [invoice, crypto.randomBytes(16).toString('hex')]);
  id = r.insertId;
  await conn.execute("INSERT INTO booking_payments (booking_id, amount, method, status) VALUES (?, 1000, 'cash', 'verified')", [id]);
  await conn.execute("INSERT INTO booking_notes (booking_id, note) VALUES (?, 'E2E note')", [id]);
  await conn.end();
});
test.afterAll(async () => {
  const conn = await db();
  await conn.execute("DELETE FROM bookings WHERE name = 'E2E Delete Guest'");
  await conn.end();
});

test('staff without the master role see no delete button and the API refuses them', async ({ page }) => {
  await page.goto('/erp/login?method=email');
  await page.fill('#email', E2E_EDITOR);
  await page.fill('#password', process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/erp$/);
  await page.goto(`/erp/bookings?status=pending`);
  await expect(page.getByRole('link', { name: invoice, exact: true })).toBeVisible();
  await expect(page.getByTestId(`delete-booking-${id}`)).toHaveCount(0);
  await expect(page.getByTestId(`edit-booking-${id}`)).toHaveCount(0);
  await page.goto(`/erp/bookings/${id}`);
  await expect(page.getByTestId(`delete-booking-${id}`)).toHaveCount(0);
  const res = await page.request.delete(`/api/erp/bookings/${id}`, { data: { password: process.env.E2E_PASSWORD } });
  expect(res.status()).toBe(403);
  expect((await res.json()).error).toMatch(/role does not allow/);
});

test('edit button opens the details form', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: STATE });
  const page = await ctx.newPage();
  await page.goto('/erp/bookings?status=pending');
  await page.getByTestId(`edit-booking-${id}`).click();
  await expect(page).toHaveURL(new RegExp(`/erp/bookings/${id}\\?edit=1`));
  const form = page.getByTestId('details-form');
  await expect(form).toBeVisible();
  await form.locator('input[name=address]').fill('E2E Road 1');
  await form.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByText('Details saved')).toBeVisible();
  const conn = await db();
  const [[row]] = await conn.query<RowDataPacket[]>('SELECT address FROM bookings WHERE id = ?', [id]);
  expect(row.address).toBe('E2E Road 1');
  await conn.end();
  await ctx.close();
});

test('master admin deletes only with the right password', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: STATE });
  const page = await ctx.newPage();
  await page.goto(`/erp/bookings/${id}`);
  await page.getByTestId(`delete-booking-${id}`).click();
  const dialog = page.getByTestId('delete-dialog');
  await expect(dialog).toContainText(`Delete booking ${invoice}?`);
  await expect(dialog).toContainText('৳1,000 paid');
  await page.getByTestId('delete-password').fill('not-my-password-1');
  await page.getByTestId('delete-confirm').click();
  await expect(dialog.getByRole('alert')).toHaveText('Wrong password. The booking was not deleted.');
  const conn = await db();
  const [[still]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM bookings WHERE id = ?', [id]);
  expect(Number(still.n)).toBe(1);

  // Keep it closes the dialog without doing anything
  await dialog.getByRole('button', { name: 'Keep it' }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByTestId(`delete-booking-${id}`).click();
  await page.getByTestId('delete-password').fill(process.env.E2E_PASSWORD!);
  await page.getByTestId('delete-confirm').click();
  await page.waitForURL(/\/erp\/bookings$/);
  await expect(page.getByText(`Booking ${invoice} deleted`)).toBeVisible();
  await expect(page.getByRole('link', { name: invoice, exact: true })).toHaveCount(0);

  const [[gone]] = await conn.query<RowDataPacket[]>(
    'SELECT (SELECT COUNT(*) FROM bookings WHERE id = ?) AS b, (SELECT COUNT(*) FROM booking_payments WHERE booking_id = ?) AS p, (SELECT COUNT(*) FROM booking_notes WHERE booking_id = ?) AS n', [id, id, id]);
  expect([Number(gone.b), Number(gone.p), Number(gone.n)]).toEqual([0, 0, 0]);
  const [[log]] = await conn.query<RowDataPacket[]>("SELECT details FROM activity_logs WHERE action = 'delete' AND entity = 'booking' AND entity_id = ? ORDER BY id DESC LIMIT 1", [String(id)]);
  expect(String(log.details)).toContain(invoice);
  await conn.end();
  await ctx.close();
});

test('the list delete button works too and the API needs a password', async ({ browser }) => {
  const conn = await db();
  const inv = `VC-E2E-L${Date.now() % 100000}`;
  const [r] = await conn.execute<ResultSetHeader>(
    `INSERT INTO bookings (invoice_no, token, status, payment_status, item_type, item_title, name, phone, adults, total, source)
     VALUES (?, ?, 'pending', 'unpaid', 'tour', 'E2E Delete Tour', 'E2E Delete Guest', '01700000887', 1, 0, 'phone')`,
    [inv, crypto.randomBytes(16).toString('hex')]);
  const ctx = await browser.newContext({ storageState: STATE });
  const page = await ctx.newPage();
  await page.goto('/erp/bookings?status=pending');
  await page.getByTestId(`delete-booking-${r.insertId}`).click();
  await expect(page.getByTestId('delete-dialog')).not.toContainText('paid. Refund');
  await page.getByTestId('delete-confirm').click();
  await expect(page.getByTestId('delete-dialog').getByRole('alert')).toHaveText('Enter your password.');
  await page.getByTestId('delete-password').fill(process.env.E2E_PASSWORD!);
  await page.getByTestId('delete-confirm').click();
  await expect(page.getByTestId('delete-dialog')).toHaveCount(0);
  await expect(page.getByRole('link', { name: inv, exact: true })).toHaveCount(0);
  const [[gone]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM bookings WHERE id = ?', [r.insertId]);
  expect(Number(gone.n)).toBe(0);
  await conn.end();
  await ctx.close();
});

import type { RowDataPacket } from 'mysql2/promise';
import { expect, test } from './fixtures';
import { STATE, db } from './db';

const BOAT = 'water-inn-luxury-ac-houseboat';
const SHOTS = process.env.SHOTS_DIR;
const day = (n: number) => new Date(Date.now() + n * 864e5 + 6 * 36e5).toISOString().slice(0, 10);

test.describe.serial('ERP: booking taken by phone or at the office', () => {
  test.beforeAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM property_rooms WHERE name_en LIKE 'E2E Office %'");
    const [[p]] = await conn.query<RowDataPacket[]>('SELECT id FROM properties WHERE slug = ?', [BOAT]);
    await conn.execute(
      `INSERT INTO property_rooms (property_id, name_bn, name_en, units, max_guests, price_per_night, is_active, sort_order) VALUES
        (?, 'অফিস ডিলাক্স', 'E2E Office Deluxe', 3, 3, 6000, 1, 1), (?, 'অফিস স্যুট', 'E2E Office Suite', 1, 5, 10000, 1, 2)`, [p.id, p.id]);
    await conn.end();
  });

  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name = 'E2E Walkin Guest'");
    await conn.execute("DELETE FROM property_rooms WHERE name_en LIKE 'E2E Office %'");
    await conn.end();
  });

  test('staff book rooms, a guide and food with a bKash advance; the invoice lists every line', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    await page.goto('/erp/bookings/new');
    const f = page.getByTestId('new-booking');
    await f.getByLabel('Full name').fill('E2E Walkin Guest');
    await f.getByLabel('Phone / WhatsApp').fill('01711111111');
    await f.getByRole('tab', { name: 'Houseboat' }).click();
    await f.getByLabel('Package', { exact: true }).click();
    await f.locator(`[role="option"][data-key="houseboat:${BOAT}"]`).click();
    await f.getByLabel('Check-in').fill(day(40));
    await f.getByLabel('Check-out').fill(day(42));
    await f.getByLabel('Adults').fill('5');
    const more = f.getByRole('button', { name: 'More E2E Office Deluxe' });
    await expect(more).toBeEnabled();
    await more.click(); await more.click();
    await f.getByRole('button', { name: 'More E2E Office Suite' }).click();
    await expect(f.getByRole('button', { name: 'More E2E Office Suite' })).toBeDisabled(); // only 1 unit
    await f.getByRole('button', { name: 'Service', exact: true }).click();
    const rows = f.getByTestId('extra-lines').locator(':scope > div');
    await rows.nth(0).getByLabel('Item').fill('Tour guide');
    await expect(rows.nth(0).getByLabel('Price (৳)')).toHaveValue('1500');
    await rows.nth(0).getByLabel(/^Qty/).fill('2');
    await f.getByRole('button', { name: 'Food', exact: true }).click();
    await rows.nth(1).getByLabel('Item').fill('BBQ dinner');
    await expect(rows.nth(1).getByLabel(/^Qty/)).toHaveValue('5');
    await f.getByLabel('Advance received (৳)').fill('10000');
    await f.getByRole('button', { name: 'bKash' }).click();
    const trx = `E2E${Date.now()}`;
    await f.getByLabel('Transaction ID (optional)').fill(trx);
    // Rooms (2 × 6000 + 10000) × 2 nights = 44,000; guide 3,000; BBQ 5 × 900 = 4,500.
    await expect(page.getByTestId('new-booking-total')).toHaveText('৳51,500');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/erp-new-booking.png`, fullPage: true });
    await f.getByRole('button', { name: /Create booking/ }).click();
    await page.waitForURL(/\/erp\/bookings\/\d+$/);
    const id = Number(page.url().split('/').pop());

    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT * FROM bookings WHERE id = ?', [id]);
    const [lines] = await conn.query<RowDataPacket[]>('SELECT qty FROM booking_rooms WHERE booking_id = ? ORDER BY room_id', [id]);
    const [[blocks]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM room_blocks WHERE booking_id = ? AND source = 'booking'", [id]);
    const [[pay]] = await conn.query<RowDataPacket[]>('SELECT amount, method, status, trx_id FROM booking_payments WHERE booking_id = ?', [id]);
    await conn.end();
    expect(Number(b.total)).toBe(51500);
    expect(Number(b.paid_amount)).toBe(10000);
    expect(b.payment_status).toBe('partial');
    expect(b.status).toBe('confirmed');
    expect(b.rooms).toBe(3);
    expect(lines.map((l) => l.qty)).toEqual([2, 1]);
    expect(blocks.n).toBe(6);
    expect(pay).toMatchObject({ method: 'bkash', status: 'verified', trx_id: trx });
    expect(JSON.parse(b.extras_json)).toEqual([
      { label: 'Tour guide', amount: 3000, qty: 2, rate: 1500, kind: 'service', unit: 'day' },
      { label: 'BBQ dinner', amount: 4500, qty: 5, rate: 900, kind: 'food', unit: 'person' },
    ]);

    await page.goto(`/erp/bookings/${id}/invoice`);
    const sheet = page.locator('.inv-sheet[data-copy="customer"]');
    await expect(sheet).toHaveAttribute('data-template', 'signature');
    await expect(sheet).toContainText('E2E Office Deluxe');
    await expect(sheet).toContainText('2 rooms × 2 nights');
    await expect(sheet).toContainText('Tour guide');
    await expect(sheet).toContainText('BBQ dinner');
    await expect(page.locator('.inv-sheet[data-copy="office"]')).toBeVisible();
    if (SHOTS) await sheet.screenshot({ path: `${SHOTS}/invoice-signature.png` });
    // No signature lines on any template or language; a small developer credit under the closing line.
    for (const template of ['signature', 'classic', 'modern', 'compact']) for (const lang of ['en', 'bn']) {
      await page.goto(`/erp/bookings/${id}/invoice?copies=both&template=${template}&lang=${lang}`);
      await expect(page.locator(`.inv-sheet[data-template="${template}"]`)).toHaveCount(2);
      await expect(page.locator('.inv-sheet').filter({ hasText: /Customer signature|Authorised signature|স্বাক্ষর/ })).toHaveCount(0);
      await expect(page.getByTestId('invoice-dev')).toHaveText(['Developed by Sozib Hasan', 'Developed by Sozib Hasan']);
      if (SHOTS) await page.locator('.inv-sheet').first().screenshot({ path: `${SHOTS}/inv-${template}-${lang}.png` });
    }
    await page.goto(`/erp/bookings/${id}/invoice?copies=office&template=modern`);
    await expect(page.locator('.inv-sheet[data-copy="customer"]')).toHaveCount(0);
    await expect(page.locator('.inv-sheet[data-copy="office"]')).toHaveAttribute('data-template', 'modern');
    if (SHOTS) await page.locator('.inv-sheet').first().screenshot({ path: `${SHOTS}/invoice-modern-office.png` });

    // The same rooms cannot be taken twice for those nights.
    const res = await page.request.get(`/api/erp/bookings/rooms?item=houseboat:${BOAT}&ci=${day(40)}&co=${day(42)}`);
    const free = (await res.json()).rooms.filter((r: { name: string }) => r.name.startsWith('E2E Office')).map((r: { free: number }) => r.free);
    expect(free).toEqual([1, 0]);
    await ctx.close();
  });

  test('bookings list has view and invoice buttons', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/bookings?q=E2E Walkin');
    await expect(page.getByRole('link', { name: /^View VC-/ }).first()).toBeVisible();
    await page.getByRole('link', { name: /Invoice VC-/ }).first().click();
    await expect(page.locator('.inv-sheet').first()).toBeVisible();
    await ctx.close();
  });
});

test('a question from a package page lands in Enquiries, already assigned to a team member', async ({ page }) => {
  await page.goto('/tours/sreemangal-tour');
  const box = page.getByTestId('question-box');
  await box.getByRole('button', { name: 'Ask a question' }).click();
  await box.getByLabel('Your question').fill('Can you add bungee jumping and air tickets?');
  await box.getByLabel('Your name').fill('E2E Question Guest');
  await box.getByLabel('Phone / WhatsApp number').fill('01712345678');
  await page.waitForTimeout(2600);
  await box.getByRole('button', { name: 'Send question' }).click();
  const ref = (await box.getByTestId('question-reference').textContent())!.trim();
  const conn = await db();
  const [[e]] = await conn.query<RowDataPacket[]>('SELECT kind, item_type, assigned_to, message FROM enquiries WHERE reference = ?', [ref]);
  const [[note]] = await conn.query<RowDataPacket[]>("SELECT note FROM enquiry_notes n JOIN enquiries e ON e.id = n.enquiry_id WHERE e.reference = ? AND note LIKE 'Auto-assigned%'", [ref]);
  await conn.execute("DELETE FROM enquiries WHERE name = 'E2E Question Guest'");
  await conn.end();
  expect(e).toMatchObject({ kind: 'question', item_type: 'tour', message: 'Can you add bungee jumping and air tickets?' });
  expect(e.assigned_to).toBeTruthy();
  expect(note.note).toMatch(/^Auto-assigned to /);
});

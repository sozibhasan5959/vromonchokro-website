import crypto from 'node:crypto';
import { expect, test } from './fixtures';
import { STATE, db } from './db';

const day = (n: number) => new Date(Date.now() + n * 864e5 + 6 * 36e5).toISOString().slice(0, 10);

test.describe('ERP reports', () => {
  test.beforeAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name = 'E2E Report Guest'");
    await conn.execute(
      `INSERT INTO bookings (invoice_no, token, status, payment_status, item_type, item_title, name, phone, check_in, adults, total, paid_amount, source)
       VALUES (?, ?, 'confirmed', 'partial', 'tour', 'E2E Report Tour', 'E2E Report Guest', '01700000999', ?, 3, 12000, 2000, 'phone')`,
      [`VC-E2E-${Date.now() % 100000}`, crypto.randomBytes(16).toString('hex'), day(3)]);
    await conn.end();
  });
  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name = 'E2E Report Guest'");
    await conn.end();
  });

  test('shows monthly numbers, money to collect and trips leaving this week', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/reports');
    await expect(page.getByTestId('report-kpis')).toContainText('Still to collect');
    await expect(page.getByTestId('report-leaving')).toContainText('E2E Report Guest');
    await expect(page.getByTestId('report-leaving')).toContainText('due ৳10,000');
    await expect(page.getByTestId('report-dues')).toContainText('E2E Report Guest');
    const m = await page.getByTestId('report-month').textContent();
    await page.getByRole('link', { name: 'Previous month' }).click();
    await expect(page.getByTestId('report-month')).not.toHaveText(m || '');
    await ctx.close();
  });
});

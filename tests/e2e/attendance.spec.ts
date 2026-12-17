import type { RowDataPacket } from 'mysql2/promise';
import { expect, test } from './fixtures';
import { E2E_EMAIL, STATE, db } from './db';

const dhaka = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

test.describe.serial('staff attendance', () => {
  let uid = 0;
  test.beforeAll(async () => {
    const conn = await db();
    const [[u]] = await conn.query<RowDataPacket[]>('SELECT id FROM users WHERE email = ?', [E2E_EMAIL]);
    uid = u.id;
    await conn.execute('DELETE FROM attendance WHERE user_id = ?', [uid]);
    await conn.end();
  });
  test.afterAll(async () => {
    const conn = await db();
    await conn.execute('DELETE FROM attendance WHERE user_id = ?', [uid]);
    await conn.end();
  });

  test('staff tap "I\'m in" and "Leaving now" on the dashboard', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp');
    const card = page.getByTestId('attendance-card');
    await card.getByRole('button', { name: /I'm in/ }).click();
    await expect(card.getByTestId('attendance-today')).toContainText('In at');
    await card.getByRole('button', { name: 'Leaving now' }).click();
    await expect(card.getByTestId('attendance-today')).toContainText('Left at');
    const again = await page.request.post('/api/erp/attendance', { data: { action: 'in' }, headers: { 'X-CSRF-Token': 'x' } });
    expect(again.ok()).toBeFalsy();
    await ctx.close();
  });

  test('monthly grid shows today, counts absences, and admins can mark leave', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/attendance');
    const row = page.getByTestId('attendance-grid').locator(`tr[data-user="${uid}"]`);
    const today = dhaka();
    await expect(row.locator(`[data-day="${today}"]`)).toHaveAttribute('data-status', /present|late/);
    // A past working day: mark it as leave.
    const past = await row.locator('button[data-status="absent"]').first().getAttribute('data-day');
    if (past) {
      const before = Number(await row.getByTestId('absent-count').textContent());
      await row.locator(`[data-day="${past}"]`).click();
      const dlg = page.getByRole('dialog', { name: 'Edit attendance' });
      await dlg.getByLabel('Status').selectOption('leave');
      await dlg.getByLabel('Note').fill('E2E sick leave');
      await dlg.getByRole('button', { name: 'Save' }).click();
      await expect(row.locator(`[data-day="${past}"]`)).toHaveAttribute('data-status', 'leave');
      await expect(row.getByTestId('absent-count')).toHaveText(String(before - 1));
    }
    await ctx.close();
  });
});

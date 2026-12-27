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

  test('with the office location set: inside counts, outside is red and not counted, an hour away clocks out', async ({ browser }) => {
    const OFFICE = { latitude: 23.7298, longitude: 90.4126 }, FAR = { latitude: 23.8103, longitude: 90.4125 };
    const conn = await db();
    const one = async () => (await conn.query<RowDataPacket[]>('SELECT * FROM attendance WHERE user_id = ? AND day = ?', [uid, dhaka()]))[0][0];
    await conn.execute('DELETE FROM attendance WHERE user_id = ? AND day = ?', [uid, dhaka()]);
    const [[was]] = await conn.query<RowDataPacket[]>("SELECT setting_value FROM settings WHERE setting_key = 'office'");
    const ctx = await browser.newContext({ storageState: STATE, geolocation: FAR, permissions: ['geolocation'] });
    const page = await ctx.newPage();
    try {
      await page.goto('/erp/attendance');
      const set = page.getByTestId('office-location');
      await set.locator('[name="office-place"]').fill('https://example.com/not-a-map');
      await set.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByText(/No location found in that/)).toBeVisible();
      await set.locator('[name="office-place"]').fill('https://www.google.com/maps/place/Office/@23.7000,90.4000,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d23.7298!4d90.4126');
      await set.locator('[name="office-radius"]').fill('200');
      await set.getByRole('button', { name: 'Save' }).click();
      await expect(set).toContainText('Attendance counts within 200 m');

      // 9 km away: recorded in red, not counted.
      const card = page.getByTestId('attendance-card');
      await card.getByRole('button', { name: /I'm in/ }).click();
      await expect(card.getByTestId('attendance-range')).toContainText('Outside the office range · 9.0 km away. Not counted');
      const cell = page.getByTestId('attendance-grid').locator(`tr[data-user="${uid}"] [data-day="${dhaka()}"]`);
      await expect(cell).toHaveAttribute('data-status', 'outside');
      const log = page.getByTestId('attendance-log').locator(`[data-log="${uid}"]`);
      await expect(log).toContainText('Outside, not counted');
      // Trying again from the same place stays refused.
      await card.getByRole('button', { name: 'Clock in at the office' }).click();
      await expect(page.getByText(/You are outside the office range/)).toBeVisible();

      // At the office: counted at once.
      await ctx.setGeolocation(OFFICE);
      await page.waitForTimeout(500);
      await page.reload();
      await card.getByRole('button', { name: 'Clock in at the office' }).click();
      await expect(card.getByTestId('attendance-range')).toContainText('Within the office range');
      await expect(cell).toHaveAttribute('data-status', /present|late/);

      // Leaves: the open ERP reports it; after an hour the system clocks out at the moment they left.
      await ctx.setGeolocation(FAR);
      await page.reload();
      await expect.poll(async () => (await one()).outside_since, { timeout: 15_000 }).toBeTruthy();
      expect((await one()).check_out).toBeNull();
      await conn.execute('UPDATE attendance SET outside_since = outside_since - INTERVAL 61 MINUTE WHERE user_id = ? AND day = ?', [uid, dhaka()]);
      const left = (await one()).outside_since;
      await page.reload();
      await expect(card.getByTestId('attendance-range')).toContainText('Clocked out automatically', { timeout: 15_000 });
      expect(await one()).toMatchObject({ check_out: left, auto_out: 1, out_range: 0 });
      await expect(log).toContainText('Automatic: outside more than 1 hour');

      // Back at the office the day goes on; clocking out elsewhere is shown too.
      await ctx.setGeolocation(OFFICE);
      await page.reload();
      await card.getByRole('button', { name: 'Clock in at the office' }).click();
      await expect(card.getByTestId('attendance-range')).toContainText('Within the office range');
      await ctx.setGeolocation(FAR);
      await page.reload();
      await card.getByRole('button', { name: 'Leaving now' }).click();
      await expect(card.getByTestId('attendance-range')).toContainText('Clocked out outside the office range');

      // Without a location nothing is saved.
      await conn.execute('DELETE FROM attendance WHERE user_id = ? AND day = ?', [uid, dhaka()]);
      await ctx.clearPermissions();
      await page.reload();
      await card.getByRole('button', { name: /I'm in/ }).click();
      await expect(page.getByText(/Location is blocked/)).toBeVisible();
      expect(await one()).toBeUndefined();
    } finally {
      if (was) await conn.execute("UPDATE settings SET setting_value = ? WHERE setting_key = 'office'", [was.setting_value]);
      else await conn.execute("DELETE FROM settings WHERE setting_key = 'office'");
      await conn.end();
      await ctx.close();
    }
  });
});

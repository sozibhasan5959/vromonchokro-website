import { test as base } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

base('brand intro plays on every full page load, never on in-site navigation, and never blocks the page', async ({ page }) => {
  await page.goto('/bn');
  const intro = page.locator('#vc-intro');
  await expect(intro).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 5000 });
  // Refresh: same page, intro plays again: the original walking hiker over the logo scene, light sweep and birds.
  await page.reload();
  await expect(page).toHaveURL(/\/bn$/);
  await expect(intro).toBeVisible();
  await expect(intro.locator('.vc-walker')).toHaveCount(1);
  await expect(intro.locator('.vc-walk-scene')).toHaveCount(1);
  await expect(intro.locator('.vc-walk-gloss')).toHaveCount(1);
  await expect(intro.locator('.vc-bird')).toHaveCount(4);
  // It ends in place: the logo never flies to the header.
  await expect(intro).toBeHidden({ timeout: 5000 });
  await expect(page.locator('html')).not.toHaveClass(/vc-intro-flying/);
  // Moving inside the site does not replay it.
  await page.locator('header').getByRole('link', { name: 'গ্যালারি' }).first().click();
  await expect(page).toHaveURL(/\/bn\/gallery/);
  await expect(intro).toBeHidden();
});

test.describe('hero search', () => {
  test('tabs switch fields, travellers popover counts, and the search carries everything through', async ({ page }) => {
    await page.goto('/bn');
    const dock = page.getByRole('search');
    await expect(dock.getByRole('tab')).toHaveCount(6);
    await dock.getByRole('tab', { name: 'হাউসবোট' }).click();
    await expect(dock.getByText('হাওর / হাউসবোট')).toBeVisible();
    await dock.locator('#sd-p').click();
    await page.getByRole('button', { name: 'শিশু +' }).click();
    await page.getByRole('button', { name: 'প্রাপ্তবয়স্ক +' }).click();
    await page.getByRole('button', { name: 'ঠিক আছে' }).click();
    await expect(dock.locator('#sd-p')).toContainText('৩ প্রাপ্তবয়স্ক, ১ শিশু');
    await dock.getByRole('button', { name: 'খুঁজুন' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'খোঁজা হচ্ছে' })).toBeVisible();
    await expect(page).toHaveURL(/\/bn\/search\?.*type=houseboat/);
    expect(page.url()).toContain('adults=3');
    expect(page.url()).toContain('children=1');
    await expect(page.locator('main a[href^="/bn/houseboats/"]').first()).toBeVisible();
    await expect(page.locator('main a[href^="/tours/"]')).toHaveCount(0);
  });

  test('air ticket tab opens a pre-filled enquiry instead of fake results', async ({ page }) => {
    await page.goto('/bn');
    const dock = page.getByRole('search');
    await dock.getByRole('tab', { name: 'এয়ার টিকেট' }).click();
    await dock.locator('#sd-from').fill('ঢাকা');
    await dock.locator('#sd-q').fill('ব্যাংকক');
    await dock.getByRole('button', { name: 'দাম জানতে চাই' }).click();
    await expect(page).toHaveURL(/\/bn\/plan-trip\?.*service=air/);
    await expect(page.locator('#plan-dest')).toHaveValue('ঢাকা → ব্যাংকক');
    await expect(page.locator('#plan-msg')).toHaveValue(/এয়ার টিকেট/);
  });

  test('a baby under 2 is counted on its own for air tickets, all the way to the ERP booking', async ({ page, browser }) => {
    await page.goto('/');
    const dock = page.getByRole('search');
    // Only flights have a separate infant fare.
    await dock.locator('#sd-p').click();
    await expect(dock.getByRole('button', { name: 'Infants +' })).toHaveCount(0);
    await dock.getByRole('tab', { name: 'Air tickets' }).click();
    await dock.locator('#sd-q').fill('Bangkok');
    await dock.locator('#sd-p').click();
    const plus = (n: string) => dock.getByRole('button', { name: `${n} +` });
    await expect(dock.getByText('Under 2 years')).toBeVisible();
    await plus('Infants').click();
    // One adult holds one baby.
    await expect(plus('Infants')).toBeDisabled();
    await plus('Adults').click(); await plus('Infants').click(); await plus('Children').click();
    await expect(dock.locator('#sd-p')).toContainText('2 adults, 1 child, 2 infants');
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/inf-dock.png` });
    await dock.getByRole('button', { name: 'Adults −' }).click();
    await expect(dock.locator('#sd-p')).toContainText('1 adult, 1 child, 1 infant');
    await dock.getByRole('button', { name: 'Request a fare' }).click();
    await expect(page).toHaveURL(/plan-trip\?.*infants=1/);
    await expect(page.locator('#plan-infants')).toHaveValue('1');

    const name = `E2E Infant ${Date.now()}`;
    await page.locator('#plan-name').fill(name);
    await page.locator('#plan-phone').fill('01712345678');
    await page.locator('#plan-infants').fill('3');
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page.getByText('One infant can travel with each adult.')).toBeVisible();
    await page.locator('#plan-infants').fill('1');
    await page.waitForTimeout(3500); // a form sent within seconds counts as a bot
    if (process.env.SHOTS_DIR) await page.locator('form:has(#plan-name)').screenshot({ path: `${process.env.SHOTS_DIR}/inf-form.png` });
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page.getByTestId('enquiry-reference')).not.toHaveText('VC-000000-0000');

    const c = await db();
    const [rows] = await c.query<RowDataPacket[]>('SELECT id, adults, children, infants FROM enquiries WHERE name = ?', [name]);
    expect(rows[0]).toMatchObject({ adults: 1, children: 1, infants: 1 });
    const admin = await (await browser.newContext({ storageState: STATE })).newPage();
    await admin.goto(`/erp/enquiries/${rows[0].id}`);
    await expect(admin.getByText('1 adult, 1 child, 1 infant (under 2)')).toBeVisible();
    const csrf = (await admin.evaluate(() => document.documentElement.innerHTML)).match(/\\?"csrf\\?":\\?"([^"\\]+)/)![1];
    const r = await admin.request.post(`/api/erp/enquiries/${rows[0].id}/convert`, { headers: { 'X-CSRF-Token': csrf, origin: new URL(admin.url()).origin } });
    expect(r.status()).toBe(201);
    const [b] = await c.query<RowDataPacket[]>('SELECT adults, children, infants FROM bookings WHERE enquiry_id = ?', [rows[0].id]);
    expect(b[0]).toMatchObject({ adults: 1, children: 2, infants: 1 });
    await c.query('DELETE FROM bookings WHERE enquiry_id = ?', [rows[0].id]);
    await c.query('DELETE FROM enquiries WHERE id = ?', [rows[0].id]);
    await c.end(); await admin.context().close();
  });

  test('on a phone the Support button does not cover the traveller counters', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bn');
    const dock = page.getByRole('search');
    await dock.getByRole('tab', { name: 'এয়ার টিকেট' }).click();
    await expect(page.getByTestId('support')).toBeVisible();
    await dock.locator('#sd-p').click();
    await expect(page.getByTestId('support')).toBeHidden();
    await dock.getByRole('button', { name: 'ইনফ্যান্ট +' }).click();
    await expect(dock.locator('#sd-p')).toContainText('১ ইনফ্যান্ট');
    await dock.getByRole('button', { name: 'ঠিক আছে' }).click();
    await expect(page.getByTestId('support')).toBeVisible();
  });
});

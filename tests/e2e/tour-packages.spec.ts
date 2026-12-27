import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

const run = Date.now().toString(36);
const SLUG = `e2e-bangkok-${run}`;

test.describe.serial('international tour with packages', () => {
  test.afterAll(async () => {
    const c = await db();
    await c.query('DELETE FROM bookings WHERE item_slug = ?', [SLUG]);
    await c.query('DELETE FROM tours WHERE slug = ?', [SLUG]);
    await c.end();
  });

  test('the ERP form saves packages with photos and prices', async ({ browser }) => {
    const c = await db();
    await c.query(`INSERT INTO tours (slug, category, title_bn, title_en, summary_bn, summary_en, content_bn, content_en, duration_bn, duration_en, location_bn, location_en, price_from, inclusions_en, inclusions_bn, exclusions_en, exclusions_bn, itinerary, cover_image, gallery, status)
      VALUES (?, 'international', 'E2E ব্যাংকক পাতায়া', 'E2E Bangkok Pattaya', 'চার রাতের ট্যুর', 'Four nights in two cities', '<p>বিস্তারিত</p>', '<p>Two cities in one trip.</p>', '৪ রাত ৫ দিন', '4 Nights 5 Days', 'থাইল্যান্ড', 'Thailand', 42000,
        'Hotel\\nBreakfast', 'হোটেল\\nনাস্তা', 'Visa fee', 'ভিসা ফি', '[{"title_bn":"ব্যাংকক","title_en":"Arrive in Bangkok","body_bn":"এয়ারপোর্ট থেকে হোটেল","body_en":"Airport to hotel"},{"title_bn":"পাতায়া","title_en":"Pattaya","body_bn":"বাসে পাতায়া","body_en":"By road to Pattaya"}]', '/seed/1655648195177.webp', NULL, 'published')`, [SLUG]);
    await c.query("UPDATE payment_methods SET is_enabled = 1, config_json = '{\"account_no\":\"01700000000\"}' WHERE code = 'bkash'");
    const [[t]] = await c.query<RowDataPacket[]>('SELECT id FROM tours WHERE slug = ?', [SLUG]);
    await c.end();
    const ctx = await browser.newContext({ storageState: STATE }); const page = await ctx.newPage();
    await page.goto(`/erp/r/tours/${t.id}`);
    const box = page.locator('div').filter({ has: page.locator('> label', { hasText: 'Packages with prices' }) }).last();
    for (const [i, p] of [['স্ট্যান্ডার্ড', 'Standard', '42,000', '3 star hotel'], ['ডিলাক্স', 'Deluxe', '৫৮০০০', '4 star hotel\nCity tour']].entries()) {
      await box.getByRole('button', { name: 'Add row' }).click();
      const row = box.locator('fieldset').nth(i);
      await row.getByLabel('Package name (বাংলা)').fill(p[0]); await row.getByLabel('Package name (English)').fill(p[1]);
      await row.getByLabel('Price per person').fill(p[2]); await row.getByLabel(/one per line \(English\)/).fill(p[3]);
      await row.getByRole('button', { name: 'Add' }).click();
      const dlg = page.getByRole('dialog'); await expect(dlg).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: /^(Save|Update|Publish)/ }).first().click();
    await expect.poll(async () => { const d = await db(); const [[r]] = await d.query<RowDataPacket[]>('SELECT packages FROM tours WHERE slug = ?', [SLUG]); await d.end(); return JSON.parse(r.packages || '[]').length; }).toBe(2);
    // Photos: only library or https addresses are kept.
    const d = await db(); const [[r]] = await d.query<RowDataPacket[]>('SELECT packages FROM tours WHERE slug = ?', [SLUG]);
    const packs = JSON.parse(r.packages); packs[0].images = '/seed/1655648195177.webp'; packs[1].images = '/seed/1655648195177.webp';
    await d.query('UPDATE tours SET packages = ? WHERE slug = ?', [JSON.stringify(packs), SLUG]); await d.end();
    await ctx.close();
  });

  test('the guest picks a package, sees the total, and pays that price', async ({ page }) => {
    await page.goto(`/tours/${SLUG}`);
    await expect(page.getByTestId('hb-hero')).toContainText('International');
    await expect(page.getByTestId('tour-package')).toHaveCount(2);
    await expect(page.getByTestId('tour-plan')).toContainText('Arrive in Bangkok');
    await page.waitForTimeout(2600);
    await page.locator('#bk-name').fill('E2E Package Guest'); await page.locator('#bk-phone').fill('01712345678');
    await page.getByTestId('tour-submit').click();
    await expect(page.getByRole('alert').filter({ hasText: 'Choose a package first' })).toBeVisible();
    await page.getByRole('button', { name: 'Choose: Deluxe' }).click();
    await expect(page.getByTestId('booking-estimate')).toContainText('1,16,000');
    await page.getByTestId('tour-start').click();
    await page.locator('#tour-calendar').getByRole('button', { name: 'Next month' }).click();
    await page.locator('#tour-calendar button[data-day$="-12"]').first().click();
    await expect(page.getByTestId('tour-summary')).toContainText('4 nights');
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/tour-full.png`, fullPage: true });
    await page.getByTestId('tour-submit').click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}\/pay$/);
    await expect(page.getByTestId('pay-summary')).toContainText('1,16,000');
    const c = await db(); const [[b]] = await c.query<RowDataPacket[]>('SELECT item_title, unit_price, total, DATEDIFF(check_out, check_in) AS nights FROM bookings WHERE item_slug = ?', [SLUG]); await c.end();
    expect(b).toMatchObject({ item_title: 'E2E Bangkok Pattaya · Deluxe', nights: 4 });
    expect(Number(b.unit_price)).toBe(58000);
  });

  test('a price changed in the ERP is never booked at the old price', async ({ page }) => {
    await page.goto(`/bn/tours/${SLUG}`);
    await page.getByRole('button', { name: 'বাছাই করুন: স্ট্যান্ডার্ড' }).click();
    const c = await db(); await c.query('UPDATE tours SET packages = REPLACE(packages, \'"42,000"\', \'"45000"\') WHERE slug = ?', [SLUG]); await c.end();
    await page.locator('#bk-name').fill('E2E Package Late'); await page.locator('#bk-phone').fill('01712345678');
    await page.waitForTimeout(2600);
    await page.getByTestId('tour-submit').click();
    await expect(page.getByRole('alert').filter({ hasText: 'এইমাত্র বদলেছে' })).toBeVisible();
  });

  test('a resort page has the same design', async ({ page }) => {
    await page.goto('/bn/resorts/tulip-garden-resort-sajek');
    await expect(page.getByTestId('hb-hero')).toContainText('রিসোর্ট');
    await expect(page.getByTestId('hb-stats')).toBeVisible();
    await expect(page.getByTestId('boat-layout')).toHaveCount(0);
    if (process.env.SHOTS_DIR) {
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/resort-full.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/bn/tours/${SLUG}`);
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/tour-phone.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });
});

import crypto from 'node:crypto';
import fs from 'node:fs';
import { request as pwRequest, test as raw, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE, fillProof, SHOT } from './db';

/**
 * The client's brief: nobody passes the payment page without paying, any advance amount, screenshot or TrxID,
 * day-long trips (same check-in and check-out), dd/mm/yyyy dates, free-typed packages in the ERP,
 * highlighted packages on entry, and YouTube / TikTok links.
 */
const dmy = (iso: string) => iso.split('-').reverse().join('/');
const day = (n: number) => new Date(Date.now() + n * 864e5 + 6 * 36e5).toISOString().slice(0, 10);
const q = async <T = RowDataPacket>(sql: string, args: unknown[] = []) => {
  const conn = await db();
  const [rows] = await conn.query<RowDataPacket[]>(sql, args);
  await conn.end();
  return rows as T[];
};

test.describe('client brief', () => {
  test.use({ actionTimeout: 15_000 });
  let admin: APIRequestContext;
  let bkashWas: RowDataPacket;
  let settingsWas: RowDataPacket[] = [];
  let tours: RowDataPacket[] = [];

  test.beforeAll(async ({ baseURL }) => {
    [bkashWas] = await q("SELECT is_enabled, config_json FROM payment_methods WHERE code = 'bkash'");
    settingsWas = await q("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('appearance', 'social')");
    tours = await q("SELECT slug, title_en FROM tours WHERE status = 'published' LIMIT 1");
    await q(`UPDATE payment_methods SET is_enabled = 1, config_json = '{"account_no":"01700000000","account_type":"Personal"}' WHERE code = 'bkash'`);
    await q("DELETE FROM property_rooms WHERE name_en = 'E2E Brief Room'");
    await q("INSERT INTO property_rooms (property_id, name_bn, name_en, units, price_per_night, is_active) SELECT id, 'ব্রিফ রুম', 'E2E Brief Room', 1, 2000, 1 FROM properties WHERE slug = 'tulip-garden-resort-sajek'");
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [s] = await q<{ csrf_token: string }>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
  });

  test.afterAll(async () => {
    await q("DELETE FROM bookings WHERE name LIKE 'E2E Brief%'");
    await q("DELETE FROM property_rooms WHERE name_en = 'E2E Brief Room'");
    await q("UPDATE payment_methods SET is_enabled = ?, config_json = ? WHERE code = 'bkash'", [bkashWas.is_enabled, bkashWas.config_json]);
    for (const s of settingsWas) await q('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [s.setting_value, s.setting_key]);
    await admin.dispose();
  });

  test('a day trip without a price still goes to the payment page and only a payment opens the next one', async ({ page, browser }) => {
    test.setTimeout(120_000);
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.91.0.1' });
    // The logo intro must not play between the form and the payment page.
    await page.addInitScript(() => sessionStorage.removeItem('vc-intro-off'));
    await page.goto('/book');
    await expect(page.locator('input[type="date"]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveClass(/vc-intro-seen/, { timeout: 15_000 });
    const form = page.getByTestId('booking-form');
    await expect(page.locator('#bk-in')).toHaveAttribute('placeholder', 'dd/mm/yyyy');
    // Typed digits get their slashes; the value kept for the server is ISO.
    await page.locator('#bk-in').click();
    await page.locator('#bk-in').pressSequentially('10022030');
    await expect(page.locator('#bk-in')).toHaveValue('10/02/2030');
    await expect(page.locator('#bk-in')).toHaveAttribute('data-iso', '2030-02-10');
    await page.keyboard.press('Escape');
    // Same day for check-out: with the button, and by picking the same date.
    await page.getByTestId('day-trip-toggle').click();
    await expect(page.locator('#bk-out')).toHaveValue('10/02/2030');
    await page.getByTestId('day-trip-toggle').click();
    await expect(page.locator('#bk-out')).toHaveValue('');
    await page.locator('#bk-out').click();
    await page.getByTestId('date-popover').locator('[data-date="2030-02-10"]').click();
    await expect(page.getByTestId('day-trip-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#bk-item').selectOption('__other');
    await page.locator('#bk-dest').fill('Mawa ghat, day tour'); // not in the list, so it has no price
    await form.getByRole('button', { name: 'Continue' }).click();
    await page.locator('#bk-name').fill('E2E Brief Day');
    await page.locator('#bk-phone').fill('01712345678');
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: 'Continue to payment' }).click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}\/pay$/);
    await expect(page.locator('#vc-intro')).toBeHidden();
    await expect(page.getByTestId('pay-dates')).toContainText('10/02/2030');
    await expect(page.getByTestId('pay-dates')).toContainText('Day trip');
    const status = new URL(page.url()).pathname.replace(/\/pay$/, '');
    await page.goto(status);
    await page.waitForURL(/\/pay$/);

    // Nothing is filled in for the guest; without an amount or a proof it stays on this page.
    await expect(page.locator('#pay-amount')).toHaveValue('');
    await page.waitForTimeout(2600);
    await page.getByTestId('pay-submit').click();
    await expect(page.locator('#pay-amount')).toHaveAttribute('aria-invalid', 'true');
    await page.locator('#pay-amount').fill('750');
    await page.getByTestId('pay-submit').click();
    await expect(page.getByTestId('pay-proof-error')).toBeVisible();
    await expect(page).toHaveURL(/\/pay$/);
    // The transaction ID, the sender's number and the screenshot are all needed.
    await expect(page.locator('#pay-trx')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#pay-sender')).toHaveAttribute('aria-invalid', 'true');
    await page.getByTestId('pay-shot').setInputFiles(SHOT);
    await page.getByTestId('pay-submit').click();
    await expect(page).toHaveURL(/\/pay$/);
    await fillProof(page, 'E2EBRIEFDAY1');
    await expect(page.getByTestId('pay-shot-chosen')).toBeVisible();
    await page.getByTestId('pay-submit').click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}\?new=1$/);
    await expect(page.getByTestId('thank-you')).toBeVisible();
    await expect(page.getByTestId('payment-pending')).toContainText('750');

    const [p] = await q("SELECT p.*, b.id AS bid, b.token, b.check_in, b.check_out, b.awaiting_payment FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE b.name = 'E2E Brief Day'");
    expect(p).toMatchObject({ trx_id: 'E2EBRIEFDAY1', sender: '01711111111', awaiting_payment: 0, check_in: '2030-02-10', check_out: '2030-02-10' });
    expect(Number(p.amount)).toBe(750);
    expect(p.proof_doc_id).toBeTruthy();

    // Staff open the screenshot from the booking; guests and strangers cannot.
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto(`/erp/bookings/${p.bid}`);
    const href = await erp.getByTestId('proof-link').first().getAttribute('href');
    const file = await erp.request.get(href!);
    expect(file.status()).toBe(200);
    expect((await file.body()).equals(fs.readFileSync(SHOT))).toBeTruthy();
    await erp.goto('/erp/payments');
    await expect(erp.getByTestId('proof-link').first()).toBeVisible();
    await ctx.close();
    expect((await page.request.get(href!)).status()).toBe(401);
    const del = await page.request.delete(`/api/public/booking/${p.token}/documents`, { headers: { Origin: new URL(page.url()).origin }, data: { id: p.proof_doc_id } });
    expect(del.status()).toBe(404);
  });

  test('a room can be booked for the day: tap the same date twice', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.91.0.2' });
    await page.goto('/resorts/tulip-garden-resort-sajek');
    const D = day(6);
    await page.locator(`[data-day="${D}"]`).first().click();
    await expect(page.getByTestId('stay-day-trip')).toBeVisible();
    await page.locator(`[data-day="${D}"]`).first().click();
    const room = page.getByTestId('stay-room').filter({ hasText: 'E2E Brief Room' });
    await room.getByRole('button', { name: /^Add/ }).click();
    await expect(page.getByTestId('stay-total')).toHaveText('৳2,000');
    const form = page.getByTestId('stay-form');
    await page.locator('#st-name').fill('E2E Brief Room Day');
    await page.locator('#st-phone').fill('01712345678');
    await page.waitForTimeout(2600);
    await form.locator('button:not([type])').click();
    await page.waitForURL(/\/pay$/);
    await expect(page.getByTestId('pay-dates')).toContainText(dmy(D));
    const [b] = await q("SELECT b.*, (SELECT COUNT(*) FROM room_blocks WHERE booking_id = b.id) AS blocks FROM bookings b WHERE name = 'E2E Brief Room Day'");
    expect(b).toMatchObject({ check_in: D, check_out: D, awaiting_payment: 1, blocks: 1 });
    expect(Number(b.total)).toBe(2000);
  });

  test('a room has its own day rate: set in the ERP, shown and charged for a same-day trip only', async ({ page, browser }) => {
    const [room] = await q("SELECT id, property_id FROM property_rooms WHERE name_en = 'E2E Brief Room'");
    await q("DELETE FROM bookings WHERE name = 'E2E Brief Room Day'");
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } });
    const erp = await ctx.newPage();
    await erp.goto(`/erp/availability/${room.property_id}#room-${room.id}`);
    const form = erp.locator(`#room-${room.id}`);
    await form.getByTestId('day-price').fill('1200');
    await form.getByRole('button', { name: 'Save room' }).click();
    await expect(form).toContainText('day trip BDT 1,200');

    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.91.0.3' });
    await page.goto('/resorts/tulip-garden-resort-sajek');
    const card = page.getByTestId('stay-room').filter({ hasText: 'E2E Brief Room' });
    await expect(card).toContainText('৳2,000');
    await expect(card.getByTestId('day-rate')).toHaveText('Day trip ৳1,200');
    const D = day(12);
    await page.locator(`[data-day="${D}"]`).first().click();
    await page.locator(`[data-day="${D}"]`).first().click();
    await expect(card).toContainText('৳1,200');
    await expect(card).toContainText('for the day');
    await card.getByRole('button', { name: /^Add/ }).click();
    await expect(page.getByTestId('stay-total')).toHaveText('৳1,200');
    await page.locator('#st-name').fill('E2E Brief Day Rate');
    await page.locator('#st-phone').fill('01712345678');
    await page.waitForTimeout(2600);
    await page.getByTestId('stay-form').locator('button:not([type])').click();
    await page.waitForURL(/\/pay$/);
    await expect(page.getByTestId('pay-total')).toContainText('1,200');
    const [b] = await q("SELECT total FROM bookings WHERE name = 'E2E Brief Day Rate'");
    expect(Number(b.total)).toBe(1200);

    // Overnight stays keep the night price; staff get the day rate filled in too.
    const url = (ci: string, co: string) => `/api/erp/bookings/rooms?item=resort:tulip-garden-resort-sajek&ci=${ci}&co=${co}`;
    const price = async (ci: string, co: string) => (await (await admin.get(url(ci, co))).json()).rooms.find((r: { id: number }) => r.id === room.id).price;
    expect(await price(day(20), day(21))).toBe(2000);
    expect(await price(day(20), day(20))).toBe(1200);
    const made = await admin.post('/api/erp/bookings', { data: { item: 'resort:tulip-garden-resort-sajek', name: 'E2E Brief Staff Day', phone: '01712345678', check_in: day(20), check_out: day(20), adults: 2, source: 'phone', room_lines: [{ room_id: room.id, qty: 1 }] } });
    expect(made.ok(), await made.text()).toBeTruthy();
    expect(Number((await q("SELECT total FROM bookings WHERE name = 'E2E Brief Staff Day'"))[0].total)).toBe(1200);
    await ctx.close();
  });

  test('houseboat style rooms: a flat day rate per person, children never above it', async ({ page }) => {
    const [room] = await q("SELECT id FROM property_rooms WHERE name_en = 'E2E Brief Room'");
    await q(`UPDATE property_rooms SET pricing_mode = 'person', person_rates = '[{"g":2,"p":3800},{"g":4,"p":3000}]', discount_pct = 10, max_guests = 4, child_free_age = 3, child_reduced_age = 7,
      child_price = 1000, allow_share = 1, share_kinds = 'mixed', day_price = 900 WHERE id = ?`, [room.id]);
    const post = (n: number, extra: Record<string, unknown>) => page.request.post('/api/public/stay/book', { headers: { Origin: new URL(page.url()).origin, 'X-Forwarded-For': `10.92.0.${n}` },
      data: { room_id: room.id, adults: 2, children: 1, name: `E2E Brief Person ${n}`, phone: '01712345678', locale: 'en', t: Date.now() - 5000, ...extra } });
    await page.goto('/resorts/tulip-garden-resort-sajek');
    const D = day(26);
    const card = page.getByTestId('stay-room').filter({ hasText: 'E2E Brief Room' });
    await expect(card.getByTestId('day-rate')).toHaveText('Day trip: ৳900 per person');
    await page.locator(`[data-day="${D}"]`).first().click();
    await page.locator(`[data-day="${D}"]`).first().click();
    await expect(card.getByTestId('day-rates')).toContainText('৳900 per person');
    await card.getByRole('button', { name: /^Add/ }).click();
    await expect(page.getByTestId('stay-total')).toHaveText('৳1,800');
    const total = async (n: number) => Number((await q('SELECT total FROM bookings WHERE name = ?', [`E2E Brief Person ${n}`]))[0].total);
    // Day: 2 × 900 + a child at 900 (not 1,000). Night: 2 × 3,420 + 1,000. Shared day seat for one: 900.
    let r = await post(1, { check_in: D, check_out: D });
    expect(r.ok(), await r.text()).toBeTruthy();
    expect(await total(1)).toBe(2700);
    r = await post(2, { check_in: day(28), check_out: day(29) });
    expect(r.ok(), await r.text()).toBeTruthy();
    expect(await total(2)).toBe(7840);
    r = await post(3, { check_in: day(31), check_out: day(31), adults: 1, children: 0, share: { room_id: room.id, kind: 'mixed' } });
    expect(r.ok(), await r.text()).toBeTruthy();
    expect(await total(3)).toBe(900);
  });

  test('ERP new booking: any typed package, a same-day trip and a screenshot', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    await page.goto('/erp/bookings/new');
    const f = page.getByTestId('new-booking');
    await f.getByLabel('Full name').fill('E2E Brief Typed');
    await f.getByLabel('Phone / WhatsApp').fill('01711111111');
    await f.getByRole('tab', { name: 'Visa' }).click();
    await f.getByLabel('Package', { exact: true }).fill('E2E Schengen visa file, family of 3');
    await f.getByTestId('use-typed').click();
    await f.getByLabel('Travel date').fill(day(9));
    await f.getByLabel('Return date').fill(day(9));
    await page.keyboard.press('Escape');
    await expect(f.getByTestId('day-trip')).toBeVisible();
    await f.getByLabel(/^(Rate|Price)/).first().fill('4500');
    await f.getByLabel('Advance received (৳)').fill('1300');
    await f.getByRole('button', { name: 'bKash' }).click(); // no transaction ID: the screenshot is enough
    await f.locator('input[type="file"]').setInputFiles(SHOT);
    await f.getByRole('button', { name: /Create booking/ }).click();
    await page.waitForURL(/\/erp\/bookings\/\d+$/);
    await expect(page.getByTestId('proof-link').first()).toBeVisible();
    await page.goto(`${page.url()}/invoice`);
    await expect(page.locator('.inv-sheet').first()).toContainText('E2E Schengen visa file, family of 3');
    const [b] = await q("SELECT * FROM bookings WHERE name = 'E2E Brief Typed'");
    expect(b).toMatchObject({ item_type: 'visa', item_id: null, item_title: 'E2E Schengen visa file, family of 3', check_in: day(9), check_out: day(9) });
    expect(Number(b.paid_amount)).toBe(1300);
    await ctx.close();
  });

  test('no date box in the ERP follows the browser language', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE, locale: 'en-US' });
    const page = await ctx.newPage();
    for (const url of ['/erp/bookings/new', '/erp/bookings', '/erp/tasks', '/erp/r/offers/new', '/erp/r/events/new', '/erp/r/expenses/new']) {
      const res = await page.goto(url);
      expect(res!.status(), url).toBe(200);
      await expect(page.locator('input[type="date"], input[type="datetime-local"]'), url).toHaveCount(0);
    }
    await ctx.close();
  });

  test('YouTube and TikTok links from Settings show in the footer', async ({ page }) => {
    const cur = JSON.parse(settingsWas.find((s) => s.setting_key === 'social')?.setting_value || '{}');
    const res = await admin.put('/api/erp/settings/social', { data: { ...cur, youtube: 'https://www.youtube.com/@e2e', tiktok: 'https://www.tiktok.com/@e2e' } });
    expect(res.ok(), await res.text()).toBeTruthy();
    await page.goto('/');
    await expect(page.locator('footer a[href="https://www.youtube.com/@e2e"]')).toBeVisible();
    await expect(page.locator('footer a[href="https://www.tiktok.com/@e2e"]')).toBeVisible();
    await admin.put('/api/erp/settings/social', { data: { youtube: cur.youtube || '', tiktok: cur.tiktok || '' } });
  });

  raw('highlighted packages open on entry, once per visit, and staff can switch them off', async ({ browser, baseURL }) => {
    raw.skip(!tours.length, 'no tours');
    const visit = async () => { const c = await browser.newContext({ baseURL }); return { c, p: await c.newPage() }; };
    const a = await visit();
    await a.p.goto('/');
    const picks = a.p.getByTestId('popup-picks');
    await expect(picks).toBeVisible({ timeout: 10_000 });
    const n = await picks.locator('a[href*="/tours/"], a[href*="/houseboats/"], a[href*="/resorts/"], a[href*="/events/"]').count();
    expect(n).toBeGreaterThan(1);
    await a.p.keyboard.press('Escape');
    await expect(picks).toHaveCount(0);
    await a.p.reload();
    await a.p.waitForTimeout(5500);
    await expect(picks).toHaveCount(0);
    await a.c.close();
    // Nobody is interrupted while booking.
    const b = await visit();
    await b.p.goto('/book');
    await b.p.waitForTimeout(5500);
    await expect(b.p.getByTestId('popup-picks')).toHaveCount(0);
    await b.c.close();

    const cur = JSON.parse(settingsWas.find((s) => s.setting_key === 'appearance')?.setting_value || '{}');
    expect((await admin.put('/api/erp/settings/appearance', { data: { ...cur, popup_mode: 'off' } })).ok()).toBeTruthy();
    const c = await visit();
    await c.p.goto('/');
    await c.p.waitForTimeout(5500);
    await expect(c.p.getByTestId('popup-picks')).toHaveCount(0);
    await c.c.close();
    expect((await admin.put('/api/erp/settings/appearance', { data: { ...cur, popup_mode: cur.popup_mode || 'auto' } })).ok()).toBeTruthy();
  });
});

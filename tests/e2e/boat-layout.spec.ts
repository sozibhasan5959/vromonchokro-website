import crypto from 'node:crypto';
import fs from 'node:fs';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

/**
 * The houseboat page: decks and cabins set in the ERP draw the boat (bow, cabins left and right of the walkway),
 * cabins show live status for the chosen dates, and tapping cabins books them.
 */

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const D = (n: number) => addDays(TODAY, n);
const SLUG = 'water-inn-luxury-ac-houseboat';
const DECKS = [
  { name_bn: 'মেইন ডেক', name_en: 'Main deck', note_bn: 'লেক ভিউ', note_en: 'Lake view cabins', front_bn: 'লবি', front_en: 'Lobby', back_bn: 'ডাইনিং', back_en: 'Dining', },
  { name_bn: 'আপার ডেক', name_en: 'Upper deck', note_bn: 'ব্যালকনি', note_en: 'Private balcony', front_bn: 'সান ডেক', front_en: 'Sun deck', back_bn: '', back_en: '' },
];

test.describe.serial('houseboat boat layout', () => {
  let admin: APIRequestContext;
  let pid = 0;
  let before: Record<string, unknown> = {};
  const ids: Record<string, number> = {};

  const clean = async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E %' AND (room_id IN (SELECT id FROM property_rooms WHERE property_id = ?) OR id IN (SELECT br.booking_id FROM booking_rooms br JOIN property_rooms r ON r.id = br.room_id WHERE r.property_id = ?))", [pid, pid]);
    await conn.execute('DELETE FROM property_rooms WHERE property_id = ?', [pid]);
    await conn.end();
  };

  test.beforeAll(async ({ baseURL }) => {
    const conn = await db();
    const [[p]] = await conn.query<RowDataPacket[]>('SELECT id FROM properties WHERE slug = ?', [SLUG]);
    pid = p.id;
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    await conn.end();
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
    await clean();
    before = await (await admin.get(`/api/erp/r/houseboats/${pid}`)).json();
  });

  test.afterAll(async () => {
    await clean();
    if (before.id) await admin.put(`/api/erp/r/houseboats/${pid}`, { data: { ...before, decks: before.decks ?? [], onboard: before.onboard ?? [], tags_bn: before.tags_bn ?? '', tags_en: before.tags_en ?? '' } });
    await admin?.dispose();
  });

  test('ERP: decks on the houseboat, and each cabin placed on a deck, side and row', async ({ browser }) => {
    const save = await admin.put(`/api/erp/r/houseboats/${pid}`, { data: {
      ...before, decks: DECKS,
      onboard: [{ title_bn: 'খাবার', title_en: 'Dining', body_bn: 'তিন বেলা খাবার', body_en: 'Three meals a day' }],
      tags_bn: 'ফ্যামিলি\nকাপল', tags_en: 'Family\nCouple',
    } });
    expect(save.ok(), await save.text()).toBeTruthy();

    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto(`/erp/r/houseboats/${pid}`);
    await expect(erp.getByText('Decks (boat layout)')).toBeVisible();
    await expect(erp.locator('input[value="Upper deck"]')).toHaveCount(1);
    await expect(erp.getByText('Onboard details')).toBeVisible();

    await erp.goto(`/erp/rooms/${pid}`);
    await expect(erp.getByTestId('boat-layout-help')).toContainText('Main deck');
    const form = erp.getByTestId('rooms-editor').getByTestId('room-form').last();
    await form.getByLabel('Name (Bangla)').fill('ই২ই স্যুট');
    await form.getByLabel('Name (English)').fill('E2E Suite');
    await form.getByLabel('Max guests').fill('2');
    await form.getByLabel('Price per night (BDT)').fill('9000');
    const place = form.getByTestId('room-place');
    await place.getByLabel('Deck', { exact: true }).fill('Upper deck');
    await place.getByLabel('Side of the walkway').selectOption('center');
    await place.getByLabel(/Row/).fill('1');
    await place.getByLabel('Cabin no.').fill('201');
    await place.getByLabel('Tag (Eng)').fill('Suite');
    await form.getByRole('button', { name: 'Add room' }).click();
    await expect(erp.getByTestId('room-form').filter({ hasText: 'E2E Suite' })).toBeVisible();
    await ctx.close();

    const conn = await db();
    const [[r]] = await conn.query<RowDataPacket[]>('SELECT * FROM property_rooms WHERE property_id = ? AND name_en = ?', [pid, 'E2E Suite']);
    await conn.end();
    expect([r.deck, r.side, r.row_no, r.room_no, r.badge_en]).toEqual(['Upper deck', 'center', 1, '201', 'Suite']);
    ids.suite = r.id;

    // Four main-deck cabins placed automatically (left, right, left, right) and two more upstairs.
    for (const [i, name] of ['E2E Ek', 'E2E Do', 'E2E Tin', 'E2E Char'].entries()) {
      const res = await admin.post(`/api/erp/availability/${pid}`, { data: { action: 'room', name_bn: name, name_en: name, units: 1, max_guests: 4, price_per_night: 5000 + i * 500, deck: 'Main deck', room_no: String(101 + i), badge_en: 'AC', sort_order: i } });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    for (const [name, side] of [['E2E Panch', 'left'], ['E2E Chhoy', 'right']]) {
      const res = await admin.post(`/api/erp/availability/${pid}`, { data: { action: 'room', name_bn: name, name_en: name, units: 1, max_guests: 2, price_per_night: 7000, deck: 'upper DECK', side, row_no: 2 } });
      expect(res.ok()).toBeTruthy();
    }
    const bad = await admin.post(`/api/erp/availability/${pid}`, { data: { action: 'room', name_bn: 'x', row_no: 999 } });
    expect(bad.status()).toBe(422);

    const c2 = await db();
    const [rows] = await c2.query<RowDataPacket[]>('SELECT id, name_en FROM property_rooms WHERE property_id = ?', [pid]);
    for (const x of rows) ids[x.name_en] = x.id;
    await c2.execute("INSERT INTO room_blocks (room_id, day, source, note) VALUES (?, ?, 'manual', 'e2e')", [ids['E2E Do'], D(10)]);
    await c2.end();
  });

  test('guests see the boat deck by deck, booked cabins are locked, tapping cabins books them', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.79.0.1' });
    await page.goto(`/houseboats/${SLUG}`);
    const lay = page.getByTestId('boat-layout');
    await expect(lay).toContainText('Boat layout');
    await expect(lay.getByTestId('deck-tab')).toHaveText(['Main deck', 'Upper deck']);
    await expect(lay.getByTestId('boat-plan')).toContainText('Lobby');
    await expect(lay.getByTestId('boat-plan')).toContainText('Dining');
    await expect(lay).toContainText('Lake view cabins');
    const cabins = lay.getByTestId('boat-cabin');
    await expect(cabins).toHaveCount(4);
    // Automatic places: first cabin on the left, second on the right of the same row.
    const b1 = await cabins.nth(0).boundingBox(), b2 = await cabins.nth(1).boundingBox(), b3 = await cabins.nth(2).boundingBox();
    expect(Math.abs(b1!.y - b2!.y)).toBeLessThan(2);
    expect(b2!.x).toBeGreaterThan(b1!.x + 100);
    expect(b3!.y).toBeGreaterThan(b1!.y + 50);
    await expect(cabins.nth(0)).toContainText('E2E Ek · 101');
    await expect(cabins.nth(0)).toContainText('৳5,000');
    await expect(cabins.nth(0).getByTestId('cabin-status')).toHaveText('Pick dates');

    // Upper deck: the suite spans the full width on row 1, two cabins side by side on row 2.
    await lay.getByTestId('deck-tab').nth(1).click();
    await expect(cabins).toHaveCount(3);
    await expect(lay.getByTestId('boat-plan')).toContainText('Sun deck');
    const suite = lay.locator(`[data-room="${ids.suite}"]`);
    await expect(suite).toContainText('Suite');
    const sb = await suite.boundingBox(), pb = await lay.locator(`[data-room="${ids['E2E Panch']}"]`).boundingBox();
    expect(sb!.width).toBeGreaterThan(pb!.width * 1.8);
    expect(pb!.y).toBeGreaterThan(sb!.y);
    await lay.getByTestId('deck-tab').nth(0).click();

    // Dates: the blocked cabin is booked and cannot be picked.
    await page.locator(`[data-day="${D(10)}"]`).first().click();
    await page.locator(`[data-day="${D(11)}"]`).first().click();
    const blocked = lay.locator(`[data-room="${ids['E2E Do']}"]`);
    await expect(blocked).toHaveAttribute('data-status', 'booked');
    await expect(blocked.getByRole('button', { name: /^E2E Do / })).toBeDisabled();
    await expect(lay.locator(`[data-room="${ids['E2E Ek']}"]`).getByTestId('cabin-status')).toHaveText('Free');

    // Tap two cabins: both in "Your stay", total adds up; tap again removes.
    await lay.locator(`[data-room="${ids['E2E Ek']}"]`).getByRole('button', { name: /^E2E Ek / }).click();
    await lay.locator(`[data-room="${ids['E2E Tin']}"]`).getByRole('button', { name: /^E2E Tin / }).click();
    await expect(lay.locator(`[data-room="${ids['E2E Ek']}"]`)).toHaveAttribute('data-status', 'selected');
    await expect(page.getByTestId('stay-total')).toHaveText('৳11,000');
    await lay.locator(`[data-room="${ids['E2E Tin']}"]`).getByRole('button', { name: /^E2E Tin / }).click();
    await expect(page.getByTestId('stay-total')).toHaveText('৳5,000');
    await lay.locator(`[data-room="${ids['E2E Char']}"]`).getByRole('button', { name: /^E2E Char / }).click();
    await expect(page.getByTestId('stay-total')).toHaveText('৳11,500');
    await expect(page.getByTestId('stay-summary')).toContainText('E2E Char');

    // "Details" opens the cabin popup without picking it.
    await lay.locator(`[data-room="${ids['E2E Tin']}"]`).getByRole('button', { name: /Details/ }).click();
    await expect(page.getByRole('dialog')).toContainText('E2E Tin');
    await page.keyboard.press('Escape');
    await expect(lay.locator(`[data-room="${ids['E2E Tin']}"]`)).not.toHaveAttribute('data-status', 'selected');
    if (process.env.SHOTS_DIR) await lay.screenshot({ path: `${process.env.SHOTS_DIR}/boat-layout.png` });

    const form = page.getByTestId('stay-form');
    await form.getByLabel('Your name').fill('E2E Boat Group');
    await form.getByLabel(/WhatsApp/).fill('01712345678');
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: /Book and pay/ }).click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}/);

    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>("SELECT * FROM bookings WHERE name = 'E2E Boat Group' ORDER BY id DESC LIMIT 1");
    const [lines] = await conn.query<RowDataPacket[]>('SELECT room_id FROM booking_rooms WHERE booking_id = ? ORDER BY room_id', [b.id]);
    await conn.end();
    expect(Number(b.total)).toBe(11500);
    expect(lines.map((l) => l.room_id).sort()).toEqual([ids['E2E Ek'], ids['E2E Char']].sort());

    // Those cabins are now booked for the same night.
    await page.goto(`/houseboats/${SLUG}?date=${D(10)}`);
    await expect(page.getByTestId('boat-layout').locator(`[data-room="${ids['E2E Ek']}"]`)).toHaveAttribute('data-status', 'booked');
  });

  test('the rest of the houseboat page, in Bangla too; resorts keep their page', async ({ page }) => {
    await page.goto(`/bn/houseboats/${SLUG}`);
    await expect(page.getByTestId('hb-hero')).toBeVisible();
    await expect(page.getByTestId('hb-stats')).toContainText('কেবিন');
    const lay = page.getByTestId('boat-layout');
    await expect(lay).toContainText('বোটের নকশা');
    await expect(lay.getByTestId('deck-tab')).toHaveText(['মেইন ডেক', 'আপার ডেক']);
    await expect(lay.getByTestId('boat-plan')).toContainText('লবি');
    await expect(page.getByTestId('hb-onboard')).toContainText('তিন বেলা খাবার');
    await expect(page.getByTestId('hb-tags')).toContainText('কাপল');
    await expect(page.getByTestId('hb-facts')).toBeVisible();

    await page.goto(`/houseboats/${SLUG}`);
    await expect(page.getByTestId('hb-onboard')).toContainText('Three meals a day');
    await expect(page.getByTestId('hb-tags')).toContainText('Couple');

    await page.goto('/resorts');
    const href = await page.locator('a[href^="/resorts/"]').first().getAttribute('href');
    await page.goto(href!);
    await expect(page.getByTestId('boat-layout')).toHaveCount(0);
    await expect(page.getByTestId('hb-hero')).toBeVisible(); // resorts share the design, without the boat;
  });
});

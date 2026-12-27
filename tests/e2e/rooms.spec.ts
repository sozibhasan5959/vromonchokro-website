import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';
import { books, startMockSheets } from './mock-sheets';

/**
 * Rooms of resorts and houseboats: staff add each room with photos in ERP > Rooms & photos (also reached
 * from the resort / houseboat editor), guests see and book single rooms, and a partner sheet can carry a
 * "Rooms" tab with prices and photo links. Website bookings go back to a "Website bookings" tab.
 */

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const D = (n: number) => addDays(TODAY, n);
const UI_SLUG = 'sailor-beach-resort-coxs-bazar';
const SHEET_SLUG = 'sailor-beach-retreat';
const SHEET = 'e2eSheetRoomsRRRRRRRRRRRR';

test.describe.serial('rooms & photos', () => {
  let admin: APIRequestContext;
  let pub: APIRequestContext;
  let server: http.Server | null = null;
  const ids = { ui: 0, sheet: 0 };

  const clean = async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E %' AND room_id IN (SELECT id FROM property_rooms WHERE property_id IN (?, ?))", [ids.ui, ids.sheet]);
    await conn.execute('DELETE FROM property_rooms WHERE property_id IN (?, ?)', [ids.ui, ids.sheet]);
    await conn.execute('DELETE FROM availability_sources WHERE property_id IN (?, ?)', [ids.ui, ids.sheet]);
    await conn.end();
  };

  test.beforeAll(async ({ baseURL }) => {
    const conn = await db();
    const [props] = await conn.query<RowDataPacket[]>('SELECT id, slug FROM properties WHERE slug IN (?, ?)', [UI_SLUG, SHEET_SLUG]);
    for (const p of props) ids[p.slug === UI_SLUG ? 'ui' : 'sheet'] = p.id;
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    await conn.end();
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
    pub = await pwRequest.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL! } });
    await clean();
  });

  test.afterAll(async () => {
    await clean();
    await admin?.dispose(); await pub?.dispose();
    if (server) await new Promise((r) => server!.close(r));
  });

  test('staff add a room with photos from ERP > Rooms & photos; guests see it on the resort page', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto('/erp');
    await erp.getByRole('navigation').getByRole('link', { name: 'Rooms & photos' }).first().click();
    await erp.waitForURL(/\/erp\/rooms$/);
    const card = erp.getByTestId('rooms-resort').locator(`[data-property="${ids.ui}"]`);
    await expect(card).toContainText('No rooms yet');
    await expect(erp.getByTestId('rooms-houseboat')).toBeVisible();
    await card.click();
    await erp.waitForURL(new RegExp(`/erp/rooms/${ids.ui}$`));
    await expect(erp.getByTestId('rooms-howto')).toBeVisible();

    const editor = erp.getByTestId('rooms-editor');
    await editor.getByRole('button', { name: 'Add room' }).click();
    const form = editor.getByTestId('room-form').last();
    await form.getByLabel('Name (Bangla)').fill('ই২ই সি ভিউ ডিলাক্স');
    await form.getByLabel('Name (English)').fill('E2E Sea View Deluxe');
    await form.getByLabel('Units').fill('3');
    await form.getByLabel('Max guests').fill('3');
    await form.getByLabel('Price per night (BDT)').fill('5500');
    await form.getByLabel('Bed (English)').fill('1 king bed');
    await form.getByLabel('Amenities (English)').fill('AC\nSea view balcony');
    for (const u of ['/seed/1655648195177.webp', 'https://youtu.be/dQw4w9WgXcQ']) {
      await form.getByLabel('Photo or video link').fill(u);
      await form.getByRole('button', { name: 'Add link' }).click();
    }
    await expect(form.getByText('Cover', { exact: true })).toBeVisible();
    await form.getByRole('button', { name: 'Add room' }).click();
    await expect(editor.getByTestId('room-form').filter({ hasText: 'E2E Sea View Deluxe' })).toContainText('3 units');
    if (process.env.SHOTS_DIR) await erp.screenshot({ path: `${process.env.SHOTS_DIR}/erp-rooms-property.png`, fullPage: true });

    // The resort editor shows the rooms and links straight to them.
    await erp.goto(`/erp/r/resorts/${ids.ui}`);
    const rc = erp.getByTestId('property-rooms-card');
    await expect(rc).toContainText('Rooms (1)');
    await expect(rc).toContainText('E2E Sea View Deluxe');
    await rc.getByRole('link', { name: /Manage rooms/ }).click();
    await erp.waitForURL(new RegExp(`/erp/rooms/${ids.ui}`));
    await erp.goto('/erp/rooms');
    await expect(erp.getByTestId('rooms-resort').locator(`[data-property="${ids.ui}"]`)).toContainText('Ready');
    if (process.env.SHOTS_DIR) await erp.screenshot({ path: `${process.env.SHOTS_DIR}/erp-rooms.png`, fullPage: true });
    await ctx.close();

    // Public: the room with its photo, price and amenities; a guest books just this room.
    const api = await (await pub.get(`/api/public/stay/${UI_SLUG}`)).json();
    const room = api.rooms.find((r: { name_en: string }) => r.name_en === 'E2E Sea View Deluxe');
    expect(room.media).toEqual([{ type: 'image', url: '/seed/1655648195177.webp' }, { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }]);
    expect(room.price).toBe(5500);
    await page.goto(`/resorts/${UI_SLUG}`);
    const li = page.locator(`[data-testid="stay-room"][data-room="${room.id}"]`);
    await expect(li).toContainText('E2E Sea View Deluxe');
    await expect(li).toContainText('1 king bed');
    await expect(li.locator('img').first()).toBeVisible();
    if (process.env.SHOTS_DIR) await li.screenshot({ path: `${process.env.SHOTS_DIR}/public-room.png` });

    // Clicking the room name (or photo) opens the room popup: photos, details, facilities, and adds it to the stay.
    await li.getByTestId('room-name').click();
    const dlg = page.getByTestId('room-dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('heading', { name: 'E2E Sea View Deluxe' })).toBeVisible();
    await expect(dlg.getByTestId('room-amenities')).toContainText('Sea view balcony');
    await expect(dlg).toContainText('3 rooms of this type');
    await expect(dlg.getByTestId('room-thumbs').getByRole('button')).toHaveCount(2);
    await dlg.getByRole('button', { name: 'Select this room' }).click();
    await dlg.getByRole('button', { name: 'Done' }).click();
    await expect(dlg).toBeHidden();
    await expect(li.getByTestId('stay-qty')).toHaveText('1');
    await expect(page.getByTestId('stay-summary')).toContainText('E2E Sea View Deluxe');
    await li.getByTestId('room-photo').click();
    await expect(dlg).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
  });

  test('sheet "Rooms" tab fills prices and photos; website bookings are written to "Website bookings"', async () => {
    test.skip(!process.env.SHEETS_API_BASE?.includes('127.0.0.1:3999'), 'Mock Google Sheets not configured');
    server = await startMockSheets(3999);
    const grid: (string | number)[][] = [['Date', 'E2E Garden Room', 'E2E Family Suite']];
    for (let i = 0; i <= 40; i++) grid.push([`${D(i).slice(8, 10)}/${D(i).slice(5, 7)}/${D(i).slice(0, 4)}`, i === 2 ? 'Booked' : '', '']);
    books[SHEET] = {
      writable: true, tabs: {
        Calendar: grid,
        Rooms: [
          ['Room details'],
          ['Room', 'Units', 'Price', 'Guests', 'Bed', 'Amenities', 'Photo 1', 'Photo 2', 'Day trip price'],
          ['E2E Garden Room', 2, 4200, 3, '1 queen bed', 'AC, Garden view', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing', 'https://res.cloudinary.com/demo/image/upload/garden2.jpg', 1500],
          ['E2E Family Suite', 1, '৳ ৭,৮০০', 5, '২টি ডাবল বেড', 'এসি, বারান্দা', '', '', ''],
        ],
      },
    };
    const res = await admin.post(`/api/erp/availability/${ids.sheet}/import`, { multipart: { link: `https://docs.google.com/spreadsheets/d/${SHEET}/edit#gid=0` } });
    const body = await res.json();
    expect(res.ok(), JSON.stringify(body)).toBeTruthy();
    expect(body.roomsTab).toMatchObject({ tab: 'Rooms', created: ['E2E Garden Room', 'E2E Family Suite'] });
    expect(body.writeTo).toBe('Website bookings');

    const conn = await db();
    const [rs] = await conn.query<RowDataPacket[]>('SELECT * FROM property_rooms WHERE property_id = ? ORDER BY sort_order', [ids.sheet]);
    await conn.end();
    expect(rs.map((r) => r.name_bn)).toEqual(['E2E Garden Room', 'E2E Family Suite']);
    const [garden, suite] = rs;
    expect([Number(garden.day_price), suite.day_price]).toEqual([1500, null]);
    expect([garden.units, Number(garden.price_per_night), garden.max_guests, garden.bed_en, garden.amenities_en]).toEqual([2, 4200, 3, '1 queen bed', 'AC\nGarden view']);
    expect(JSON.parse(garden.media_json)).toEqual([
      { type: 'image', url: 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUv=w1600' },
      { type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/garden2.jpg' },
    ]);
    expect([Number(suite.price_per_night), suite.max_guests, suite.bed_bn, suite.amenities_bn]).toEqual([7800, 5, '২টি ডাবল বেড', 'এসি\nবারান্দা']);

    // Availability from the Calendar tab, not from the Rooms tab.
    const stay = await (await pub.get(`/api/public/stay/${SHEET_SLUG}?month=${D(2).slice(0, 7)}`)).json();
    const g = stay.rooms.find((r: { id: number }) => r.id === garden.id);
    expect(g.free[Math.round((Date.parse(D(2)) - Date.parse(stay.from)) / 86400000)]).toBe(1);

    // A guest books one Family Suite and pays: the booking lands in the new "Website bookings" tab.
    const hold = await pub.post('/api/public/stay/book', { data: { room_id: suite.id, check_in: D(10), check_out: D(12), adults: 2, children: 0, name: 'E2E Sheet Guest', phone: '01712345678', locale: 'en' } });
    expect(hold.ok(), await hold.text()).toBeTruthy();
    const token = (await hold.json()).url.match(/booking\/([a-f0-9]{32})/)[1];
    const c2 = await db();
    const [[b]] = await c2.query<RowDataPacket[]>('SELECT id, invoice_no FROM bookings WHERE token = ?', [token]);
    const [pay] = await c2.execute("INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, submitted_by) VALUES (?, 5000, 'bkash', 'manual', 'pending', ?, 'customer')",
      [b.id, `E2E${crypto.randomBytes(5).toString('hex')}`]);
    await c2.end();
    const v = await admin.fetch(`/api/erp/payments/${(pay as { insertId: number }).insertId}`, { method: 'PATCH', data: { action: 'verify', received: 5000 } });
    expect(v.ok(), await v.text()).toBeTruthy();
    const tab = books[SHEET].tabs['Website bookings'];
    expect(tab?.[0]?.slice(0, 5)).toEqual(['Time', 'Invoice', 'Room', 'Check-in', 'Check-out']);
    const row = tab.find((r) => r.includes(b.invoice_no));
    expect(row, JSON.stringify(tab)).toBeTruthy();
    expect(row).toEqual(expect.arrayContaining([D(10), D(12)]));
    // Re-importing keeps the write-back target and does not duplicate rooms.
    const again = await (await admin.post(`/api/erp/availability/${ids.sheet}/import`, { multipart: { link: `https://docs.google.com/spreadsheets/d/${SHEET}/edit` } })).json();
    expect(again.roomsTab.created).toEqual([]);
    expect(again.writeTo).toBe('Website bookings');
  });
});

import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';
import { books, serial, startMockSheets, toXlsx } from './mock-sheets';
import { parseSheet, parseDate, dateOrder, tabMonth } from '../../src/lib/stay-parse';

/**
 * Room availability from partner Google Sheets + instant booking.
 * Google is replaced by tests/e2e/mock-sheets.ts: run the app with (local .env, never committed)
 *   SHEETS_API_BASE=http://127.0.0.1:3999  GOOGLE_TOKEN_URL=http://127.0.0.1:3999/token
 *   GOOGLE_SERVICE_ACCOUNT_JSON=<a throwaway test key>
 * Without those, the sheet tests are skipped (the parser tests still run).
 */

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const D = (n: number) => addDays(TODAY, n);
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

test.describe('sheet parser', () => {
  test('reads dates in the formats partners type', () => {
    expect(parseDate(46369)).toBe('2026-12-13');
    expect(parseDate('13/12/2026')).toBe('2026-12-13');
    expect(parseDate('2026-12-13')).toBe('2026-12-13');
    expect(parseDate('13 Dec 2026')).toBe('2026-12-13');
    expect(parseDate('Sun, Dec 13, 2026')).toBe('2026-12-13');
    expect(parseDate('১৩/১২/২০২৬')).toBe('2026-12-13');
    expect(parseDate('13 ডিসেম্বর 2026')).toBe('2026-12-13');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('Deluxe')).toBeNull();
    // A sheet typed month-first (12/13/2026) is detected from its dates.
    expect(dateOrder([['12/13/2026'], ['12/14/2026']])).toBe('mdy');
    expect(dateOrder([['13/12/2026'], ['01/02/2027']])).toBe('dmy');
    expect(parseDate('12/13/2026', 'mdy')).toBe('2026-12-13');
    // Month tabs
    expect(tabMonth('December-26')).toEqual({ y: 2026, m: 12 });
    expect(tabMonth('January 27')).toEqual({ y: 2027, m: 1 });
    expect(tabMonth('Feb 2027')).toEqual({ y: 2027, m: 2 });
    expect(tabMonth('ডিসেম্বর ২০২৬')).toEqual({ y: 2026, m: 12 });
    expect(tabMonth('Sheet1')).toBeNull();
  });

  test('three layouts, free words, numbered labels and unknown rooms', () => {
    const rooms = [{ id: 1, name_bn: 'ডিলাক্স', name_en: 'Deluxe', sheet_label: null }, { id: 2, name_bn: 'স্যুট', name_en: 'Suite', sheet_label: 'Family Suite' }];
    const rows = parseSheet([
      ['Date', 'Deluxe 1', 'Deluxe 2', 'Family Suite', 'Penthouse'],
      [46369, 'Booked', '', 'available', ''],
      ['14/12/2026', 'x', 'Karim', 'ফাঁকা', 'y'],
    ], { layout: 'dates_rows', header_row: 1 }, rooms, '2026-12-01', '2027-01-31');
    expect(rows.error).toBeNull();
    expect(rows.blocks.map((b) => `${b.roomId}@${b.day}`).sort()).toEqual(['1@2026-12-13', '1@2026-12-14', '1@2026-12-14']);
    expect(rows.unmatched).toEqual(['Penthouse']);
    expect(rows.grid).toMatchObject({ layout: 'dates_rows', dates: { '2026-12-13': 1, '2026-12-14': 2 }, rooms: { 1: [1, 2], 2: [3] } });

    const cols = parseSheet([['Room', 46369, 46370], ['Family Suite', 'VC-2612-00007 Rahim (website)', '']], { layout: 'dates_cols', header_row: 1, booked_words: 'booked' }, rooms, '2026-12-01', '2027-01-31');
    expect(cols.blocks).toEqual([{ roomId: 2, day: '2026-12-13', invoice: 'VC-2612-00007' }]);

    const list = parseSheet([
      ['Booking list'], ['Room', 'Check-in', 'Check-out', 'Status'],
      ['Deluxe', '13/12/2026', '16/12/2026', 'Confirmed'], ['Suite', 46369, 46370, 'Cancelled'], ['Suite', 46371, '', ''],
    ], { layout: 'booking_list', header_row: 2 }, rooms, '2026-12-01', '2027-01-31');
    expect(list.blocks.map((b) => `${b.roomId}@${b.day}`)).toEqual(['1@2026-12-13', '1@2026-12-14', '1@2026-12-15', '2@2026-12-15']);
    expect(list.grid).toMatchObject({ layout: 'booking_list', header: 1, cols: { room: 0, check_in: 1, check_out: 2, status: 3 } });
  });
});

const SHEET_A = 'e2eSheetResortAAAAAAAAAA';
const SHEET_B = 'e2eSheetBoatBBBBBBBBBBBB';
const SHEET_C = 'e2eSheetLinkCCCCCCCCCCCC';
const SHEET_D = 'e2eSheetDaysDDDDDDDDDDDD';
const RESORT = 'tulip-garden-resort-sajek';
const BOAT = 'water-inn-luxury-ac-houseboat';
const GAAN = 'joler-gaan-rhythmic-houseboat';

test.describe.serial('room availability from Google Sheets', () => {
  test.skip(!process.env.SHEETS_API_BASE?.includes('127.0.0.1:3999'), 'Mock Google Sheets not configured (see the comment at the top of this file)');

  let server: http.Server;
  let admin: APIRequestContext;
  let pub: APIRequestContext;
  const ids = { resort: 0, boat: 0, cloud: 0, hill: 0, deluxe: 0 };
  const bk: Record<string, { id: number; token: string; invoice: string }> = {};

  const erp = async (path: string, data: Record<string, unknown>, method = 'POST') => {
    const res = await admin.fetch(path, { method, data });
    const body = await res.json();
    expect(res.ok(), `${path} ${JSON.stringify(body)}`).toBeTruthy();
    return body;
  };
  const freeOf = async (slug: string, roomId: number, day: string) => {
    const r = await (await pub.get(`/api/public/stay/${slug}?month=${day.slice(0, 7)}`)).json();
    const room = r.rooms.find((x: { id: number }) => x.id === roomId);
    return room.free[Math.round((Date.parse(day) - Date.parse(r.from)) / 86400000)] as number;
  };
  const bookingRow = async (id: number) => {
    const conn = await db();
    const [[row]] = await conn.query<RowDataPacket[]>('SELECT * FROM bookings WHERE id = ?', [id]);
    await conn.end();
    return row;
  };
  /** A customer's bKash payment, verified by staff (the online gateway path ends in the same recalc). */
  const pay = async (bookingId: number, amount: number) => {
    const conn = await db();
    const [res] = await conn.execute("INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, submitted_by) VALUES (?, ?, 'bkash', 'manual', 'pending', ?, 'customer')",
      [bookingId, amount, `E2E${crypto.randomBytes(5).toString('hex')}`]);
    await conn.end();
    await erp(`/api/erp/payments/${(res as { insertId: number }).insertId}`, { action: 'verify', received: amount }, 'PATCH');
  };
  const holdApi = async (roomId: number, ci: string, co: string, name: string) =>
    pub.post('/api/public/stay/book', { data: { room_id: roomId, check_in: ci, check_out: co, adults: 2, children: 0, name, phone: '01712345678', locale: 'en' } });

  test.beforeAll(async ({ baseURL }) => {
    server = await startMockSheets(3999);
    const conn = await db();
    await conn.execute("DELETE FROM property_rooms WHERE name_en LIKE 'E2E %'");
    await conn.execute("DELETE FROM availability_sources WHERE spreadsheet_id LIKE 'e2eSheet%'");
    const [props] = await conn.query<RowDataPacket[]>('SELECT id, slug FROM properties WHERE slug IN (?, ?)', [RESORT, BOAT]);
    for (const p of props) ids[p.slug === RESORT ? 'resort' : 'boat'] = p.id;
    // CSRF token of the saved admin session
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    await conn.end();
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
    pub = await pwRequest.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL! } });

    const grid: (string | number)[][] = [['Date', 'Cloud Suite', 'Hill View 1', 'Hill View 2', 'Treehouse']];
    for (let i = 0; i <= 45; i++) grid.push([i === 3 ? dmy(D(i)) : serial(D(i)), '', '', '', '']);
    grid[1 + 3][1] = 'Booked';
    grid[1 + 5][1] = 'Booked - Karim';
    grid[1 + 6][1] = 'Available';
    grid[1 + 7][2] = 'Rahim'; grid[1 + 7][3] = 'x';
    grid[1 + 8][2] = 'Sadia';
    grid[1 + 9][4] = 'Booked';
    books[SHEET_A] = { writable: true, tabs: { Notes: [['read me']], Rooms: grid } };
    books[SHEET_B] = {
      writable: true, tabs: {
        Bookings: [['Room', 'Check-in', 'Check-out', 'Guest', 'Status', 'Note'],
          ['Deluxe', longDate(D(4)), longDate(D(6)), 'Rahim', 'Confirmed', ''],
          ['Deluxe', serial(D(9)), serial(D(10)), 'Karim', 'Cancelled', '']],
      },
    };
  });

  test.afterAll(async () => {
    await admin?.dispose(); await pub?.dispose();
    await new Promise((r) => server?.close(r));
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E %' AND room_id IS NOT NULL");
    await conn.execute("DELETE FROM property_rooms WHERE name_en LIKE 'E2E %'");
    await conn.execute("DELETE FROM availability_sources WHERE spreadsheet_id LIKE 'e2eSheet%'");
    await conn.end();
  });

  test('ERP: rooms, Google connection, sheet test and sync', async ({ browser }) => {
    await erp(`/api/erp/availability/${ids.resort}`, { action: 'room', name_bn: 'ক্লাউড স্যুট', name_en: 'E2E Cloud Suite', sheet_label: 'Cloud Suite', units: 1, max_guests: 3, price_per_night: 5000, note_en: 'Valley view',
      bed_en: '1 king bed', description_en: 'Corner suite above the valley.', amenities_en: 'AC\nBalcony\nHot water',
      media: [{ type: 'image', url: '/seed/1655648195177.webp' }, { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }, { type: 'image', url: 'javascript:alert(1)' }] });
    await erp(`/api/erp/availability/${ids.resort}`, { action: 'room', name_bn: 'হিল ভিউ', name_en: 'E2E Hill View', sheet_label: 'Hill View', units: 2, max_guests: 4, price_per_night: 3000 });
    const conn = await db();
    const [rooms] = await conn.query<RowDataPacket[]>("SELECT id, name_en FROM property_rooms WHERE name_en LIKE 'E2E %'");
    await conn.end();
    ids.cloud = rooms.find((r) => r.name_en === 'E2E Cloud Suite')!.id;
    ids.hill = rooms.find((r) => r.name_en === 'E2E Hill View')!.id;

    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/availability');
    await expect(page.getByTestId('sa-email')).toContainText('@');
    await page.getByTestId('avail-properties').getByRole('link', { name: /Tulip/i }).click();
    await page.waitForURL(new RegExp(`/erp/availability/${ids.resort}$`));
    await page.getByText('Advanced sheet settings').click();
    const form = page.getByTestId('sheet-source');
    await form.getByLabel(/Sheet link/).fill(`https://docs.google.com/spreadsheets/d/${SHEET_A}/edit#gid=0`);
    await form.getByLabel(/Tab name/).fill('Rooms');
    await form.getByRole('button', { name: /Test/ }).click();
    const t = page.getByTestId('sheet-test');
    await expect(t).toContainText('Read 46 rows from "Rooms"');
    await expect(t).toContainText('E2E Cloud Suite: found');
    await expect(t).toContainText('E2E Hill View: found');
    await expect(t).toContainText('Treehouse');
    await form.getByLabel(/When a guest pays online/).selectOption('mark_cell');
    await form.getByRole('button', { name: 'Save and sync' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'booked room-nights' })).toBeVisible();
    await expect(page.getByTestId('sync-status')).toContainText('46 rows read');

    await page.goto(`/erp/availability/${ids.resort}?m=${D(5).slice(0, 7)}`);
    await expect(page.locator(`[data-room="${ids.cloud}"][data-day="${D(5)}"]`)).toHaveAttribute('data-free', '0');
    await page.goto(`/erp/availability/${ids.resort}?m=${D(7).slice(0, 7)}`);
    await expect(page.locator(`[data-room="${ids.hill}"][data-day="${D(7)}"]`)).toHaveAttribute('data-free', '0');
    await page.goto(`/erp/availability/${ids.resort}?m=${D(8).slice(0, 7)}`);
    await expect(page.locator(`[data-room="${ids.hill}"][data-day="${D(8)}"]`)).toHaveAttribute('data-free', '1');
    await ctx.close();
  });

  test('public availability shows only counts, from the sheet', async () => {
    const r = await (await pub.get(`/api/public/stay/${RESORT}`)).json();
    expect(r.connected).toBe(true);
    expect(JSON.stringify(r)).not.toContain('Karim');
    const cloud = r.rooms.find((x: { id: number }) => x.id === ids.cloud);
    expect(cloud.bed_en).toBe('1 king bed');
    expect(cloud.amenities_en).toEqual(['AC', 'Balcony', 'Hot water']);
    expect(cloud.media).toEqual([{ type: 'image', url: '/seed/1655648195177.webp' }, { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }]);
    expect(await freeOf(RESORT, ids.cloud, D(3))).toBe(0); // typed date 13/12/2026
    expect(await freeOf(RESORT, ids.cloud, D(5))).toBe(0);
    expect(await freeOf(RESORT, ids.cloud, D(6))).toBe(1); // "Available"
    expect(await freeOf(RESORT, ids.hill, D(7))).toBe(0);
    expect(await freeOf(RESORT, ids.hill, D(8))).toBe(1);
    expect(await freeOf(RESORT, ids.hill, D(9))).toBe(2);
  });

  test('guest picks a room and dates on the resort page and books', async ({ page }) => {
    await page.goto(`/resorts/${RESORT}`);
    const box = page.getByTestId('stay-booker');
    await box.scrollIntoViewIfNeeded();
    await box.getByRole('button', { name: 'Add E2E Hill View' }).click();
    await expect(box.getByTestId('stay-summary')).toContainText('1 rooms selected');
    await expect(box.locator(`[data-day="${D(7)}"]`).first()).toHaveAttribute('data-free', '0');
    await box.locator(`[data-day="${D(10)}"]`).first().click();
    await box.locator(`[data-day="${D(12)}"]`).first().click();
    await expect(box.getByTestId('stay-total')).toContainText('6,000');
    await box.getByLabel('Your name').fill('E2E Stay Guest');
    await box.getByLabel('Phone / WhatsApp number').fill('01712345678');
    await page.waitForTimeout(2600); // forms submitted faster than a person could are treated as bots
    await box.getByRole('button', { name: /Book and pay/ }).click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}(\/pay|\?new=1)$/);
    await expect(page.getByTestId('stay-hold')).toContainText('held for you until');
    const token = page.url().match(/booking\/([a-f0-9]{32})/)![1];
    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT id, invoice_no, room_id, total, price_confirmed, hold_expires_at FROM bookings WHERE token = ?', [token]);
    const [[n]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM room_blocks WHERE booking_id = ? AND source = 'booking'", [b.id]);
    await conn.end();
    expect(b.room_id).toBe(ids.hill);
    expect(Number(b.total)).toBe(6000);
    expect(b.price_confirmed).toBe(1);
    expect(b.hold_expires_at).toBeTruthy();
    expect(n.n).toBe(2);
    bk.first = { id: b.id, token, invoice: b.invoice_no };
  });

  test('the last unit cannot be held twice; cancelling frees it', async () => {
    const second = await holdApi(ids.hill, D(10), D(12), 'E2E Second Guest');
    expect(second.ok()).toBeTruthy();
    const third = await holdApi(ids.hill, D(11), D(13), 'E2E Third Guest');
    expect(third.status()).toBe(409);
    expect((await third.json()).error).toBe('roomTaken');
    expect(await freeOf(RESORT, ids.hill, D(10))).toBe(0);
    const token = (await second.json()).url.match(/booking\/([a-f0-9]{32})/)[1];
    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT id FROM bookings WHERE token = ?', [token]);
    await conn.end();
    await erp(`/api/erp/bookings/${b.id}`, { status: 'cancelled', cancelled_reason: 'E2E test' }, 'PATCH');
    expect(await freeOf(RESORT, ids.hill, D(10))).toBe(1);
  });

  test('staff block and free days by hand', async () => {
    await erp(`/api/erp/availability/${ids.resort}`, { action: 'block', room_id: ids.cloud, from: D(15), to: D(16), units: 1, note: 'E2E phone booking' });
    expect(await freeOf(RESORT, ids.cloud, D(15))).toBe(0);
    expect(await freeOf(RESORT, ids.cloud, D(16))).toBe(0);
    await erp(`/api/erp/availability/${ids.resort}`, { action: 'unblock', room_id: ids.cloud, from: D(16), to: D(16) });
    expect(await freeOf(RESORT, ids.cloud, D(15))).toBe(0);
    expect(await freeOf(RESORT, ids.cloud, D(16))).toBe(1);
  });

  test('one guest books several rooms at once; units are counted per room', async () => {
    // Own client address: the public form limit (6 per 10 minutes) is per address.
    const GROUP_IP = { 'X-Forwarded-For': `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
    const res = await pub.post('/api/public/stay/book', { headers: GROUP_IP, data: {
      rooms: [{ room_id: ids.cloud, qty: 1 }, { room_id: ids.hill, qty: 2 }], check_in: D(25), check_out: D(27),
      adults: 6, children: 0, name: 'E2E Group Guest', phone: '01712345678', locale: 'en' } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const token = (await res.json()).url.match(/booking\/([a-f0-9]{32})/)[1];
    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT id, total, rooms, item_title AS title FROM bookings WHERE token = ?', [token]);
    const [lines] = await conn.query<RowDataPacket[]>('SELECT room_id, qty FROM booking_rooms WHERE booking_id = ? ORDER BY room_id', [b.id]);
    const [[n]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM room_blocks WHERE booking_id = ? AND source = 'booking'", [b.id]);
    await conn.end();
    expect(Number(b.total)).toBe((5000 + 2 * 3000) * 2);
    expect(b.rooms).toBe(3);
    expect(String(b.title)).toContain('×2');
    expect(lines.map((l) => [l.room_id, l.qty])).toEqual([[ids.cloud, 1], [ids.hill, 2]].sort((x, y) => x[0] - y[0]));
    expect(n.n).toBe(6);
    expect(await freeOf(RESORT, ids.hill, D(25))).toBe(0);
    expect(await freeOf(RESORT, ids.cloud, D(26))).toBe(0);
    expect((await pub.post('/api/public/stay/book', { headers: GROUP_IP, data: { room_id: ids.hill, check_in: D(26), check_out: D(28), adults: 2, children: 0, name: 'E2E Late Guest', phone: '01712345678', locale: 'en' } })).status()).toBe(409);
    // More units than the room has, and too many guests, are refused.
    const tooMany = await pub.post('/api/public/stay/book', { headers: GROUP_IP, data: { rooms: [{ room_id: ids.hill, qty: 3 }], check_in: D(30), check_out: D(31), adults: 2, children: 0, name: 'E2E Big', phone: '01712345678', locale: 'en' } });
    expect(tooMany.ok()).toBeFalsy();
    const crowd = await pub.post('/api/public/stay/book', { headers: GROUP_IP, data: { rooms: [{ room_id: ids.hill, qty: 1 }], check_in: D(30), check_out: D(31), adults: 9, children: 0, name: 'E2E Crowd', phone: '01712345678', locale: 'en' } });
    expect(crowd.ok()).toBeFalsy();
    await erp(`/api/erp/bookings/${b.id}`, { status: 'cancelled', cancelled_reason: 'E2E test' }, 'PATCH');
    expect(await freeOf(RESORT, ids.hill, D(25))).toBe(2);
    expect(await freeOf(RESORT, ids.cloud, D(26))).toBe(1);
  });

  test('payment confirms the booking and writes it into the room cells', async ({ browser }) => {
    await pay(bk.first.id, 1800);
    const b = await bookingRow(bk.first.id);
    expect(b.status).toBe('confirmed');
    expect(b.sheet_status).toBe('done');
    expect(b.hold_expires_at).toBeNull();
    const rows = books[SHEET_A].tabs.Rooms;
    expect(String(rows[1 + 10][2])).toContain(bk.first.invoice);
    expect(String(rows[1 + 11][2])).toContain(bk.first.invoice);
    expect(String(rows[1 + 12][2] || '')).toBe('');
    // Next sync sees our own invoice in the sheet and does not count the room twice.
    await erp(`/api/erp/availability/${ids.resort}`, { action: 'sync' });
    expect(await freeOf(RESORT, ids.hill, D(10))).toBe(1);

    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`/erp/bookings/${bk.first.id}`);
    await expect(page.getByTestId('room-sheet')).toContainText('Done');
    await ctx.close();
  });

  test('if the resort fills the room first, payment is refused and late money is flagged', async () => {
    const res = await holdApi(ids.cloud, D(20), D(22), 'E2E Late Guest');
    expect(res.ok()).toBeTruthy();
    const token = (await res.json()).url.match(/booking\/([a-f0-9]{32})/)[1];
    books[SHEET_A].tabs.Rooms[1 + 21][1] = 'Walk-in guest';
    const start = await pub.post('/api/public/pay/start', { data: { token, method: 'eps', plan: 'full' } });
    expect(start.status()).toBe(409);
    expect((await start.json()).error).toBe('roomTaken');
    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT id FROM bookings WHERE token = ?', [token]);
    await conn.end();
    await pay(b.id, 1000);
    const after = await bookingRow(b.id);
    expect(after.sheet_status).toBe('conflict');
    expect(after.status).toBe('pending');
    expect(after.sheet_error).toContain(D(21));
  });

  test('cancelling a written booking clears its cells', async () => {
    await erp(`/api/erp/bookings/${bk.first.id}`, { status: 'cancelled', cancelled_reason: 'E2E test' }, 'PATCH');
    const rows = books[SHEET_A].tabs.Rooms;
    expect(String(rows[1 + 10][2] || '')).toBe('');
    expect(String(rows[1 + 11][2] || '')).toBe('');
    expect(await freeOf(RESORT, ids.hill, D(10))).toBe(2);
  });

  test('booking-list sheet: rows are read, and a paid booking is added as a row', async () => {
    await erp(`/api/erp/availability/${ids.boat}`, { action: 'room', name_bn: 'ডিলাক্স কেবিন', name_en: 'E2E Deluxe Cabin', sheet_label: 'Deluxe', units: 1, price_per_night: 2500 });
    const conn = await db();
    const [[r]] = await conn.query<RowDataPacket[]>("SELECT id FROM property_rooms WHERE name_en = 'E2E Deluxe Cabin'");
    await conn.end();
    ids.deluxe = r.id;
    const saved = await erp(`/api/erp/availability/${ids.boat}`, { action: 'source', spreadsheet: SHEET_B, sheet_name: 'Bookings', layout: 'booking_list', header_row: 1, write_mode: 'append_row', sync_minutes: 10 });
    expect(saved.sync.ok).toBe(true);
    expect(await freeOf(BOAT, ids.deluxe, D(4))).toBe(0);
    expect(await freeOf(BOAT, ids.deluxe, D(5))).toBe(0);
    expect(await freeOf(BOAT, ids.deluxe, D(6))).toBe(1); // check-out day
    expect(await freeOf(BOAT, ids.deluxe, D(9))).toBe(1); // cancelled row

    const res = await holdApi(ids.deluxe, D(12), D(13), 'E2E Boat Guest');
    expect(res.ok()).toBeTruthy();
    const token = (await res.json()).url.match(/booking\/([a-f0-9]{32})/)[1];
    const c2 = await db();
    const [[b]] = await c2.query<RowDataPacket[]>('SELECT id, invoice_no FROM bookings WHERE token = ?', [token]);
    await c2.end();

    // Shared as Viewer only: the write fails, staff see it and retry once the resort gives Editor access.
    books[SHEET_B].writable = false;
    await pay(b.id, 2500);
    let after = await bookingRow(b.id);
    expect(after.status).toBe('confirmed');
    expect(after.sheet_status).toBe('failed');
    expect(after.sheet_error).toContain('Editor');
    books[SHEET_B].writable = true;
    await erp(`/api/erp/bookings/${b.id}/sheet`, {});
    after = await bookingRow(b.id);
    expect(after.sheet_status).toBe('done');
    const last = books[SHEET_B].tabs.Bookings.at(-1)!;
    expect(last.slice(0, 6)).toEqual(['Deluxe', D(12), D(13), 'E2E Boat Guest (website)', 'Booked', b.invoice_no]);

    await erp(`/api/erp/availability/${ids.boat}`, { action: 'sync' });
    const c3 = await db();
    const [[n]] = await c3.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM room_blocks WHERE room_id = ? AND source = 'sheet' AND day = ?", [ids.deluxe, D(12)]);
    await c3.end();
    expect(n.n).toBe(0);
    expect(await freeOf(BOAT, ids.deluxe, D(12))).toBe(0);
  });

  test('a sheet shared only by link is read without Google setup (tab from the link, month-first dates)', async () => {
    const mdy = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
    const grid: string[][] = [['Date', 'Deluxe']];
    for (let i = 0; i <= 40; i++) grid.push([mdy(D(i)), i === 20 ? 'Booked' : '']);
    // Not shared with the service account (API 403) and not yet public.
    books[SHEET_C] = { writable: false, apiDenied: true, public: false, tabs: { Notes: [['nothing here']], Calendar: grid } };
    const link = `https://docs.google.com/spreadsheets/d/${SHEET_C}/edit#gid=1`;
    const src = { action: 'source', spreadsheet: link, sheet_name: '', layout: 'dates_rows', header_row: 1, write_mode: 'none', sync_minutes: 10 };
    const bad = await admin.post(`/api/erp/availability/${ids.boat}`, { data: { ...src, action: 'test' } });
    expect(bad.ok()).toBeFalsy();
    expect(JSON.stringify(await bad.json())).toContain('Anyone with the link');

    books[SHEET_C].public = true; // Share > Anyone with the link > Viewer
    const saved = await erp(`/api/erp/availability/${ids.boat}`, src);
    expect(saved.sync.ok).toBe(true);
    expect(await freeOf(BOAT, ids.deluxe, D(20))).toBe(0);
    expect(await freeOf(BOAT, ids.deluxe, D(21))).toBe(1);
  });

  test('day-by-day sheet with month tabs (the houseboat format) is read from every tab', async () => {
    const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const HEAD = ['তারিখ', 'কেবিনের নাম', 'Booking Available', 'গেস্ট সংখ্যা', 'গেস্টের নাম'];
    // A tab like the partner's: a title row, then per day a header row, the date on the first room row, spare rows.
    const monthTab = (ym: string, dateCell: (day: number) => string | number, booked: Record<number, string>) => {
      const rows: (string | number)[][] = [['', '', '', '', 'জলের গান'], []];
      const days = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
      for (let d = 1; d <= days; d++) {
        rows.push(HEAD);
        rows.push([dateCell(d), 'একতারা', booked[d] === 'একতারা' ? 'Booked' : 'Available']);
        rows.push(['', 'দোতারা', booked[d] === 'দোতারা' ? 'Booked' : 'Available', booked[d] === 'দোতারা' ? 3 : '', booked[d] === 'দোতারা' ? 'tahsin' : '']);
        rows.push(['', '', 'Available'], []);
      }
      return rows;
    };
    const m1 = D(0).slice(0, 7);
    const m2 = addDays(`${m1}-01`, 40).slice(0, 7);
    const t1 = `${MONTH[+m1.slice(5, 7) - 1]}-${m1.slice(2, 4)}`; // "December-26": cells say "December \n1"
    const t2 = `${MONTH[+m2.slice(5, 7) - 1]} ${m2.slice(2, 4)}`; // "January 27": real date cells with last year typed
    const bookedDay1 = Number(D(0).slice(8, 10)); // today: always in the first tab
    const b1: Record<number, string> = { [bookedDay1]: 'দোতারা' };
    const tabs = {
      [t1]: monthTab(m1, (d) => `${MONTH[+m1.slice(5, 7) - 1]} \n${d}`, b1),
      [t2]: monthTab(m2, (d) => serial(`${+m2.slice(0, 4) - 1}${m2.slice(4)}-${String(d).padStart(2, '0')}`), { 1: 'একতারা' }),
    };
    books[SHEET_D] = { writable: false, apiDenied: true, public: true, tabs };

    await erp(`/api/erp/availability/${ids.boat}`, { action: 'room', name_bn: 'একতারা', name_en: 'E2E Ektara', units: 1, price_per_night: 4000 });
    await erp(`/api/erp/availability/${ids.boat}`, { action: 'room', name_bn: 'দোতারা', name_en: 'E2E Dotara', units: 1, price_per_night: 4000 });
    const conn = await db();
    const [rs] = await conn.query<RowDataPacket[]>("SELECT id, name_en FROM property_rooms WHERE name_en IN ('E2E Ektara', 'E2E Dotara')");
    await conn.end();
    const ek = rs.find((r) => r.name_en === 'E2E Ektara')!.id, dot = rs.find((r) => r.name_en === 'E2E Dotara')!.id;

    // Mark-cell into the partner's sheet is refused for this layout.
    const src = { action: 'source', spreadsheet: `https://docs.google.com/spreadsheets/d/${SHEET_D}/edit#gid=0`, layout: 'day_blocks', write_mode: 'none', sync_minutes: 10 };
    const refused = await admin.post(`/api/erp/availability/${ids.boat}`, { data: { ...src, write_mode: 'mark_cell' } });
    expect(refused.status()).toBe(422);

    // Read by link (xlsx export, all tabs): not shared with the service account.
    const test1 = await erp(`/api/erp/availability/${ids.boat}`, { ...src, action: 'test' });
    expect(test1.error).toBeNull();
    expect(test1.tabs).toEqual([t1, t2]);
    expect(test1.matched.filter((m: { found: number }) => m.found).map((m: { name: string }) => m.name).sort()).toEqual(['E2E Dotara', 'E2E Ektara']);
    expect(test1.unmatched).toEqual([]);
    const saved = await erp(`/api/erp/availability/${ids.boat}`, src);
    expect(saved.sync.ok).toBe(true);
    expect(await freeOf(BOAT, dot, D(0))).toBe(0);
    expect(await freeOf(BOAT, ek, D(0))).toBe(1);
    expect(await freeOf(BOAT, ek, `${m2}-01`)).toBe(0); // tab name wins over the wrong year in the cell
    expect(await freeOf(BOAT, ek, `${m2}-02`)).toBe(1);

    // Same sheet through the service account (shared with it): read with the Sheets API instead.
    books[SHEET_D].apiDenied = false;
    books[SHEET_D].tabs[t1][2 + 5 * (bookedDay1 - 1) + 2][2] = 'Available'; // the resort freed the day
    await erp(`/api/erp/availability/${ids.boat}`, { action: 'sync' });
    expect(await freeOf(BOAT, dot, D(0))).toBe(1);
    expect(await freeOf(BOAT, ek, `${m2}-01`)).toBe(0);
  });

  test('one-step import: upload the Excel file, rooms are created and booked days filled; or paste the link', async ({ browser }) => {
    const conn = await db();
    const [[g]] = await conn.query<RowDataPacket[]>('SELECT id FROM properties WHERE slug = ?', [GAAN]);
    await conn.execute('DELETE FROM property_rooms WHERE property_id = ?', [g.id]);
    await conn.execute('DELETE FROM availability_sources WHERE property_id = ?', [g.id]);
    await conn.end();
    const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const m1 = D(0).slice(0, 7);
    const days = new Date(Date.UTC(+m1.slice(0, 4), +m1.slice(5, 7), 0)).getUTCDate();
    const today = Number(D(0).slice(8, 10));
    const rows: (string | number)[][] = [['', '', '', 'E2E Gaan']];
    for (let d = 1; d <= days; d++) {
      rows.push(['তারিখ', 'কেবিনের নাম', 'Booking Available', 'গেস্টের নাম']);
      rows.push([`${MONTH[+m1.slice(5, 7) - 1]} \n${d}`, 'E2E Cabin A', d === today ? 'Booked' : 'Available']);
      rows.push(['', 'E2E Cabin B', 'Available'], ['', '', 'Available']);
    }
    const book = { writable: false, public: true, apiDenied: true, tabs: { [`${MONTH[+m1.slice(5, 7) - 1]}-${m1.slice(2, 4)}`]: rows } };

    // Upload in the ERP: no rooms, no settings.
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`/erp/availability/${g.id}`);
    const card = page.getByTestId('sheet-import');
    await card.getByLabel('Excel file').setInputFiles({ name: 'Padma Booking.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(toXlsx(book)) });
    await card.getByRole('button', { name: 'Upload and import' }).click();
    const out = page.getByTestId('import-result');
    await expect(out).toContainText('2 rooms found, 1 booked room-nights');
    await expect(out).toContainText('New rooms added from the sheet: E2E Cabin A, E2E Cabin B');
    await expect(page.getByTestId('import-status')).toContainText('upload again');
    const c2 = await db();
    const [rs] = await c2.query<RowDataPacket[]>('SELECT id, name_bn FROM property_rooms WHERE property_id = ? ORDER BY sort_order', [g.id]);
    await c2.end();
    expect(rs.map((r) => r.name_bn)).toEqual(['E2E Cabin A', 'E2E Cabin B']);
    expect(await freeOf(GAAN, rs[0].id, D(0))).toBe(0);
    expect(await freeOf(GAAN, rs[1].id, D(0))).toBe(1);

    // A wrong file is refused plainly.
    const bad = await admin.post(`/api/erp/availability/${g.id}/import`, { multipart: { file: { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') } } });
    expect(bad.status()).toBe(415);

    // Or the link: same result, and it keeps updating.
    books.e2eSheetGaanGGGGGGGGGGGG = book;
    const viaLink = await admin.post(`/api/erp/availability/${g.id}/import`, { multipart: { link: 'https://docs.google.com/spreadsheets/d/e2eSheetGaanGGGGGGGGGGGG/edit#gid=0' } });
    expect(viaLink.ok(), await viaLink.text()).toBeTruthy();
    expect((await viaLink.json()).created).toEqual([]);
    book.tabs[Object.keys(book.tabs)[0]][2 + 4 * (today - 1)][2] = 'Available';
    await erp(`/api/erp/availability/${g.id}`, { action: 'sync' });
    expect(await freeOf(GAAN, rs[0].id, D(0))).toBe(1);
    await ctx.close();

    const c3 = await db();
    await c3.execute('DELETE FROM property_rooms WHERE property_id = ?', [g.id]);
    await c3.execute('DELETE FROM availability_sources WHERE property_id = ?', [g.id]);
    await c3.end();
  });
});

import crypto from 'node:crypto';
import fs from 'node:fs';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, E2E_EDITOR, STATE } from './db';

/**
 * Houseboat pricing: price per person by how many share the room (the Joler Gaan poster: 8 people 2,300 each …
 * 2 people 3,800 each), children 0-3 free and 4-7 at 1,000, and a shared room that single guests join by group type.
 * Then the team's daily sales reports.
 */

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const D = (n: number) => addDays(TODAY, n);
const SLUG = 'joler-gaan-rhythmic-houseboat';
const RATES: [number, number][] = [[8, 2300], [7, 2400], [6, 2500], [5, 2600], [4, 2800], [3, 3150], [2, 3800]];

test.describe.serial('price per person, children and shared rooms', () => {
  let admin: APIRequestContext;
  let pid = 0;
  let roomId = 0;
  let ip = 0;
  const pub = async (baseURL: string) => pwRequest.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL, 'X-Forwarded-For': `10.77.${Math.floor(++ip / 200)}.${ip % 200}` } });
  const guest = (extra: Record<string, unknown>) => ({ name: 'E2E Share Guest', phone: '01712345678', check_in: D(20), check_out: D(21), adults: 1, children: 0, locale: 'en', ...extra });

  const clean = async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E %' AND room_id IN (SELECT id FROM property_rooms WHERE property_id = ?)", [pid]);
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
  });

  test.afterAll(async () => {
    await clean();
    await admin?.dispose();
  });

  test('ERP: a houseboat room priced per person, with child prices and a shared room', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto(`/erp/rooms/${pid}`);
    const editor = erp.getByTestId('rooms-editor');
    const form = editor.getByTestId('room-form').last();
    await form.getByLabel('Name (Bangla)').fill('ই২ই ফ্যামিলি কেবিন');
    await form.getByLabel('Name (English)').fill('E2E Family Cabin');
    await form.getByLabel('Units').fill('2');
    await form.getByLabel('Max guests').fill('8');
    await form.getByLabel('Short note (English)').fill('Attached bath and private balcony');
    await form.getByTestId('pricing-mode').selectOption('person');
    await form.getByRole('button', { name: /Rows for 2 to 8 people/ }).click();
    await expect(form.getByTestId('rate-g')).toHaveCount(7);
    for (const [g, p] of RATES) await form.getByTestId('rate-p').nth(g - 2).fill(String(p));
    await form.getByTestId('child-free').fill('3');
    await form.getByTestId('child-reduced').fill('7');
    await form.getByTestId('child-price').fill('1000');
    await form.getByTestId('share-toggle').check();
    await form.getByTestId('share-price').fill('2500');
    const preview = form.getByTestId('pricing-preview');
    await expect(preview).toContainText('8 people: ৳2,300 each · full group');
    await expect(preview).toContainText('2 people: ৳3,800 each');
    await expect(preview).toContainText('up to 3 years free, up to 7 years ৳1,000');
    await expect(preview).toContainText('Shared room: ৳2,500 per person');
    if (process.env.SHOTS_DIR) await form.screenshot({ path: `${process.env.SHOTS_DIR}/erp-person-pricing.png` });
    await form.getByRole('button', { name: 'Add room' }).click();
    await expect(editor.getByTestId('room-form').filter({ hasText: 'E2E Family Cabin' })).toContainText('per person from BDT 2,300 · shared');
    await ctx.close();

    const conn = await db();
    const [[r]] = await conn.query<RowDataPacket[]>('SELECT * FROM property_rooms WHERE property_id = ? AND name_en = ?', [pid, 'E2E Family Cabin']);
    await conn.end();
    roomId = r.id;
    expect(r.pricing_mode).toBe('person');
    expect(JSON.parse(r.person_rates)).toEqual([...RATES].reverse().map(([g, p]) => ({ g, p })));
    expect([r.child_free_age, r.child_reduced_age, Number(r.child_price), r.allow_share, Number(r.share_price), r.share_kinds]).toEqual([3, 7, 1000, 1, 2500, 'male,female,mixed']);

    // Bad input is refused by the server.
    const bad = await admin.post(`/api/erp/availability/${pid}`, { data: { action: 'room', room_id: roomId, name_bn: 'x', max_guests: 4, pricing_mode: 'person', person_rates: [{ g: 8, p: 2300 }] } });
    expect(bad.status()).toBe(422);
    expect((await bad.json()).error).toContain('more people than the room sleeps');
  });

  test('guests see the price list, the total follows the group size and children, and they book', async ({ page, baseURL }) => {
    const api = await (await (await pub(baseURL!)).get(`/api/public/stay/${SLUG}`)).json();
    const room = api.rooms.find((x: { id: number }) => x.id === roomId);
    expect(room.pricing.rates).toHaveLength(7);
    expect(room.pricing.share.price).toBe(2500);
    expect(Object.keys(room.pricing.share.seats)).toEqual(['male', 'female', 'mixed']);

    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.78.0.1' });
    await page.goto(`/houseboats/${SLUG}`);
    const li = page.locator(`[data-testid="stay-room"][data-room="${roomId}"]`);
    await expect(li.getByTestId('room-from')).toHaveText('৳2,300');
    const rates = li.getByTestId('rate-row');
    await expect(rates).toHaveCount(7);
    await expect(rates.first()).toContainText('8 people');
    await expect(rates.first()).toContainText('full group');
    await expect(rates.last()).toContainText('৳3,800');
    await expect(li).toContainText('Children: free up to 3 years, ৳1,000 up to 7 years');
    await expect(li).toContainText('Attached bath and private balcony');

    await page.locator(`[data-day="${D(5)}"]`).first().click();
    await page.locator(`[data-day="${D(6)}"]`).first().click();
    await li.getByRole('button', { name: /^Add/ }).click();
    // 2 adults (the default): 3,800 each.
    await expect(page.getByTestId('stay-total')).toHaveText('৳7,600');
    await expect(page.getByTestId('stay-summary')).toContainText('৳3,800 × 2 people');
    // 7 adults and one 5-year-old (8 beds): 2,400 × 7 + 1,000; a baby is free and takes no bed.
    await page.getByTestId('stay-guests').click();
    for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '+ Adults' }).click();
    await page.getByRole('button', { name: /^\+ Children \(4-7/ }).click();
    await page.getByRole('button', { name: /^\+ Small children/ }).click();
    await page.getByRole('button', { name: 'Done' }).first().click();
    await expect(page.getByTestId('stay-total')).toHaveText('৳17,800');
    await expect(page.getByTestId('stay-summary')).toContainText('1 children × ৳1,000');
    await expect(page.getByTestId('stay-summary')).toContainText('1 small children: free');
    await expect(page.getByTestId('stay-summary')).toContainText('৳2,400 × 7 people');
    // One more adult would not fit the 8 beds.
    await page.getByTestId('stay-guests').click();
    await page.getByRole('button', { name: '+ Adults' }).click();
    await page.getByRole('button', { name: 'Done' }).first().click();
    await expect(page.getByRole('alert').filter({ hasText: /guests/i }).first()).toBeVisible();
    await page.getByTestId('stay-guests').click();
    await page.getByRole('button', { name: '− Adults' }).click();
    await page.getByRole('button', { name: 'Done' }).first().click();
    if (process.env.SHOTS_DIR) await page.getByTestId('stay-booker').screenshot({ path: `${process.env.SHOTS_DIR}/public-person-pricing.png` });

    const form = page.getByTestId('stay-form');
    await form.getByLabel('Your name').fill('E2E Poster Group');
    await form.getByLabel(/WhatsApp/).fill('01712345678');
    await page.waitForTimeout(2600); // the form refuses bot-fast submissions
    await form.getByRole('button', { name: /Book and pay/ }).click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}/);

    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT * FROM bookings WHERE name = ? ORDER BY id DESC LIMIT 1', ['E2E Poster Group']);
    const [[br]] = await conn.query<RowDataPacket[]>('SELECT * FROM booking_rooms WHERE booking_id = ?', [b.id]);
    await conn.end();
    expect(Number(b.total)).toBe(17800);
    expect(Number(b.unit_price)).toBe(16800);
    expect([b.adults, b.children, b.infants]).toEqual([7, 2, 1]);
    expect(Number(br.price_per_night)).toBe(16800);
    expect(JSON.parse(b.extras_json)[0]).toMatchObject({ amount: 1000, rate: 1000, qty: 1 });

    // One person alone pays for two (the smallest row); mixing with a per-night room is refused.
    const one = await (await pub(baseURL!)).post('/api/public/stay/book', { data: guest({ rooms: [{ room_id: roomId, qty: 1 }], check_in: D(8), check_out: D(9) }) });
    expect(one.ok()).toBeTruthy();
    const c2 = await db();
    const [[b1]] = await c2.query<RowDataPacket[]>("SELECT total FROM bookings WHERE name = 'E2E Share Guest' AND check_in = ? ORDER BY id DESC LIMIT 1", [D(8)]);
    await c2.end();
    expect(Number(b1.total)).toBe(7600);
  });

  test('shared room: single guests join a group of their type; a full boat refuses more', async ({ baseURL }) => {
    const book = async (extra: Record<string, unknown>) => { const r = await (await pub(baseURL!)).post('/api/public/stay/book', { data: guest(extra) }); return { status: r.status(), body: await r.json() }; };
    const seats = async () => {
      const conn = await db();
      const [rows] = await conn.query<RowDataPacket[]>("SELECT s.slot, s.kind, SUM(s.seats) AS seats FROM room_share_seats s JOIN bookings b ON b.id = s.booking_id WHERE s.room_id = ? AND s.day = ? AND b.status <> 'cancelled' GROUP BY s.slot, s.kind ORDER BY s.slot", [roomId, D(20)]);
      await conn.end();
      return rows.map((r) => `${r.slot}:${r.kind}:${r.seats}`);
    };
    expect((await book({ share: { room_id: roomId, kind: 'male' } })).status).toBe(200);
    expect((await book({ share: { room_id: roomId, kind: 'male' }, adults: 3 })).status).toBe(200);
    expect(await seats()).toEqual(['1:male:4']);
    // Women go to their own group (the second cabin).
    expect((await book({ share: { room_id: roomId, kind: 'female' }, adults: 2 })).status).toBe(200);
    expect(await seats()).toEqual(['1:male:4', '2:female:2']);
    // Both cabins are in use: no family group and no whole cabin that night.
    const mixed = await book({ share: { room_id: roomId, kind: 'mixed' } });
    expect(mixed.status).toBe(409);
    expect(mixed.body.error).toBe('roomTaken');
    expect((await book({ rooms: [{ room_id: roomId, qty: 1 }] })).status).toBe(409);
    // 5 more men do not fit the men's group (4 + 5 > 8 beds).
    expect((await book({ share: { room_id: roomId, kind: 'male' }, adults: 5 })).status).toBe(409);
    expect((await book({ share: { room_id: roomId, kind: 'male' }, adults: 4 })).status).toBe(200);
    expect(await seats()).toEqual(['1:male:8', '2:female:2']);

    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>("SELECT * FROM bookings WHERE name = 'E2E Share Guest' AND share_kind = 'female' ORDER BY id DESC LIMIT 1");
    await conn.end();
    expect(Number(b.total)).toBe(5000);
    expect(b.item_title).toContain('shared, women only, 2 seats');

    // The website shows what is left; the ERP lists the groups and the booking says which group.
    const api = await (await (await pub(baseURL!)).get(`/api/public/stay/${SLUG}?month=${D(20).slice(0, 7)}`)).json();
    const room = api.rooms.find((x: { id: number }) => x.id === roomId);
    const i = Math.round((Date.parse(D(20)) - Date.parse(api.from)) / 864e5);
    expect([room.pricing.share.seats.male[i], room.pricing.share.seats.female[i], room.pricing.share.seats.mixed[i], room.free[i]]).toEqual([0, 6, 0, 0]);
  });

  test('ERP shows the shared groups, and a guest picks a shared room on the website', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const erp = await ctx.newPage();
    await erp.goto(`/erp/availability/${pid}?m=${D(20).slice(0, 7)}`);
    const t = erp.getByTestId('share-groups');
    await expect(t).toContainText('Men only');
    await expect(t).toContainText('8 / 8');
    await expect(t).toContainText('Women only');
    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>("SELECT id FROM bookings WHERE name = 'E2E Share Guest' AND share_kind = 'female' ORDER BY id DESC LIMIT 1");
    await conn.end();
    await erp.goto(`/erp/bookings/${b.id}`);
    await expect(erp.getByTestId('share-info')).toContainText('women only group, 2 beds, group #2');
    await ctx.close();

    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.78.0.2' });
    await page.goto(`/houseboats/${SLUG}`);
    const li = page.locator(`[data-testid="stay-room"][data-room="${roomId}"]`);
    await page.locator(`[data-day="${D(5)}"]`).first().click();
    await page.locator(`[data-day="${D(6)}"]`).first().click();
    const box = li.getByTestId('share-box');
    await expect(box).toContainText('Join a shared room');
    await expect(box.getByTestId('share-female')).toContainText('8 beds free');
    await box.getByTestId('share-female').click();
    const sum = page.getByTestId('share-summary');
    await expect(sum).toContainText('Shared room · Women only');
    await expect(sum).toContainText('2 beds');
    await expect(page.getByTestId('stay-total')).toHaveText('৳5,000');
    if (process.env.SHOTS_DIR) await page.getByTestId('stay-booker').screenshot({ path: `${process.env.SHOTS_DIR}/public-share.png` });
    const form = page.getByTestId('stay-form');
    await form.getByLabel('Your name').fill('E2E Share Website');
    await form.getByLabel(/WhatsApp/).fill('01712345679');
    await page.waitForTimeout(2600); // the form refuses bot-fast submissions
    await form.getByRole('button', { name: /Book and pay/ }).click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}/);
    const c2 = await db();
    const [[w]] = await c2.query<RowDataPacket[]>("SELECT b.total, b.share_kind, s.seats FROM bookings b JOIN room_share_seats s ON s.booking_id = b.id WHERE b.name = 'E2E Share Website' ORDER BY b.id DESC LIMIT 1");
    await c2.end();
    expect([Number(w.total), w.share_kind, w.seats]).toEqual([5000, 'female', 2]);
  });
});

test.describe.serial('team sales reports', () => {
  let staff: APIRequestContext;
  let staffId = 0;
  const clean = async () => {
    const conn = await db();
    await conn.execute('DELETE FROM sales_reports WHERE user_id IN (SELECT id FROM users WHERE email IN (?, ?))', [E2E_EDITOR, 'e2e-admin@example.test']);
    await conn.end();
  };
  test.beforeAll(async () => { await clean(); });
  test.afterAll(async () => { await clean(); await staff?.dispose(); });

  test('staff submit and correct their daily report; admins see the team by day and by month', async ({ browser, baseURL }) => {
    // Staff member signs in and submits today's report.
    const sctx = await browser.newContext();
    const sp = await sctx.newPage();
    await sp.goto('/erp/login?method=email');
    await sp.fill('#email', E2E_EDITOR);
    await sp.fill('#password', process.env.E2E_PASSWORD!);
    await sp.getByRole('button', { name: 'Sign in', exact: true }).click();
    await sp.waitForURL(/\/erp$/);
    await sp.getByRole('navigation').getByRole('link', { name: 'Sales reports' }).click();
    await sp.waitForURL(/\/erp\/sales/);
    const f = sp.getByTestId('sales-form');
    await expect(f).toContainText('My report');
    await expect(f).toContainText('Not submitted yet');
    await f.getByTestId('sr-leads').fill('12');
    await f.getByTestId('sr-calls').fill('30');
    await f.getByTestId('sr-bookings').fill('2');
    await f.getByTestId('sr-sales').fill('46000');
    await f.getByTestId('sr-collected').fill('15000');
    await f.getByTestId('sr-note').fill('Two houseboat groups for Friday');
    await f.getByTestId('sr-save').click();
    await expect(sp.getByTestId('sales-form')).toContainText('Submitted');
    await sp.getByTestId('sales-form').getByTestId('sr-sales').fill('48000');
    await sp.getByTestId('sales-form').getByTestId('sr-save').click();
    await expect(sp.getByText('Report saved').last()).toBeVisible();
    await expect(sp.getByTestId('sales-team-day')).toHaveCount(0);

    const conn = await db();
    const [[u]] = await conn.query<RowDataPacket[]>('SELECT id FROM users WHERE email = ?', [E2E_EDITOR]);
    staffId = u.id;
    const [[r]] = await conn.query<RowDataPacket[]>('SELECT * FROM sales_reports WHERE user_id = ? AND day = ?', [staffId, TODAY]);
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT s.csrf_token FROM sessions s WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 1', [staffId]);
    await conn.end();
    expect([r.leads, r.calls, r.bookings_count, Number(r.sales_amount), Number(r.collected_amount)]).toEqual([12, 30, 2, 48000, 15000]);

    // Staff can neither write someone else's report nor change an old day.
    const state = await sctx.storageState();
    staff = await pwRequest.newContext({ baseURL, storageState: state, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
    expect((await staff.post('/api/erp/sales', { data: { action: 'save', day: TODAY, user_id: staffId + 100000, leads: 1 } })).status()).toBe(403);
    expect((await staff.post('/api/erp/sales', { data: { action: 'save', day: D(-10), leads: 1 } })).status()).toBe(422);
    expect((await staff.post('/api/erp/sales', { data: { action: 'save', day: D(1), leads: 1 } })).status()).toBe(422);
    expect((await staff.post('/api/erp/sales', { data: { action: 'save', day: D(-2), leads: 3, sales_amount: 9000 } })).ok()).toBeTruthy();
    await sp.goto(`/erp/sales?view=month&m=${TODAY.slice(0, 7)}`);
    await expect(sp.getByTestId('sales-member-month')).toContainText('Two houseboat groups');
    await sctx.close();

    // Admin: the team for the day, then the month, then this member's days.
    const actx = await browser.newContext({ storageState: STATE });
    const ap = await actx.newPage();
    await ap.goto('/erp/sales');
    const row = ap.getByTestId('sales-team-day').getByTestId('sales-row').filter({ hasText: 'Two houseboat groups' });
    await expect(row).toContainText('৳48,000');
    await expect(ap.getByTestId('sales-team-day').getByTestId('sales-row').filter({ hasText: 'Not submitted' }).first()).toBeVisible();
    if (process.env.SHOTS_DIR) await ap.screenshot({ path: `${process.env.SHOTS_DIR}/erp-sales-day.png`, fullPage: true });
    await ap.getByTestId('sales-tab-month').click();
    await ap.waitForURL(/view=month/);
    const m = ap.getByTestId('sales-team-month');
    const sameMonth = D(-2).slice(0, 7) === TODAY.slice(0, 7);
    await expect(m.getByTestId('sales-row').filter({ hasText: /./ }).first()).toBeVisible();
    await expect(m).toContainText(sameMonth ? '৳57,000' : '৳48,000');
    if (process.env.SHOTS_DIR) await ap.screenshot({ path: `${process.env.SHOTS_DIR}/erp-sales-month.png`, fullPage: true });
    await ap.goto(`/erp/sales?view=day&d=${TODAY}&u=${staffId}`);
    await expect(ap.getByTestId('sales-form')).toContainText("'s report");
    await ap.getByTestId('sales-form').getByTestId('sr-collected').fill('20000');
    await ap.getByTestId('sales-form').getByTestId('sr-save').click();
    await expect(ap.getByText('Report saved').last()).toBeVisible();
    const c2 = await db();
    const [[r2]] = await c2.query<RowDataPacket[]>('SELECT collected_amount, updated_by FROM sales_reports WHERE user_id = ? AND day = ?', [staffId, TODAY]);
    await c2.end();
    expect(Number(r2.collected_amount)).toBe(20000);
    expect(r2.updated_by).not.toBe(staffId);
    await actx.close();
  });
});

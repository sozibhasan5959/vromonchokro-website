import crypto from 'node:crypto';
import fs from 'node:fs';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

/**
 * Booking → payment → pending. A priced website booking is a draft (awaiting_payment = 1) until the guest pays
 * or reports a payment; only then do staff see it as pending.
 */
test.describe.serial('pay-first booking flow', () => {
  let pub: APIRequestContext;
  let admin: APIRequestContext;
  let bkashWas: RowDataPacket | null = null;
  let roomId = 0;
  const ip = () => ({ 'X-Forwarded-For': `10.88.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  const row = async (token: string) => {
    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>('SELECT * FROM bookings WHERE token = ?', [token]);
    await conn.end();
    return b;
  };
  const tokenOf = (url: string) => url.match(/booking\/([a-f0-9]{32})/)![1];
  const book = async (name: string) => {
    const res = await pub.post('/api/public/booking', { headers: ip(), data: {
      item: 'tour:sreemangal-tour', check_in: '2030-02-10', adults: 2, children: 0, name, phone: '01712345678', locale: 'en', t: Date.now() - 5000 } });
    expect(res.ok(), await res.text()).toBeTruthy();
    return (await res.json()).url as string;
  };

  test.beforeAll(async ({ baseURL }) => {
    const conn = await db();
    const [[m]] = await conn.query<RowDataPacket[]>("SELECT is_enabled, config_json FROM payment_methods WHERE code = 'bkash'");
    bkashWas = m;
    await conn.execute(`UPDATE payment_methods SET is_enabled = 1, config_json = '{"account_no":"01700000000","account_type":"Personal"}' WHERE code = 'bkash' AND is_enabled = 0`);
    const [[p]] = await conn.query<RowDataPacket[]>("SELECT id FROM properties WHERE slug = 'tulip-garden-resort-sajek'");
    await conn.execute("DELETE FROM property_rooms WHERE name_en = 'E2E Flow Room'");
    const [r] = await conn.execute("INSERT INTO property_rooms (property_id, name_bn, name_en, units, price_per_night, is_active) VALUES (?, 'ফ্লো রুম', 'E2E Flow Room', 1, 2000, 1)", [p.id]);
    roomId = (r as { insertId: number }).insertId;
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    await conn.end();
    pub = await pwRequest.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL! } });
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
  });

  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E Flow%'");
    await conn.execute("DELETE FROM property_rooms WHERE name_en = 'E2E Flow Room'");
    if (bkashWas && !Number(bkashWas.is_enabled)) await conn.execute("UPDATE payment_methods SET is_enabled = 0, config_json = ? WHERE code = 'bkash'", [bkashWas.config_json]);
    await conn.end();
    await pub.dispose(); await admin.dispose();
  });

  test('a priced booking is a draft that goes to the payment page, and online payment is allowed for it', async () => {
    const url = await book('E2E Flow Draft');
    expect(url).toMatch(/\/booking\/[a-f0-9]{32}\/pay$/);
    const token = tokenOf(url);
    const b = await row(token);
    expect(b.awaiting_payment).toBe(1);
    expect(b.status).toBe('pending');
    expect(b.price_confirmed).toBe(0); // package price is an estimate, yet the guest can still pay
    // The status page sends an unpaid guest back to pay.
    const page = await pub.get(`/booking/${token}`, { maxRedirects: 0 });
    expect(page.status()).toBeGreaterThanOrEqual(300);
    expect(page.headers().location).toContain(`/booking/${token}/pay`);
    // Online payment is allowed for the draft: the only refusal left is the gateway that is not set up here.
    const start = await pub.post('/api/public/pay/start', { data: { token, method: 'eps', plan: 'advance' } });
    expect(start.status()).toBe(409);
    expect((await start.json()).error).toBe('This payment method is not available');
  });

  test('reporting a payment turns the draft into a pending booking', async () => {
    const token = tokenOf(await book('E2E Flow Report'));
    const res = await pub.post(`/api/public/booking/${token}/payment`, { headers: ip(), data: { method: 'bkash', amount: 4800, trx_id: `E2EFLOW${Date.now().toString(36)}`, t: Date.now() - 5000 } });
    expect(res.ok(), await res.text()).toBeTruthy();
    expect((await res.json()).url).toMatch(new RegExp(`/booking/${token}\\?new=1$`));
    const b = await row(token);
    expect(b.awaiting_payment).toBe(0);
    expect(b.status).toBe('pending');
    const pay = await pub.get(`/booking/${token}/pay`, { maxRedirects: 0 });
    expect(pay.headers().location).toMatch(new RegExp(`/booking/${token}$`));
  });

  test('a room booking holds the room and waits for payment too', async () => {
    const ci = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
    const co = new Date(Date.now() + 42 * 86400000).toISOString().slice(0, 10);
    const res = await pub.post('/api/public/stay/book', { headers: ip(), data: { room_id: roomId, check_in: ci, check_out: co, adults: 2, children: 0, name: 'E2E Flow Stay', phone: '01712345678', locale: 'en', t: Date.now() - 5000 } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const url = (await res.json()).url as string;
    expect(url).toMatch(/\/pay$/);
    const b = await row(tokenOf(url));
    expect(b.awaiting_payment).toBe(1);
    expect(Number(b.total)).toBe(4000);
    expect(b.hold_expires_at).toBeTruthy();
    // The held room is not free for anyone else.
    const again = await pub.post('/api/public/stay/book', { headers: ip(), data: { room_id: roomId, check_in: ci, check_out: co, adults: 2, children: 0, name: 'E2E Flow Stay Two', phone: '01712345678', locale: 'en', t: Date.now() - 5000 } });
    expect(again.status()).toBe(409);
  });

  test('staff recording a payment on a draft moves it into the normal list', async () => {
    const token = tokenOf(await book('E2E Flow Staff'));
    const b = await row(token);
    const res = await admin.post(`/api/erp/bookings/${b.id}/payments`, { data: { amount: 2000, method: 'cash', verified: true } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const after = await row(token);
    expect(after.awaiting_payment).toBe(0);
    expect(after.payment_status).toBe('partial');
  });
});

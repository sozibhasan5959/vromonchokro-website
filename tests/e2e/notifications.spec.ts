import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, E2E_EMAIL, STATE, proofForm } from './db';
import { CERT, makeDevice, pushGot, startPush, startTelegram, tg, TG_TOKEN } from './mock-notify';

/**
 * Booking alerts: Telegram set-up in the ERP and a message per booking, phone push (encrypted, to every device),
 * the in-app chime + popup (missed bookings on open, live ones while open), and the installable / offline app.
 * Needs TELEGRAM_API_BASE=http://127.0.0.1:3995 in .env and the server started with NODE_EXTRA_CA_CERTS=tests/e2e/.auth/push-cert.pem.
 */
const TG_PORT = 3995;
const PUSH_PORT = 3996;
// Each booking from another "visitor" so the public form's rate limit never trips.
const ip = () => ({ 'X-Forwarded-For': `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });

// The shared sign-in (STATE) and fixture hide the alert popup for other specs; this spec tests it, so it signs in
// with the same session minus that switch.
const ALERT_STATE = 'tests/e2e/.auth/admin-alerts.json';

test.describe.serial('booking alerts', () => {
  test.use({ storageState: ALERT_STATE });
  test.beforeEach(async ({ page }) => { await page.addInitScript(() => sessionStorage.removeItem('vc-alerts-off')); });
  let tgServer: http.Server;
  let pushServer: http.Server | null = null;
  let admin: APIRequestContext;
  let pub: APIRequestContext;
  let adminId = 0;
  let saved: RowDataPacket | null = null;

  const q = async <T = RowDataPacket>(sql: string, args: unknown[] = []) => {
    const conn = await db();
    const [rows] = await conn.query<RowDataPacket[]>(sql, args);
    await conn.end();
    return rows as T[];
  };
  const book = async (name: string) => {
    const res = await pub.post('/api/public/booking', { headers: ip(), data: {
      item: 'tour:sreemangal-tour', check_in: '2030-03-12', adults: 2, children: 1, name, phone: '01712345678', locale: 'bn', message: 'E2E note', t: Date.now() - 5000 } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const [b] = await q<{ id: number; invoice_no: string; token: string }>('SELECT id, invoice_no, token FROM bookings WHERE name = ? ORDER BY id DESC LIMIT 1', [name]);
    return b;
  };
  const payFor = async (token: string, amount: number) => {
    const form = proofForm({ amount });
    const res = await pub.post(`/api/public/booking/${token}/payment`, { headers: ip(), multipart: form });
    expect(res.ok(), await res.text()).toBeTruthy();
    return form.trx_id as string;
  };
  /** Staff hear about a booking only when the guest has sent the payment. */
  const bookPaid = async (name: string) => { const b = await book(name); return { ...b, trx: await payFor(b.token, 500) }; };
  const erp = (data: Record<string, unknown>) => admin.post('/api/erp/notify/telegram', { data });

  test.beforeAll(async ({ baseURL }) => {
    fs.writeFileSync(ALERT_STATE, JSON.stringify({ cookies: JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies, origins: [] }));
    tgServer = await startTelegram(TG_PORT);
    if (fs.existsSync(CERT)) pushServer = await startPush(PUSH_PORT);
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E Alert%'");
    // A manual payment method for the "guest reports a TrxID" alert (global teardown switches it back off).
    await conn.execute(`UPDATE payment_methods SET is_enabled = 1, config_json = '{"account_no":"01700000000","account_type":"Personal"}' WHERE code = 'bkash' AND is_enabled = 0`);
    const [[s0]] = await conn.query<RowDataPacket[]>('SELECT * FROM notify_settings WHERE id = 1');
    saved = s0;
    const [[sec]] = await conn.query<RowDataPacket[]>("SELECT sealed FROM app_secrets WHERE name = 'telegram_bot'");
    if (sec) saved = { ...s0, sealed: sec.sealed };
    await conn.execute("DELETE FROM app_secrets WHERE name = 'telegram_bot'");
    await conn.execute('UPDATE notify_settings SET telegram_enabled = 0, telegram_chat_ids = NULL, telegram_bot_name = NULL, telegram_last_ok_at = NULL, telegram_last_error = NULL WHERE id = 1');
    const [[u]] = await conn.query<RowDataPacket[]>('SELECT id FROM users WHERE email = ?', [E2E_EMAIL]);
    adminId = u.id;
    await conn.execute('DELETE FROM push_subscriptions WHERE user_id = ?', [adminId]);
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    await conn.end();
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
    pub = await pwRequest.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL! } });
  });

  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E Alert%'");
    await conn.execute('DELETE FROM push_subscriptions WHERE user_id = ?', [adminId]);
    await conn.execute("DELETE FROM app_secrets WHERE name = 'telegram_bot'");
    if (saved) {
      await conn.execute('UPDATE notify_settings SET telegram_enabled = ?, telegram_chat_ids = ?, telegram_staff_bookings = ?, telegram_bot_name = ? WHERE id = 1',
        [saved.telegram_enabled, saved.telegram_chat_ids, saved.telegram_staff_bookings, saved.telegram_bot_name]);
      if (saved.sealed) await conn.execute("INSERT INTO app_secrets (name, sealed) VALUES ('telegram_bot', ?)", [saved.sealed]);
    }
    await conn.end();
    await admin?.dispose();
    await pub?.dispose();
    tgServer?.close();
    pushServer?.close();
  });

  test('Telegram: set up in the ERP, test message, then a booking is sent once the guest has paid', async ({ page }) => {
    await page.goto('/erp/notifications');
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    const box = page.getByTestId('telegram-setup');
    // A wrong token is refused with a clear message, a right one is checked with Telegram and hidden.
    await box.getByLabel('Bot token').fill('123456789:AAHwrongwrongwrongwrongwrongwrongwro');
    await box.getByTestId('tg-save-token').click();
    await expect(page.getByText(/bot token is wrong/)).toBeVisible();
    await box.getByLabel('Bot token').fill(TG_TOKEN);
    await box.getByTestId('tg-save-token').click();
    await expect(box.getByTestId('tg-bot')).toHaveText('Connected: @vc_e2e_bot');
    await expect(box.getByLabel('Bot token')).toHaveValue('');
    const [secret] = await q<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'telegram_bot'");
    expect(secret.sealed.startsWith('v1.')).toBeTruthy();
    expect(secret.sealed).not.toContain('AAHe2e');
    expect(JSON.stringify(await (await admin.get('/api/erp/notify/telegram')).json())).not.toContain('AAHe2e');

    // The bot's own id (the number before ":" in the token) is caught: a bot cannot message itself.
    await box.getByTestId('tg-chat-ids').fill('123456789');
    await expect(box.getByTestId('tg-botid-warning')).toContainText("bot's own id");
    await box.getByTestId('tg-test').click();
    await expect(page.getByText(/a bot cannot message itself/).last()).toBeVisible();
    expect((await erp({ action: 'save', enabled: true, chat_ids: '123456789' })).status()).toBe(422);
    await box.getByTestId('tg-chat-ids').fill('');
    await expect(box.getByTestId('tg-botid-warning')).toHaveCount(0);

    // Find chat id lists who wrote to the bot; Add puts it in the box.
    await box.getByTestId('tg-find').click();
    const chats = box.getByTestId('tg-chats');
    await expect(chats).toContainText('E2E Owner');
    await expect(chats).toContainText('E2E Team Group');
    await chats.locator('li', { hasText: 'E2E Owner' }).getByRole('button', { name: 'Add' }).click();
    await expect(box.getByTestId('tg-chat-ids')).toHaveValue('555000111');
    // Only one person wrote to the bot: Find fills the box by itself and replaces a wrong bot id.
    const all = tg.updates.slice();
    tg.updates.splice(1);
    await box.getByTestId('tg-chat-ids').fill('123456789');
    await box.getByTestId('tg-find').click();
    await expect(box.getByTestId('tg-chat-ids')).toHaveValue('555000111');
    await expect(box.getByTestId('tg-botid-warning')).toHaveCount(0);
    tg.updates.splice(0, tg.updates.length, ...all);

    tg.sent.length = 0;
    await box.getByTestId('tg-test').click();
    // A test that arrives also saves the chat and switches the alerts on: nothing else to press.
    await expect(page.getByText(/Test message sent\. Saved and turned ON/)).toBeVisible();
    expect(tg.sent[0].chat_id).toBe('555000111');
    expect(tg.sent[0].text).toContain('ঠিকমতো কাজ করছে');
    await expect(box.getByTestId('tg-live')).toHaveAttribute('data-live', 'on');
    await expect(box.getByTestId('tg-enabled')).toBeChecked();
    const [st] = await q<{ telegram_enabled: number; telegram_chat_ids: string }>('SELECT telegram_enabled, telegram_chat_ids FROM notify_settings WHERE id = 1');
    expect(st).toMatchObject({ telegram_enabled: 1, telegram_chat_ids: '555000111' });

    // A website booking reaches Telegram within seconds, with everything staff need.
    tg.sent.length = 0;
    const b = await book('E2E Alert Rahim');
    // Reaching the payment page is not news.
    await page.waitForTimeout(4500);
    expect(tg.sent.length).toBe(0);
    expect((await q('SELECT id FROM staff_alerts WHERE booking_id = ?', [b.id])).length).toBe(0);
    const trx1 = await payFor(b.token, 2000);
    await expect.poll(() => tg.sent.length, { timeout: 15_000 }).toBe(1);
    const msg = tg.sent[0].text;
    expect(msg).toContain('নতুন বুকিং');
    expect(msg).toContain(b.invoice_no);
    expect(msg).toContain('E2E Alert Rahim');
    expect(msg).toContain('01712345678');
    expect(msg).toContain('12/03/2030');
    expect(msg).toContain('2 জন বড়, 1 শিশু');
    expect(msg).toContain('E2E note');
    expect(msg).toContain('৳2,000');
    expect(msg).toContain(trx1);
    expect(msg).toContain('01711111111');
    const [row] = await q<{ alerted_at: string | null }>('SELECT alerted_at FROM bookings WHERE id = ?', [b.id]);
    expect(row.alerted_at).toBeTruthy();
    // Sent once only, even when asked again.
    await page.waitForTimeout(3500);
    expect(tg.sent.length).toBe(1);

    // Telegram was down when a booking came: it is sent again by itself, once.
    tg.down = true;
    tg.sent.length = 0;
    const late = await bookPaid('E2E Alert Retry');
    await expect.poll(async () => Number((await q<{ telegram_tries: number }>('SELECT telegram_tries FROM bookings WHERE id = ?', [late.id]))[0].telegram_tries), { timeout: 20_000 }).toBeGreaterThan(0);
    expect(tg.sent.length).toBe(0);
    tg.down = false;
    await q('UPDATE bookings SET telegram_try_at = NOW() - INTERVAL 5 MINUTE WHERE id = ?', [late.id]);
    await expect.poll(async () => { await admin.get('/api/erp/notify/feed'); return tg.sent.length; }, { timeout: 40_000, intervals: [2000] }).toBe(1);
    expect(tg.sent[0].text).toContain('E2E Alert Retry');

    // Telegram refuses the formatting: the booking still arrives, as plain text.
    tg.refuseHtml = true;
    tg.sent.length = 0;
    await bookPaid('E2E Alert Plain');
    await expect.poll(() => tg.sent.length, { timeout: 15_000 }).toBe(1);
    expect(tg.sent[0].text).toContain('E2E Alert Plain');
    expect(tg.sent[0].text).not.toContain('<b>');
    tg.refuseHtml = false;

    // A chat the bot cannot reach: the error is shown in the ERP, other chats still get the message.
    const save = await erp({ action: 'save', enabled: true, chat_ids: '555000111, 999', staff_bookings: true });
    expect(save.ok()).toBeTruthy();
    tg.sent.length = 0;
    await bookPaid('E2E Alert Karim');
    await expect.poll(() => tg.sent.length, { timeout: 15_000 }).toBe(1);
    await page.reload();
    await expect(page.getByTestId('tg-status')).toContainText('Chat not found');
    await erp({ action: 'save', enabled: true, chat_ids: '555000111', staff_bookings: true });

    // Bad input is refused.
    expect((await erp({ action: 'save', enabled: true, chat_ids: 'hello' })).status()).toBe(422);
    expect((await erp({ action: 'token', token: 'not-a-token' })).status()).toBe(422);
  });

  test('Telegram settings and alerts need a signed-in staff member', async ({ baseURL }) => {
    const anon = await pwRequest.newContext({ baseURL, storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { Origin: baseURL! } });
    expect((await anon.get('/api/erp/notify/telegram')).status()).toBe(401);
    expect((await anon.get('/api/erp/notify/feed')).status()).toBe(401);
    expect((await anon.post('/api/erp/notify/push', { data: { action: 'test' } })).status()).toBe(401);
    await anon.dispose();
    // Without the CSRF token a signed-in browser cannot change settings either.
    const noCsrf = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL! } });
    expect((await noCsrf.post('/api/erp/notify/telegram', { data: { action: 'removeToken' } })).status()).toBe(403);
    await noCsrf.dispose();
  });

  test('phone push: encrypted notification to every device, dead devices removed', async () => {
    test.skip(!pushServer, 'push test needs tests/e2e/.auth/push-cert.pem');
    const g = await (await admin.get('/api/erp/notify/push')).json();
    expect(g.publicKey).toMatch(/^[A-Za-z0-9_-]{80,90}$/);
    const live = makeDevice(PUSH_PORT, 'phone1');
    const gone = makeDevice(PUSH_PORT, 'gone1', 410);
    for (const sub of [live, gone]) expect((await admin.post('/api/erp/notify/push', { data: { subscription: sub } })).ok()).toBeTruthy();
    expect((await admin.post('/api/erp/notify/push', { data: { subscription: { endpoint: 'http://evil.test/x', keys: live.keys } } })).status()).toBe(422);
    expect((await q('SELECT id FROM push_subscriptions WHERE user_id = ?', [adminId])).length).toBe(2);

    pushGot.length = 0;
    const t = await admin.post('/api/erp/notify/push', { data: { action: 'test' } });
    expect(t.ok(), await t.text()).toBeTruthy();
    const test1 = pushGot.find((x) => x.path.endsWith('/phone1'))!;
    expect(test1.payload?.body).toContain('নোটিফিকেশন চালু আছে');
    expect(test1.headers.authorization).toMatch(/^vapid t=.+, k=/);
    expect(test1.headers['content-encoding']).toBe('aes128gcm');
    // The device that is gone (410) was removed.
    expect((await q('SELECT endpoint FROM push_subscriptions WHERE user_id = ?', [adminId])).length).toBe(1);

    pushGot.length = 0;
    const b = await bookPaid('E2E Alert Push');
    await expect.poll(() => pushGot.filter((x) => x.path.endsWith('/phone1')).length, { timeout: 15_000 }).toBe(1);
    const p = pushGot.find((x) => x.path.endsWith('/phone1'))!.payload!;
    expect(p.title).toContain('নতুন বুকিং');
    expect(p.body).toContain('E2E Alert Push');
    expect(p.url).toBe(`/erp/bookings/${b.id}`);
    expect(p.tag).toBe(`booking-${b.id}`);

    // A second payment on the same booking gets its own message (and goes to Telegram).
    pushGot.length = 0;
    tg.sent.length = 0;
    const trx = await payFor(b.token, 700);
    await expect.poll(() => pushGot.filter((x) => x.payload?.tag?.startsWith('payment-')).length, { timeout: 10_000 }).toBe(1);
    expect(pushGot.find((x) => x.payload?.tag?.startsWith('payment-'))!.payload!.body).toContain(trx);
    await expect.poll(() => tg.sent.filter((x) => x.text.includes('পেমেন্ট জমা হয়েছে')).length, { timeout: 10_000 }).toBe(1);
    expect(tg.sent.find((x) => x.text.includes('পেমেন্ট জমা হয়েছে'))!.text).toContain(trx);

    const off = await admin.post('/api/erp/notify/push', { data: { action: 'unsubscribe', endpoint: live.endpoint } });
    expect((await off.json()).devices).toBe(0);
  });

  test('in the ERP: missed bookings chime one by one on open, then live ones while open', async ({ page }) => {
    // Count the bell notes the page plays (each chime = 3 notes x 4 overtones).
    await page.addInitScript(() => {
      const w = window as unknown as { __osc: number };
      w.__osc = 0;
      const orig = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function (this: AudioContext) { w.__osc++; return orig.call(this); };
    });
    const [{ m }] = await q<{ m: number }>('SELECT COALESCE(MAX(id), 0) AS m FROM staff_alerts');
    await q('UPDATE users SET alert_seen_id = ? WHERE id = ?', [m, adminId]);
    // Three bookings come in "overnight" while nobody has the ERP open.
    for (const n of ['E2E Alert Night 1', 'E2E Alert Night 2', 'E2E Alert Night 3']) await bookPaid(n);
    await page.waitForTimeout(3600); // the feed waits until a booking is 2 s old (rooms and payment saved); created_at is rounded to the second

    await page.goto('/erp/bookings');
    const pop = page.getByTestId('booking-alert');
    await expect(pop).toBeVisible();
    await expect(pop).toContainText('আপনি না থাকাকালীন ৩টি নতুন বুকিং');
    await expect(pop.getByTestId('booking-alert-item')).toHaveCount(3);
    await expect(pop.getByTestId('booking-alert-item').first()).toContainText('E2E Alert Night 3');
    // Browsers play sound only after a tap. Either it played already, or one tap plays all three chimes.
    if (await pop.getByTestId('booking-alert-tap').isVisible()) {
      await expect(page).toHaveTitle(/^\(3\) /);
      expect(await page.evaluate(() => (window as unknown as { __osc: number }).__osc)).toBe(0);
      await page.mouse.click(5, 450);
      await expect(pop.getByTestId('booking-alert-tap')).toHaveCount(0);
    }
    await expect.poll(() => page.evaluate(() => (window as unknown as { __osc: number }).__osc)).toBe(3 * 3 * 4);
    // Shown = seen: reopening does not chime the same bookings again.
    const [last] = await q<{ id: number }>("SELECT MAX(a.id) AS id FROM staff_alerts a JOIN bookings b ON b.id = a.booking_id WHERE b.name LIKE 'E2E Alert Night%'");
    await expect.poll(async () => (await q<{ s: number }>('SELECT alert_seen_id AS s FROM users WHERE id = ?', [adminId]))[0].s).toBe(last.id);
    await pop.getByTestId('booking-alert-close').click();
    await expect(pop).toHaveCount(0);
    await page.reload();
    await page.waitForTimeout(2500);
    await expect(page.getByTestId('booking-alert')).toHaveCount(0);

    // While the ERP is open: a new booking chimes and pops up within one check (15 s).
    await page.mouse.click(5, 450);
    const before = await page.evaluate(() => (window as unknown as { __osc: number }).__osc);
    await bookPaid('E2E Alert Live');
    await expect(page.getByTestId('booking-alert')).toContainText('নতুন বুকিং এসেছে', { timeout: 25_000 });
    await expect(page.getByTestId('booking-alert-item')).toContainText('E2E Alert Live');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __osc: number }).__osc)).toBe(before + 12);
    // The link opens the booking.
    await page.getByTestId('booking-alert-item').click();
    await expect(page).toHaveURL(/\/erp\/bookings\/\d+$/);
    await expect(page.getByTestId('booking-alert')).toHaveCount(0);
  });

  test('sound blocked until a tap (phones): popup asks for a tap, one tap plays every waiting chime', async ({ page }) => {
    // Behave like a phone browser: audio stays suspended until the first tap on the page.
    await page.addInitScript(() => {
      const w = window as unknown as { __osc: number; __tapped: boolean };
      w.__osc = 0;
      w.__tapped = false;
      addEventListener('pointerdown', () => { w.__tapped = true; }, true);
      const P = BaseAudioContext.prototype;
      const state = Object.getOwnPropertyDescriptor(P, 'state')!.get!;
      Object.defineProperty(P, 'state', { configurable: true, get() { return w.__tapped ? state.call(this) : 'suspended'; } });
      const resume = AudioContext.prototype.resume;
      AudioContext.prototype.resume = function (this: AudioContext) { return w.__tapped ? resume.call(this) : new Promise<void>(() => {}); };
      const orig = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function (this: AudioContext) { w.__osc++; return orig.call(this); };
    });
    const m = Number((await q<{ m: number }>('SELECT COALESCE(MAX(id), 0) AS m FROM staff_alerts'))[0].m);
    await q('UPDATE users SET alert_seen_id = ? WHERE id = ?', [m, adminId]);
    for (const n of ['E2E Alert Tap 1', 'E2E Alert Tap 2', 'E2E Alert Tap 3', 'E2E Alert Tap 4', 'E2E Alert Tap 5', 'E2E Alert Tap 6']) await bookPaid(n);
    await page.waitForTimeout(3600); // the feed waits until a booking is 2 s old (rooms and payment saved); created_at is rounded to the second
    await page.goto('/erp');
    const pop = page.getByTestId('booking-alert');
    await expect(pop).toContainText('৬টি নতুন বুকিং');
    await expect(pop.getByTestId('booking-alert-tap')).toBeVisible();
    await expect(page).toHaveTitle(/^\(6\) /);
    expect(await page.evaluate(() => (window as unknown as { __osc: number }).__osc)).toBe(0);
    // Not shown with sound yet: still unseen, so it would chime again on the next open.
    expect((await q<{ s: number }>('SELECT alert_seen_id AS s FROM users WHERE id = ?', [adminId]))[0].s).toBe(m);
    await page.mouse.click(5, 450);
    // Six bookings, at most five chimes in a row.
    await expect.poll(() => page.evaluate(() => (window as unknown as { __osc: number }).__osc)).toBe(5 * 12);
    await expect(pop.getByTestId('booking-alert-tap')).toHaveCount(0);
    await expect(page).not.toHaveTitle(/^\(/);
    await expect.poll(async () => (await q<{ s: number }>('SELECT alert_seen_id AS s FROM users WHERE id = ?', [adminId]))[0].s).toBeGreaterThan(m);
  });

  test('installable app: manifest, service worker, works offline', async ({ page, context }) => {
    const man = await page.request.get('/erp/manifest');
    expect(man.headers()['content-type']).toContain('manifest+json');
    const mj = await man.json();
    expect(mj).toMatchObject({ scope: '/erp', display: 'standalone', start_url: '/erp?source=app' });
    expect(mj.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBeTruthy();
    for (const i of mj.icons) expect((await page.request.get(i.src)).ok()).toBeTruthy();
    const sw = await page.request.get('/erp/sw');
    expect(sw.headers()['content-type']).toContain('javascript');
    expect(sw.headers()['service-worker-allowed']).toBe('/erp');
    expect(sw.headers()['cache-control']).toContain('no-cache');

    await page.goto('/erp/bookings');
    expect(await page.locator('link[rel="manifest"]').getAttribute('href')).toBe('/erp/manifest');
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'ভ্রমণচক্র ERP');
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toMatch(/\/erp$/);
    // Second visit is controlled by the worker and saved for offline use.
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBeTruthy();
    await page.goto('/erp/bookings');
    await expect(page.getByRole('heading', { name: /Bookings/ })).toBeVisible();
    await page.waitForTimeout(800);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: /Bookings/ })).toBeVisible();
    await expect(page.getByTestId('offline-bar')).toBeVisible();
    await page.goto('/erp/never-opened-page');
    await expect(page.getByText('ইন্টারনেট সংযোগ নেই')).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText('ইন্টারনেট সংযোগ নেই')).toBeHidden(); // the offline page reloads itself once the internet is back
    await page.waitForLoadState();

    // Notifications page shows the device card and install steps.
    await page.goto('/erp/notifications');
    await expect(page.getByTestId('push-state')).not.toHaveAttribute('data-state', 'loading');
    await expect(page.getByTestId('install-card')).toContainText('Add to Home Screen');
  });
});

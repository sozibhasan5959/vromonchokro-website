import crypto from 'node:crypto';
import fs from 'node:fs';
import { request as pwRequest, type APIRequestContext, type Browser } from '@playwright/test';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, E2E_EDITOR, newTrx, proofForm, STATE } from './db';

/** Payment rules, the amount check, the invoice only after full payment, assigning, check-in and check-out. */
test.describe.serial('payment rules, invoice release and check-out', () => {
  let admin: APIRequestContext, pub: APIRequestContext;
  let bkashWas: RowDataPacket | null = null;
  let supportId = 0;
  const ip = () => ({ 'X-Forwarded-For': `10.93.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  const q = async (sql: string, args: unknown[] = []) => { const c = await db(); const [r] = await c.query<RowDataPacket[]>(sql, args); await c.end(); return r; };
  const make = async (name: string, f: { type?: string; slug?: string; total: number; status?: string }) => {
    const c = await db();
    const token = crypto.randomBytes(16).toString('hex');
    const [t] = f.slug ? await c.query<RowDataPacket[]>(`SELECT id, title_en FROM ${f.type === 'event' ? 'events' : 'tours'} WHERE slug = ?`, [f.slug]) : [[]];
    const [r] = await c.execute<ResultSetHeader>(
      `INSERT INTO bookings (token, item_type, item_id, item_title, item_slug, name, phone, check_in, check_out, adults, children, unit_price, quantity, total, currency, price_confirmed, source, locale, status, awaiting_payment)
       VALUES (?, ?, ?, ?, ?, ?, '01712345678', '2030-02-01', '2030-02-03', 2, 0, ?, 1, ?, 'BDT', 1, 'website', 'en', ?, ?)`,
      [token, f.type || 'tour', t[0]?.id ?? null, t[0]?.title_en ?? 'E2E item', f.slug ?? null, name, f.total, f.total, f.status || 'pending', f.status ? 0 : 1]);
    await c.execute('UPDATE bookings SET invoice_no = ? WHERE id = ?', [`VC-E2E-P${String(r.insertId).padStart(4, '0')}`, r.insertId]);
    await c.end();
    return { id: r.insertId, token };
  };
  const send = (token: string, f: Parameters<typeof proofForm>[0]) => pub.post(`/api/public/booking/${token}/payment`, { headers: ip(), multipart: proofForm(f) });
  const one = async (id: number) => (await q('SELECT * FROM bookings WHERE id = ?', [id]))[0];
  const erpPage = async (browser: Browser) => { const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } }); const p = await ctx.newPage(); p.on('dialog', (d) => d.accept()); return p; };

  test.beforeAll(async ({ baseURL }) => {
    [bkashWas] = await q("SELECT is_enabled, config_json FROM payment_methods WHERE code = 'bkash'");
    await q(`UPDATE payment_methods SET is_enabled = 1, config_json = '{"account_no":"01700000000","account_type":"Personal"}' WHERE code = 'bkash' AND is_enabled = 0`);
    supportId = (await q('SELECT id FROM users WHERE email = ?', [E2E_EDITOR]))[0].id;
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [s] = await q('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    pub = await pwRequest.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL! } });
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
  });
  test.afterAll(async () => {
    await q("DELETE FROM bookings WHERE name LIKE 'E2E Rule%'");
    if (bkashWas && !Number(bkashWas.is_enabled)) await q("UPDATE payment_methods SET is_enabled = 0, config_json = ? WHERE code = 'bkash'", [bkashWas.config_json]);
    await pub.dispose(); await admin.dispose();
  });

  test('foreign packages need at least 50%, tickets the full price, others any amount', async ({ page }) => {
    const [f] = await q("SELECT slug FROM events WHERE category = 'international' AND min_pay_percent IS NULL LIMIT 1");
    const foreign = await make('E2E Rule Foreign', { type: 'event', slug: f.slug, total: 40000 });
    let r = await send(foreign.token, { amount: 19999 });
    expect(r.status()).toBe(422);
    expect(await r.json()).toMatchObject({ fields: { amount: 'payAmountMin' }, min: 20000 });
    await page.goto(`/booking/${foreign.token}/pay`);
    await expect(page.getByTestId('pay-step')).toContainText('৳20,000');
    expect((await send(foreign.token, { amount: 20000 })).ok()).toBeTruthy();

    const ticket = await make('E2E Rule Ticket', { type: 'ticket', total: 8500 });
    r = await send(ticket.token, { amount: 8000 });
    expect(r.status()).toBe(422);
    await page.goto(`/booking/${ticket.token}/pay`);
    await expect(page.locator('#pay-amount')).toHaveValue('8500');
    await expect(page.locator('#pay-amount')).toHaveAttribute('readonly', '');
    expect((await send(ticket.token, { amount: 8500 })).ok()).toBeTruthy();

    const local = await make('E2E Rule Local', { slug: 'sreemangal-tour', total: 9000 });
    r = await send(local.token, { amount: 9500 });
    expect((await r.json()).fields).toEqual({ amount: 'payOverDue' });
    // Every proof is needed, one by one.
    const base = proofForm({ amount: 300 });
    for (const [k, v] of [['trx_id', ''], ['sender', ''], ['proof', undefined]] as const) {
      const form: Record<string, unknown> = { ...base, [k]: v };
      if (v === undefined) delete form[k];
      const bad = await pub.post(`/api/public/booking/${local.token}/payment`, { headers: ip(), multipart: form as typeof base });
      expect(bad.status(), k).toBe(422);
      expect(Object.keys((await bad.json()).fields)).toContain(k);
    }
    expect((await send(local.token, { amount: 300 })).ok()).toBeTruthy();
  });

  test('200 sent but 2000 typed: only 200 counts and there is no invoice to download', async ({ browser, page }) => {
    const b = await make('E2E Rule Cheat', { slug: 'sreemangal-tour', total: 2000 });
    expect((await send(b.token, { amount: 2000 })).ok()).toBeTruthy();
    await page.goto(`/booking/${b.token}?new=1`);
    await expect(page.getByTestId('thanks')).toBeVisible();
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);
    await page.goto(`/booking/${b.token}`);
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);

    const erp = await erpPage(browser);
    await erp.goto(`/erp/bookings/${b.id}`);
    await expect(erp.getByTestId('show-invoice')).toBeDisabled();
    await erp.getByTestId('check-payment').first().click();
    const dlg = erp.getByTestId('verify-dialog');
    await dlg.getByTestId('received').fill('200');
    await expect(dlg.getByTestId('mismatch')).toContainText('Only ৳200 will count as paid, not ৳2,000');
    await dlg.getByRole('button', { name: /^Verify/ }).click();
    await expect(erp.getByTestId('erp-due')).toHaveText('৳1,800');
    expect((await admin.post(`/api/erp/bookings/${b.id}/release`, { data: { show: true } })).status()).toBe(422);
    await page.reload();
    await expect(page.getByTestId('amount-due')).toHaveText('৳1,800');
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);
    await expect(page.getByTestId('pay-card')).toBeVisible();
    await erp.context().close();
  });

  test('the rest recorded in the ERP: the link says paid, the form is gone, and the button shows the invoice', async ({ browser, page }) => {
    const b = await make('E2E Rule Rest', { slug: 'sreemangal-tour', total: 5000 });
    expect((await send(b.token, { amount: 1000 })).ok()).toBeTruthy();
    // Recording the same money again is questioned.
    const dup = await admin.post(`/api/erp/bookings/${b.id}/payments`, { data: { amount: 1000, method: 'cash', verified: true } });
    expect(dup.status()).toBe(409);
    expect((await dup.json()).details.confirm).toBe('allow_pending');
    const [p] = await q('SELECT id FROM booking_payments WHERE booking_id = ?', [b.id]);
    expect((await admin.patch(`/api/erp/payments/${p.id}`, { data: { action: 'verify', received: 1000 } })).ok()).toBeTruthy();
    expect((await admin.patch(`/api/erp/payments/${p.id}`, { data: { action: 'verify', received: 1000 } })).ok()).toBeFalsy();
    expect((await admin.post(`/api/erp/bookings/${b.id}/payments`, { data: { amount: 4500, method: 'cash', verified: true } })).status()).toBe(409);
    expect((await admin.post(`/api/erp/bookings/${b.id}/payments`, { data: { amount: 4000, method: 'cash', verified: true } })).ok()).toBeTruthy();
    expect(Number((await one(b.id)).paid_amount)).toBe(5000);

    await page.goto(`/booking/${b.token}`);
    await expect(page.getByTestId('paid-full')).toContainText('Your payment has been successful');
    await expect(page.getByTestId('pay-card')).toHaveCount(0);
    await expect(page.getByTestId('invoice-soon')).toBeVisible();
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);
    expect((await send(b.token, { amount: 500 })).status()).toBe(409);
    await page.goto(`/booking/${b.token}/pay`);
    await page.waitForURL(new RegExp(`/booking/${b.token}$`));

    const erp = await erpPage(browser);
    await erp.goto(`/erp/bookings/${b.id}`);
    await erp.getByTestId('show-invoice').click();
    await expect(erp.getByTestId('invoice-shown')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('invoice-ready')).toBeVisible();
    await expect(page.getByTestId('pdf-button')).toBeVisible();
    await erp.getByTestId('hide-invoice').click();
    await expect(erp.getByTestId('invoice-hidden')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);
    await erp.context().close();
  });

  test('admin gives a booking to staff; that person checks the guest in and out, and the guest gets the invoice', async ({ browser, page, baseURL }) => {
    const b = await make('E2E Rule Stay', { slug: 'sreemangal-tour', total: 3000, status: 'confirmed' });
    await page.goto(`/booking/${b.token}`);
    await expect(page.getByTestId('booking-confirmed')).toBeVisible();

    const ctx = await browser.newContext({ baseURL });
    const sp = await ctx.newPage();
    sp.on('dialog', (d) => d.accept());
    await sp.addInitScript(() => sessionStorage.setItem('vc-alerts-off', '1'));
    await sp.goto('/erp/login?method=email');
    await sp.fill('#email', E2E_EDITOR);
    await sp.fill('#password', process.env.E2E_PASSWORD!);
    await sp.getByRole('button', { name: 'Sign in', exact: true }).click();
    await sp.waitForURL(/\/erp$/);
    await sp.goto(`/erp/bookings/${b.id}`);
    await expect(sp.getByTestId('booking-desk')).toBeVisible();
    const s = await sp.evaluate(async (id) => (await fetch(`/api/erp/bookings/${id}/stay`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"check_in"}' })).status, b.id);
    expect(s).toBe(403); // not theirs (and no CSRF token)

    const erp = await erpPage(browser);
    await erp.goto('/erp/bookings?q=E2E Rule Stay');
    await erp.getByTestId('assign-select').first().selectOption({ label: 'E2E Support' });
    await expect(erp.getByText('Given to E2E Support. They are notified.')).toBeVisible();
    expect(Number((await one(b.id)).assigned_to)).toBe(supportId);
    expect((await q("SELECT id FROM staff_alerts WHERE user_id = ? AND kind = 'assign' AND url = ?", [supportId, `/erp/bookings/${b.id}`])).length).toBe(1);

    await sp.goto('/erp');
    const mine = sp.getByTestId('my-bookings').locator('li').filter({ hasText: 'E2E Rule Stay' });
    await mine.getByTestId('check-in').click();
    await expect(mine.getByTestId('check-out')).toBeVisible();
    // Money still due: the invoice waits until it is paid.
    await mine.getByTestId('check-out').click();
    await expect.poll(async () => (await one(b.id)).status).toBe('completed');
    await page.reload();
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);
    expect((await admin.post(`/api/erp/bookings/${b.id}/payments`, { data: { amount: 3000, method: 'cash', verified: true, trx_id: newTrx() } })).ok()).toBeTruthy();
    await page.reload();
    await expect(page.getByTestId('invoice-ready')).toBeVisible();
    await ctx.close(); await erp.context().close();
  });
});

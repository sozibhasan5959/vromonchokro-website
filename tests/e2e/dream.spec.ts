import fs from 'node:fs';
import type { Page } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

const run = Date.now().toString(36);
const guest = `E2E Dream ${run}`;
const one = async (sql: string, p: unknown[] = []) => { const c = await db(); const [r] = await c.query<RowDataPacket[]>(sql, p); await c.end(); return r[0]; };
const total = (page: Page) => page.getByTestId('plan-total');

test.describe.serial('dream tour: request, plan, guest, booking', () => {
  let reqId = 0, planId = 0, token = '';

  test('homepage leads to the form with the place already chosen', async ({ page }) => {
    await page.goto('/bn');
    const box = page.getByTestId('dream-section');
    await box.scrollIntoViewIfNeeded();
    await box.locator('#dream-q').fill('সেন্ট মার্টিন');
    await box.locator('form button').click();
    await expect(page).toHaveURL(/\/bn\/plan-trip\?q=/);
    await expect(page.getByTestId('dream-stops')).toContainText('সেন্ট মার্টিন');
  });

  test('a guest puts a trip together; it is not an ordinary enquiry', async ({ page }) => {
    await page.goto('/en/plan-trip');
    await page.getByTestId('dream-next').click();
    await expect(page.getByRole('alert').filter({ hasText: 'at least one place' })).toBeVisible();
    await page.getByRole('button', { name: 'Saint Martin', exact: true }).click();
    await page.getByTestId('dream-place').filter({ hasText: "Cox's Bazar" }).click();
    await page.getByLabel("Cox's Bazar: More").click();
    await expect(page.getByTestId('dream-stops').getByRole('listitem').nth(1)).toContainText('3 nights');
    await page.getByTestId('dream-next').click();
    await page.locator('#dream-from').fill('Dhaka, Sayedabad');
    await page.getByTestId('group-couple').click();
    await page.getByTestId('dream-next').click();
    await page.getByTestId('by-ac_bus').click(); await page.getByTestId('by-launch').click(); await page.getByTestId('stay-premium').click();
    await page.locator('#dream-wish').fill('Sea view room');
    await page.getByTestId('dream-next').click();
    await page.locator('#dream-budget').fill('২০০০০');
    await page.locator('#dream-msg').fill('1. Which resort is it?\n2. How much is the advance?');
    await page.getByTestId('dream-send').click();
    await expect(page.locator('#dream-phone')).toHaveAttribute('aria-invalid', 'true');
    await page.waitForTimeout(2600); // a form sent faster than a person can type is ignored
    await page.locator('#dream-name').fill(guest);
    await page.locator('#dream-phone').fill('01799999999');
    await page.getByTestId('dream-send').click();
    await expect(page.getByTestId('dream-reference')).toContainText(/^DT-/);
    const r = await one('SELECT * FROM tour_requests WHERE name = ?', [guest]);
    reqId = r.id;
    expect(JSON.parse(r.stops)).toEqual([{ place: 'Saint Martin', nights: 2 }, { place: "Cox's Bazar", nights: 3 }]);
    expect(JSON.parse(r.transport)).toEqual(['ac_bus', 'launch']);
    expect(Number(r.budget)).toBe(20000);
    expect((await one('SELECT COUNT(*) AS n FROM enquiries WHERE name = ?', [guest])).n).toBe(0);
    await expect.poll(async () => (await one("SELECT COUNT(*) AS n FROM staff_alerts WHERE kind = 'dream' AND url = ?", [`/erp/custom-tours/${reqId}`])).n, { timeout: 8000 }).toBeGreaterThan(0);
  });

  test.describe('staff', () => {
    test.use({ storageState: STATE });

    test('request sheet, then a plan with prices, discount and answers', async ({ page }) => {
      await page.goto('/erp/custom-tours');
      await page.getByTestId('request-list').getByRole('listitem').filter({ hasText: guest }).getByRole('link').first().click();
      await expect(page.getByTestId('request-sheet')).toContainText('Dhaka, Sayedabad');
      await expect(page.getByTestId('request-sheet')).toContainText('Sea view room');
      await page.getByTestId('new-plan').click();
      await page.waitForURL(/\/erp\/plans\/\d+$/);
      planId = Number(page.url().split('/').pop());
      await expect(page.locator('#p-title')).toHaveValue("Saint Martin & Cox's Bazar");
      const items = page.getByTestId('plan-item');
      await expect(items).toHaveCount(3);
      // Stay: 1 room × 2 nights × 4,000 and 1 × 3 × 5,000; bus: 2 people × 1,800.
      await items.nth(0).getByTestId('item-rate').fill('4000');
      await items.nth(1).getByTestId('item-rate').fill('5000');
      await items.nth(2).getByTestId('item-rate').fill('1800');
      await expect(total(page)).toHaveText('৳26,600');
      await items.nth(0).getByLabel('Our cost, the guest never sees it').fill('3333');
      await page.locator('#p-disc').fill('600');
      await expect(total(page)).toHaveText('৳26,000');
      await items.nth(0).getByRole('button', { name: 'Keep this price for next time' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Price kept' })).toBeVisible();
      await page.getByTestId('add-food').click();
      await items.nth(3).getByLabel('Name', { exact: true }).fill('BBQ dinner');
      await items.nth(3).getByTestId('item-rate').fill('500');
      await expect(total(page)).toHaveText('৳27,000');
      await page.getByTestId('plan-sec-answers').click();
      const a = page.getByTestId('plan-answer');
      await expect(a).toHaveCount(2);
      await expect(a.nth(0).getByRole('textbox', { name: 'Question 1' })).toHaveValue('Which resort is it?');
      await a.nth(0).getByLabel('Answer 1').fill('Blue Marine, sea side.');
      await page.locator('#p-paste').fill('Hello\n3) Is the ship running now?\nThanks');
      await page.getByTestId('plan-questions').click();
      await expect(a).toHaveCount(3);
      await expect(page.getByTestId('plan-preview')).toContainText('Blue Marine, sea side.');
      await expect(page.getByTestId('plan-preview')).not.toContainText('Is the ship running now?');
      await expect(page.getByTestId('plan-preview')).toContainText('৳13,500');
      await page.getByTestId('plan-save').click();
      await expect(page.getByTestId('plan-save')).toHaveText(/Saved/);
      const p = await one('SELECT * FROM tour_plans WHERE id = ?', [planId]);
      token = p.token;
      expect(Number(p.total)).toBe(27000);
      expect(p.status).toBe('draft');
    });

    test('every part of the plan fits on its A4 page and the PDF is saved', async ({ page }) => {
      await page.goto(`/erp/plans/${planId}`);
      const sheets = page.getByTestId('plan-preview').locator('.plan-sheet');
      await expect(sheets.first()).toBeVisible();
      await page.waitForTimeout(600);
      const over = await sheets.evaluateAll((els) => els.map((e) => { const b = e.children[e.children.length - 2] as HTMLElement; return b.scrollHeight - b.clientHeight; }));
      for (const o of over) expect(o).toBeLessThanOrEqual(1);
      const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('pdf-button').click()]);
      expect(d.suggestedFilename()).toMatch(/^TP-.*\.pdf$/);
      expect(fs.statSync(await d.path()).size).toBeGreaterThan(60_000); // an empty page is only a few KB
    });

    test('a draft stays private; after sending the guest can open it', async ({ page, request }) => {
      expect((await request.get(`/en/plan/${token}`)).status()).toBe(404);
      await page.goto(`/erp/plans/${planId}`);
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByTestId('plan-link').click();
      await expect(page.getByRole('status').filter({ hasText: 'Link copied' })).toBeVisible();
      expect((await one('SELECT status FROM tour_requests WHERE id = ?', [reqId])).status).toBe('offered');
    });

    test('a kept price can be picked in the next plan', async ({ page }) => {
      await page.goto('/erp/plans');
      await page.getByTestId('new-plan').click();
      await page.waitForURL(/\/erp\/plans\/\d+$/);
      await page.getByTestId('price-search').fill('sea view');
      await page.getByTestId('price-results').getByRole('button', { name: /Sea view room.*৳4,000/ }).first().click();
      await expect(total(page)).toHaveText('৳4,000');
      await page.getByTestId('plan-item').getByLabel('nights', { exact: true }).fill('3');
      await expect(total(page)).toHaveText('৳12,000');
    });
  });

  test('the guest reads the plan, never the cost price, asks and agrees', async ({ page }) => {
    const res = await page.goto(`/en/plan/${token}`);
    const html = await res!.text();
    expect(html).not.toContain('3333');
    expect(html).toContain('noindex');
    await expect(page.getByTestId('plan-web')).toContainText('৳27,000');
    await expect.poll(async () => (await one('SELECT viewed_at FROM tour_plans WHERE id = ?', [planId])).viewed_at).not.toBeNull();
    await page.getByTestId('plan-change').click();
    await page.locator('#plan-ask').fill('Closer to the beach please');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Received' })).toBeVisible();
    expect((await one('SELECT note FROM tour_request_notes WHERE request_id = ? ORDER BY id DESC LIMIT 1', [reqId])).note).toContain('Closer to the beach');
    await page.getByTestId('plan-accept').click();
    await expect(page.getByTestId('plan-state')).toContainText('We have your answer');
    expect((await one('SELECT status FROM tour_requests WHERE id = ?', [reqId])).status).toBe('accepted');
  });

  test('line prices stay on the server when only the total is shown', async ({ page }) => {
    const c = await db();
    const [r] = await c.query<RowDataPacket[]>('SELECT data FROM tour_plans WHERE id = ?', [planId]);
    await c.query('UPDATE tour_plans SET data = ? WHERE id = ?', [JSON.stringify({ ...JSON.parse(r[0].data), show: 'total' }), planId]);
    const html = await (await page.goto(`/en/plan/${token}`))!.text();
    await c.query('UPDATE tour_plans SET data = ? WHERE id = ?', [r[0].data, planId]); await c.end();
    expect(html).not.toContain('BBQ dinner');
    expect(html).not.toMatch(/4,?000/);
  });

  test.describe('booking', () => {
    test.use({ storageState: STATE });
    test('the plan becomes one normal booking with its price and advance', async ({ page }) => {
      await page.goto(`/erp/plans/${planId}`);
      page.on('dialog', (d) => d.accept());
      await page.getByTestId('plan-book').click();
      await page.waitForURL(/\/erp\/bookings\/\d+$/);
      const b = await one('SELECT * FROM bookings WHERE id = ?', [page.url().split('/').pop()]);
      expect(Number(b.total)).toBe(27000);
      expect(b.item_type).toBe('custom');
      expect(b.trip_plan).toContain('Day 1');
      expect((await one('SELECT booking_id FROM tour_plans WHERE id = ?', [planId])).booking_id).toBe(b.id);
      expect((await one('SELECT status FROM tour_requests WHERE id = ?', [reqId])).status).toBe('booked');
    });

    test('a WhatsApp message is written down by staff', async ({ page }) => {
      await page.goto('/erp/custom-tours/new');
      await page.locator('#r-name').fill(`${guest} WA`);
      await page.locator('#r-message').fill('সাজেক কাপল প্যাকেজ চাই\n১. রিসোর্টের নাম কী?\n২. এখন সাজেক খোলা আছে?');
      await page.getByTestId('request-save').click();
      await page.waitForURL(/\/erp\/custom-tours\/\d+$/);
      await page.getByTestId('new-plan').click();
      await page.waitForURL(/\/erp\/plans\/\d+$/);
      await page.getByTestId('plan-sec-answers').click();
      await expect(page.getByTestId('plan-answer')).toHaveCount(2);
    });
  });
});

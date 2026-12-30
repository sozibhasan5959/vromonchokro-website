import fs from 'node:fs';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

const run = Date.now().toString(36);
const sql = async <T extends RowDataPacket>(q: string, p: (string | number | null)[] = []) => { const c = await db(); const [r] = await c.query<T[]>(q, p); await c.end(); return r; };

test.describe('header, hero, support', () => {
  test('one slim header: language, person icon, dropdown that closes by itself', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    const header = page.locator('header').first();
    expect((await header.boundingBox())!.height).toBeLessThan(70);
    await expect(header.getByRole('link', { name: 'বাংলা' })).toBeVisible();
    // Hero and the whole search box fit on the first screen of a laptop.
    const dock = (await page.getByRole('search').boundingBox())!;
    expect(dock.y + dock.height).toBeLessThan(768);
    const toggle = header.locator('nav[aria-label="Main"] button[aria-expanded]').first();
    const menu = page.locator(`#${await toggle.getAttribute('aria-controls')}`);
    await toggle.hover();
    await expect(menu).toBeVisible();
    await page.mouse.move(700, 600);
    await expect(menu).toBeHidden();
    await toggle.click();
    await expect(menu).toBeVisible();
    await page.mouse.wheel(0, 300);
    await expect(menu).toBeHidden();
    await page.locator('header a[href="/booking/track"]').first().click();
    await expect(page.getByTestId('track-form')).toBeVisible();
  });

  test('the header fits every laptop and large screen in both languages', async ({ page }) => {
    for (const path of ['/', '/bn']) {
      await page.goto(path);
      for (const width of [1280, 1366, 1440, 1536, 1920, 2560]) {
        await page.setViewportSize({ width, height: 900 });
        const wide = await page.evaluate(() => { const el = document.querySelector('header > div')!; return Math.max(el.scrollWidth - el.clientWidth, document.documentElement.scrollWidth - innerWidth); });
        expect(wide, `${path} ${width}`).toBeLessThanOrEqual(0);
      }
    }
  });

  test('one Support button opens every way to reach the office', async ({ page }) => {
    await page.goto('/');
    const box = page.getByTestId('support');
    await expect(box.locator('a[href^="tel:"]')).toBeHidden();
    await page.getByTestId('support-open').click();
    await expect(box.locator('a[href^="tel:"]')).toBeVisible();
    await expect(box.locator('a[href^="https://m.me/"]')).toBeVisible();
    await expect(box.locator('a[href="https://wa.me/8801888001280"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box.locator('a[href^="tel:"]')).toBeHidden();
  });

  test('contact page: right hours, no old line, one plus sign', async ({ page }) => {
    await page.goto('/contact');
    await expect(page.locator('main')).toContainText('10:00 AM – 6:00 PM');
    await expect(page.locator('main')).not.toContainText('++');
    await expect(page.locator('main')).not.toContainText('Call the Motijheel office');
    await expect(page.locator('main')).toContainText('+8801888001280');
  });
});

test.describe('tours list and trip plan', () => {
  let eventId = 0;
  test.beforeAll(async () => {
    const c = await db();
    const [r] = await c.query<ResultSetHeader>(`INSERT INTO events (slug, category, title_bn, title_en, start_at, end_at, price_from, status) VALUES (?, 'international', 'ই২ই নেপাল', ?, DATE_ADD(NOW(), INTERVAL 20 DAY), DATE_ADD(NOW(), INTERVAL 26 DAY), 45000, 'published')`, [`e2e-nepal-${run}`, `E2E Nepal ${run}`]);
    eventId = r.insertId; await c.end();
  });
  test.afterAll(async () => { const c = await db(); await c.query('DELETE FROM events WHERE id = ?', [eventId]); await c.query("DELETE FROM tour_requests WHERE name LIKE 'E2E Plan %'"); await c.end(); });

  test('the international page shows the upcoming trip, sorts in one dropdown and leads to the right form', async ({ page }) => {
    await expect(async () => { await page.goto('/international-tours'); await expect(page.getByTestId('tour-list')).toContainText(`E2E Nepal ${run}`, { timeout: 1500 }); }).toPass({ timeout: 70_000 });
    await expect(page.getByTestId('tour-sort')).toBeVisible();
    await page.getByTestId('plan-block').getByRole('link', { name: 'Plan a trip' }).click();
    await expect(page).toHaveURL(/region=international/);
    await expect(page.getByTestId('region-international')).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/domestic-tours');
    await expect(page.locator('main')).not.toContainText(`E2E Nepal ${run}`);
    await expect(page.getByTestId('plan-block').getByRole('link').first()).toHaveAttribute('href', /region=domestic/);
  });

  test('a couple plans a trip abroad, gets the PDF and finds the plan again', async ({ page }) => {
    await page.goto('/plan-trip?region=international');
    await expect(page.getByTestId('dream-place').filter({ hasText: 'Sajek' })).toHaveCount(0);
    await page.getByTestId('dream-place').filter({ hasText: 'Nepal' }).click();
    await page.getByLabel('Nepal: More').click();
    await page.getByTestId('dream-next').click();
    await expect(page.locator('#dream-from')).toHaveCount(0);
    const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10).split('-').reverse().join('/');
    await page.locator('#dream-date').fill(day(40)); await page.keyboard.press('Tab');
    await expect(page.locator('#dream-end')).toHaveValue(day(43));
    await page.locator('#dream-end').fill(day(45)); await page.keyboard.press('Tab');
    await expect(page.getByTestId('trip-length')).toContainText('5');
    await page.getByTestId('air-with').click();
    await page.getByTestId('group-couple').click();
    await expect(page.getByTestId('adults-more')).toHaveCount(0);
    await page.getByTestId('couples-more').click();
    await expect(page.getByTestId('couple-line')).toContainText('4');
    await page.getByTestId('dream-next').click();
    await expect(page.getByTestId('by-ac_bus')).toHaveCount(0);
    await page.getByTestId('stay-premium').click();
    await page.getByTestId('dream-next').click();
    await page.locator('#dream-budget').fill('60000');
    await page.locator('#dream-name').fill(`E2E Plan ${run}`);
    await page.locator('#dream-phone').fill('01655555501');
    await page.waitForTimeout(2600);
    await page.getByTestId('dream-send').click();
    const ref = (await page.getByTestId('dream-reference').innerText()).trim();
    const [r] = await sql('SELECT * FROM tour_requests WHERE reference = ?', [ref]);
    expect(r).toMatchObject({ region: 'international', air_ticket: 'with', couples: 2, adults: 4, children: 0 });
    const paper = page.locator('.trip-paper').first();
    await expect(paper).toContainText(ref);
    await expect(paper).toContainText('Nepal');
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('pdf-button').click()]);
    expect(d.suggestedFilename()).toBe(`VromonChokro-${ref}.pdf`);
    expect(fs.statSync(await d.path()).size).toBeGreaterThan(60_000);
    if (process.env.SHOTS_DIR) await d.saveAs(`${process.env.SHOTS_DIR}/trip.pdf`);

    await page.goto('/booking/track');
    await page.locator('#tr-q').fill(ref.toLowerCase());
    await page.getByRole('button', { name: 'Find' }).click();
    await expect(page.getByTestId('track-hit')).toContainText('Nepal');
    await expect(page.getByTestId('pdf-button')).toBeVisible();
    // A phone number alone lists the plan without giving away the ID or the full name.
    await page.locator('#tr-q').fill('+880 1655-555501');
    await page.getByRole('button', { name: 'Find' }).click();
    await expect(page.getByTestId('track-hit').first()).toContainText('Nepal');
    await expect(page.getByTestId('track-hit').first()).not.toContainText(ref);
    await expect(page.getByTestId('track-hit').first()).not.toContainText(run);
    await page.locator('#tr-q').fill('01600000009');
    await page.getByRole('button', { name: 'Find' }).click();
    await expect(page.getByTestId('track-error')).toContainText('no booking or trip plan');
    await expect(page.getByTestId('track-hit')).toHaveCount(0);
  });

  test('one person travels alone; a family counts children', async ({ page }) => {
    await page.goto('/plan-trip?region=domestic&q=Sajek%20Valley');
    await page.getByTestId('dream-next').click();
    await expect(page.locator('#dream-from')).toBeVisible();
    await page.getByTestId('group-solo').click();
    await expect(page.getByTestId('solo-line')).toBeVisible();
    await expect(page.getByTestId('adults-more')).toHaveCount(0);
    await page.getByTestId('group-family').click();
    await expect(page.getByTestId('children-more')).toBeVisible();
    await page.getByTestId('dream-next').click();
    await expect(page.locator('label[for="dream-wish"]')).toContainText('(');
  });
});

test.describe.serial('visa', () => {
  const slug = 'singapore-tourist-e-visa';
  let before: RowDataPacket;
  test.beforeAll(async () => { [before] = await sql('SELECT id, slug, doc_items, fee_items, fee FROM visas WHERE slug = ? OR title_en LIKE ? LIMIT 1', [slug, 'Singapore%']); });
  test.afterAll(async () => { const c = await db(); await c.query('UPDATE visas SET doc_items = ?, fee_items = ? WHERE id = ?', [before.doc_items, before.fee_items, before.id]); await c.end(); });

  test('the office switches papers on with the eye, adds its own, and sets the price lines', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`/erp/r/visas/${before.id}`);
    const box = page.getByTestId('docs-input');
    await box.getByRole('button', { name: 'Show Bank solvency certificate' }).click();
    await box.getByRole('button', { name: 'Show Trade licence (notarised, in English)' }).click();
    await box.getByRole('button', { name: 'Show Passport', exact: true }).click();
    await box.getByRole('button', { name: 'Hide Passport', exact: true }).click();
    await box.getByRole('button', { name: 'Add item' }).click();
    await box.getByLabel('Paper (English)').fill(`E2E paper ${run}`);
    await box.getByLabel('Paper (বাংলা)').fill('ই২ই কাগজ');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await sql('SELECT doc_items FROM visas WHERE id = ?', [before.id]))[0].doc_items || '').toContain(`E2E paper ${run}`);
    await ctx.close();
    const c = await db(); await c.query('UPDATE visas SET fee_items = ? WHERE id = ?', [JSON.stringify([{ label_bn: 'দূতাবাস ফি', label_en: 'E2E embassy fee', amount: '1234' }]), before.id]); await c.end();
  });

  test('guests see the papers in groups, and the fee only after a click', async ({ page }) => {
    await page.goto(`/visa/${before.slug}`);
    const list = page.getByTestId('visa-doc-list');
    await expect(list).toContainText('Bank solvency certificate');
    await expect(list).toContainText('For business people');
    await expect(list).toContainText(`E2E paper ${run}`);
    await expect(list.getByText('Passport', { exact: true })).toHaveCount(0);
    await page.goto('/visa');
    const row = page.getByTestId('visa-row').filter({ hasText: 'Singapore' });
    await expect(page.getByTestId('visa-fee')).toHaveCount(0);
    await row.getByRole('button', { name: /See visa fee/ }).click();
    await expect(row.getByTestId('visa-fee')).toBeVisible();
    await expect(row.getByTestId('visa-fee')).toContainText('৳');
    await page.goto('/');
    await expect(page.getByTestId('visa-row').first()).toContainText('See visa fee');
    await expect(page.getByTestId('visa-row').first()).not.toContainText('৳');
  });
});

test('a guest review shows only after approval', async ({ page, browser }) => {
  await page.goto('/memories');
  await page.waitForTimeout(2600);
  await page.getByRole('button', { name: 'Write a review' }).click();
  const box = page.getByTestId('review-dialog');
  await box.locator('label').filter({ has: page.locator('input[name="rating"][value="5"]') }).click();
  await box.locator('#rv-story').fill(`E2E lovely trip ${run}`);
  await box.locator('#rv-name').fill('E2E Reviewer');
  await box.locator('input[name="consent"]').check();
  await box.getByRole('button', { name: 'Send review' }).click();
  await expect(page.getByTestId('review-thanks')).toBeVisible();
  await page.goto('/memories');
  await expect(page.locator('main')).not.toContainText(`E2E lovely trip ${run}`);
  const ctx = await browser.newContext({ storageState: STATE });
  const erp = await ctx.newPage();
  await erp.goto('/erp/memories');
  const card = erp.locator('li, article, tr').filter({ hasText: `E2E lovely trip ${run}` }).last();
  await expect(card).toContainText('Review');
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(erp.getByText('Approved. It now shows on the website.')).toBeVisible();
  await ctx.close();
  await page.goto('/');
  await expect(page.getByTestId('home-reviews')).toContainText(`E2E lovely trip ${run}`);
  const c = await db(); await c.query("DELETE FROM memories WHERE name = 'E2E Reviewer'"); await c.end();
});

test.describe('Website CMS', () => {
  test.use({ storageState: STATE });
  let before: string | null = null;
  test.beforeAll(async () => { before = (await sql("SELECT setting_value FROM settings WHERE setting_key = 'ui_text'"))[0]?.setting_value ?? null; });
  test.afterAll(async () => { const c = await db(); if (before === null) await c.query("DELETE FROM settings WHERE setting_key = 'ui_text'"); else await c.query("UPDATE settings SET setting_value = ? WHERE setting_key = 'ui_text'", [before]); await c.end(); });

  test('every part opens, its editors exist, and a text found by its words changes on the website', async ({ page }) => {
    await page.goto('/erp/cms');
    const parts = page.locator('[data-area]');
    expect(await parts.count()).toBeGreaterThan(18);
    const links = new Set<string>();
    for (let i = 0; i < await parts.count(); i++) {
      await parts.nth(i).locator('h2 button').first().click();
      for (const a of await parts.nth(i).locator('a[href^="/erp"]').all()) links.add((await a.getAttribute('href'))!);
    }
    expect(links.size).toBeGreaterThan(30);
    const codes = await Promise.all([...links].map(async (u) => [u, (await page.request.get(u, { maxRedirects: 0 })).status()] as const));
    expect(codes.filter(([, s]) => s !== 200)).toEqual([]);

    await page.getByTestId('cms-search').fill('Where would you like to go?');
    const field = page.getByTestId('cms-results').getByLabel('Where would you like to go? (English)').first();
    await field.fill(`E2E where to ${run}?`);
    await page.getByTestId('cms-save').getByRole('button', { name: 'Save texts' }).click();
    await expect(page.getByText('Saved. The website shows it')).toBeVisible();
    await expect(page.getByTestId('cms-save')).toHaveCount(0);
    const seen = async () => (await (await page.request.get('/plan-trip')).text()).includes(`E2E where to ${run}?`) || (await (await page.request.get('/')).text()).includes(`E2E where to ${run}?`);
    await expect.poll(seen).toBe(true);
    const res = await page.request.put('/api/erp/site-text', { data: { bn: {}, en: {} } });
    expect(res.status()).toBe(403); // no CSRF token
  });

  test('office hours are changed right inside the CMS', async ({ page }) => {
    await page.goto('/erp/cms#contact');
    const f = page.locator('#s-business-hours_en');
    const old = await f.inputValue();
    await f.fill('Daily, E2E hours');
    await page.getByRole('button', { name: /Save business/ }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    expect(await (await page.request.get('/contact')).text()).toContain('Daily, E2E hours');
    await f.fill(old);
    await page.getByRole('button', { name: /Save business/ }).click();
    await expect.poll(async () => (await (await page.request.get('/contact')).text()).includes('E2E hours')).toBe(false);
  });
});

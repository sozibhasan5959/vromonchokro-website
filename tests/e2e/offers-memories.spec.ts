import sharp from 'sharp';
import type { RowDataPacket } from 'mysql2/promise';
import { expect, test } from './fixtures';
import { STATE, db, fillProof } from './db';

const CODE = 'E2E-SAVE10';
const YT = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

test.describe.serial('offers, promo codes, memories, featured video', () => {
  test('staff create an offer with a promo code in the ERP', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/r/offers/new');
    await page.locator('#f-title_bn').fill('E2E অফার: শ্রীমঙ্গলে ছাড়');
    await page.getByRole('tab', { name: 'English' }).click();
    await page.locator('#f-title_en').fill('E2E Offer: Sreemangal discount');
    await page.locator('#f-promo_code').fill(CODE.toLowerCase());
    await page.locator('#f-discount_type').selectOption('percent');
    await page.locator('#f-discount_value').fill('10');
    await page.locator('#f-max_discount').fill('500');
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.waitForURL(/\/erp\/r\/offers\/\d+$/);
    await expect(page.locator('#f-promo_code')).toHaveValue(CODE);
    await ctx.close();
  });

  test('header links to the offers page, which shows the code and books with it', async ({ page }) => {
    await page.goto('/');
    await page.locator('header').getByRole('link', { name: /^Offers/ }).first().click();
    await page.waitForURL(/\/offers$/);
    const card = page.locator('[data-testid="offer-card"], [data-testid="offer-campaign"]').filter({ hasText: CODE });
    await expect(card).toBeVisible();
    await card.getByRole('link', { name: 'Book with this code' }).click();
    await page.waitForURL(new RegExp(`/book\\?promo=${CODE}`));

    const form = page.getByTestId('booking-form');
    await page.locator('#bk-item').selectOption('tour:sreemangal-tour');
    await form.getByRole('button', { name: 'Continue' }).click();
    await page.locator('#bk-name').fill('E2E Promo Booker');
    await page.locator('#bk-phone').fill('01799887766');
    // 2 adults x 7,999 = 15,998; 10% = 1,600, capped at 500.
    const applied = form.getByTestId('promo-applied').locator('visible=true');
    await expect(applied).toContainText(CODE);
    await expect(form.getByTestId('promo-discount').locator('visible=true')).toContainText('500');
    await expect(form.getByTestId('summary-total').locator('visible=true')).toContainText('15,498');
    await page.waitForTimeout(2600);
    await form.locator('button[type="submit"]').click();
    // With a payment method on, the guest pays next; without one the request goes straight in.
    await page.waitForURL(/\/booking\/[a-f0-9]{32}(\/pay|\?new=1)$/);
    if (/\/pay$/.test(page.url())) {
      await expect(page.getByTestId('pay-total')).toContainText('15,498');
      await page.locator('#pay-amount').fill('3000');
      await fillProof(page);
      await page.waitForTimeout(2600);
      await page.getByTestId('pay-submit').click();
      await page.waitForURL(/\/booking\/[a-f0-9]{32}\?new=1$/);
    }

    const conn = await db();
    const [[b]] = await conn.query<RowDataPacket[]>("SELECT promo_code, discount, total FROM bookings WHERE name = 'E2E Promo Booker' ORDER BY id DESC LIMIT 1");
    const [[o]] = await conn.query<RowDataPacket[]>('SELECT used_count FROM offers WHERE promo_code = ?', [CODE]);
    await conn.end();
    expect(b.promo_code).toBe(CODE);
    expect(Number(b.discount)).toBe(500);
    expect(Number(b.total)).toBe(15498);
    expect(Number(o.used_count)).toBe(1);
  });

  test('a wrong code shows an error and is not applied', async ({ page }) => {
    await page.goto('/bn/book?item=tour:sreemangal-tour&promo=NOPE-404');
    const form = page.getByTestId('booking-form');
    await form.getByRole('button', { name: 'পরের ধাপ' }).click();
    await expect(form.getByRole('alert').filter({ hasText: 'এই কোডটি সঠিক নয়।' }).locator('visible=true')).toBeVisible();
    await expect(form.getByTestId('promo-applied')).toHaveCount(0);
    // The booking API checks the code itself too.
    const origin = new URL(page.url()).origin;
    const res = await page.request.post('/api/public/promo', { headers: { Origin: origin }, data: { code: CODE, item: 'tour:sreemangal-tour', adults: 1 } });
    expect(await res.json()).toMatchObject({ ok: true, code: CODE, discount: 500 });
    const bad = await page.request.post('/api/public/promo', { headers: { Origin: origin }, data: { code: CODE, item: 'visa:nope', adults: 1 } });
    expect((await bad.json()).ok).toBe(true); // "all" offers work without an item; the amount is then 0
    const cross = await page.request.post('/api/public/promo', { headers: { Origin: 'https://evil.example' }, data: { code: CODE } });
    expect(cross.status()).toBe(403);
  });

  test('ERP shows the promo on the booking and the guest in Customers', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/bookings?q=E2E Promo Booker');
    await page.locator('a[href^="/erp/bookings/"]').filter({ hasText: /^VC/ }).first().click();
    await expect(page.getByTestId('booking-promo')).toContainText(CODE);
    await page.goto('/erp/customers?q=01799887766');
    await expect(page.getByTestId('customers-table')).toContainText('E2E Promo Booker');
    await ctx.close();
  });

  test('a guest submits a memory with a photo; staff approve it; it shows on /memories', async ({ page, browser }) => {
    await page.goto('/memories');
    const form = page.getByTestId('memory-form');
    await page.locator('#mm-name').fill('E2E Memory Guest');
    await page.locator('#mm-trip').fill('Sajek');
    await page.locator('#mm-story').fill('Clouds below our cottage at sunrise.');
    await page.locator('#mm-rating').selectOption('5');
    const jpg = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 30, g: 110, b: 80 } } }).jpeg().toBuffer();
    await page.getByTestId('memory-files').setInputFiles({ name: 'sajek.jpg', mimeType: 'image/jpeg', buffer: jpg });
    await expect(form.locator('img').first()).toBeVisible();
    await form.locator('input[name="consent"]').check();
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: 'Submit memory' }).click();
    await expect(page.getByTestId('memory-thanks')).toBeVisible();

    const ctx = await browser.newContext({ storageState: STATE });
    const admin = await ctx.newPage();
    await admin.goto('/erp/memories');
    const item = admin.getByTestId('memories-admin').locator('li').filter({ hasText: 'E2E Memory Guest' }).first();
    await expect(item).toContainText('Clouds below our cottage');
    await expect(item.getByTestId('erp-memory-rating')).toContainText('5/5');
    await item.getByRole('button', { name: 'Approve' }).click();
    await expect(admin.getByText('Approved. It now shows on the website.')).toBeVisible();
    await ctx.close();

    await page.goto('/memories');
    const card = page.getByTestId('memory-card').filter({ hasText: 'E2E Memory Guest' });
    await expect(card).toBeVisible();
    await expect(card.locator('img').first()).toBeVisible();
    await expect(card.getByTestId('memory-rating')).toHaveAttribute('aria-label', '5 out of 5 stars');

    // The resized photo is served with range support (needed for video seeking too).
    const conn = await db();
    const [[m]] = await conn.query<RowDataPacket[]>("SELECT media_json FROM memories WHERE name = 'E2E Memory Guest' ORDER BY id DESC LIMIT 1");
    await conn.end();
    const url = JSON.parse(m.media_json)[0].url as string;
    expect(url).toMatch(/^\/uploads\/memories\/\d{4}\/\d{2}\/.+\.webp$/);
    const part = await page.request.get(url, { headers: { Range: 'bytes=0-99' } });
    expect(part.status()).toBe(206);
    expect(part.headers()['content-range']).toMatch(/^bytes 0-99\/\d+$/);
    expect((await part.body()).length).toBe(100);
  });

  test('memory form rejects a submission without photos or a link', async ({ page }) => {
    await page.goto('/memories');
    const form = page.getByTestId('memory-form');
    await page.locator('#mm-name').fill('E2E Empty');
    await form.locator('input[name="consent"]').check();
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: 'Submit memory' }).click();
    await expect(page.getByTestId('memory-thanks')).toHaveCount(0);
    await expect(form.locator('.text-ember-700').first()).toBeVisible();
  });

  test('featured video set in the homepage builder plays on the home page with share buttons', async ({ page, browser }) => {
    const conn = await db();
    const [[s]] = await conn.query<RowDataPacket[]>("SELECT id FROM home_sections WHERE section_key = 'featured_video'");
    await conn.end();
    const ctx = await browser.newContext({ storageState: STATE });
    const admin = await ctx.newPage();
    await admin.goto(`/erp/r/home-sections/${s.id}`);
    await admin.locator('#f-media_url').fill(YT);
    await expect(admin.getByText('YouTube').first()).toBeVisible();
    await admin.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(admin.getByText('Unsaved changes')).toHaveCount(0); // gone only when the save has finished
    await expect(admin.getByText('Saved', { exact: true }).first()).toBeVisible();

    await page.goto('/');
    const sec = page.getByTestId('featured-video');
    await expect(sec).toBeVisible();
    await expect(sec.getByRole('button', { name: 'Copy link' })).toBeVisible();
    await expect(sec.locator('a[href*="facebook.com/sharer"]')).toHaveAttribute('href', /featured-video/);
    await sec.getByRole('button', { name: /^Watch the video/ }).click();
    await expect(sec.locator('iframe')).toHaveAttribute('src', /youtube(-nocookie)?\.com\/embed\/aqz-KE-bpKQ/);

    await admin.locator('#f-media_url').fill('');
    await admin.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(admin.getByText('Unsaved changes')).toHaveCount(0); // gone only when the save has finished
    await expect(admin.getByText('Saved', { exact: true }).first()).toBeVisible();
    await page.goto('/');
    await expect(page.getByTestId('featured-video')).toHaveCount(0);
    await ctx.close();
  });

  test('expenses are recorded and counted on the dashboard', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/r/expenses/new');
    const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
    await page.locator('#f-spent_on').fill(today);
    await page.locator('#f-title').fill('E2E Cruise ship advance');
    await page.locator('#f-amount').fill('1234');
    await page.getByRole('button', { name: 'Create' }).click();
    await page.waitForURL(/\/erp\/r\/expenses\/\d+$/);
    await page.goto('/erp');
    await expect(page.getByTestId('money-panel')).toContainText('Expenses');
    // Website parts are folded in the menu until someone opens or searches them.
    await page.locator('nav').getByRole('button', { name: 'Offers & memories' }).click();
    await expect(page.locator('nav').getByRole('link', { name: 'Guest memories' })).toBeVisible();
    await ctx.close();
  });
});

test('header menu follows the BookingPaper order with a DEALS badge, gallery and Book a Trip', async ({ page }) => {
  await page.goto('/destinations');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const labels = (await nav.locator(':scope > ul > li').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
  expect(labels).toEqual(['Home', 'Destinations', 'Packages', 'Ships', 'Resorts', 'Visa', 'Offers DEALS', 'Gallery', 'About', 'Contact']);
  await expect(nav.getByRole('link', { name: 'Destinations' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('header').getByRole('link', { name: 'Book a Trip' })).toHaveAttribute('href', '/book');
  await expect(page.getByRole('link', { name: 'Admin Portal' })).toHaveAttribute('href', '/erp/login');

  await nav.getByRole('link', { name: 'Gallery' }).click();
  await page.waitForURL(/\/gallery$/);
  await expect(page.getByTestId('gallery-photos').locator('[data-zoom]').first()).toBeVisible();
  await page.getByTestId('gallery-photos').locator('[data-zoom]').first().click();
  await expect(page.locator('dialog[data-lightbox][open]')).toBeVisible();
});

import { expect, test } from './fixtures';
import zlib from 'node:zlib';
import { db, E2E_EDITOR, E2E_EMAIL, STATE } from './db';

// Minimal valid PNG generated in memory (solid colour), so no binary fixture is committed.
function png(w = 64, h = 40): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = 12; raw[o + 1] = 51; raw[o + 2] = 38; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test.describe('admin access control', () => {
  test('signed-out visitors are sent to the login page', async ({ page }) => {
    await page.goto('/erp/r/tours');
    await expect(page).toHaveURL(/\/erp\/login/);
  });

  test('wrong password is rejected with a generic message', async ({ page }) => {
    await page.goto('/erp/login?method=email');
    await page.fill('#email', 'nobody@example.test');
    await page.fill('#password', 'definitely-wrong-123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('form [role=alert]')).toHaveText('Email or password is incorrect.');
  });

  test('setup page is closed once an account exists', async ({ page, request }) => {
    await page.goto('/erp/setup');
    await expect(page.getByText(/Setup is already complete/)).toBeVisible();
    const res = await request.post('/api/erp/auth/setup', { headers: { Origin: test.info().project.use.baseURL! }, data: { token: 'x', name: 'Evil', email: 'evil@example.test', password: 'abcdefghijkl1' } });
    expect(res.status()).toBe(403);
  });

  test('admin API rejects requests without the CSRF token', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const res = await ctx.request.post('/api/erp/r/tours', { data: { title_bn: 'x', slug: 'e2e-csrf' } });
    expect(res.status()).toBe(403);
    await ctx.close();
  });

  test('support role cannot open content or settings', async ({ page }) => {
    await page.goto('/erp/login?method=email');
    await page.fill('#email', E2E_EDITOR);
    await page.fill('#password', process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(/\/erp$/);
    await expect(page.getByRole('link', { name: 'Tour packages' })).toHaveCount(0);
    await page.goto('/erp/r/tours');
    await expect(page).toHaveURL(/denied=1/);
    await page.goto('/erp/settings');
    await expect(page).toHaveURL(/denied=1/);
    await page.goto('/erp/enquiries');
    await expect(page.locator('h1')).toHaveText('Enquiries');
    // Customer care can look up bookings but not payment settings
    await page.goto('/erp/bookings');
    await expect(page.locator('h1')).toHaveText('Bookings');
    await page.goto('/erp/payment-settings');
    await expect(page).toHaveURL(/denied=1/);
  });
});

test.describe.serial('content management', () => {
  test.use({ storageState: STATE });
  const slug = `e2e-tour-${Date.now()}`;
  let editUrl = '';

  test('create a draft tour: it stays hidden from the public site', async ({ page }) => {
    await page.goto('/erp/r/tours/new');
    await page.locator('#f-title_bn').fill('ই২ই পরীক্ষামূলক ট্যুর');
    await page.getByRole('tab', { name: 'English' }).click();
    await page.locator('#f-title_en').fill('E2E Test Tour');
    await page.locator('#f-slug').fill(slug);
    await page.locator('#f-price_from').fill('12500');
    await page.getByRole('button', { name: 'Create' }).click();
    await page.waitForURL(/\/erp\/r\/tours\/\d+$/);
    editUrl = page.url();
    const res = await page.request.get(`/tours/${slug}`);
    expect(res.status()).toBe(404);
  });

  test('publishing makes it live, editing updates it, deleting removes it', async ({ page }) => {
    await page.goto(editUrl);
    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByText('Unsaved changes')).toHaveCount(0); // gone only when the save has finished
    await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();
    await page.goto(`/bn/tours/${slug}`);
    await expect(page.locator('h1')).toHaveText('ই২ই পরীক্ষামূলক ট্যুর');
    await expect(page.locator('main')).toContainText('১২,৫০০');

    await page.goto(editUrl);
    await page.locator('#f-title_bn').fill('ই২ই সম্পাদিত ট্যুর');
    await page.locator('.ProseMirror').first().click();
    await page.keyboard.type('Day one: river cruise.');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Unsaved changes')).toHaveCount(0); // gone only when the save has finished
    await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();
    await page.goto(`/bn/tours/${slug}`);
    await expect(page.locator('h1')).toHaveText('ই২ই সম্পাদিত ট্যুর');
    await expect(page.locator('main')).toContainText('Day one: river cruise.');

    await page.goto(editUrl);
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.waitForURL(/\/erp\/r\/tours$/);
    expect((await page.request.get(`/tours/${slug}`)).status()).toBe(404);
  });

  test('duplicate slugs and bad input are rejected with field errors', async ({ page }) => {
    await page.goto('/erp/r/tours/new');
    await page.locator('#f-title_bn').fill('Duplicate');
    await page.locator('#f-slug').fill('sreemangal-tour');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('Already used by another item')).toBeVisible();
    await page.locator('#f-slug').fill('Bad Slug!');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText(/lowercase English letters/i).first()).toBeVisible();
  });

  test('a blog post can be written and published', async ({ page }) => {
    const bslug = `e2e-post-${Date.now()}`;
    await page.goto('/erp/r/blog/new');
    await page.locator('#f-title_bn').fill('ই২ই ব্লগ পোস্ট');
    await page.locator('#f-slug').fill(bslug);
    await page.locator('.ProseMirror').first().click();
    await page.keyboard.type('Packing list for Sajek.');
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.waitForURL(/\/erp\/r\/blog\/\d+$/);
    await page.goto(`/bn/blog/${bslug}`);
    await expect(page.locator('h1')).toHaveText('ই২ই ব্লগ পোস্ট');
    await expect(page.locator('main')).toContainText('Packing list for Sajek.');
  });

  test('images upload to the media library and can be deleted', async ({ page }) => {
    await page.goto('/erp/media');
    await page.locator('input[type=file]').setInputFiles({ name: 'e2e-test.png', mimeType: 'image/png', buffer: png() });
    await expect(page.getByText('1 file uploaded')).toBeVisible();
    const thumb = page.locator('ul img[src^="/uploads/"]').first();
    await expect(thumb).toBeVisible();
    const src = await thumb.getAttribute('src');
    expect(src).toMatch(/\.webp$/);
    const file = await page.request.get(src!);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toBe('image/webp');

    await thumb.click();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Deleted')).toBeVisible();
    expect((await page.request.get(src!)).status()).toBe(404);
  });

  test('upload rejects files that are not really images', async ({ page }) => {
    await page.goto('/erp/media');
    await page.locator('input[type=file]').setInputFiles({ name: 'evil.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script> not an image at all') });
    await expect(page.getByText(/Only JPG, PNG, WebP/)).toBeVisible();
  });

  test('settings changes appear on the public site', async ({ page }) => {
    await page.goto('/erp/settings?tab=announcement');
    const field = page.locator('#s-announcement-text_bn');
    const original = await field.inputValue();
    await field.fill('ই২ই ঘোষণা পরীক্ষা');
    await page.getByRole('button', { name: /Save announcement/ }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await page.goto('/bn');
    await expect(page.getByText('ই২ই ঘোষণা পরীক্ষা')).toBeVisible();
    await page.goto('/erp/settings?tab=announcement');
    await page.locator('#s-announcement-text_bn').fill(original);
    await page.getByRole('button', { name: /Save announcement/ }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
  });

  test('homepage sections can be reordered and the activity log records it', async ({ page }) => {
    await page.goto('/erp/r/home-sections');
    await page.getByRole('button', { name: 'Move down' }).first().click();
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Move up' }).nth(1).click(); // row 0's button is disabled
    await expect(page.locator('tbody tr').first()).toContainText('hero');
    await page.waitForLoadState('networkidle');
    await page.goto('/erp/logs');
    await expect(page.locator('table')).toContainText('reorder');
  });

  test('database backup downloads as SQL', async ({ page }) => {
    const res = await page.request.get('/api/erp/backup');
    expect(res.status()).toBe(200);
    const sql = await res.text();
    expect(sql).toContain('CREATE TABLE `tours`');
    expect(sql).not.toContain('CREATE TABLE `sessions`');
  });
});

test.describe.serial('ERP PIN sign-in', () => {
  const PIN = 'Tq7#river-Pin';
  const clear = async () => {
    const conn = await db();
    await conn.execute('UPDATE users SET pin_hash = NULL WHERE email IN (?, ?)', [E2E_EMAIL, E2E_EDITOR]);
    await conn.execute("DELETE FROM login_attempts WHERE email = '#pin'");
    await conn.end();
  };
  test.beforeAll(clear);
  test.afterAll(clear);

  test('owner sets a PIN from My account; weak PINs are refused', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/account');
    const form = page.locator('form', { has: page.locator('input[name=pin]') });
    await form.locator('input[name=current]').fill(process.env.E2E_PASSWORD!);
    await form.locator('input[name=pin]').fill('11111111');
    await form.locator('input[name=confirm]').fill('11111111');
    await form.getByRole('button', { name: 'Set PIN' }).click();
    await expect(form.getByText('PIN cannot be one repeated character.')).toBeVisible();
    await form.locator('input[name=current]').fill(process.env.E2E_PASSWORD!);
    await form.locator('input[name=pin]').fill(PIN);
    await form.locator('input[name=confirm]').fill(PIN);
    await form.getByRole('button', { name: 'Set PIN' }).click();
    await expect(page.getByText(/PIN saved/)).toBeVisible();
    const conn = await db();
    const [rows] = await conn.query('SELECT pin_hash FROM users WHERE email = ?', [E2E_EMAIL]);
    await conn.end();
    const hash = (rows as { pin_hash: string }[])[0].pin_hash;
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(hash).not.toContain(PIN);
    await ctx.close();
  });

  test('login page asks for the PIN; wrong PIN fails, right PIN opens the ERP', async ({ page }) => {
    await page.goto('/erp/login');
    await expect(page.locator('h1')).toHaveText('ERP Login');
    await page.fill('#pin', '90817263');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('form [role=alert]')).toHaveText('PIN is incorrect.');
    await page.fill('#pin', PIN);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(/\/erp$/);
  });

  test('five wrong PINs lock PIN sign-in for this network', async ({ request }) => {
    const headers = { Origin: test.info().project.use.baseURL! };
    let last = 0;
    let body = '';
    for (let n = 0; n < 6; n++) {
      const res = await request.post('/api/erp/auth/pin', { headers, data: { pin: String(40000000 + n) } });
      last = res.status(); body = await res.text();
    }
    expect(last).toBe(401);
    expect(body).toContain('Too many wrong PINs');
    const res = await request.post('/api/erp/auth/pin', { headers, data: { pin: PIN } });
    expect(res.status()).toBe(401);
  });
});

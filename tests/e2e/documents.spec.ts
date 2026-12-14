import crypto from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { request as pwRequest } from '@playwright/test';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

/** Customer documents: checklist from the visa, upload on the booking page, staff view in the ERP. */
const VISA = 'philippine-tourist-visa';
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c636000010000050001a5f645400000000049454e44ae426082', 'hex');

test.describe.serial('customer documents', () => {
  let id = 0, token = '', before: string | null = null;

  test.beforeAll(async () => {
    const conn = await db();
    const [[v]] = await conn.query<RowDataPacket[]>('SELECT id, slug, title_en, doc_items FROM visas WHERE slug = ?', [VISA]);
    before = v.doc_items;
    await conn.execute('UPDATE visas SET doc_items = ? WHERE id = ?', [JSON.stringify([
      { label_bn: 'পাসপোর্টের কপি', label_en: 'Passport copy', note_bn: 'প্রথম ও শেষ পাতা', note_en: 'First and last page', required: 'yes' },
      { label_bn: 'ছবি', label_en: 'Photo', note_bn: '', note_en: 'White background', required: '' },
      { label_bn: 'ব্যাংক স্টেটমেন্ট', label_en: 'Bank statement', note_bn: '', note_en: '', required: 'no' },
    ]), v.id]);
    token = crypto.randomBytes(16).toString('hex');
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO bookings (token, item_type, item_id, item_title, item_slug, name, phone, adults, children, currency, source, locale)
       VALUES (?, 'visa', ?, ?, ?, 'E2E Docs Guest', '01712345678', 1, 0, 'BDT', 'website', 'en')`, [token, v.id, v.title_en, v.slug]);
    id = res.insertId;
    await conn.execute('UPDATE bookings SET invoice_no = ? WHERE id = ?', [`VC-E2E-D${String(id).padStart(4, '0')}`, id]);
    await conn.end();
  });
  test.afterAll(async () => {
    const conn = await db();
    await conn.execute('UPDATE visas SET doc_items = ? WHERE slug = ?', [before, VISA]);
    await conn.execute('DELETE FROM bookings WHERE id = ?', [id]);
    await conn.end();
  });

  test('the visa page lists the documents to prepare', async ({ page }) => {
    await page.goto(`/visa/${VISA}`);
    await expect(page.getByTestId('visa-doc-list')).toContainText('Passport copy');
    await expect(page.getByTestId('visa-doc-list')).toContainText('Bank statement (Optional)');
  });

  test('the guest uploads on the booking page; wrong files are refused', async ({ page }) => {
    await page.goto(`/booking/${token}`);
    const box = page.getByTestId('customer-docs');
    await expect(box).toContainText('Passport copy');
    await expect(box.locator('[data-doc-item]').first()).toContainText('Required · Missing');
    await box.getByLabel('Passport copy: Choose a file to upload').setInputFiles({ name: 'notes.txt', mimeType: 'image/png', buffer: Buffer.from('hello, this is not an image') });
    await expect(box.getByRole('alert')).toContainText('Only JPG, PNG, WebP photos or PDF');
    await box.getByLabel('Passport copy: Choose a file to upload').setInputFiles({ name: 'passport.png', mimeType: 'image/png', buffer: PNG });
    await expect(box.locator('[data-doc-item]').first()).toContainText('passport.png');
    await expect(box.locator('[data-doc-item]').first()).toContainText('Received');
    await expect(page.getByTestId('docs-done')).toHaveCount(0); // photo still missing
    await box.getByLabel('Photo: Choose a file to upload').setInputFiles({ name: 'photo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%e2e\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
    await expect(page.getByTestId('docs-done')).toBeVisible();
  });

  test('staff see, open and download the files; nobody else can', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`/erp/bookings/${id}`);
    const card = page.getByTestId('booking-docs');
    await expect(card).toContainText('All required documents received.');
    await expect(card).toContainText('passport.png');
    const href = await card.getByRole('link', { name: 'View' }).first().getAttribute('href');
    const res = await ctx.request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
    expect(res.headers()['cache-control']).toContain('no-store');

    const anon = await pwRequest.newContext({ baseURL });
    expect((await anon.get(href!)).status()).toBe(401);
    const conn = await db();
    const [[d]] = await conn.query<RowDataPacket[]>('SELECT file_path FROM booking_documents WHERE booking_id = ? LIMIT 1', [id]);
    await conn.end();
    expect((await anon.get(`/uploads/${d.file_path}`)).status()).toBe(404); // not in the public folder
    expect((await anon.get(`/uploads/../private-documents/${d.file_path}`)).status()).toBe(404);
    await anon.dispose();

    // Ask for one more document; the guest sees it.
    await card.getByText('Ask this guest for more documents').click();
    await card.getByRole('button', { name: 'Add item' }).click();
    await card.getByLabel('Document (English)').fill('Hotel booking');
    await card.getByLabel('Document (বাংলা)').fill('হোটেল বুকিং');
    await card.getByRole('button', { name: 'Save list' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Document list saved' })).toBeVisible();
    await expect(card).toContainText('Waiting for: Hotel booking');
    await ctx.close();

    const guest = await browser.newPage();
    await guest.goto(`/bn/booking/${token}`);
    await expect(guest.getByTestId('customer-docs')).toContainText('হোটেল বুকিং');
    await expect(guest.getByTestId('docs-done')).toHaveCount(0);
    await guest.close();
  });

  test('the guest can remove their own file', async ({ page }) => {
    await page.goto(`/booking/${token}`);
    page.once('dialog', (d) => d.accept());
    const first = page.getByTestId('customer-docs').locator('[data-doc-item]').first();
    await first.getByRole('button', { name: 'Remove' }).click();
    await expect(first).toContainText('Required · Missing');
  });
});

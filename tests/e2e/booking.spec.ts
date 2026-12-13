import { expect, test } from './fixtures';
import { STATE } from './db';

test.describe.serial('booking enquiry flow', () => {
  let reference = '';

  test('validation errors appear for an empty form', async ({ page }) => {
    await page.goto('/bn/tours/sreemangal-tour');
    await page.getByRole('button', { name: 'বুকিং এনকোয়ারি' }).click();
    await page.waitForTimeout(3000); // the form ignores submissions made faster than a human could type
    await page.locator('#enq-name').fill('');
    await page.getByRole('button', { name: 'এনকোয়ারি পাঠান' }).first().click();
    await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
  });

  test('guest submits an enquiry and gets a reference number', async ({ page }) => {
    await page.goto('/bn/tours/sreemangal-tour');
    await page.getByRole('button', { name: 'বুকিং এনকোয়ারি' }).click();
    await page.locator('#enq-name').fill('E2E Guest');
    await page.locator('#enq-phone').fill('01712345678');
    await page.locator('#enq-adults').fill('3');
    await page.locator('#enq-msg').fill('Test enquiry from automated checks');
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: 'এনকোয়ারি পাঠান' }).first().click();
    const ref = page.getByTestId('enquiry-reference');
    await expect(ref).toBeVisible();
    reference = (await ref.textContent())!.trim();
    expect(reference).toMatch(/^VC-\d{6}-[A-Z0-9]{4}$/);
    await expect(page.getByRole('status').locator('a[href*="wa.me"]')).toHaveAttribute('href', new RegExp(reference));
  });

  test('admin finds the enquiry, changes status and adds a note', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`/erp/enquiries?q=${reference}`);
    await page.getByRole('link', { name: reference }).click();
    await expect(page.getByText('E2E Guest')).toBeVisible();
    await expect(page.getByText('Test enquiry from automated checks')).toBeVisible();
    await page.getByRole('group', { name: 'Enquiry status' }).getByRole('button', { name: 'Contacted' }).click();
    await expect(page.getByText('Status changed: new → contacted')).toBeVisible();
    await page.locator('#note').fill('Called the guest, sending prices on WhatsApp.');
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(page.getByText('Called the guest, sending prices on WhatsApp.')).toBeVisible();

    const csv = await page.request.get(`/api/erp/enquiries/export?q=${reference}`);
    expect(csv.status()).toBe(200);
    const body = await csv.text();
    expect(body).toContain(reference);
    expect(body).toContain('contacted');
    await ctx.close();
  });

  test('contact form stores a message the admin can read', async ({ page, browser }) => {
    await page.goto('/bn/contact');
    await page.locator('#contact-n').fill('E2E Visitor');
    await page.locator('#contact-e').fill('visitor@example.test');
    await page.locator('#contact-s').fill('Group tour question');
    await page.locator('#contact-m').fill('Do you arrange office trips for 40 people?');
    await page.waitForTimeout(3000);
    await page.locator('form').filter({ has: page.locator('#contact-m') }).getByRole('button').click();
    await expect(page.getByRole('status').or(page.getByText(/ধন্যবাদ|পাঠানো হয়েছে/)).first()).toBeVisible();

    const ctx = await browser.newContext({ storageState: STATE });
    const admin = await ctx.newPage();
    await admin.goto('/erp/messages');
    await expect(admin.getByText('Do you arrange office trips for 40 people?')).toBeVisible();
    await ctx.close();
  });
});

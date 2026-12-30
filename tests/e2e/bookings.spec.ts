import { expect, test } from './fixtures';
import { STATE, fillProof } from './db';

const PIN = `e2E-${Date.now().toString(36)}-pin`;
const staffName = `E2E Staff ${Date.now().toString(36)}`;

test.describe.serial('booking, invoice and payment flow', () => {
  let bookingUrl = '';
  let invoice = '';

  test('admin turns on bKash as a manual payment method', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/payment-settings');
    const section = page.locator('section#bkash');
    await section.getByRole('textbox', { name: 'bKash number', exact: true }).fill('01700000000');
    await section.getByLabel('Show this method to customers').check();
    await section.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(section.getByText('On', { exact: true })).toBeVisible();
    await ctx.close();
  });

  test('guest fills the short form and goes to the payment page; the booking is not pending yet', async ({ page }) => {
    await page.goto('/tours/sreemangal-tour');
    const form = page.getByTestId('booking-form');
    // A "2 Nights 3 Days" tour: one tap on the calendar sets both dates.
    await page.getByTestId('tour-start').click();
    await page.locator('#tour-calendar').getByRole('button', { name: 'Next month' }).click();
    await page.locator('#tour-calendar button[data-day$="-10"]').first().click();
    await expect(page.getByTestId('tour-summary')).toContainText('2 nights');
    await page.getByTestId('tour-guests').click();
    await page.getByRole('button', { name: '+ Adults' }).click();
    await expect(page.getByTestId('booking-estimate')).toContainText('23,997');
    await page.getByRole('button', { name: '− Adults' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('booking-estimate')).toContainText('15,998');
    // The form has no payment fields: paying is the next page.
    await expect(page.locator('#bk-trx')).toHaveCount(0);
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: 'Book and pay' }).click();
    await expect(page.locator('#bk-name')).toHaveAttribute('aria-invalid', 'true');
    await page.locator('#bk-name').fill('E2E Booker');
    await page.locator('#bk-phone').fill('01712345678');
    await form.getByRole('button', { name: 'Book and pay' }).click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}\/pay$/);
    await expect(page.getByTestId('pay-title')).toHaveText('Pay to complete your booking');
    await expect(page.getByTestId('pay-summary')).toContainText('15,998');
    await expect(page.getByTestId('pay-manual')).toContainText('01700000000');
    invoice = (await page.getByTestId('invoice-no').textContent())!.trim();
    expect(invoice).toMatch(/^VC-\d{4}-\d{5}$/);
    bookingUrl = new URL(page.url()).pathname.replace(/\/pay$/, '');
    // The status page is not reachable before paying: it sends the guest back to pay.
    await page.goto(bookingUrl);
    await page.waitForURL(/\/pay$/);
  });

  test('ERP: an unpaid form is under "Not paid yet", not in the pending list', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`/erp/bookings?q=${invoice}`);
    await expect(page.getByText('No bookings match')).toBeVisible();
    await page.goto(`/erp/bookings?status=pending&q=${invoice}`);
    await expect(page.getByRole('link', { name: invoice, exact: true })).toHaveCount(0);
    await page.goto('/erp/bookings');
    await page.getByTestId('tab-unpaid').click();
    await page.waitForURL(/stage=unpaid/);
    const row = page.locator('tr').filter({ hasText: invoice });
    await expect(row).toContainText('not paid yet');
    await row.getByRole('link', { name: invoice, exact: true }).click();
    await expect(page.getByTestId('draft-note')).toBeVisible();
    await ctx.close();
  });

  test('guest submits the bKash TrxID on the payment page and lands on the pending page', async ({ page }) => {
    await page.goto(bookingUrl + '/pay');
    await page.locator('#pay-trx').fill('e2e trx 12345');
    await expect(page.locator('#pay-trx')).toHaveValue('E2ETRX12345');
    await fillProof(page, 'E2ETRX12345');
    await page.locator('#pay-amount').fill('5000');
    await page.waitForTimeout(2600);
    await page.getByTestId('pay-submit').click();
    await page.waitForURL(/\/booking\/[a-f0-9]{32}\?new=1$/);
    await expect(page.getByTestId('thank-you')).toHaveText('Thank you, E2E!');
    // No invoice yet: the guest only sees that the payment is being checked.
    await expect(page.getByTestId('invoice-ready')).toHaveCount(0);
    await expect(page.getByTestId('pdf-button')).toHaveCount(0);
    await expect(page.getByTestId('payment-pending')).toContainText('E2ETRX12345');
    await expect(page.getByTestId('payment-pending')).toContainText('5,000');
    // Paid forms are real bookings now: the payment page sends back to the status page.
    await page.goto(bookingUrl + '/pay');
    await page.waitForURL(new RegExp(`${bookingUrl}$`));
    await expect(page.getByTestId('booking-status')).toContainText('Pending');
  });

  test('invoice number + phone finds the booking', async ({ page }) => {
    await page.goto('/booking/track');
    await page.locator('#tr-q').fill(invoice);
    await page.getByRole('button', { name: 'Find' }).click();
    await expect(page.getByTestId('track-hit')).toHaveCount(1);
    await expect(page.getByTestId('track-hit')).toContainText(invoice);
    await expect(page.getByTestId('track-hit')).not.toContainText('01712345678');
    // The number alone shows where it stands; a wrong phone opens nothing, the right one opens the booking.
    await page.locator('#tr-second').fill('01799999999');
    await page.getByRole('button', { name: 'Open it' }).click();
    await expect(page.getByTestId('track-error')).toContainText('do not match');
    await page.locator('#tr-second').fill('01712345678');
    await page.getByRole('button', { name: 'Open it' }).click();
    await page.waitForURL(new RegExp(bookingUrl));
  });

  test('Bengali guest books, pays the advance by bKash and sees the pending page', async ({ page }) => {
    await page.goto('/bn/book?item=tour:sreemangal-tour');
    const form = page.getByTestId('booking-form');
    await form.getByRole('button', { name: 'পরের ধাপ' }).click();
    await page.locator('#bk-name').fill('E2E বাংলা');
    await page.locator('#bk-phone').fill('01812345678');
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: 'পেমেন্টে যান' }).click();
    await page.waitForURL(/\/bn\/booking\/[a-f0-9]{32}\/pay$/);
    await expect(page.getByTestId('pay-manual')).toContainText('01700000000');
    await page.locator('#pay-amount').fill('২০০০'); // Bengali digits work
    await fillProof(page, 'E2EBN777');
    await page.waitForTimeout(2600);
    await page.getByTestId('pay-submit').click();
    await page.waitForURL(/\/bn\/booking\/[a-f0-9]{32}\?new=1$/);
    await expect(page.getByTestId('thank-you')).toContainText('ধন্যবাদ');
    await expect(page.getByTestId('payment-pending')).toContainText('E2EBN777');
  });

  test('the same TrxID cannot be used for a second booking', async ({ page }) => {
    await page.goto('/book?item=tour:sreemangal-tour');
    const form = page.getByTestId('booking-form');
    await form.getByRole('button', { name: 'Continue' }).click();
    await page.locator('#bk-name').fill('E2E Duplicate');
    await page.locator('#bk-phone').fill('01912345678');
    await page.waitForTimeout(2600);
    await form.getByRole('button', { name: 'Continue to payment' }).click();
    await page.waitForURL(/\/pay$/);
    await page.locator('#pay-amount').fill('২০০০'); // Bengali digits work
    await fillProof(page, 'E2EBN777');
    await page.waitForTimeout(2600);
    await page.getByTestId('pay-submit').click();
    await expect(page.getByTestId('pay-manual').getByRole('alert')).toContainText('This transaction ID has already been submitted');
    await expect(page.locator('#pay-trx')).toHaveAttribute('aria-invalid', 'true');
    await expect(page).toHaveURL(/\/pay$/);
  });

  test('staff search the invoice, confirm price and booking, verify the payment', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.accept());
    await page.goto(`/erp/bookings?q=${invoice}`);
    // Clicking the payment status shows what the guest sent.
    await page.getByTestId('pay-status-btn').first().click();
    const dlg = page.getByTestId('pay-dialog').first();
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('E2ETRX12345');
    await expect(dlg).toContainText('৳5,000');
    await expect(dlg).toContainText('pending');
    await dlg.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('link', { name: invoice, exact: true }).click();
    await expect(page.getByText('E2E Booker')).toBeVisible();
    await page.getByRole('button', { name: 'Save price' }).click();
    await expect(page.getByText(/Price updated/)).toBeVisible();
    await page.getByRole('group', { name: 'Booking status' }).getByRole('button', { name: 'Confirmed' }).click();
    await expect(page.getByText('Status changed: pending → confirmed')).toBeVisible();
    await page.getByTestId('check-payment').first().click();
    const ver = page.getByTestId('verify-dialog');
    await expect(ver.getByRole('button', { name: /^Verify/ })).toBeDisabled(); // staff type what really arrived
    await ver.getByTestId('received-same').click();
    await ver.getByRole('button', { name: /^Verify/ }).click();
    await expect(page.getByText(/Payment 5000\.00 via bkash verified by/)).toBeVisible();
    await expect(page.getByTestId('erp-due')).toHaveText('৳10,998');

    await page.goto(page.url() + '/invoice');
    const sheets = page.getByTestId('invoice-sheets').locator('article[data-copy]');
    await expect(sheets).toHaveCount(2);
    await expect(sheets.nth(0)).toHaveAttribute('data-copy', 'customer');
    await expect(sheets.nth(1)).toHaveAttribute('data-copy', 'office');
    // The tour's full trip details follow the customer copy; "Invoice only" removes them.
    await expect(page.getByTestId('trip-sheet')).toBeVisible();
    await page.getByLabel('Trip details page').selectOption('0');
    await expect(page.getByTestId('trip-sheet')).toHaveCount(0);
    await page.getByLabel('Template').selectOption('modern');
    await expect(sheets.first()).toHaveAttribute('data-template', 'modern');
    await ctx.close();
  });

  test('customer page shows the confirmed status and the payment', async ({ page }) => {
    await page.goto(bookingUrl);
    await expect(page.getByTestId('booking-status')).toContainText('Confirmed');
    await expect(page.getByTestId('payment-status')).toContainText('Partly paid');
    await expect(page.getByTestId('amount-due')).toHaveText('৳10,998');
  });

  test('admin adds a reservations staff member who signs in with a PIN', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/users');
    await page.locator('input[name="name"]').fill(staffName);
    await page.locator('select[name="role"]').selectOption('reservations');
    await page.locator('input[name="pin"]').fill(PIN);
    await page.getByRole('button', { name: 'Add staff member' }).click();
    await expect(page.getByText(staffName)).toBeVisible();
    await ctx.close();

    const staff = await browser.newContext();
    const sp = await staff.newPage();
    await sp.goto('/erp/login');
    if (!(await sp.locator('#pin').count())) await sp.getByRole('button', { name: 'Sign in with PIN' }).click();
    await sp.locator('#pin').fill(PIN);
    await sp.getByRole('button', { name: 'Sign in', exact: true }).click();
    await sp.waitForURL(/\/erp$/);
    await expect(sp.getByRole('link', { name: 'Bookings & invoices' }).first()).toBeVisible();
    await expect(sp.getByRole('link', { name: 'Tour packages' })).toHaveCount(0);
    await sp.goto('/erp/payment-settings');
    await expect(sp).toHaveURL(/denied=1/);
    await staff.close();
  });
});

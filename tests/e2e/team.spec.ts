import crypto from 'node:crypto';
import type { Browser, Page } from '@playwright/test';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, E2E_EDITOR, E2E_EMAIL, STATE } from './db';

const run = Date.now().toString(36);
const taskTitle = `E2E Call the guest ${run}`;

async function supportPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { try { sessionStorage.setItem('vc-intro-off', '1'); } catch {} });
  const page = await ctx.newPage();
  await page.goto('/erp/login?method=email');
  await page.fill('#email', E2E_EDITOR);
  await page.fill('#password', process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/erp$/);
  return page;
}

async function adminPage(browser: Browser) {
  const ctx = await browser.newContext({ storageState: STATE });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('vc-intro-off', '1'); } catch {} });
  return ctx.newPage();
}

test.describe.serial('team tasks, status board and trip PDF', () => {
  let support: Page;
  let ids = { admin: 0, support: 0 };

  test.beforeAll(async ({ browser }) => {
    const conn = await db();
    const [rows] = await conn.query<RowDataPacket[]>('SELECT id, email FROM users WHERE email IN (?, ?)', [E2E_EMAIL, E2E_EDITOR]);
    for (const r of rows) ids = { ...ids, [r.email === E2E_EMAIL ? 'admin' : 'support']: r.id };
    await conn.end();
    support = await supportPage(browser);
  });
  test.afterAll(async () => { await support?.context().close(); });

  test('head team gives a task to a teammate', async ({ browser }) => {
    const page = await adminPage(browser);
    await page.goto('/erp/tasks');
    await page.getByRole('button', { name: 'New task' }).click();
    const form = page.getByTestId('new-task');
    await form.getByLabel('What needs to be done').fill(taskTitle);
    await form.getByLabel('Details (optional)').fill('Confirm the cabin type and pickup time.');
    await form.getByLabel('Give to').selectOption({ label: 'E2E Support' });
    await form.getByLabel('Priority').selectOption('high');
    await form.getByRole('button', { name: 'Give task' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Task given' })).toBeVisible();
    await page.getByRole('link', { name: 'Given by me' }).click();
    await expect(page.getByTestId('task-list')).toContainText(taskTitle);
    await expect(page.getByTestId('task-list')).toContainText('→ E2E Support');
    await page.context().close();
  });

  test('a teammate cannot give tasks to someone else', async () => {
    await support.goto('/erp/tasks');
    await support.getByRole('button', { name: 'New task' }).click();
    const form = support.getByTestId('new-task');
    await expect(form.getByLabel('Give to')).toBeDisabled();
    // Even a hand-made request is refused by the server.
    await support.route('**/api/erp/tasks', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      await route.continue({ postData: JSON.stringify({ ...body, assigned_to: ids.admin }) });
    });
    await form.getByLabel('What needs to be done').fill(`E2E Not allowed ${run}`);
    await form.getByRole('button', { name: 'Give task' }).click();
    await expect(support.getByRole('alert').filter({ hasText: /admin|head|own|yourself|others/i })).toBeVisible();
    await support.unroute('**/api/erp/tasks');
  });

  test('the teammate starts the task, adds a note and finishes it; the board shows it', async ({ browser }) => {
    await support.goto('/erp/tasks');
    await support.getByTestId('task-list').getByRole('link', { name: taskTitle }).click();
    await expect(support.getByTestId('task-title')).toHaveText(taskTitle);
    await support.getByRole('button', { name: 'Start working' }).click();
    await expect(support.getByRole('button', { name: 'Start working' })).toHaveAttribute('aria-pressed', 'true');

    const head = await adminPage(browser);
    await head.goto('/erp/team');
    const card = head.getByTestId('team-board').getByTestId('team-card').filter({ hasText: 'E2E Support' });
    await expect(card).toContainText(`Working on: ${taskTitle}`);

    await support.locator('#task-note').fill('Guest wants a double cabin');
    await support.locator('input[type="range"]').fill('40');
    await support.getByRole('button', { name: 'Save update' }).click();
    await expect(support.getByTestId('task-notes')).toContainText('Guest wants a double cabin');
    // Updates can be given again and again; the person who gave the task sees the newest one in the list.
    await support.locator('#task-note').fill('Cabin booked, waiting for the ticket');
    await support.locator('input[type="range"]').fill('80');
    await support.getByRole('button', { name: 'Save update' }).click();
    await expect(support.getByTestId('task-notes')).toContainText('waiting for the ticket');
    await expect(support.getByTestId('task-notes')).toContainText('Guest wants a double cabin');
    await head.goto('/erp/tasks?view=given');
    const line = head.getByTestId('task-row').filter({ hasText: taskTitle });
    await expect(line.getByTestId('task-latest')).toContainText('waiting for the ticket');
    await expect(line.getByTestId('task-latest')).toContainText('80%');
    await head.goto('/erp/team');
    // Work somebody else gave is handed in; it is done once that person has looked at it.
    await support.locator('#task-note').fill('Guest confirmed, ticket sent');
    await support.getByRole('button', { name: 'Hand in finished work' }).click();
    await expect(support.getByTestId('waiting-check')).toBeVisible();

    await head.reload();
    await expect(card).toContainText(`Finished: ${taskTitle}`);
    await head.context().close();
  });

  test('status update from the profile shows on the board and in history', async ({ browser }) => {
    await support.goto(`/erp/team/${ids.support}`);
    const form = support.getByTestId('status-updater');
    await form.getByText('Field work', { exact: true }).click();
    await support.locator('#st-location').fill('E2E Sadarghat launch terminal');
    await support.locator('#st-note').fill('E2E meeting the ship owner');
    await form.getByRole('button', { name: 'Update my status' }).click();
    await expect(support.getByRole('status').filter({ hasText: 'Status updated' })).toBeVisible();
    await expect(support.getByTestId('status-history')).toContainText('E2E meeting the ship owner');

    const head = await adminPage(browser);
    await head.goto('/erp/team');
    const card = head.getByTestId('team-card').filter({ hasText: 'E2E Support' });
    await expect(card).toContainText('Field work');
    await expect(card).toContainText('E2E Sadarghat launch terminal');
    await expect(card).toContainText('E2E meeting the ship owner');
    await head.context().close();
  });

  test('profile photo upload', async () => {
    await support.goto(`/erp/team/${ids.support}`);
    await support.getByTestId('avatar-file').setInputFiles('public/brand/logo-dark.png');
    await expect(support.getByTestId('member-head').locator('img[src*="/uploads/avatars/"]')).toBeVisible();
  });

  test('enquiry is assigned from the list and the timeline records it', async ({ browser }) => {
    const ref = `E2E${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const conn = await db();
    const [res] = await conn.execute<ResultSetHeader>("INSERT INTO enquiries (reference, kind, name, phone) VALUES (?, 'custom', ?, '01711111111')", [ref, `E2E Assign ${run}`]);
    await conn.end();
    const page = await adminPage(browser);
    await page.goto('/erp/enquiries?assigned=none');
    const row = page.locator('tr').filter({ hasText: `E2E Assign ${run}` });
    await expect(row).toBeVisible();
    await row.getByTestId('assign-select').selectOption({ label: 'E2E Support' });
    await expect(page.getByRole('status').last()).toBeVisible();
    await page.goto('/erp/enquiries?assigned=none');
    await expect(page.locator('tr').filter({ hasText: `E2E Assign ${run}` })).toHaveCount(0);
    await page.goto(`/erp/enquiries/${res.insertId}`);
    await expect(page.getByText('Assigned to E2E Support')).toBeVisible();
    await page.context().close();
  });

  test('trip plan prints on the invoice and the PDF downloads (office and guest)', async ({ browser }) => {
    const conn = await db();
    const token = crypto.randomBytes(16).toString('hex');
    const [tour] = await conn.query<RowDataPacket[]>("SELECT id, slug, title_en FROM tours WHERE slug = 'sreemangal-tour'");
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO bookings (token, item_type, item_id, item_title, item_slug, name, phone, check_in, check_out, adults, children, unit_price, quantity, total, currency, price_confirmed, source, locale)
       VALUES (?, 'tour', ?, ?, ?, ?, '01712345678', '2030-02-01', '2030-02-03', 2, 0, 5000, 2, 10000, 'BDT', 1, 'office', 'en')`,
      [token, tour[0].id, tour[0].title_en, tour[0].slug, `E2E Trip ${run}`]);
    const id = res.insertId;
    await conn.execute("UPDATE bookings SET invoice_no = ? WHERE id = ?", [`VC-E2E-${String(id).padStart(5, '0')}`, id]);
    await conn.end();

    const page = await adminPage(browser);
    await page.goto(`/erp/bookings/${id}`);
    await page.locator('#bk-trip-plan').fill('Pickup: Sayedabad, 9:30 PM\nGuide: E2E Rahim');
    await page.getByRole('button', { name: 'Save trip plan' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Trip plan saved' })).toBeVisible();

    // A task about this booking, from the booking page.
    await page.getByRole('button', { name: 'Give a task for this' }).click();
    await page.getByTestId('new-task').getByLabel('What needs to be done').fill(`E2E Book the bus ${run}`);
    await page.getByTestId('new-task').getByRole('button', { name: 'Give task' }).click();
    await expect(page.getByTestId('task-row').filter({ hasText: `E2E Book the bus ${run}` })).toBeVisible();

    await page.goto(`/erp/bookings/${id}/invoice?copies=customer&trip=1`);
    const sheet = page.getByTestId('trip-sheet');
    await expect(sheet).toContainText('Full trip details');
    await expect(sheet).toContainText('Guide: E2E Rahim');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByTestId('pdf-button').click()]);
    expect(dl.suggestedFilename()).toBe(`VC-E2E-${String(id).padStart(5, '0')}.pdf`);
    const head = (await (await dl.createReadStream()).toArray()).map((b) => Buffer.from(b)).reduce((a, b) => Buffer.concat([a, b]));
    expect(head.subarray(0, 5).toString()).toBe('%PDF-');
    await page.context().close();

    const guest = await browser.newPage();
    await guest.addInitScript(() => { try { sessionStorage.setItem('vc-intro-off', '1'); } catch {} });
    await guest.goto(`/booking/${token}`);
    await expect(guest.getByTestId('guest-trip-plan')).toContainText('Pickup: Sayedabad, 9:30 PM');
    // The guest gets no PDF before staff release the invoice, and staff can release it only when it is paid in full.
    await expect(guest.getByTestId('pdf-button')).toHaveCount(0);
    const c3 = await db();
    await c3.execute("UPDATE bookings SET paid_amount = total, payment_status = 'paid', invoice_released_at = NOW() WHERE id = ?", [id]);
    await c3.end();
    await guest.reload();
    const [gdl] = await Promise.all([guest.waitForEvent('download', { timeout: 60_000 }), guest.getByTestId('pdf-button').click()]);
    expect(gdl.suggestedFilename()).toMatch(/\.pdf$/);
    await guest.close();
  });
});

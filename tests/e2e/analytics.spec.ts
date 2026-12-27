import type { Browser } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, E2E_EDITOR, STATE } from './db';

const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const visits = async () => { const c = await db(); const [r] = await c.query<RowDataPacket[]>('SELECT * FROM site_visits ORDER BY id'); await c.end(); return r; };
const guest = async (browser: Browser, userAgent: string, storageState?: string) => {
  const ctx = await browser.newContext({ userAgent, storageState });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('vc-intro-off', '1'); sessionStorage.setItem('vc-popup-off', '1'); sessionStorage.setItem('vc-alerts-off', '1'); } catch {} });
  return ctx;
};

test.describe.serial('website visitors', () => {
  test.beforeAll(async () => { const c = await db(); await c.query('DELETE FROM site_visits'); await c.end(); });

  test('counts exactly what a real visitor does and shows them live', async ({ browser }) => {
    const admin = await (await browser.newContext({ storageState: STATE })).newPage();
    await admin.goto('/erp/analytics');
    await expect(admin.getByTestId('live-count')).toHaveText('0');
    await expect(admin.getByTestId('visit-kpis')).not.toContainText('NaN');

    const ctx = await guest(browser, UA); const g = await ctx.newPage();
    await g.goto('/'); await expect.poll(async () => (await visits()).length).toBe(1);
    await g.goto('/contact'); await expect.poll(async () => (await visits()).length).toBe(2);
    const v = await visits();
    expect(new Set(v.map((x) => x.visitor)).size).toBe(1);
    expect(v.map((x) => x.path)).toEqual(['/', '/contact']);
    expect(v.map((x) => Number(x.entry))).toEqual([1, 0]);
    expect(v[0].device).toBe('phone'); expect(v[0].ip).toBeTruthy();

    await admin.reload();
    await expect(admin.getByTestId('live-count')).toHaveText('1');
    await expect(admin.getByTestId('live-pages')).toContainText(/contact/i);
    await expect(admin.getByTestId('visitor-table')).toContainText(v[0].ip);
    await expect(admin.getByTestId('visit-quick')).toContainText('1visitors');
    for (const k of ['7d', '30d', '1y', 'today']) { await admin.goto(`/erp/analytics?r=${k}`); await expect(admin.getByTestId('visit-chart'), k).toBeVisible(); await expect(admin.getByTestId('visit-kpis'), k).toContainText('2'); }
    await admin.goto('/erp/analytics?from=2020-01-01&to=2020-01-05');
    await expect(admin.getByTestId('visitor-table')).toHaveCount(0);
    await admin.goto(`/erp/analytics?visitor=${v[0].visitor}`);
    await expect(admin.getByTestId('visitor-journey')).toContainText(/contact/i);

    await ctx.close();
    await admin.context().close();
  });

  test('robots, signed-in staff and made-up calls are not counted', async ({ browser }) => {
    const before = (await visits()).length;
    const bot = await guest(browser, 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
    const p = await bot.newPage(); await p.goto('/'); await p.waitForTimeout(1500);
    const staff = await guest(browser, UA, STATE);
    const q = await staff.newPage(); await q.goto('/'); await q.waitForTimeout(1500);
    const r = await q.request.post('/api/public/seen', { data: { e: 'open', k: 'a'.repeat(16), v: 'b'.repeat(16), p: '/' }, headers: { origin: 'https://evil.example', 'user-agent': UA } });
    expect(r.status()).toBe(204);
    expect((await visits()).length).toBe(before);
    await bot.close(); await staff.close();
  });

  test('only the owner opens it', async ({ browser }) => {
    const s = await (await browser.newContext()).newPage();
    await s.goto('/erp/login?method=email');
    await s.fill('#email', E2E_EDITOR); await s.fill('#password', process.env.E2E_PASSWORD!);
    await s.getByRole('button', { name: 'Sign in', exact: true }).click(); await s.waitForURL(/\/erp$/);
    await s.goto('/erp/analytics');
    await expect(s.getByTestId('live-visitors')).toHaveCount(0);
    expect((await s.request.get('/api/erp/analytics')).status()).toBe(403);
    expect((await s.request.get('/api/erp/analytics/export?kind=visitors')).status()).toBe(403);
    await s.context().close();
  });
});

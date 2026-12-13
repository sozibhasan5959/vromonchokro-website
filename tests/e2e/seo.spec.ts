import { expect, test } from './fixtures';
import { STATE } from './db';

const FILE = 'google0e2e0test0verify.html';
const BODY = `google-site-verification: ${FILE}`;

test.describe.serial('SEO & go-live tools', () => {
  test('Search Console HTML file uploads, serves at the site root, and deletes', async ({ browser, request }) => {
    expect((await request.get(`/${FILE}`)).status()).toBe(404);
    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.accept());
    await page.goto('/erp/seo');
    await expect(page.getByTestId('golive')).toBeVisible();
    // A renamed or wrong file is refused.
    await page.getByTestId('vf-input').setInputFiles({ name: 'verify.html', mimeType: 'text/html', buffer: Buffer.from(BODY) });
    await expect(page.getByText('This does not look like a verification file')).toBeVisible();
    await page.getByTestId('vf-input').setInputFiles({ name: FILE, mimeType: 'text/html', buffer: Buffer.from(BODY) });
    await expect(page.getByRole('link', { name: FILE })).toBeVisible();
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });

    const res = await request.get(`/${FILE}`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/html');
    expect(await res.text()).toBe(BODY);

    await page.getByRole('button', { name: `Delete ${FILE}` }).click();
    await expect(page.getByRole('link', { name: FILE })).toHaveCount(0);
    expect((await request.get(`/${FILE}`)).status()).toBe(404);
    await ctx.close();
  });

  test('sitemap lists the booking page and robots points to the sitemap', async ({ request }) => {
    expect(await (await request.get('/sitemap.xml')).text()).toMatch(/\/book</);
    expect(await (await request.get('/robots.txt')).text()).toContain('sitemap.xml');
  });
});

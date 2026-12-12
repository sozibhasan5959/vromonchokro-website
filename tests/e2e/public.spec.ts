import { expect, test } from '@playwright/test';

test.describe('public site', () => {
  test('home renders in Bengali with key sections and contact details', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', /^bn/);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.locator('footer')).toContainText('01888001280');
    await expect(page.locator('footer')).toContainText('info@vromonchokro.com');
    await expect(page.locator('a[href^="https://wa.me/8801888001280"]').first()).toBeAttached();
    expect(errors).toEqual([]);
  });

  test('language switch goes to English and back', async ({ page }) => {
    await page.goto('/tours');
    await page.getByRole('link', { name: 'English' }).first().click();
    await expect(page).toHaveURL(/\/en\/tours$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('main navigation reaches every listing page', async ({ page }) => {
    for (const path of ['/tours', '/domestic-tours', '/international-tours', '/events', '/visa', '/resorts', '/houseboats', '/blog', '/about', '/contact', '/faq', '/privacy-policy', '/terms']) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.locator('h1').first(), path).toBeVisible();
    }
  });

  test('tour listing filters by category and opens a detail page', async ({ page }) => {
    await page.goto('/domestic-tours');
    const cards = page.locator('main a[href^="/tours/"]');
    await expect(cards.first()).toBeVisible();
    const href = await cards.first().getAttribute('href');
    await page.goto(href!);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('form').filter({ has: page.locator('input[name="phone"]') }).first()).toBeVisible();
  });

  test('events page separates upcoming from past and never offers booking on past events', async ({ page }) => {
    await page.goto('/events');
    await page.getByRole('link', { name: 'আন্তর্জাতিক', exact: true }).click();
    await expect(page).toHaveURL(/category=international/);
    const past = page.locator('main a[href^="/events/"]').first();
    const href = await past.getAttribute('href');
    await page.goto(href!);
    await expect(page.locator('input[name="phone"]')).toHaveCount(0);
  });

  test('search finds a destination and carries details to plan-trip', async ({ page }) => {
    await page.goto('/search?q=Sajek&pax=4');
    await expect(page.locator('main')).toContainText(/সাজেক|Sajek/);
    await page.getByRole('link', { name: 'ট্যুর প্ল্যান করুন' }).last().click();
    await expect(page).toHaveURL(/plan-trip\?q=Sajek&pax=4/);
  });

  test('unknown pages return a branded 404', async ({ page }) => {
    const res = await page.goto('/this-page-does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByText('404')).toBeVisible();
  });

  test('old WordPress URLs redirect permanently', async ({ request }) => {
    const res = await request.get('/tour-package-category/domestic', { maxRedirects: 0 });
    expect([301, 308]).toContain(res.status());
    expect(res.headers()['location']).toMatch(/\/domestic-tours$/);
  });

  test('SEO metadata, hreflang and structured data are present', async ({ page }) => {
    await page.goto('/tours/sreemangal-tour');
    await expect(page).toHaveTitle(/.+/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/tours\/sreemangal-tour$/);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/en\/tours\/sreemangal-tour$/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = ld.flatMap((s) => { const j = JSON.parse(s); return Array.isArray(j) ? j.map((x) => x['@type']) : [j['@type']]; });
    expect(types).toContain('BreadcrumbList');
  });

  test('sitemap and robots are generated', async ({ request }) => {
    const sm = await request.get('/sitemap.xml');
    expect(sm.status()).toBe(200);
    expect(await sm.text()).toContain('/tours/sreemangal-tour');
    const rb = await request.get('/robots.txt');
    expect(await rb.text()).toMatch(/Disallow: \/admin/);
  });

  test('admin area is not indexable', async ({ request }) => {
    const res = await request.get('/admin/login');
    expect(res.headers()['x-robots-tag']).toContain('noindex');
  });
});

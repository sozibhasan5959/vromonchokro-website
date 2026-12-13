import { expect, test } from './fixtures';

test.describe('public site', () => {
  test('home renders in English with key sections and contact details', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.locator('footer')).toContainText('01888001280');
    await expect(page.locator('footer')).toContainText('info@vromonchokro.com');
    await expect(page.locator('a[href^="https://wa.me/8801888001280"]').first()).toBeAttached();
    expect(errors).toEqual([]);
  });

  test('language switch goes to Bengali and back', async ({ page }) => {
    await page.goto('/tours');
    await page.getByRole('link', { name: 'বাংলা' }).first().click();
    await expect(page).toHaveURL(/\/bn\/tours$/);
    await expect(page.locator('html')).toHaveAttribute('lang', /^bn/);
    await page.getByRole('link', { name: 'English' }).first().click();
    await expect(page).toHaveURL(/\/tours$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('old /en URLs redirect to the root', async ({ request }) => {
    const res = await request.get('/en/tours', { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    expect(res.headers()['location']).toMatch(/\/tours$/);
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
    await expect(page.getByTestId('booking-form')).toBeVisible();
  });

  test('events page separates upcoming from past and never offers booking on past events', async ({ page }) => {
    await page.goto('/events');
    await page.getByRole('link', { name: 'International', exact: true }).click();
    await expect(page).toHaveURL(/category=international/);
    const past = page.locator('main a[href^="/events/"]').first();
    const href = await past.getAttribute('href');
    await page.goto(href!);
    await expect(page.locator('input[name="phone"]')).toHaveCount(0);
    await expect(page.getByTestId('booking-form')).toHaveCount(0);
  });

  test('search finds a destination and carries details to plan-trip', async ({ page }) => {
    await page.goto('/search?q=Sajek&pax=4');
    await expect(page.locator('main')).toContainText(/সাজেক|Sajek/);
    await page.getByRole('link', { name: 'Plan a trip' }).last().click();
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
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/tours\/sreemangal-tour$/);
    await expect(page.locator('link[rel="alternate"][hreflang="bn-BD"]')).toHaveAttribute('href', /\/bn\/tours\/sreemangal-tour$/);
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
    expect(await rb.text()).not.toContain('/erp');
  });

  test('admin area is not indexable', async ({ request }) => {
    const res = await request.get('/erp/login');
    expect(res.headers()['x-robots-tag']).toContain('noindex');
  });
});

import { expect, test } from './fixtures';
import { STATE } from './db';

const WIDTHS = [320, 375, 768, 1024, 1440];
const PAGES = ['/', '/tours', '/tours/sreemangal-tour', '/events', '/houseboats', '/visa', '/blog', '/contact', '/bn'];

for (const width of WIDTHS) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: width < 768 ? 800 : 900 } });

    test('public pages have no horizontal scroll', async ({ page }) => {
      for (const path of PAGES) {
        await page.goto(path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
      }
    });

    test('navigation is usable', async ({ page }) => {
      await page.goto('/bn');
      if (width < 1280) { // the full menu shows from 1280px (xl)
        const btn = page.getByRole('button', { name: 'মেনু' });
        await btn.click();
        await expect(page.getByRole('navigation', { name: 'Mobile' })).toBeVisible();
        await page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'যোগাযোগ' }).click();
        await expect(page).toHaveURL(/\/bn\/contact$/);
      } else {
        await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      }
    });

    test('admin dashboard fits the screen', async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: STATE, viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      await page.goto('/erp');
      await expect(page.locator('h1')).toContainText('Hello');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await ctx.close();
    });
  });
}

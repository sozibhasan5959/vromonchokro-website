import type { RowDataPacket } from 'mysql2/promise';
import { expect, test } from './fixtures';
import { STATE, db } from './db';

const YT = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
let saved: Record<string, unknown> | null = null;

test.describe.serial('ERP hero section: photos, cinematic video, text on/off', () => {
  test.beforeAll(async () => {
    const conn = await db();
    const [[h]] = await conn.query<RowDataPacket[]>("SELECT heading_bn, heading_en, subheading_bn, subheading_en FROM home_sections WHERE section_key = 'hero'");
    saved = h;
    await conn.execute("DELETE FROM settings WHERE setting_key = 'hero'");
    await conn.end();
  });

  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM settings WHERE setting_key = 'hero'");
    if (saved) await conn.execute("UPDATE home_sections SET heading_bn = ?, heading_en = ?, subheading_bn = ?, subheading_en = ? WHERE section_key = 'hero'", [saved.heading_bn, saved.heading_en, saved.subheading_bn, saved.subheading_en] as (string | null)[]);
    await conn.execute("UPDATE hero_slides SET status = 'published' WHERE status = 'draft' AND id <= 4");
    await conn.end();
  });

  test('edit texts, hide the subheadline and one photo', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } });
    const erp = await ctx.newPage();
    await erp.goto('/erp/hero');
    if (process.env.SHOTS_DIR) await erp.screenshot({ path: `${process.env.SHOTS_DIR}/erp-hero.png`, fullPage: true });
    await erp.getByLabel('Headline (English)', { exact: true }).fill('E2E Hero: The rivers are calling');
    await erp.getByLabel('Badge (English)', { exact: true }).fill('E2E badge text');
    await erp.getByRole('button', { name: 'Show small badge' }).click();
    await erp.getByRole('button', { name: 'Hide subheadline' }).click();
    await expect(erp.getByRole('button', { name: 'Show subheadline' })).toHaveAttribute('aria-pressed', 'false');
    await erp.getByRole('button', { name: 'Save hero' }).click();
    await expect(erp.getByText('Hero saved')).toBeVisible();

    const first = erp.getByTestId('hero-slides').locator('li').first();
    await first.getByRole('button', { name: /^Hide photo/ }).click();
    await expect(first.getByRole('button', { name: /^Show photo/ })).toBeVisible();

    await page.goto('/');
    const hero = page.locator('section[data-hero]').first();
    await expect(hero).toHaveAttribute('data-hero', 'photos');
    await expect(hero.locator('h1')).toHaveText('E2E Hero: The rivers are calling');
    await expect(hero).toContainText('E2E badge text');
    await expect(hero.locator('p.mx-auto')).toHaveCount(0);
    await expect(hero.locator('button[aria-current]')).toHaveCount(3);

    await first.getByRole('button', { name: /^Show photo/ }).click();
    await expect(first.getByRole('button', { name: /^Hide photo/ })).toBeVisible();
    await ctx.close();
  });

  test('switch to a cinematic YouTube video; the search box can be hidden', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 } });
    const erp = await ctx.newPage();
    await erp.goto('/erp/hero');
    await erp.getByRole('radio', { name: /Cinematic video/ }).click();
    await erp.locator('#hero-video').fill('https://www.facebook.com/watch/?v=123');
    await expect(erp.getByTestId('hero-video-kind')).toContainText('cannot play as a background');
    await erp.getByRole('button', { name: 'Save hero' }).click();
    await expect(erp.getByText('Facebook and Instagram videos cannot play as a background')).toBeVisible();
    await erp.locator('#hero-video').fill(YT);
    await expect(erp.getByTestId('hero-video-kind')).toContainText('YouTube');
    await expect(erp.getByTestId('hero-preview').locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/aqz-KE-bpKQ\?autoplay=1&mute=1&loop=1/);
    await erp.getByRole('button', { name: 'Hide search box' }).click();
    if (process.env.SHOTS_DIR) await erp.screenshot({ path: `${process.env.SHOTS_DIR}/erp-hero-video.png` });
    await erp.getByRole('button', { name: 'Save hero' }).click();
    await expect(erp.getByText('Hero saved')).toBeVisible();

    await page.goto('/');
    const hero = page.locator('section[data-hero]').first();
    await expect(hero).toHaveAttribute('data-hero', 'video');
    await expect(hero.getByTestId('hero-video').locator('iframe')).toHaveAttribute('src', /mute=1&loop=1&playlist=aqz-KE-bpKQ/);
    await expect(hero.locator('button[aria-current]')).toHaveCount(0);
    await expect(hero.locator('form[role="search"]')).toHaveCount(0);
    await ctx.close();
  });
});

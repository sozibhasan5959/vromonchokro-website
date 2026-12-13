import { test as base } from '@playwright/test';
import { expect, test } from './fixtures';

base('brand intro plays on every full page load, never on in-site navigation, and never blocks the page', async ({ page }) => {
  await page.goto('/bn');
  const intro = page.locator('#vc-intro');
  await expect(intro).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 5000 });
  // Refresh: same page, intro plays again: vector logo parts, the climbing hiker, light sweep and birds.
  await page.reload();
  await expect(page).toHaveURL(/\/bn$/);
  await expect(intro).toBeVisible();
  await expect(intro.locator('.vcl-letter')).toHaveCount(6);
  await expect(intro.locator('.vcl-hiker')).toHaveCount(1);
  await expect(intro.locator('.vcl-sheen')).toHaveCount(1);
  await expect(intro.locator('.vcl-bird')).toHaveCount(3);
  // At the end the logo flies into the header logo's place.
  await expect(page.locator('html')).toHaveClass(/vc-intro-flying/, { timeout: 5000 });
  await expect(intro).toBeHidden({ timeout: 5000 });
  await expect(page.locator('html')).not.toHaveClass(/vc-intro-flying/);
  // Moving inside the site does not replay it.
  await page.locator('header').getByRole('link', { name: 'গ্যালারি' }).first().click();
  await expect(page).toHaveURL(/\/bn\/gallery/);
  await expect(intro).toBeHidden();
});

test.describe('hero search', () => {
  test('tabs switch fields, travellers popover counts, and the search carries everything through', async ({ page }) => {
    await page.goto('/bn');
    const dock = page.getByRole('search');
    await expect(dock.getByRole('tab')).toHaveCount(6);
    await dock.getByRole('tab', { name: 'হাউসবোট' }).click();
    await expect(dock.getByText('হাওর / হাউসবোট')).toBeVisible();
    await dock.locator('#sd-p').click();
    await page.getByRole('button', { name: 'শিশু +' }).click();
    await page.getByRole('button', { name: 'প্রাপ্তবয়স্ক +' }).click();
    await page.getByRole('button', { name: 'ঠিক আছে' }).click();
    await expect(dock.locator('#sd-p')).toContainText('৩ প্রাপ্তবয়স্ক · ১ শিশু');
    await dock.getByRole('button', { name: 'খুঁজুন' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'খোঁজা হচ্ছে' })).toBeVisible();
    await expect(page).toHaveURL(/\/bn\/search\?.*type=houseboat/);
    expect(page.url()).toContain('adults=3');
    expect(page.url()).toContain('children=1');
    await expect(page.locator('main a[href^="/bn/houseboats/"]').first()).toBeVisible();
    await expect(page.locator('main a[href^="/tours/"]')).toHaveCount(0);
  });

  test('air ticket tab opens a pre-filled enquiry instead of fake results', async ({ page }) => {
    await page.goto('/bn');
    const dock = page.getByRole('search');
    await dock.getByRole('tab', { name: 'এয়ার টিকেট' }).click();
    await dock.locator('#sd-from').fill('ঢাকা');
    await dock.locator('#sd-q').fill('ব্যাংকক');
    await dock.getByRole('button', { name: 'দাম জানতে চাই' }).click();
    await expect(page).toHaveURL(/\/bn\/plan-trip\?.*service=air/);
    await expect(page.locator('#plan-dest')).toHaveValue('ঢাকা → ব্যাংকক');
    await expect(page.locator('#plan-msg')).toHaveValue(/এয়ার টিকেট/);
  });
});

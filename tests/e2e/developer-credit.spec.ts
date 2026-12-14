import { expect, test } from '@playwright/test';

test('footer keeps the copyright and opens the developer profile', async ({ page }) => {
  await page.goto('/bn');
  const credit = page.getByTestId('dev-credit');
  await expect(credit).toContainText('Sozib Hasan');
  await expect(page.getByRole('contentinfo')).toContainText('©');
  await credit.click();
  const dialog = page.getByRole('dialog', { name: /Sozib Hasan/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/8801750585959');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

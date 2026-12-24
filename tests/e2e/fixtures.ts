import { test as base, expect } from '@playwright/test';

/**
 * Every test turns the brand intro off (it plays on every page load) so it does not cover
 * the page, and hides the offer popup and the ERP booking alert popup (notifications.spec.ts turns that back on). Tests that check the intro itself use `base` from @playwright/test directly.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.addInitScript(() => {
      try { sessionStorage.setItem('vc-intro-off', '1'); sessionStorage.setItem('vc-popup-off', '1'); sessionStorage.setItem('vc-alerts-off', '1'); } catch {}
    });
    await provide(context);
  },
});
export { expect };

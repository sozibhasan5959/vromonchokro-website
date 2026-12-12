import { test as base, expect } from '@playwright/test';

/**
 * Every test runs as a returning visitor so the once-per-session brand intro does not cover
 * the page. Tests that check the intro itself use `base` from @playwright/test directly.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.addInitScript(() => {
      try { sessionStorage.setItem('vc-intro', '1'); } catch {}
    });
    await provide(context);
  },
});
export { expect };

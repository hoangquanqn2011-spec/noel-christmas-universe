import { expect, test } from '@playwright/test';

/**
 * The offline shell is a production feature, so this journey runs against the
 * built preview server on port 4174 (see playwright.config.ts) rather than the
 * Vite dev server, where the worker is intentionally never registered.
 */
test.use({ baseURL: 'http://127.0.0.1:4174' });

test('serves the app shell offline after a first visit', async ({ context, page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');

  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;

    await new Promise<void>((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      // clients.claim() may land between the check and the listener.
      if (navigator.serviceWorker.controller) resolve();
    });

    return registration.scope;
  });

  // A second online load routes the hashed assets through the worker so the
  // offline reload can serve them from the cache.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');

  await context.setOffline(true);
  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-ui="intro"]')).toBeVisible();
  await expect(page.locator('[data-enter-label]')).toBeVisible();

  await context.setOffline(false);
});

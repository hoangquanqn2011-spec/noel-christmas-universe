import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The install prompt, update notice and offline-ready status are production
 * features, so these journeys run against the built preview on port 4174.
 */
test.use({ baseURL: 'http://127.0.0.1:4174' });

const waitForReady = async (page: Page): Promise<void> => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
};

const readPwa = async (page: Page) => {
  const snapshot = await page.evaluate(() => window.__NOEL__?.pwa() ?? null);
  if (!snapshot) throw new Error('NOEL debug API is unavailable.');
  return snapshot;
};

const enterAndOpenSettings = async (page: Page) => {
  await page.locator('[data-action="enter"]').click();
  await expect(page.locator('[data-ui="intro"]')).toBeHidden();
  await page.locator('[data-action="settings"]').click();
  const dialog = page.locator('[data-ui="settings"]');
  await expect(dialog).toBeVisible();
  return dialog;
};

const dispatchInstallPrompt = async (
  page: Page,
  outcome: 'accepted' | 'dismissed',
): Promise<void> => {
  await page.evaluate((decision) => {
    const event = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      readonly userChoice: Promise<{ outcome: string; platform: string }>;
    };
    event.prompt = () => {
      const scope = window as Window & { __noelPromptCalls?: number };
      scope.__noelPromptCalls = (scope.__noelPromptCalls ?? 0) + 1;
      return Promise.resolve();
    };
    Object.defineProperty(event, 'userChoice', {
      value: Promise.resolve({ outcome: decision, platform: 'web' }),
    });
    window.dispatchEvent(event);
  }, outcome);
};

const seriousViolations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
};

test('reports the offline shell and reflects network changes in Settings', async ({
  context,
  page,
}) => {
  await waitForReady(page);
  await expect.poll(async () => (await readPwa(page)).offlineSupported).toBe(true);
  await expect.poll(async () => (await readPwa(page)).offlineReady, { timeout: 15_000 }).toBe(true);

  const dialog = await enterAndOpenSettings(page);
  const status = dialog.locator('[data-pwa-status]');
  await expect(status).toHaveAttribute('data-offline-ready', 'true');
  await expect(status).toHaveAttribute('data-online', 'true');
  await expect(status).toContainText('Trực tuyến');
  await expect(status).toContainText('Sẵn sàng chạy ngoại tuyến');
  await expect(dialog.locator('[data-pwa-install]')).toBeHidden();
  await expect(dialog.locator('[data-pwa-reload]')).toBeHidden();
  await expect(dialog.locator('[data-pwa-update]')).toBeHidden();

  await context.setOffline(true);
  await expect.poll(async () => (await readPwa(page)).online).toBe(false);
  await expect(status).toHaveAttribute('data-online', 'false');
  await expect(status).toContainText('Ngoại tuyến');
  await context.setOffline(false);
  await expect.poll(async () => (await readPwa(page)).online).toBe(true);
  await expect(status).toHaveAttribute('data-online', 'true');
});

test('installs from the browser prompt and reports the installed state', async ({ page }) => {
  await waitForReady(page);
  await expect.poll(async () => (await readPwa(page)).offlineReady, { timeout: 15_000 }).toBe(true);

  const dialog = await enterAndOpenSettings(page);
  const installButton = dialog.locator('[data-pwa-install]');
  const status = dialog.locator('[data-pwa-status]');
  await expect(installButton).toBeHidden();

  await dispatchInstallPrompt(page, 'dismissed');
  await expect.poll(async () => (await readPwa(page)).installable).toBe(true);
  await expect(installButton).toBeVisible();
  await expect(installButton).toHaveText('Cài ứng dụng');
  expect(await seriousViolations(page)).toEqual([]);

  await installButton.click();
  await expect.poll(async () => (await readPwa(page)).installable).toBe(false);
  expect((await readPwa(page)).installed).toBe(false);
  await expect(installButton).toBeHidden();

  await dispatchInstallPrompt(page, 'accepted');
  await expect(installButton).toBeVisible();
  await installButton.click();
  await expect.poll(async () => (await readPwa(page)).installed).toBe(true);
  await expect(installButton).toBeHidden();
  await expect(status).toHaveAttribute('data-installed', 'true');
  await expect(status).toContainText('Đang chạy như ứng dụng đã cài');
  await expect(
    page.locator('[data-ui="toast"]').filter({ hasText: 'Đã cài NOËL vào thiết bị.' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as Window & { __noelPromptCalls?: number }).__noelPromptCalls ?? 0,
    ),
  ).toBe(2);
});

test('offers a reload when a newer worker takes control', async ({ page }) => {
  await waitForReady(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect.poll(async () => (await readPwa(page)).offlineReady, { timeout: 15_000 }).toBe(true);
  await expect
    .poll(async () => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await page.evaluate(() => {
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  });
  await expect.poll(async () => (await readPwa(page)).updateReady).toBe(true);
  await expect(
    page.locator('[data-ui="toast"]').filter({ hasText: 'Đã có bản mới — mở Cài đặt để tải lại.' }),
  ).toBeVisible();

  const dialog = await enterAndOpenSettings(page);
  const status = dialog.locator('[data-pwa-status]');
  await expect(status).toHaveAttribute('data-update-ready', 'true');
  const update = dialog.locator('[data-pwa-update]');
  await expect(update).toBeVisible();
  await expect(update).toHaveText('Đã có phiên bản mới của NOËL.');
  const reload = dialog.locator('[data-pwa-reload]');
  await expect(reload).toBeVisible();
  await expect(reload).toHaveText('Tải lại để cập nhật');
  expect(await seriousViolations(page)).toEqual([]);

  const reloaded = page.waitForEvent('load');
  await reload.click();
  await reloaded;
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
});

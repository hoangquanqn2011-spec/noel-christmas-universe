import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const clearStorageOnce = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    try {
      if (window.sessionStorage.getItem('noel:test-storage-cleared') === '1') return;
      window.localStorage.clear();
      window.sessionStorage.setItem('noel:test-storage-cleared', '1');
    } catch {
      // Storage can be blocked in hardened browser profiles.
    }
  });
};

const enterUniverse = async (page: Page): Promise<void> => {
  await page.locator('[data-action="enter"]').click();
  await expect(page.locator('[data-ui="intro"]')).toBeHidden();
  await expect(page.locator('[data-ui="stage"]')).toBeVisible();
};

const readSnapshot = async (page: Page) => {
  const snapshot = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);

  if (!snapshot) throw new Error('NOEL debug API is unavailable.');
  return snapshot;
};

test.beforeEach(async ({ page }) => {
  await clearStorageOnce(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
});

test('shows the art-directed intro in Vietnamese', async ({ page }) => {
  await expect(page.locator('[data-ui="intro"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Một vũ trụ Giáng sinh' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bước vào vũ trụ' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');

  const snapshot = await readSnapshot(page);
  expect(snapshot.ready).toBe(true);
  expect(snapshot.locale).toBe('vi');
  expect(snapshot.introVisible).toBe(true);
});

test('enters the universe and exposes a WebGL2 stage', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await expect(page.getByRole('heading', { name: 'Vũ trụ đang thức giấc' })).toBeVisible();
  await expect(page.locator('[data-status-text]')).toContainText('WebGL2');
  await expect(page.locator('canvas#scene')).toBeVisible();

  const snapshot = await readSnapshot(page);
  expect(snapshot.introVisible).toBe(false);
  expect(snapshot.webglAvailable).toBe(true);
  expect(snapshot.quality.maxParticles).toBeGreaterThan(0);
});

test('switches to English and persists the choice', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="language"]').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'The universe is waking' })).toBeVisible();
  await expect(page.locator('[data-action="language"]')).toHaveText('VI');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Enter the universe' })).toBeVisible();
});

test('opens settings, changes quality and motion, and shows the performance HUD', async ({
  page,
}) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="settings"]').click();

  const dialog = page.locator('[data-ui="settings"]');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();

  const tierBadges: Record<string, string> = {
    low: 'LOW',
    balanced: 'BALANCED',
    high: 'HIGH',
    ultra: 'ULTRA',
    cinematic: 'CINEMATIC 2M',
  };
  await expect(dialog.locator('[data-tier-badge]')).toHaveText(
    tierBadges[before.quality.tier] ?? before.quality.tier.toUpperCase(),
  );

  const enabledTiers = await dialog
    .locator('[data-control="quality"] option:not([disabled])')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  const selectableTiers = enabledTiers.filter((tier) => tier !== 'auto');
  const targetTier = selectableTiers.includes('cinematic')
    ? 'cinematic'
    : (selectableTiers[selectableTiers.length - 1] ?? 'auto');
  const expectedTier = targetTier === 'auto' ? before.quality.tier : targetTier;

  await dialog.locator('[data-control="quality"]').selectOption(targetTier);
  if (targetTier === 'cinematic') {
    await expect(dialog.locator('[data-cinematic-warning]')).toBeVisible();
  }

  const afterQuality = await readSnapshot(page);
  expect(afterQuality.quality.tier).toBe(expectedTier);

  await dialog.locator('[data-motion="reduce"]').click();
  await expect(page.locator('.app-shell')).toHaveClass(/is-reduced-motion/);
  expect((await readSnapshot(page)).motion).toBe('reduce');

  await dialog.locator('[data-control="perf"]').check();
  await expect(page.locator('[data-ui="perf"]')).toBeVisible();
  await expect(page.locator('[data-perf="fps"]')).not.toHaveText('—', { timeout: 8_000 });

  await dialog.locator('[data-action="close-settings"]').click();
  await expect(dialog).toBeHidden();
});

test('dismisses the intro with the keyboard and traps focus', async ({ page }) => {
  await expect(page.locator('[data-ui="intro"]')).toBeVisible();

  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press('Tab');
    const focusInsideIntro = await page.evaluate(
      () => document.activeElement?.closest('.intro') !== null,
    );
    expect(focusInsideIntro).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(page.locator('[data-ui="intro"]')).toBeHidden();
});

test('respects prefers-reduced-motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await expect(page.locator('.app-shell')).toHaveClass(/is-reduced-motion/);
  expect((await readSnapshot(page)).motion).toBe('system');
});

test('has no serious accessibility violations in the intro and settings', async ({ page }) => {
  const introResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const introSerious = introResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(introSerious).toEqual([]);

  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="settings"]').click();
  await expect(page.locator('[data-ui="settings"]')).toBeVisible();

  const settingsResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const settingsSerious = settingsResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(settingsSerious).toEqual([]);
});

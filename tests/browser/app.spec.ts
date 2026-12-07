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

const enterClearing = async (page: Page): Promise<void> => {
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
  await expect(page.getByRole('heading', { name: /Một cây thông/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bước vào ánh sáng' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');

  const snapshot = await readSnapshot(page);
  expect(snapshot.ready).toBe(true);
  expect(snapshot.locale).toBe('vi');
  expect(snapshot.introVisible).toBe(true);
  expect(snapshot.selected).toBeNull();
});

test('enters the clearing and exposes a WebGL2 scene', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await enterClearing(page);
  await expect(page.getByRole('heading', { name: 'Một cây thông, bảy món quà' })).toBeVisible();
  await expect(page.locator('canvas#scene')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-webgl', 'on');

  const snapshot = await readSnapshot(page);
  expect(snapshot.introVisible).toBe(false);
  expect(snapshot.webglAvailable).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('selects gifts and the star from the keyboard', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.keyboard.press('1');

  const card = page.locator('[data-message-card]');
  await expect(card).toBeVisible();
  await expect(
    card.getByRole('heading', { name: 'Điều ấm áp nhất không nằm trong hộp quà.' }),
  ).toBeVisible();
  expect((await readSnapshot(page)).selected).toBe('ember');

  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  expect((await readSnapshot(page)).selected).toBeNull();

  await page.keyboard.press('0');
  await expect(card.getByRole('heading', { name: 'Điều ước không cần đúng chỗ.' })).toBeVisible();
  expect((await readSnapshot(page)).selected).toBe('star');
});

test('exposes every gift as a projected accessible control', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);

  const targets = page.locator('[data-target]');
  await expect(targets).toHaveCount(8);

  const ember = page.locator('[data-target="ember"]');
  await expect(ember).toBeVisible({ timeout: 20_000 });
  await expect(ember).toHaveAttribute('aria-label', 'Mở món quà 01: Than hồng');
  await expect(ember).toHaveAttribute('aria-pressed', 'false');

  await ember.click();
  await expect(ember).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-message-card]')).toBeVisible();
  expect((await readSnapshot(page)).selected).toBe('ember');

  await page.locator('[data-message-close]').click();
  await expect(page.locator('[data-message-card]')).toBeHidden();
  await expect(ember).toHaveAttribute('aria-pressed', 'false');
});

test('switches to English and persists the choice', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.locator('[data-action="language"]').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'One tree, seven gifts' })).toBeVisible();
  await expect(page.locator('[data-action="language"]')).toHaveText('VI');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Step into the light' })).toBeVisible();
});

test('opens settings, changes quality and motion, and shows the performance HUD', async ({
  page,
}) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.locator('[data-action="settings"]').click();

  const dialog = page.locator('[data-ui="settings"]');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();

  const enabledTiers = await dialog
    .locator('[data-quality] option:not([disabled])')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  const selectableTiers = enabledTiers.filter((tier) => tier !== 'auto' && tier !== 'cinematic');
  const targetTier = selectableTiers.includes('high')
    ? 'high'
    : (selectableTiers[selectableTiers.length - 1] ?? 'auto');

  await dialog.locator('[data-quality]').selectOption(targetTier);
  await expect
    .poll(async () => (await readSnapshot(page)).quality.tier)
    .toBe(targetTier === 'auto' ? before.quality.tier : targetTier);
  await expect(dialog.locator('[data-quality-warning]')).toBeHidden();

  await dialog.locator('[data-motion="reduce"]').click();
  expect((await readSnapshot(page)).motion).toBe('reduce');
  const hintDuration = await page
    .locator('.target-hint')
    .evaluate((element) => getComputedStyle(element).animationDuration);
  expect(Number.parseFloat(hintDuration)).toBeLessThan(0.01);

  await dialog.locator('[data-perf-toggle]').check();
  await expect(page.locator('[data-perf-panel]')).toBeVisible();
  await expect(page.locator('[data-perf="fps"]')).not.toHaveText('—', { timeout: 10_000 });
  await expect(page.locator('[data-perf="focus"]')).not.toHaveText('—');

  await dialog.locator('[data-settings-close]').click();
  await expect(dialog).toBeHidden();
});

test('warns when CINEMATIC 2M is selected on capable hardware', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');
  test.skip(
    !['high', 'ultra'].includes(before.quality.tier),
    'This browser does not recommend a hardware tier; the cinematic tier is not exercised here.',
  );

  await enterClearing(page);
  await page.locator('[data-action="settings"]').click();

  const dialog = page.locator('[data-ui="settings"]');
  await dialog.locator('[data-quality]').selectOption('cinematic');
  await expect(dialog.locator('[data-quality-warning]')).toBeVisible();
  await expect.poll(async () => (await readSnapshot(page)).quality.tier).toBe('cinematic');
});

test('dismisses the intro with the keyboard and keeps focus inside', async ({ page }) => {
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

  await enterClearing(page);
  expect((await readSnapshot(page)).motion).toBe('system');

  const hintDuration = await page
    .locator('.target-hint')
    .evaluate((element) => getComputedStyle(element).animationDuration);
  expect(Number.parseFloat(hintDuration)).toBeLessThan(0.01);
});

test('has no serious accessibility violations in intro, scene, message and settings', async ({
  page,
}) => {
  const introResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const introSerious = introResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(introSerious).toEqual([]);

  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);

  const stageResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const stageSerious = stageResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(stageSerious).toEqual([]);

  await page.keyboard.press('2');
  await expect(page.locator('[data-message-card]')).toBeVisible();

  const messageResults = await new AxeBuilder({ page })
    .include('[data-message-card]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const messageSerious = messageResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(messageSerious).toEqual([]);

  await page.keyboard.press('Escape');
  await page.locator('[data-action="settings"]').click();
  await expect(page.locator('[data-ui="settings"]')).toBeVisible();

  const settingsResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const settingsSerious = settingsResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(settingsSerious).toEqual([]);
});

test('keeps the projected targets reachable on mobile', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await page.setViewportSize({ width: 390, height: 844 });
  await enterClearing(page);

  const star = page.locator('[data-target="star"]');
  await expect(star).toBeVisible({ timeout: 20_000 });
  await star.click();
  await expect(page.getByRole('heading', { name: 'Điều ước không cần đúng chỗ.' })).toBeVisible();
  expect((await readSnapshot(page)).selected).toBe('star');

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(serious).toEqual([]);
});

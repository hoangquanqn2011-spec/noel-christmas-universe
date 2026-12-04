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
  await expect(page.getByRole('heading', { name: 'Cây thông ánh sáng' })).toBeVisible();
  await expect(page.locator('[data-status-text]')).toContainText('WebGL2');
  await expect(page.locator('canvas#scene')).toBeVisible();
  await expect(page.locator('[data-state="tree"]')).toHaveAttribute('aria-pressed', 'true');

  const snapshot = await readSnapshot(page);
  expect(snapshot.introVisible).toBe(false);
  expect(snapshot.webglAvailable).toBe(true);
  expect(snapshot.quality.maxParticles).toBeGreaterThan(0);
});

test('completes four accessible worlds and conducts the bilingual finale', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="journey-mode"]').click();

  const journey = page.locator('[data-journey-overlay]');
  await expect(journey).toBeVisible();
  await expect(journey).toHaveAttribute('data-stage', 'tree-hub');
  await expect(page.locator('[data-state="tree"]')).toBeDisabled();
  await expect(page.locator('[data-ui="state-rail"]')).toBeHidden();
  await expect(page.locator('[data-ui="environment-rail"]')).toBeHidden();
  await expect(page.locator('[data-stage-journey-progress]')).toHaveText('0/4 thế giới');

  const accessibility = await new AxeBuilder({ page }).include('[data-journey-overlay]').analyze();
  expect(accessibility.violations).toEqual([]);

  await journey.locator('[data-world="golden"]').click();
  await expect(journey).toHaveAttribute('data-stage', 'anchor-converge');
  await expect(journey).toHaveAttribute('data-stage', 'gift-converge', { timeout: 2000 });
  await expect.poll(async () => (await readSnapshot(page)).particles?.state).toBe('gift');
  await journey.getByRole('button', { name: 'Mở cổng ánh sáng' }).click();
  await expect(journey).toHaveAttribute('data-stage', 'world-explore');
  await journey.getByRole('button', { name: 'Mở thông điệp' }).click();
  await expect(journey).toHaveAttribute('data-stage', 'message-revealed');
  await expect(journey.getByRole('heading', { name: 'Điều dịu dàng vẫn ở lại' })).toBeVisible();
  const initialClarity = await journey.locator('[data-journey-card]').getAttribute('data-clarity');
  expect(initialClarity).not.toBeNull();
  expect(Number(initialClarity)).toBeLessThan(1);
  await journey.getByRole('button', { name: 'Làm rõ thông điệp' }).click();

  for (const [index, world] of ['frozen', 'classic', 'cyber'].entries()) {
    await expect(journey.locator('[data-journey-card]')).toHaveAttribute('data-clarity', '1.00');
    await journey.getByRole('button', { name: 'Tiếp tục đến thế giới kế tiếp' }).click();
    await expect(journey).toHaveAttribute('data-stage', 'world-explore');
    await expect.poll(async () => (await readSnapshot(page)).environment.id).toBe(world);
    await journey.getByRole('button', { name: 'Mở thông điệp' }).click();
    await expect(journey).toHaveAttribute('data-stage', 'message-revealed');

    if (index < 2) {
      await journey.getByRole('button', { name: 'Làm rõ thông điệp' }).click();
    }
  }

  await expect(journey.getByRole('button', { name: 'Làm rõ thông điệp' })).toBeVisible();
  await journey.getByRole('button', { name: 'Làm rõ thông điệp' }).click();
  await expect(page.locator('[data-stage-journey-progress]')).toHaveText('4/4 thế giới');
  await journey.getByRole('button', { name: 'Bước vào Cái Kết Ánh Sáng' }).click();
  await expect(journey).toHaveAttribute('data-stage', 'grand-finale');
  await expect(
    journey.getByRole('heading', { name: 'Chúc bạn một mùa Giáng sinh an lành' }),
  ).toBeVisible({ timeout: 6000 });

  await page.locator('[data-action="language"]').click();
  await expect(
    journey.getByRole('heading', { name: 'Wishing you a peaceful Christmas' }),
  ).toBeVisible();
  await expect(journey.getByRole('button', { name: 'Free play (Sandbox)' })).toBeVisible({
    timeout: 6000,
  });
  await journey.getByRole('button', { name: 'Free play (Sandbox)' }).click();
  await expect(journey).toBeHidden();
  await expect(page.locator('[data-state="tree"]')).toBeEnabled();
});

test('reveals tree anchors as keyboard-operable 3D world controls', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="journey-mode"]').click();

  const anchors = page.locator('[data-journey-anchor-field]');
  await expect(anchors).toBeVisible();
  await expect(anchors.getByRole('button')).toHaveCount(4);
  await expect(anchors.getByRole('button', { name: /Cyber/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  const frozenAnchor = anchors.getByRole('button', { name: /Băng giá/ });
  await frozenAnchor.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(frozenAnchor).toBeFocused();
  const focusOutline = await anchors
    .getByRole('button', { name: /Băng giá/ })
    .evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(focusOutline).not.toBe('none');
});

test('respects the in-app reduced-motion setting in Journey mode', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="settings"]').click();
  await page.locator('[data-motion="reduce"]').click();
  await page.locator('[data-action="close-settings"]').click();
  await page.locator('[data-action="journey-mode"]').click();

  await expect(page.locator('html')).toHaveClass(/is-reduced-motion/);
  const animationName = await page
    .locator('.journey-anchor')
    .first()
    .evaluate((element) => getComputedStyle(element, '::before').animationName);
  expect(animationName).toBe('none');
});

test('switches to English and persists the choice', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.locator('[data-action="language"]').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Tree of light' })).toBeVisible();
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
  const selectableTiers = enabledTiers.filter((tier) => tier !== 'auto' && tier !== 'cinematic');
  const targetTier = selectableTiers.includes('high')
    ? 'high'
    : (selectableTiers[selectableTiers.length - 1] ?? 'auto');
  const expectedTier = targetTier === 'auto' ? before.quality.tier : targetTier;

  await dialog.locator('[data-control="quality"]').selectOption(targetTier);
  // CINEMATIC has its own journey; here the warning must stay hidden.
  await expect(dialog.locator('[data-cinematic-warning]')).toBeHidden();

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

test('warns when CINEMATIC 2M is selected on capable hardware', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');
  test.skip(
    !['high', 'ultra'].includes(before.quality.tier),
    'This browser does not recommend a hardware tier; the cinematic journey is not exercised here.',
  );

  await enterUniverse(page);
  await page.locator('[data-action="settings"]').click();

  const dialog = page.locator('[data-ui="settings"]');
  await dialog.locator('[data-control="quality"]').selectOption('cinematic');
  await expect(dialog.locator('[data-cinematic-warning]')).toBeVisible();
  await expect.poll(async () => (await readSnapshot(page)).quality.tier).toBe('cinematic');
});

test('switches particle states from the rail and the keyboard', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);

  await page.locator('[data-state="galaxy"]').click();
  await expect(page.locator('[data-state="galaxy"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Thiên hà mùa đông' })).toBeVisible();

  await expect
    .poll(async () => (await readSnapshot(page)).particles?.state, { timeout: 8_000 })
    .toBe('galaxy');
  await expect
    .poll(async () => (await readSnapshot(page)).particles?.ready, { timeout: 8_000 })
    .toBe(true);

  const galaxy = await readSnapshot(page);
  expect(galaxy.particles?.count ?? 0).toBeGreaterThan(0);
  expect(galaxy.particles?.supported).toBe(true);

  await page.keyboard.press('7');
  await expect(page.locator('[data-state="gift"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Món quà đêm Giáng sinh' })).toBeVisible();
  await expect
    .poll(async () => (await readSnapshot(page)).particles?.state, { timeout: 8_000 })
    .toBe('gift');
});

test('rebuilds particle targets on quality changes without leaking textures', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');
  test.skip(!before.particles?.supported, 'Float render targets are unavailable.');

  const settleState = async (state: 'tree' | 'galaxy') => {
    await page.locator(`[data-state="${state}"]`).click();
    await expect
      .poll(async () => (await readSnapshot(page)).particles?.state, { timeout: 8_000 })
      .toBe(state);
    await expect
      .poll(async () => (await readSnapshot(page)).particles?.targetPending, { timeout: 8_000 })
      .toBe(false);
    await expect
      .poll(async () => (await readSnapshot(page)).particles?.morph, { timeout: 8_000 })
      .toBe(0);
  };

  await enterUniverse(page);
  await expect
    .poll(async () => (await readSnapshot(page)).particles?.ready, { timeout: 8_000 })
    .toBe(true);

  // Touch every render target once so the texture count is comparable later.
  await settleState('galaxy');
  await settleState('tree');
  const initialTextures = (await readSnapshot(page)).particles?.textures ?? 0;
  expect(initialTextures).toBeGreaterThan(0);

  await page.locator('[data-action="settings"]').click();

  const dialog = page.locator('[data-ui="settings"]');
  const select = dialog.locator('[data-control="quality"]');
  const initialTier = before.quality.tier;

  await select.selectOption('low');
  await expect.poll(async () => (await readSnapshot(page)).quality.tier).toBe('low');
  await select.selectOption(initialTier);
  await expect.poll(async () => (await readSnapshot(page)).quality.tier).toBe(initialTier);
  await expect
    .poll(async () => (await readSnapshot(page)).particles?.count ?? 0, { timeout: 8_000 })
    .toBe(before.quality.maxParticles);

  await dialog.locator('[data-action="close-settings"]').click();
  await expect(dialog).toBeHidden();

  await settleState('galaxy');
  await settleState('tree');

  const after = await readSnapshot(page);
  expect(after.particles?.textures).toBe(initialTextures);
  expect(after.particles?.count).toBe(after.quality.maxParticles);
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

  const stageResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const stageSerious = stageResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(stageSerious).toEqual([]);

  await page.locator('[data-action="settings"]').click();
  await expect(page.locator('[data-ui="settings"]')).toBeVisible();

  const settingsResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const settingsSerious = settingsResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(settingsSerious).toEqual([]);
});

test('switches worlds from the rail, crossfades and retints the UI', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await expect(page.locator('.environment-button[data-world="golden"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(before.environment.id).toBe('golden');

  await page.locator('.environment-button[data-world="cyber"]').click();

  await expect(page.locator('.environment-button[data-world="cyber"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.environment-button[data-world="golden"]')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(page.getByRole('heading', { name: 'Cây thông ánh sáng' })).toBeVisible();
  await expect(page.locator('[data-stage-phase]')).toContainText('Cyber');
  await expect(page.locator('[data-stage-subtitle]')).toContainText('cyan');
  await expect(page.locator('html')).toHaveAttribute('data-environment', 'cyber');

  // The crossfade is wall-clock bound; 1.2 s plus slack must be enough.
  await expect
    .poll(async () => (await readSnapshot(page)).environment.progress, { timeout: 5_000 })
    .toBe(1);
  await expect
    .poll(async () => (await readSnapshot(page)).environment.id, { timeout: 5_000 })
    .toBe('cyber');

  // Registered colour properties compute as rgb() and interpolate over 1.2 s.
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--gold').trim(),
        ),
      { timeout: 5_000 },
    )
    .toBe('rgb(98, 231, 255)');

  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#030208');
});

test('cycles worlds with the E key and persists the last one across reloads', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  await page.keyboard.press('e');

  await expect(page.locator('.environment-button[data-world="frozen"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect
    .poll(async () => (await readSnapshot(page)).environment.id, { timeout: 5_000 })
    .toBe('frozen');

  await page.keyboard.press('e');
  await expect
    .poll(async () => (await readSnapshot(page)).environment.id, { timeout: 5_000 })
    .toBe('classic');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');

  const reloaded = await readSnapshot(page);
  expect(reloaded.environment.id).toBe('classic');

  await enterUniverse(page);
  await expect(page.locator('.environment-button[data-world="classic"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('[data-stage-phase]')).toContainText('Cổ điển');
  await expect(page.locator('html')).toHaveAttribute('data-environment', 'classic');
});

test('keeps the environment rail reachable and axe-clean on mobile', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await page.setViewportSize({ width: 390, height: 844 });
  await enterUniverse(page);

  const frozen = page.locator('.environment-button[data-world="frozen"]');
  await expect(frozen).toBeVisible();
  await frozen.scrollIntoViewIfNeeded();
  await frozen.click();
  await expect(frozen).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => (await readSnapshot(page)).environment.id, { timeout: 5_000 })
    .toBe('frozen');

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(serious).toEqual([]);
});

test('switches all four worlds without allocating GPU resources', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');
  test.skip(!before.particles?.supported, 'Float render targets are unavailable.');

  await enterUniverse(page);
  await expect
    .poll(async () => (await readSnapshot(page)).particles?.ready, { timeout: 8_000 })
    .toBe(true);

  const initial = await readSnapshot(page);
  const initialTextures = initial.particles?.textures ?? 0;
  const initialPrograms = initial.particles?.programs ?? 0;
  const initialGeometries = initial.particles?.geometries ?? 0;
  expect(initialTextures).toBeGreaterThan(0);

  for (const environment of ['frozen', 'classic', 'cyber', 'golden'] as const) {
    await page.locator(`.environment-button[data-world="${environment}"]`).click();
    await expect
      .poll(async () => (await readSnapshot(page)).environment.id, { timeout: 8_000 })
      .toBe(environment);
    await expect
      .poll(async () => (await readSnapshot(page)).environment.progress, { timeout: 8_000 })
      .toBe(1);
  }

  const after = await readSnapshot(page);
  expect(after.environment.id).toBe('golden');
  expect(after.particles?.textures).toBe(initialTextures);
  expect(after.particles?.programs).toBe(initialPrograms);
  expect(after.particles?.geometries).toBe(initialGeometries);
});

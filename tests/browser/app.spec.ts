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

const passageOverlay = (page: Page) => page.locator('[data-passage]');
const messageCard = (page: Page) => page.locator('[data-message-card]');

const skipPassage = async (page: Page): Promise<void> => {
  await page.evaluate(() => window.__NOEL__?.skipPassage());
};

const holdPassage = async (page: Page, hold = true): Promise<void> => {
  await page.evaluate((value) => window.__NOEL__?.holdPassage(value), hold);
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
  await expect(page.getByRole('heading', { name: 'Một cây thông, bảy thế giới' })).toBeVisible();
  await expect(page.locator('canvas#scene')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-webgl', 'on');

  const snapshot = await readSnapshot(page);
  expect(snapshot.introVisible).toBe(false);
  expect(snapshot.webglAvailable).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('recovers from a lost WebGL context without reloading', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await holdPassage(page);
  await page.keyboard.press('1');
  await skipPassage(page);
  await expect(
    messageCard(page).getByRole('heading', { name: 'Điều ấm áp nhất không nằm trong hộp quà.' }),
  ).toBeVisible();
  await expect
    .poll(async () => (await readSnapshot(page)).world.mix, { timeout: 10_000 })
    .toBeGreaterThan(0.9);
  const beforeLoss = await readSnapshot(page);

  const supported = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas#scene');
    const gl = canvas?.getContext('webgl2');
    const extension = gl?.getExtension('WEBGL_lose_context');
    if (!extension) return false;
    // Keep the extension object alive; getContext() can return null while lost.
    (window as unknown as { __noelLoseContext?: WEBGL_lose_context }).__noelLoseContext = extension;
    extension.loseContext();
    return true;
  });
  test.skip(!supported, 'WEBGL_lose_context is unavailable in this browser.');

  await expect(
    page.locator('[data-ui="toast"]', { hasText: 'Kết nối đồ họa bị gián đoạn' }).first(),
  ).toBeVisible();

  await page.evaluate(() => {
    const extension = (window as unknown as { __noelLoseContext?: WEBGL_lose_context })
      .__noelLoseContext;
    extension?.restoreContext();
  });

  await expect(
    page.locator('[data-ui="toast"]', { hasText: 'Đã khôi phục kết nối đồ họa' }).first(),
  ).toBeVisible({ timeout: 15_000 });

  await expect
    .poll(async () => (await readSnapshot(page)).frames, { timeout: 15_000 })
    .toBeGreaterThan(beforeLoss.frames + 1);

  const restoredContext = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas#scene');
    return canvas?.getContext('webgl2')?.isContextLost() === false;
  });
  expect(restoredContext).toBe(true);

  const after = await readSnapshot(page);
  expect(after.webglAvailable).toBe(true);
  expect(after.memory.geometries).toBeGreaterThan(0);
  expect(after.passage).toMatchObject({ gift: 'ember', phase: 'arrived' });
  expect(after.world.id).toBe('ember');
  await expect(
    messageCard(page).getByRole('heading', { name: 'Điều ấm áp nhất không nằm trong hộp quà.' }),
  ).toBeVisible();
});

test('keeps GPU resources stable across a full seven-world visit', async ({ page }) => {
  // Two cycles through all seven stages on software WebGL need more headroom
  // than a single-world journey.
  test.setTimeout(240_000);
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  // Reduced motion cuts straight to each stage, so every world is drawn in a
  // deterministic frame. Abort scenery requests to keep the procedural
  // fallback stable for the whole measurement, and shrink the viewport: GPU
  // resource counts do not depend on resolution, but software WebGL is
  // fill-rate bound and would otherwise time out in CI.
  await page.setViewportSize({ width: 640, height: 400 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/scenery/**', (route) => route.abort());
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');

  const reloaded = await readSnapshot(page);
  test.skip(!reloaded.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await holdPassage(page);

  const giftIds = ['ember', 'pine', 'ivory', 'midnight', 'gilded', 'plum', 'frost'] as const;
  const visitAllWorlds = async (): Promise<void> => {
    for (let index = 0; index < giftIds.length; index += 1) {
      const start = await readSnapshot(page);
      // A signed-digit switch goes straight from one gift to the next (the
      // first cycle starts from the clearing), avoiding an extra close/open
      // transition per world.
      await page.keyboard.press(String(index + 1));
      await skipPassage(page);
      await expect
        .poll(
          async () => {
            const snapshot = await readSnapshot(page);
            return (
              snapshot.world.id === giftIds[index] &&
              snapshot.world.mix > 0.9 &&
              snapshot.passage.gift === giftIds[index] &&
              snapshot.passage.phase === 'arrived' &&
              snapshot.frames > start.frames
            );
          },
          { timeout: 30_000 },
        )
        .toBe(true);
    }
  };

  // The first cycle uploads each hidden world's geometry when it is first
  // drawn. The second cycle must not grow the counters further.
  await visitAllWorlds();
  const warm = await readSnapshot(page);
  await visitAllWorlds();
  const after = await readSnapshot(page);
  expect(after.frames).toBeGreaterThan(warm.frames);
  expect(after.memory.geometries).toBe(warm.memory.geometries);
  expect(after.memory.textures).toBe(warm.memory.textures);

  // Stepping back out to the clearing must keep the same counters: hidden
  // stages stay resident instead of being disposed and re-uploaded.
  await page.keyboard.press('Escape');
  await expect
    .poll(
      async () => {
        const snapshot = await readSnapshot(page);
        return (
          snapshot.world.id === null && snapshot.world.mix < 0.05 && snapshot.frames > after.frames
        );
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  const cleared = await readSnapshot(page);
  expect(cleared.memory.geometries).toBe(after.memory.geometries);
  expect(cleared.memory.textures).toBe(after.memory.textures);
});

test('reports which realis pipeline the build is using', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);

  // CI builds do not provision the CC0 scenery, so this asserts the shape of
  // the report, not that the files are present. A deployment that forgot
  // `npm run setup:scenery` shows `hdri: false` here and in the benchmark.
  const realis = (await readSnapshot(page)).realis;
  expect(typeof realis.hdri).toBe('boolean');
  expect(typeof realis.snowMaps).toBe('boolean');
  expect(typeof realis.barkMaps).toBe('boolean');
  expect(typeof realis.stoneMaps).toBe('boolean');
  expect(typeof realis.fabricMaps).toBe('boolean');
  expect(typeof realis.rockModel).toBe('boolean');
  expect(typeof realis.shadows).toBe('boolean');
  expect(realis.toneMapping).toBe('agx');

  // No scenery means no texture maps either; the procedural look must self-report.
  if (!realis.hdri) {
    expect(realis.snowMaps).toBe(false);
    expect(realis.barkMaps).toBe(false);
    expect(realis.stoneMaps).toBe(false);
    expect(realis.fabricMaps).toBe(false);
    expect(realis.rockModel).toBe(false);
  }
});

test('selects gifts and the star from the keyboard', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await holdPassage(page);
  await page.keyboard.press('1');

  const card = messageCard(page);
  await expect(passageOverlay(page)).toBeVisible();
  await expect(card).toBeHidden();
  const travelling = (await readSnapshot(page)).passage;
  expect(travelling.gift).toBe('ember');
  expect(['opening', 'travelling']).toContain(travelling.phase);

  await skipPassage(page);
  await expect(passageOverlay(page)).toBeHidden();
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

  await holdPassage(page);
  await ember.click();
  await expect(ember).toHaveAttribute('aria-pressed', 'true');
  await expect(passageOverlay(page)).toBeVisible();
  // The overlay is deliberately short; skip the animation stability wait.
  await page.locator('[data-passage-skip]').click({ force: true });
  await expect(messageCard(page)).toBeVisible();
  expect((await readSnapshot(page)).selected).toBe('ember');

  await page.locator('[data-message-close]').click();
  await expect(messageCard(page)).toBeHidden();
  await expect(ember).toHaveAttribute('aria-pressed', 'false');
});

test('carries every gift through its own passage to its message', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  const worlds = [
    ['ember', 'Lò sưởi than hồng', 'Điều ấm áp nhất không nằm trong hộp quà.'],
    ['pine', 'Rừng thông tĩnh', 'Một mùa sinh ra từ đất.'],
    ['ivory', 'Phòng khách ngà', 'Những gì còn nguyên vẹn.'],
    ['midnight', 'Đêm sao băng', 'Bầu trời phía trên bạn.'],
    ['gilded', 'Giờ vàng', 'Ánh sáng không cần phô bày.'],
    ['plum', 'Vườn mận', 'Điều bạn chưa nói.'],
    ['frost', 'Cửa kính băng', 'Sự tĩnh lặng sau tuyết.'],
  ] as const;

  await enterClearing(page);

  for (let index = 0; index < worlds.length; index += 1) {
    const [id, world, title] = worlds[index]!;
    await holdPassage(page);
    await page.keyboard.press(String(index + 1));

    await expect(passageOverlay(page)).toBeVisible();
    await expect(page.locator('[data-passage-world]')).toHaveText(world);
    await expect(page.locator('[data-passage-eyebrow]')).toContainText('MÓN QUÀ');
    await expect(messageCard(page)).toBeHidden();
    expect((await readSnapshot(page)).passage.gift).toBe(id);

    await skipPassage(page);
    await expect(passageOverlay(page)).toBeHidden();
    await expect(messageCard(page).getByRole('heading', { name: title })).toBeVisible();
    expect((await readSnapshot(page)).passage).toMatchObject({ gift: id, phase: 'arrived' });

    await page.keyboard.press('Escape');
    await expect(messageCard(page)).toBeHidden();
  }
});

test('dresses the clearing as the Ember Hearth, then settles it back', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await holdPassage(page);
  await page.keyboard.press('1');
  await skipPassage(page);
  await expect(
    messageCard(page).getByRole('heading', { name: 'Điều ấm áp nhất không nằm trong hộp quà.' }),
  ).toBeVisible();

  await expect
    .poll(async () => (await readSnapshot(page)).world.mix, { timeout: 10_000 })
    .toBeGreaterThan(0.9);

  const hearth = (await readSnapshot(page)).world;
  expect(hearth.id).toBe('ember');
  expect(hearth.props).toBeGreaterThan(0);
  expect(hearth.light).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect
    .poll(async () => (await readSnapshot(page)).world.mix, { timeout: 10_000 })
    .toBeLessThan(0.05);
  expect((await readSnapshot(page)).world).toMatchObject({ id: null, props: 0, light: 0 });
});

test('dresses each gift with its own authored world', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await holdPassage(page);

  const journey: readonly (readonly [string, string])[] = [
    ['1', 'ember'],
    ['2', 'pine'],
    ['3', 'ivory'],
    ['4', 'midnight'],
    ['5', 'gilded'],
    ['6', 'plum'],
    ['7', 'frost'],
  ];

  for (const [key, id] of journey) {
    await page.keyboard.press(key);
    await skipPassage(page);

    await expect
      .poll(async () => (await readSnapshot(page)).world.id, { timeout: 10_000 })
      .toBe(id);
    await expect
      .poll(async () => (await readSnapshot(page)).world.mix, { timeout: 10_000 })
      .toBeGreaterThan(0.9);

    const world = (await readSnapshot(page)).world;
    expect(world.props).toBeGreaterThan(0);
    expect(world.light).toBeGreaterThan(0);

    await page.keyboard.press('Escape');
    await expect
      .poll(async () => (await readSnapshot(page)).passage.gift, { timeout: 10_000 })
      .toBeNull();
  }

  // The outgoing world fades over ~520 ms after the passage closes; wait for
  // it to settle instead of racing the fade on a loaded runner.
  await expect
    .poll(async () => (await readSnapshot(page)).world, { timeout: 10_000 })
    .toMatchObject({ id: null, mix: 0, props: 0, light: 0 });
});

test('skips the journey with Escape before revealing the message', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await holdPassage(page);
  await page.keyboard.press('5');
  await expect(passageOverlay(page)).toBeVisible();
  await expect(messageCard(page)).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(passageOverlay(page)).toBeHidden();
  await expect(
    messageCard(page).getByRole('heading', { name: 'Ánh sáng không cần phô bày.' }),
  ).toBeVisible();
  expect((await readSnapshot(page)).passage).toMatchObject({ gift: 'gilded', phase: 'arrived' });
});

test('reveals the message immediately under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.keyboard.press('6');

  await expect(passageOverlay(page)).toBeHidden();
  await expect(
    messageCard(page).getByRole('heading', { name: 'Điều bạn chưa nói.' }),
  ).toBeVisible();
  expect((await readSnapshot(page)).passage).toMatchObject({
    gift: 'plum',
    phase: 'arrived',
    progress: 1,
  });
});

test('switches to English and persists the choice', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.locator('[data-action="language"]').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'One tree, seven worlds' })).toBeVisible();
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
  await expect(page.locator('[data-perf="governor"]')).not.toHaveText('—');
  await expect(page.locator('[data-perf="focus"]')).not.toHaveText('—');

  await dialog.locator('[data-settings-close]').click();
  await expect(dialog).toBeHidden();
});

test('enables procedural audio, shows the volume control and persists it', async ({ page }) => {
  await enterClearing(page);
  await page.locator('[data-action="settings"]').click();

  const dialog = page.locator('[data-ui="settings"]');
  await expect(dialog).toBeVisible();

  const sound = dialog.locator('[data-sound-toggle]');
  const volumeRow = dialog.locator('[data-volume-row]');
  await expect(sound).not.toBeChecked();
  await expect(volumeRow).toBeHidden();

  await sound.check();
  await expect(volumeRow).toBeVisible();
  await expect.poll(async () => (await readSnapshot(page)).audio.enabled).toBe(true);
  // The click is a user gesture, so the context is allowed to run.
  await expect
    .poll(async () => (await readSnapshot(page)).audio.context, { timeout: 10_000 })
    .toBe('running');

  await dialog.locator('[data-volume]').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '40';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(dialog.locator('[data-volume-value]')).toHaveText('40%');
  expect((await readSnapshot(page)).audio.volume).toBeCloseTo(0.4, 2);

  // Settings are persisted: a reload restores sound on without a new consent.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const restored = await readSnapshot(page);
  expect(restored.audio.enabled).toBe(true);
  expect(restored.audio.volume).toBeCloseTo(0.4, 2);

  // Turning it off suspends the context after the fade, never leaving it running.
  await enterClearing(page);
  await expect
    .poll(async () => (await readSnapshot(page)).audio.context, { timeout: 10_000 })
    .toBe('running');
  await page.locator('[data-action="settings"]').click();
  await dialog.locator('[data-sound-toggle]').uncheck();
  await expect
    .poll(async () => (await readSnapshot(page)).audio.context, { timeout: 10_000 })
    .toBe('suspended');
});

test('governor adapts resolution on slow samples and keeps manual tiers', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);

  // Auto mode resolves to the device's starting tier (LOW on software WebGL,
  // HIGH on the reference GPU); sustained slow samples drive the full scale
  // grid and, where possible, step the tier down through the real runtime.
  await page.evaluate(() => window.__NOEL__?.setQuality('auto'));
  await expect.poll(async () => (await readSnapshot(page)).quality.mode).toBe('auto');

  const slowSample = { fps: 22, p95FrameMs: 45 };
  // 4 warm-up + 4 scale steps + tier steps, each separated by the 8-sample
  // cooldown; 60 samples reach the 0.5× floor and LOW from any starting tier.
  const slowSamples = Array.from({ length: 60 }, () => slowSample);
  const reduced = await page.evaluate((samples) => {
    const api = window.__NOEL__;
    if (!api) throw new Error('NOEL debug API is unavailable.');
    return api.injectPerf(samples);
  }, slowSamples);
  expect(reduced.mode).toBe('auto');
  expect(reduced.tier).toBe('low');
  expect(reduced.scale).toBe(0.5);
  expect(reduced.scaleDowns).toBe(4);

  // Manual selection resets the governor to full resolution and is never
  // rewritten by slow frames: only the render scale may adapt.
  await page.evaluate(() => window.__NOEL__?.setQuality('low'));
  await expect.poll(async () => (await readSnapshot(page)).quality.mode).toBe('low');
  const manual = await page.evaluate((samples) => {
    const api = window.__NOEL__;
    if (!api) throw new Error('NOEL debug API is unavailable.');
    return api.injectPerf(samples);
  }, slowSamples);
  expect(manual.mode).toBe('low');
  expect(manual.tier).toBe('low');
  expect(manual.tierDowngrades).toBe(0);
  expect(manual.scale).toBe(0.5);

  const snapshot = await readSnapshot(page);
  expect(snapshot.governor.tier).toBe('low');
  expect(snapshot.quality.mode).toBe('low');
  expect(await page.evaluate(() => window.__NOEL__?.governor().mode)).toBe('low');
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

  await holdPassage(page);
  await page.keyboard.press('2');
  await expect(passageOverlay(page)).toBeVisible();
  await expect(messageCard(page)).toBeHidden();

  const passageResults = await new AxeBuilder({ page })
    .include('[data-passage]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const passageSerious = passageResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(passageSerious).toEqual([]);

  await skipPassage(page);
  await expect(messageCard(page)).toBeVisible();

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

test('opens a shared gift link directly and mirrors the world in the URL', async ({ page }) => {
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await page.goto('/?gift=ivory');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-ui="intro"]')).toBeHidden();

  await expect.poll(async () => (await readSnapshot(page)).selected).toBe('ivory');
  await skipPassage(page);
  await expect(
    messageCard(page).getByRole('heading', { name: 'Những gì còn nguyên vẹn.' }),
  ).toBeVisible();
  expect(page.url()).toContain('gift=ivory');

  await page.keyboard.press('Escape');
  await expect(messageCard(page)).toBeHidden();
  expect(page.url()).not.toContain('gift=');
});

test('fills the world atlas and opens the star finale after all seven worlds', async ({ page }) => {
  // Seven reduced-motion visits plus the finale axe scan need headroom on
  // software WebGL in CI, where a single journey can take tens of seconds.
  test.setTimeout(300_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);

  for (let index = 0; index < 7; index += 1) {
    await page.keyboard.press(String(index + 1));
    await expect.poll(async () => (await readSnapshot(page)).visits.worlds.length).toBe(index + 1);
    // Wait for the card before closing it: on a slow runner the visit can be
    // recorded a beat before the card is painted, and Escape would be lost.
    await expect(messageCard(page)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(messageCard(page)).toBeHidden({ timeout: 15_000 });
  }

  const record = await page.evaluate(() => window.localStorage.getItem('noel.visits.v1'));
  expect(record).toBeTruthy();
  const parsed = JSON.parse(record!) as { worlds?: string[] };
  expect(parsed.worlds).toHaveLength(7);

  await page.locator('[data-action="settings"]').click();
  const dialog = page.locator('[data-ui="settings"]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-atlas-progress]')).toHaveText(
    'Bạn đã mở đủ bảy thế giới. Ngôi sao đang chờ.',
  );
  const giftRows = dialog.locator('.atlas-row:not([data-atlas="star"])');
  await expect(giftRows).toHaveCount(7);
  await expect(dialog.locator('.atlas-row[data-visited="true"]')).toHaveCount(7);

  await dialog.locator('[data-settings-close]').click();
  await expect(dialog).toBeHidden();

  await page.keyboard.press('0');
  const card = messageCard(page);
  await expect(card).toHaveAttribute('data-finale', 'true');
  await expect(card.getByRole('heading', { name: 'Bảy thế giới, một điều ước.' })).toBeVisible();
  expect((await readSnapshot(page)).visits.star).toBe(true);

  const results = await new AxeBuilder({ page })
    .include('[data-message-card]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(serious).toEqual([]);
});

test('reveals a shared greeting card with countdown, reply and clean accessibility', async ({
  page,
}) => {
  // Scene startup, dialog steps and axe are slow under CI software WebGL.
  test.slow();
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  const hash = '#to=M%E1%BA%B9&from=Qu%C3%A2n&msg=Gi%C3%A1ng%20sinh%20an%20l%C3%A0nh';
  await page.goto(`/${hash}`);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');

  const dialog = page.locator('[data-ui="greeting"]');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Gửi Mẹ,' })).toBeVisible();
  await expect(dialog.locator('.greeting-msg')).toHaveText('Giáng sinh an lành');
  await expect(dialog.locator('.greeting-from')).toContainText('Quân');
  await expect(dialog.locator('small')).toContainText(/Giáng sinh|đêm/);
  const enter = dialog.getByRole('button', { name: 'Vào khu rừng' });
  await expect(enter).toBeFocused();
  expect(
    await dialog.evaluate(
      (element) =>
        document.getElementById(element.getAttribute('aria-labelledby') ?? '')?.textContent,
    ),
  ).toBe('Gửi Mẹ,');

  const revealResults = await new AxeBuilder({ page })
    .include('[data-ui="greeting"]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const revealSerious = revealResults.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(revealSerious).toEqual([]);

  // The floating composer waits until the intro no longer owns the frame.
  await expect(page.locator('[data-ui="greeting-open"]')).toBeHidden();

  // "Send one back" pre-fills the recipient with the original sender.
  await dialog.getByRole('button', { name: 'Gửi lại một tấm' }).click();
  const toInput = dialog.getByLabel('Gửi đến');
  await expect(toInput).toHaveValue('Quân');
  await expect(toInput).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Vào khu rừng' }).click();
  await expect(dialog).toBeHidden();
  // A card arriving over the intro enters the clearing in one step.
  await expect(page.locator('[data-ui="intro"]')).toBeHidden();
  await expect(page.locator('[data-ui="stage"]')).toBeVisible();
  const open = page.locator('[data-ui="greeting-open"]');
  await expect(open).toBeVisible();
  await open.click();
  await expect(dialog.getByLabel('Gửi đến')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('composes a greeting card, shares, copies a link and falls back to manual copy', async ({
  page,
}) => {
  // Scene startup, compose/share/copy steps and axe exceed the default CI
  // timeout under software WebGL.
  test.slow();
  const before = await readSnapshot(page);
  test.skip(!before.webglAvailable, 'WebGL2 is unavailable in this browser.');

  // Stub the Web Share API so the native share path runs deterministically on
  // desktop Chromium without a share sheet or permission prompt.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => {
        (window as unknown as { __noelShare?: ShareData }).__noelShare = data;
        return Promise.resolve();
      },
    });
  });

  await enterClearing(page);
  const open = page.locator('[data-ui="greeting-open"]');
  await expect(open).toBeVisible();
  await open.click();

  const dialog = page.locator('[data-ui="greeting"]');
  await expect(dialog).toBeVisible();
  const toInput = dialog.getByLabel('Gửi đến');
  const msgInput = dialog.getByLabel('Lời chúc');
  await expect(toInput).toBeFocused();

  await dialog.getByRole('button', { name: 'Sao chép liên kết' }).click();
  await expect(dialog.locator('.greeting-status')).toHaveText('Hãy viết lời chúc trước.');
  await expect(msgInput).toBeFocused();

  await toInput.fill('Mẹ & Ba');
  await msgInput.fill('Giáng sinh an lành #1 = 100% 🎄');
  await dialog.getByLabel('Người gửi').fill('Quân');

  const shareButton = dialog.getByRole('button', { name: 'Chia sẻ' });
  await expect(shareButton).toBeVisible();
  await shareButton.click();
  const link = dialog.getByLabel('Liên kết thiệp');
  await expect(link).toBeVisible();
  const value = await link.inputValue();
  expect(value).toContain('#to=M%E1%BA%B9+%26+Ba&from=Qu%C3%A2n&msg=');
  const params = new URLSearchParams(new URL(value).hash.slice(1));
  expect(params.get('to')).toBe('Mẹ & Ba');
  expect(params.get('from')).toBe('Quân');
  expect(params.get('msg')).toBe('Giáng sinh an lành #1 = 100% 🎄');
  const shared = await page.evaluate(
    () => (window as unknown as { __noelShare?: ShareData }).__noelShare,
  );
  expect(shared).toEqual({ title: 'Bạn có một tấm thiệp', url: value });

  // Stub the clipboard to test both outcomes deterministically without
  // depending on browser permission prompts.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    });
  });
  await dialog.getByRole('button', { name: 'Sao chép liên kết' }).click();
  await expect(dialog.locator('.greeting-status')).toHaveText('Đã sao chép liên kết.');
  await expect(link).toBeVisible();

  const results = await new AxeBuilder({ page })
    .include('[data-ui="greeting"]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(serious).toEqual([]);

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    });
  });
  await dialog.getByRole('button', { name: 'Sao chép liên kết' }).click();
  await expect(dialog.locator('.greeting-status')).toHaveText('Hãy tự sao chép liên kết ở trên.');
  await expect(link).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeVisible();
});

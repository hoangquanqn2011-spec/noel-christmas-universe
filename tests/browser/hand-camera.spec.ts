import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { makeHandFrame } from '../fixtures/hands';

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

const readHandCamera = async (page: Page) =>
  page.evaluate(() => window.__NOEL__?.handCamera() ?? null);

interface Injection {
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly pinch?: number;
}

let timestamp = 5000;

/**
 * Sends synthetic frames through the real feature, gesture and router pipeline
 * and returns the hand-camera snapshot at the end of the same loop.
 *
 * The tracker sends a frame every inference tick, so a synthetic hand must be
 * refreshed every animation frame too. Injecting once and then waiting several
 * frames works on a fast machine but lets the router decay the hands on the
 * software-WebGL CI runner, where one frame can take a second.
 */
const injectHands = async (page: Page, hands: readonly Injection[], frames = 10) => {
  timestamp += 33;
  const start = timestamp;
  timestamp += frames * 33;

  const payload = hands.map((hand) =>
    makeHandFrame({
      id: hand.id ?? 'hand-1',
      x: hand.x,
      y: hand.y,
      pinch: hand.pinch ?? 0,
      timestampMs: start,
    }),
  );

  return page.evaluate(
    async ({ initial, startMs, ticks }) => {
      const noel = window.__NOEL__;
      if (!noel) return null;

      for (let tick = 0; tick < ticks; tick += 1) {
        const nowMs = startMs + tick * 33;
        noel.injectHands(
          initial.map((frame) => ({ ...frame, timestampMs: nowMs })),
          nowMs,
        );
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }

      return noel.handCamera();
    },
    { initial: payload, startMs: start, ticks: frames },
  );
};

test.beforeEach(async ({ page }) => {
  await clearStorageOnce(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
});

test('racks focus to the tracked hand and shows a frame on it', async ({ page }) => {
  test.setTimeout(300_000);
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.waitForTimeout(1200);

  const before = await readHandCamera(page);
  expect(before?.hands).toBe(0);

  // Aim the index fingertip at the ember gift, which sits well in front of the
  // tree's focus point. Aiming the screen centre at the tree only shifts the
  // focus depth by a few centimetres, which the slow CI intro dolly can mask.
  const target = page.locator('[data-target="ember"]');
  await expect(target).toBeVisible();
  const targetBox = await target.boundingBox();
  const viewport = page.viewportSize();
  expect(targetBox).not.toBeNull();
  expect(viewport).not.toBeNull();
  const aimX = (targetBox!.x + targetBox!.width / 2) / viewport!.width;
  // The accessible target sits 0.2 world units above the lid; drop the aim
  // onto the lid itself so the focus ray lands on the gift body.
  const aimY = (targetBox!.y + targetBox!.height / 2 + viewport!.height * 0.035) / viewport!.height;

  // The fixture index tip sits 0.05 left and 0.03 above the palm; offsetting
  // and mirroring the injection puts the fingertip on the target centre.
  const after = await injectHands(page, [{ x: 1.05 - aimX, y: aimY + 0.03 }], 12);
  expect(after?.hands).toBe(1);
  expect(after?.focusSource).toBe('hand');
  await expect
    .poll(async () => (await readHandCamera(page))?.focusDistance ?? Infinity, { timeout: 20_000 })
    .toBeLessThan((before?.focusDistance ?? 0) - 0.5);

  const frame = page.locator('[data-hand-frame]').first();
  await expect(frame).toBeVisible();
  await expect(frame.locator('[data-hand-name]')).toHaveText('Tay 1');
  const box = await frame.boundingBox();
  expect(box?.width).toBeGreaterThan(40);

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(serious).toEqual([]);
});

test('draws the hand constellation and fades it when the hands leave', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  const injected = await injectHands(page, [{ x: 0.5, y: 0.4 }], 10);
  expect(injected?.hands).toBe(1);

  const canvas = page.locator('[data-hand-skeleton]');
  await expect(canvas).toHaveAttribute('data-visible', 'true');

  const ink = await canvas.evaluate((element) => {
    const surface = element as HTMLCanvasElement;
    const context = surface.getContext('2d');
    if (!context || surface.width === 0) return 0;

    const { data } = context.getImageData(0, 0, surface.width, surface.height);
    let painted = 0;
    for (let index = 3; index < data.length; index += 4) {
      if (data[index] !== 0) painted += 1;
    }
    return painted;
  });
  expect(ink).toBeGreaterThan(50);

  await injectHands(page, [], 2);
  // A dropped tick coasts the last pose and fades the ink instead of blanking.
  await expect(canvas).toHaveAttribute('data-visible', 'true');
  const fadedInk = await canvas.evaluate((element) => {
    const surface = element as HTMLCanvasElement;
    const context = surface.getContext('2d');
    if (!context || surface.width === 0) return 0;

    const { data } = context.getImageData(0, 0, surface.width, surface.height);
    let painted = 0;
    for (let index = 3; index < data.length; index += 4) {
      if (data[index] !== 0) painted += 1;
    }
    return painted;
  });
  expect(fadedInk).toBeGreaterThan(0);
  expect(fadedInk).toBeLessThan(ink);
  await expect(page.locator('[data-camera-dock-label]')).toHaveText('Đang bám tay');

  await injectHands(page, [], 7);
  await expect(canvas).toHaveAttribute('data-visible', 'false');
  await expect(page.locator('[data-camera-dock-label]')).toHaveText('Đưa tay vào khung hình');
});

test('dollies in when two tracked hands spread apart', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.waitForTimeout(900);

  const after = await injectHands(
    page,
    [
      { id: 'hand-a', x: 0.25, y: 0.45 },
      { id: 'hand-b', x: 0.75, y: 0.45 },
    ],
    12,
  );
  expect(after?.hands).toBe(2);
  expect(after?.framing.spread).toBeGreaterThan(0.4);
  expect(after?.dolly).toBeLessThan(-0.05);

  await expect(page.locator('[data-hand-frame]').nth(1)).toBeVisible();
});

test('responds continuously as a pinch closes', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.waitForTimeout(900);

  const open = await injectHands(page, [{ x: 0.55, y: 0.53, pinch: 0 }], 12);
  const closed = await injectHands(page, [{ x: 0.55, y: 0.53, pinch: 0.95 }], 12);
  const scene = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);

  expect(open?.hands).toBe(1);
  expect(closed?.hands).toBe(1);
  // The pinch dolly exists on every tier, so the software-WebGL CI runner can
  // still verify the continuous response even when depth of field is off.
  expect(closed?.dolly).toBeLessThan((open?.dolly ?? 0) - 0.02);
  await expect(page.locator('[data-hand-frame]').first()).toHaveAttribute('data-pinching', 'true');

  // The low tier skips the bokeh pass and its aperture stays at zero, which is
  // where the software-WebGL runner lands. Assert the damped aperture only when
  // the pass exists; the continuous mapping itself is unit-tested on every path.
  if (scene?.quality.tier !== 'low') {
    expect(closed?.aperture).toBeGreaterThan((open?.aperture ?? 0) + 0.0002);
  }
});

test('keeps the frames inside a small viewport while the hand moves', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await enterClearing(page);

  const frame = page.locator('[data-hand-frame]').first();

  // The tracker x is mirrored, so a small injection x lands on the right.
  await injectHands(page, [{ x: 0.9, y: 0.4 }], 8);
  await page.waitForTimeout(240);
  const left = await frame.boundingBox();

  await injectHands(page, [{ x: 0.1, y: 0.4 }], 8);
  await page.waitForTimeout(240);
  const right = await frame.boundingBox();

  expect(left).not.toBeNull();
  expect(right).not.toBeNull();
  expect(right!.x).toBeGreaterThan(left!.x + 40);

  for (const box of [left!, right!]) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
  }
});

test('keeps the selected gift in focus when a hand points elsewhere', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.evaluate(() => window.__NOEL__?.selectGift('ember'));
  await page.waitForTimeout(900);

  const after = await injectHands(page, [{ x: 0.5, y: 0.05 }], 10);
  expect(after?.hands).toBe(1);
  expect(after?.focusSource).toBe('selection');
  expect(after?.framing.y).toBeLessThan(0.4);
});

test('clears the tracking frames when the hands leave', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await injectHands(page, [{ x: 0.5, y: 0.4 }], 8);

  const frame = page.locator('[data-hand-frame]').first();
  await expect(frame).toBeVisible();
  await expect(page.locator('[data-camera-dock-label]')).toHaveText('Đang bám tay');

  const cleared = await injectHands(page, [], 9);
  await expect(frame).toBeHidden();
  expect(cleared).toMatchObject({ hands: 0, focusSource: 'tree' });
});

test('freezes the camera offsets under reduced motion but keeps the frame', async ({ page }) => {
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  await page.evaluate(() => window.__NOEL__?.setMotion('reduce'));
  await page.waitForTimeout(300);

  const after = await injectHands(page, [{ x: 0.85, y: 0.25 }], 10);
  expect(after?.offsets.azimuth).toBeCloseTo(0, 6);
  expect(after?.offsets.height).toBeCloseTo(0, 6);
  expect(after?.offsets.shift).toBeCloseTo(0, 6);
  expect(after?.dolly).toBeCloseTo(0, 6);

  await expect(page.locator('[data-hand-frame]').first()).toBeVisible();
});

test('grabs a lid with a pinch and opens it with an upward pull', async ({ page }) => {
  test.setTimeout(360_000);
  const beforeLoad = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!beforeLoad?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterClearing(page);
  const target = page.locator('[data-target="ember"]');
  await expect(target).toBeVisible();

  const readGrab = async () => page.evaluate(() => window.__NOEL__?.snapshot().grab ?? null);

  // The fixture's index tip sits 0.05 left and 0.03 above the palm; offsetting
  // the injection puts the pinch midpoint on the projected lid anchor. The
  // landmarks arrive mirrored, so the injection x is flipped around 1.
  const aimOf = async (): Promise<{ x: number; y: number }> => {
    const box = await target.boundingBox();
    const viewport = page.viewportSize();
    if (!box || !viewport) throw new Error('The ember target has no projected box.');
    return {
      x: (box.x + box.width / 2) / viewport.width,
      y: (box.y + box.height / 2) / viewport.height,
    };
  };
  const handAt = (aim: { x: number; y: number }, y: number, pinch: number) => ({
    x: 1.05 - aim.x,
    y: y + 0.03,
    pinch,
  });

  const aim = await aimOf();
  await injectHands(page, [handAt(aim, aim.y, 0.9)], 6);
  const grabbed = await readGrab();
  expect(grabbed?.phase).toBe('held');
  expect(grabbed?.gift).toBe('ember');

  // A short pull that is released early must settle without opening anything.
  await injectHands(page, [handAt(aim, aim.y - 0.02, 0.9)], 3);
  await injectHands(page, [handAt(aim, aim.y - 0.02, 0)], 5);
  expect((await readGrab())?.phase).not.toBe('opening');
  expect((await page.evaluate(() => window.__NOEL__?.snapshot().passage ?? null))?.gift).toBeNull();

  // Let the lid settle and the retry cooldown expire with the hands lowered.
  await injectHands(page, [], 4);
  await expect.poll(async () => (await readGrab())?.phase, { timeout: 4000 }).toBe('idle');
  await page.waitForTimeout(350);

  // Pull far enough, then release. The passage takes the gift over.
  const again = await aimOf();
  await injectHands(page, [handAt(again, again.y, 0.9)], 12);
  expect((await readGrab())?.gift).toBe('ember');
  for (const step of [0.04, 0.08, 0.12, 0.16]) {
    await injectHands(page, [handAt(again, again.y - step, 0.9)], 3);
  }
  const pulled = await readGrab();
  expect(pulled?.pull).toBeGreaterThan(0.6);

  await injectHands(page, [handAt(again, again.y - 0.16, 0)], 8);
  // The journey may already have arrived on a slow software-WebGL runner, so
  // assert the passage state rather than the transient overlay visibility.
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__NOEL__?.snapshot().passage ?? null))?.gift ?? null,
      { timeout: 15_000 },
    )
    .toBe('ember');
  const passage = await page.evaluate(() => window.__NOEL__?.snapshot().passage ?? null);
  expect(passage?.gift).toBe('ember');
  expect(passage?.phase).not.toBe('idle');
  expect((await readGrab())?.phase).toBe('idle');
});

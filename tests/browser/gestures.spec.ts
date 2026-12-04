import { expect, test, type Page } from '@playwright/test';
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

/**
 * HEAD succeeds so the asset validator passes; GET fails so the MediaPipe
 * import rejects quickly. This is the "tracker unavailable" fallback path
 * without shipping the generated model in CI.
 */
const stubVisionAssets = async (page: Page): Promise<void> => {
  await page.route('**/mediapipe/**', async (route) => {
    if (route.request().method() !== 'HEAD') {
      await route.fulfill({ status: 404, contentType: 'text/html', body: 'not found' });
      return;
    }

    const url = route.request().url();
    const contentType = url.endsWith('.js')
      ? 'application/javascript'
      : url.endsWith('.wasm')
        ? 'application/wasm'
        : 'application/octet-stream';

    await route.fulfill({ status: 200, contentType, body: 'noel-test-asset' });
  });
};

const enterUniverse = async (page: Page): Promise<void> => {
  await page.locator('[data-action="enter"]').click();
  await expect(page.locator('[data-ui="intro"]')).toBeHidden();
  await expect(page.locator('[data-ui="stage"]')).toBeVisible();
};

const readRouted = async (page: Page) =>
  page.evaluate(() => window.__NOEL__?.routedGesture() ?? null);

test.beforeEach(async ({ page }) => {
  await clearStorageOnce(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
});

test('feeds synthetic hands through the same pipeline as the camera', async ({ page }) => {
  const before = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!before?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);

  // Batch the injection and the router samples into one round trip. Playwright
  // evaluates are the dominant cost on a software-GL CI runner, not the
  // pipeline itself.
  const frames = Array.from({ length: 15 }, (_, index) =>
    makeHandFrame({ x: 0.2, y: 0.5, timestampMs: 1000 + index * 33 }),
  );
  const result = await page.evaluate(
    async ({ payload }) => {
      for (const frame of payload) {
        window.__NOEL__?.injectHands([frame], frame.timestampMs);
      }

      let routedPeak = 0;
      for (let frame = 0; frame < 10; frame += 1) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const routed = window.__NOEL__?.routedGesture();
        if (routed?.source === 'gesture') routedPeak = Math.max(routedPeak, routed.strength);
      }

      return {
        control: window.__NOEL__?.gestureControl() ?? null,
        routedPeak,
        snapshot: window.__NOEL__?.snapshot() ?? null,
        camera: window.__NOEL__?.camera() ?? null,
      };
    },
    { payload: frames },
  );

  expect(result.control?.source).toBe('gesture');
  expect(result.control?.present).toBe(true);
  expect(result.control?.pointer.x).toBeCloseTo(0.8, 1);
  expect(result.control?.strength).toBeGreaterThan(0.5);

  expect(result.snapshot?.gesture.hands).toBe(1);
  expect(result.snapshot?.gesture.confidence).toBeGreaterThan(0.9);

  // The camera must stay off: injection is a local debug/QA path only.
  expect(result.camera?.status).toBe('idle');

  // The runtime samples the router every frame; the routed control is what
  // actually reaches the particle uniforms.
  expect(result.routedPeak).toBeGreaterThan(0.3);
});

test('maps pinch to a burst and two hands to scale and rotation', async ({ page }) => {
  const before = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!before?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await enterUniverse(page);
  let timestamp = 2000;

  const warmup = Array.from({ length: 8 }, (_, index) =>
    makeHandFrame({ x: 0.5, y: 0.5, timestampMs: timestamp + index * 33 }),
  );
  timestamp += warmup.length * 33;
  const pinch = Array.from({ length: 6 }, (_, index) =>
    makeHandFrame({
      x: 0.5,
      y: 0.5,
      pinch: 1,
      openness: 1,
      timestampMs: timestamp + index * 33,
    }),
  );
  timestamp += pinch.length * 33;

  const maxBurst = await page.evaluate(
    ({ warmup: warmupFrames, pinch: pinchFrames }) => {
      for (const frame of warmupFrames) {
        window.__NOEL__?.injectHands([frame], frame.timestampMs);
      }

      let peak = 0;
      for (const frame of pinchFrames) {
        window.__NOEL__?.injectHands([frame], frame.timestampMs);
        peak = Math.max(peak, window.__NOEL__?.gestureControl().burst ?? 0);
      }
      return peak;
    },
    { warmup, pinch },
  );

  expect(maxBurst).toBeGreaterThan(0.8);

  // Establish the two-hand reference, then move the palms apart and turn the
  // palm line. The state machine keeps the reference until the hands leave.
  const establish = Array.from({ length: 2 }, (_, index) => [
    makeHandFrame({
      id: 'hand-1',
      handedness: 'left',
      x: 0.3,
      y: 0.5,
      timestampMs: timestamp + index * 33,
    }),
    makeHandFrame({
      id: 'hand-2',
      handedness: 'right',
      x: 0.7,
      y: 0.5,
      timestampMs: timestamp + index * 33,
    }),
  ]);
  timestamp += establish.length * 33;
  const move = Array.from({ length: 24 }, (_, index) => [
    makeHandFrame({
      id: 'hand-1',
      handedness: 'left',
      x: 0.2,
      y: 0.5,
      timestampMs: timestamp + index * 33,
    }),
    makeHandFrame({
      id: 'hand-2',
      handedness: 'right',
      x: 0.8,
      y: 0.7,
      timestampMs: timestamp + index * 33,
    }),
  ]);

  const shaped = await page.evaluate(
    ({ establish: establishFrames, move: moveFrames }) => {
      for (const frame of establishFrames) {
        window.__NOEL__?.injectHands(frame, frame[0]?.timestampMs ?? 0);
      }
      for (const frame of moveFrames) {
        window.__NOEL__?.injectHands(frame, frame[0]?.timestampMs ?? 0);
      }

      return {
        control: window.__NOEL__?.gestureControl() ?? null,
        snapshot: window.__NOEL__?.snapshot() ?? null,
      };
    },
    { establish, move },
  );

  expect(shaped.control?.scale).toBeGreaterThan(1.2);
  expect(shaped.control?.rotation).toBeGreaterThan(0.2);
  expect(shaped.snapshot?.gesture.hands).toBe(2);
});

test('keeps the camera alive and falls back to the pointer when tracking fails', async ({
  page,
}) => {
  const before = await page.evaluate(() => window.__NOEL__?.snapshot() ?? null);
  test.skip(!before?.webglAvailable, 'WebGL2 is unavailable in this browser.');

  await stubVisionAssets(page);
  await enterUniverse(page);

  await page.locator('[data-action="settings"]').click();
  await page.locator('[data-action="camera-toggle"]').click();
  const dialog = page.locator('[data-ui="camera-consent"]');
  await expect(dialog).toBeVisible();
  await expect
    .poll(async () => (await page.evaluate(() => window.__NOEL__?.camera() ?? null))?.status)
    .toBe('consent');
  // Let the dialog's open transition settle before the real click.
  await page.waitForTimeout(300);
  await dialog.getByRole('button', { name: 'Cho phép camera' }).click();

  await expect
    .poll(async () => (await page.evaluate(() => window.__NOEL__?.camera() ?? null))?.status, {
      timeout: 15_000,
    })
    .toBe('active');

  // The MediaPipe import rejects; the tracker reports the failure but the
  // camera keeps running and the fallback inputs stay usable.
  await expect
    .poll(async () => (await page.evaluate(() => window.__NOEL__?.gesture() ?? null))?.tracker, {
      timeout: 15_000,
    })
    .toBe('error');

  const camera = await page.evaluate(() => window.__NOEL__?.camera() ?? null);
  expect(camera?.status).toBe('active');
  expect(camera?.error).toBeNull();

  await expect(page.locator('[data-ui="toast"]')).toContainText('Không thể theo dõi bàn tay');

  // Pointer input still drives the stage after the tracker stops.
  await page.mouse.move(480, 320);
  await expect
    .poll(async () => (await readRouted(page))?.source, { timeout: 3_000 })
    .toBe('pointer');

  await page.locator('[data-action="camera-stop"]').click();
  await expect
    .poll(async () => (await page.evaluate(() => window.__NOEL__?.camera() ?? null))?.status)
    .toBe('stopped');

  const released = await page.evaluate(
    () => (document.querySelector('[data-ui="camera-source"]') as HTMLVideoElement).srcObject,
  );
  expect(released).toBeNull();
});

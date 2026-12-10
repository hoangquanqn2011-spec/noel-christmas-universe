#!/usr/bin/env node
/**
 * Hand-camera frame-cost benchmark.
 *
 * Measures the real frame-time distribution of the Atelier scene with and
 * without tracked hands. Hand frames are synthetic and travel through the same
 * feature extractor, gesture state machine, input router, raycast focus and
 * scene as a webcam session, refreshed every animation frame.
 *
 * This is *not* a webcam accuracy or inference-latency measurement. MediaPipe
 * model inference, camera capture and a real person are outside this harness.
 *
 * Usage:
 *   npm run benchmark:hand-camera
 *   npm run benchmark:hand-camera -- --tiers=auto,high --frames=180
 *   npm run benchmark:hand-camera -- --url=http://127.0.0.1:4173/ --no-build --headed
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const root = path.resolve(import.meta.dirname, '..');
const options = new Map();
for (const argument of process.argv.slice(2)) {
  if (!argument.startsWith('--')) continue;
  const [key, value] = argument.slice(2).split('=');
  options.set(key, value ?? 'true');
}

const explicitUrl = options.get('url');
const port = Number(options.get('port') ?? 4178);
const url = explicitUrl ?? `http://127.0.0.1:${port}/`;
const frames = Math.max(60, Number(options.get('frames') ?? 180));
const headed = options.has('headed');
const browserName = options.get('browser') ?? 'chrome';
const skipBuild = options.has('no-build');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const requestedTiers = (options.get('tiers') ?? 'auto')
  .split(',')
  .map((tier) => tier.trim())
  .filter(Boolean);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForServer = async (target, timeoutMs = 60_000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(target);
      if (response.ok) return;
    } catch {
      // The preview server is still starting.
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${target}.`);
};

const percentile = (sorted, ratio) => {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)));
  return sorted[index];
};

const round = (value, digits = 2) => Number(value.toFixed(digits));

const summarise = (deltas) => {
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((sum, value) => sum + value, 0);
  const average = total / deltas.length;
  return {
    frames: deltas.length,
    fps: round(1000 / average, 1),
    averageMs: round(average),
    medianMs: round(percentile(sorted, 0.5)),
    p95Ms: round(percentile(sorted, 0.95)),
    p99Ms: round(percentile(sorted, 0.99)),
    maxMs: round(sorted[sorted.length - 1] ?? 0),
  };
};

// A compact copy of tests/fixtures/hands.ts: an open right hand in normalized
// screen units. The benchmark is plain Node, so it cannot import the TS fixture.
const OPEN_LANDMARKS = [
  [0, 0.2],
  [-0.03, 0.17],
  [-0.055, 0.145],
  [-0.075, 0.12],
  [-0.09, 0.1],
  [-0.035, 0.12],
  [-0.04, 0.07],
  [-0.045, 0.02],
  [-0.05, -0.03],
  [0, 0.115],
  [0, 0.06],
  [0, 0.005],
  [0, -0.05],
  [0.035, 0.12],
  [0.04, 0.07],
  [0.045, 0.02],
  [0.05, -0.03],
  [0.065, 0.135],
  [0.075, 0.095],
  [0.085, 0.055],
  [0.09, 0.02],
];

const makeHandFrame = (x = 0.5, y = 0.35) => ({
  id: 'benchmark-hand',
  handedness: 'right',
  confidence: 0.98,
  landmarks: OPEN_LANDMARKS.map(([lx, ly]) => ({ x: lx + x, y: ly + y, z: 0 })),
  worldLandmarks: OPEN_LANDMARKS.map(([lx, ly]) => ({ x: lx, y: ly, z: 0 })),
  timestampMs: 0,
});

let preview = null;

const stopPreview = async () => {
  if (!preview) return;
  preview.kill();
  preview = null;
  await sleep(500);
};

try {
  if (!explicitUrl) {
    if (!skipBuild) {
      console.info('Building the production bundle…');
      const build = spawnSync(npmCommand, ['run', 'build'], {
        cwd: root,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      if (build.error) throw build.error;
      if (build.status !== 0) throw new Error('The production build failed.');
    }

    preview = spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    preview.stdout.on('data', (chunk) => process.stdout.write(`[preview] ${chunk}`));
    preview.stderr.on('data', (chunk) => process.stderr.write(`[preview] ${chunk}`));
  }

  await waitForServer(url);

  const launchOptions = { headless: !headed };
  if (browserName === 'chrome') launchOptions.channel = 'chrome';
  const browser = await chromium.launch(launchOptions);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
  });

  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));

  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
  await page.locator('[data-action="enter"]').click();
  await page.waitForFunction(() => window.__NOEL__?.snapshot().introVisible === false);
  await sleep(1500);

  const environment = await page.evaluate(() => {
    const snapshot = window.__NOEL__.snapshot();
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      locale: snapshot.locale,
      capabilities: snapshot.capabilities,
      recommendedTier: snapshot.quality.tier,
      canvas: canvas
        ? {
            cssWidth: canvas.clientWidth,
            cssHeight: canvas.clientHeight,
            bufferWidth: canvas.width,
            bufferHeight: canvas.height,
          }
        : null,
      glRenderer: debug
        ? `${gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)} / ${gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)}`
        : null,
    };
  });

  const sampleFrames = (count) =>
    page.evaluate(
      (frameCount) =>
        new Promise((resolve) => {
          const deltas = [];
          let previous = performance.now();
          const tick = (now) => {
            deltas.push(now - previous);
            previous = now;
            if (deltas.length >= frameCount) resolve(deltas);
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
      count,
    );

  const sampleHandFrames = (count, baseFrame) =>
    page.evaluate(
      async ({ frameCount, frame }) => {
        const api = window.__NOEL__;
        if (!api) throw new Error('NOEL debug API is unavailable.');

        const deltas = [];
        let previous = performance.now();
        for (let index = 0; index < frameCount; index += 1) {
          const now = performance.now();
          api.injectHands([{ ...frame, timestampMs: now }], now);
          await new Promise((resolve) => requestAnimationFrame(() => resolve()));
          const sample = performance.now();
          deltas.push(sample - previous);
          previous = sample;
        }

        return {
          deltas,
          handCamera: api.handCamera(),
          snapshot: api.snapshot(),
        };
      },
      { frameCount: count, frame: baseFrame },
    );

  const clearHands = async () => {
    await page.evaluate(() => {
      const api = window.__NOEL__;
      if (!api) return;
      api.injectHands([], performance.now());
    });
    await sleep(450);
    await sampleFrames(4);
  };

  const results = [];
  const baseFrame = makeHandFrame();

  for (const tier of requestedTiers) {
    await page.evaluate((next) => window.__NOEL__.setQuality(next), tier);
    await clearHands();
    await sleep(1200);

    const snapshot = await page.evaluate(() => window.__NOEL__.snapshot());
    if (tier !== 'auto' && snapshot.quality.tier !== tier) {
      console.info(`skip ${tier}: not available on this device.`);
      continue;
    }

    // Warm up the shader paths, then measure the idle scene.
    await sampleFrames(30);
    const idleDeltas = await sampleFrames(frames);
    const idle = summarise(idleDeltas);

    // Warm up the synthetic pipeline so feature calibration and the input
    // router are already in their steady state.
    const warmup = await sampleHandFrames(30, baseFrame);
    const handDeltas = await sampleHandFrames(frames, baseFrame);
    const hands = summarise(handDeltas.deltas);

    const focusSource = handDeltas.handCamera.focusSource;
    const trackingHands = handDeltas.handCamera.hands;
    const active = handDeltas.snapshot.passage.phase === 'idle';

    if (trackingHands < 1 || focusSource !== 'hand' || !active) {
      console.info(
        `warn ${tier}: expected one tracked hand with hand focus, ` +
          `received hands=${trackingHands} focus=${focusSource} passage=${handDeltas.snapshot.passage.phase}`,
      );
    }

    const record = {
      requested: tier,
      resolvedTier: snapshot.quality.tier,
      idle,
      hands,
      deltaMedianMs: round(hands.medianMs - idle.medianMs),
      deltaP95Ms: round(hands.p95Ms - idle.p95Ms),
      trackingHands,
      focusSource,
      warmupFrames: warmup.deltas.length,
      drawCalls: handDeltas.snapshot.perf?.drawCalls ?? 0,
      triangles: handDeltas.snapshot.perf?.triangles ?? 0,
      points: handDeltas.snapshot.perf?.points ?? 0,
    };

    results.push(record);
    console.info(
      `${tier.padEnd(9)} → ${String(record.resolvedTier).padEnd(9)} ` +
        `idle ${String(idle.p95Ms).padStart(6)} ms p95 · ` +
        `hands ${String(hands.p95Ms).padStart(6)} ms p95 · ` +
        `Δ ${String(record.deltaP95Ms).padStart(6)} ms · ` +
        `focus ${focusSource}`,
    );
  }

  const report = {
    schema: 1,
    kind: 'synthetic-hand-camera',
    generatedAt: new Date().toISOString(),
    command: process.argv.join(' '),
    note:
      'Synthetic hands refreshed every animation frame through the real feature, gesture, router, raycast and scene path. ' +
      'MediaPipe inference, webcam capture and a real-person accuracy/latency session are not measured here.',
    environment: {
      os: `${os.version()} (${process.platform} ${process.arch})`,
      cpu: os.cpus()[0]?.model ?? 'unknown',
      logicalCores: os.cpus().length,
      memoryGb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
      node: process.version,
      browser: `${browserName} ${browser.version()}`,
      headed,
      viewport: '1440x900',
      deviceScaleFactor: 1,
      ...environment,
    },
    settings: {
      framesPerSample: frames,
      tiers: results.map((result) => result.requested),
      syntheticHands: 'one open right hand, palm near screen centre',
    },
    results,
    consoleErrors,
  };

  const outputDirectory = path.join(root, 'docs', 'benchmarks');
  await mkdir(outputDirectory, { recursive: true });
  const outputFile = path.join(outputDirectory, 'p4-hand-camera.json');
  await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.info(`\nWrote ${path.relative(root, outputFile)}.`);
  if (consoleErrors.length > 0) {
    console.info(`Console errors: ${consoleErrors.length}`);
    for (const error of consoleErrors) console.info(`  ${error}`);
  }

  await browser.close();
} finally {
  await stopPreview();
}

#!/usr/bin/env node
/**
 * P3 gesture pipeline benchmark.
 *
 * Measures the JavaScript path that runs after MediaPipe hands the landmarks
 * over: feature extraction, one-euro filtering, gesture state and input
 * routing. Synthetic landmarks are injected through the same public debug
 * entry point the browser tests use, so the measured code is the shipped code.
 *
 * It does NOT measure MediaPipe inference, camera capture, GPU upload or real
 * hand-tracking accuracy. Those need a physical webcam and the generated
 * `public/mediapipe` assets; see docs/P3-GATE.md for what is still unmeasured.
 *
 * Usage:
 *   npm run benchmark:gestures
 *   npm run benchmark:gestures -- --frames=6000
 *   npm run benchmark:gestures -- --url=http://127.0.0.1:4173/ --no-build
 *   npm run benchmark:gestures -- --headed --browser=chromium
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
const port = Number(options.get('port') ?? 4176);
const url = explicitUrl ?? `http://127.0.0.1:${port}/`;
const framesPerScenario = Number(options.get('frames') ?? 6000);
const warmupFrames = Number(options.get('warmup') ?? 300);
const headed = options.has('headed');
const browserName = options.get('browser') ?? 'chrome';
const skipBuild = options.has('no-build');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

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
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)));
  return sorted[index];
};

const summarize = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  const total = sorted.reduce((sum, value) => sum + value, 0);
  return {
    p50Ms: Number(percentile(sorted, 0.5).toFixed(4)),
    p95Ms: Number(percentile(sorted, 0.95).toFixed(4)),
    p99Ms: Number(percentile(sorted, 0.99).toFixed(4)),
    worstMs: Number(sorted.at(-1).toFixed(4)),
    meanMs: Number((total / sorted.length).toFixed(4)),
    budget33msShareP95: Number(((percentile(sorted, 0.95) / (1000 / 30)) * 100).toFixed(2)),
  };
};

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
  await page.waitForFunction(() => window.__NOEL__?.snapshot().particles?.ready === true, null, {
    timeout: 30_000,
  });
  await sleep(1200);

  const environment = await page.evaluate(() => {
    const snapshot = window.__NOEL__.snapshot();
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      locale: snapshot.locale,
      quality: snapshot.quality,
      glRenderer: debug
        ? `${gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)} / ${gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)}`
        : null,
      userAgent: navigator.userAgent,
    };
  });

  /**
   * Runs inside the page. Mirrors `tests/fixtures/hands.ts` so the benchmark
   * feeds the extractor the same geometry as the unit and browser tests.
   */
  const runScenario = async (handCount) =>
    page.evaluate(
      ({ handCount: hands, frames, warmup }) => {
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
        const PALM_INDICES = [0, 5, 17];
        const TIP_INDICES = [4, 8, 12, 16, 20];
        const INDEX_TIP = 8;

        const lerp = (from, to, t) => from + (to - from) * t;

        const buildHand = (id, handedness, x, y, pinch, openness, timestampMs) => {
          const base = OPEN_LANDMARKS.map(([px, py]) => ({ x: px, y: py, z: 0 }));
          let palmX = 0;
          let palmY = 0;
          for (const index of PALM_INDICES) {
            palmX += base[index].x;
            palmY += base[index].y;
          }
          palmX /= PALM_INDICES.length;
          palmY /= PALM_INDICES.length;

          for (const index of TIP_INDICES) {
            const point = base[index];
            base[index] = {
              x: lerp(palmX, point.x, 0.25 + 0.75 * openness),
              y: lerp(palmY, point.y, 0.25 + 0.75 * openness),
              z: 0,
            };
          }

          const thumb = base[4];
          const indexTip = base[INDEX_TIP];
          base[4] = {
            x: lerp(thumb.x, indexTip.x, pinch),
            y: lerp(thumb.y, indexTip.y, pinch),
            z: 0,
          };

          return {
            id,
            handedness,
            confidence: 0.95,
            landmarks: base.map((point) => ({ x: point.x + x, y: point.y + y, z: 0 })),
            worldLandmarks: base.map((point) => ({
              x: point.x - palmX,
              y: point.y - palmY,
              z: 0,
            })),
            timestampMs,
          };
        };

        const step = 1000 / 30;
        const baseTime = warmup * step;

        const feed = (index, offset) => {
          const time = offset + index * step;
          const phase = index / 30;
          const pinch = index % 60 < 8 ? 1 : 0;
          const openness = 0.65 + 0.35 * Math.sin(phase * 0.7);
          const pair = [
            buildHand(
              'hand-1',
              'left',
              0.5 + 0.18 * Math.sin(phase * 0.9),
              0.45 + 0.08 * Math.cos(phase * 1.3),
              pinch,
              openness,
              time,
            ),
          ];

          if (hands > 1) {
            pair.push(
              buildHand(
                'hand-2',
                'right',
                0.5 - 0.18 * Math.sin(phase * 0.9),
                0.55 + 0.08 * Math.cos(phase * 1.3),
                pinch,
                openness,
                time,
              ),
            );
          }

          return pair;
        };

        for (let index = 0; index < warmup; index += 1) {
          window.__NOEL__.injectHands(feed(index, 0), index * step);
        }

        const samples = [];
        const batchSize = 50;
        for (let start = 0; start < frames; start += batchSize) {
          const count = Math.min(batchSize, frames - start);
          const batches = new Array(count);
          for (let offset = 0; offset < count; offset += 1) {
            const index = start + offset;
            batches[offset] = {
              frames: feed(index, baseTime),
              time: baseTime + index * step,
            };
          }

          const started = performance.now();
          for (const batch of batches) {
            window.__NOEL__.injectHands(batch.frames, batch.time);
          }
          samples.push((performance.now() - started) / count);
        }

        return { samples, batchSize };
      },
      { handCount, frames: framesPerScenario, warmup: warmupFrames },
    );

  const scenarios = [
    { id: 'one-hand', hands: 1, description: 'one moving hand, no pinch' },
    {
      id: 'two-hand',
      hands: 2,
      description: 'two moving hands, pinch toggling every 2 s',
    },
  ];

  const results = [];
  for (const scenario of scenarios) {
    const { samples, batchSize } = await runScenario(scenario.hands);
    const summary = summarize(samples);
    results.push({
      id: scenario.id,
      description: scenario.description,
      hands: scenario.hands,
      frames: framesPerScenario,
      samples: samples.length,
      callsPerSample: batchSize,
      ...summary,
    });
    console.info(
      `${scenario.id.padEnd(10)} p50 ${summary.p50Ms} ms · p95 ${summary.p95Ms} ms · ` +
        `p99 ${summary.p99Ms} ms · ${summary.budget33msShareP95}% of a 33.3 ms budget`,
    );
  }

  const report = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    command: process.argv.join(' '),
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
      framesPerScenario,
      warmupFrames,
      syntheticFps: 30,
      callsPerSample: 50,
      notes: [
        'Each sample is the average of 50 synchronous injectHands() calls, used to beat the timer resolution.',
        'Synthetic landmarks; no camera, MediaPipe inference or GPU upload is measured.',
        'Hand identity matching runs inside HandTracker and is excluded.',
        'Scenarios run sequentially on one page; filters carry state between them.',
      ],
    },
    results,
    consoleErrors,
  };

  const outputDirectory = path.join(root, 'docs', 'benchmarks');
  await mkdir(outputDirectory, { recursive: true });
  const outputFile = path.join(outputDirectory, 'p3-gestures.json');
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

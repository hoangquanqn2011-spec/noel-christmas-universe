#!/usr/bin/env node
/**
 * Atelier scene benchmark.
 *
 * Measures the real frame-time distribution of the single Christmas-clearing
 * scene, the cost of each quality tier, and how long the cinematic focus pull
 * takes to settle after a gift is selected. Numbers are recorded as measured;
 * nothing here is a guarantee for other hardware.
 *
 * Usage:
 *   npm run benchmark:atelier
 *   npm run benchmark:atelier -- --url=http://127.0.0.1:4173/ --no-build
 *   npm run benchmark:atelier -- --tiers=auto,high --frames=180 --headed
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
const port = Number(options.get('port') ?? 4177);
const url = explicitUrl ?? `http://127.0.0.1:${port}/`;
const frames = Math.max(60, Number(options.get('frames') ?? 240));
const headed = options.has('headed');
const browserName = options.get('browser') ?? 'chrome';
const skipBuild = options.has('no-build');
/**
 * Frame times are capped by the display refresh, which hides any GPU cost that
 * still fits in one frame. Passing a larger `--viewport` or `--dpr` pushes the
 * scene past that ceiling so the before/after delta becomes visible; the default
 * run stays at the shipped size.
 */
const viewportOption = options.get('viewport') ?? '1440x900';
const [viewportWidth, viewportHeight] = viewportOption.split('x').map(Number);
if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) {
  throw new Error(`Invalid --viewport=${viewportOption}; expected WIDTHxHEIGHT.`);
}
const deviceScaleFactor = Number(options.get('dpr') ?? 1);
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const requestedTiers = (options.get('tiers') ?? 'auto,high,ultra,cinematic')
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
    viewport: { width: viewportWidth, height: viewportHeight },
    deviceScaleFactor,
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
      realis: snapshot.realis ?? null,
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

  const results = [];

  for (const tier of requestedTiers) {
    await page.evaluate((next) => window.__NOEL__.setQuality(next), tier);
    await sleep(1800);

    const snapshot = await page.evaluate(() => window.__NOEL__.snapshot());
    if (tier !== 'auto' && snapshot.quality.tier !== tier) {
      console.info(`skip ${tier}: not available on this device.`);
      continue;
    }

    // Warm-up frames are discarded so shader compilation is not measured.
    await sampleFrames(45);
    const deltas = await sampleFrames(frames);
    const sorted = [...deltas].sort((a, b) => a - b);
    const total = deltas.reduce((sum, value) => sum + value, 0);
    const average = total / deltas.length;

    const record = {
      requested: tier,
      resolvedTier: snapshot.quality.tier,
      frames: deltas.length,
      fps: round(1000 / average, 1),
      averageMs: round(average),
      medianMs: round(percentile(sorted, 0.5)),
      p95Ms: round(percentile(sorted, 0.95)),
      p99Ms: round(percentile(sorted, 0.99)),
      maxMs: round(sorted[sorted.length - 1] ?? 0),
      drawCalls: snapshot.perf?.drawCalls ?? 0,
      triangles: snapshot.perf?.triangles ?? 0,
      points: snapshot.perf?.points ?? 0,
      focusDistance: round(snapshot.perf?.focusDistance ?? 0, 3),
      dprCap: snapshot.capabilities.dprCap,
      bloomScale: snapshot.capabilities.bloomScale,
    };

    results.push(record);
    console.info(
      `${tier.padEnd(9)} → ${String(record.resolvedTier).padEnd(9)} ` +
        `${String(record.fps).padStart(5)} fps · p95 ${String(record.p95Ms).padStart(5)} ms · ` +
        `draws ${record.drawCalls} · tri ${record.triangles}`,
    );
  }

  // Focus-pull latency: select a gift and wait for the DOF focus distance to
  // settle within 0.02 world units of its final value.
  const focusPull = await page.evaluate(async () => {
    const api = window.__NOEL__;
    const settleWithin = 0.02;
    const readFocus = () => api.focusDistance();

    const waitFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

    api.closeMessage();
    for (let index = 0; index < 30; index += 1) await waitFrame();
    const startFocus = readFocus();

    const started = performance.now();
    api.selectGift('ember');

    let stableFor = 0;
    let previous = readFocus();
    let elapsedMs = 0;

    for (let index = 0; index < 600; index += 1) {
      await waitFrame();
      const current = readFocus();
      elapsedMs = performance.now() - started;
      if (Math.abs(current - previous) < settleWithin * 0.25) stableFor += 1;
      else stableFor = 0;
      previous = current;
      if (stableFor >= 6) break;
    }

    const settledFocus = readFocus();
    api.closeMessage();
    return {
      fromFocus: Number(startFocus.toFixed(3)),
      toFocus: Number(settledFocus.toFixed(3)),
      elapsedMs: Number(elapsedMs.toFixed(0)),
    };
  });

  console.info(
    `focus pull  ${focusPull.fromFocus} → ${focusPull.toFocus} in ${focusPull.elapsedMs} ms`,
  );

  // Authored-world cost: open the Ember Hearth at the final tier, let it settle,
  // then sample the same frame-time distribution as the tier runs.
  await page.evaluate(() => {
    const api = window.__NOEL__;
    api.closeMessage();
    api.selectGift('ember');
    api.skipPassage();
  });
  await sleep(1500);
  const worldSnapshot = await page.evaluate(() => window.__NOEL__.snapshot());
  await sampleFrames(30);
  const worldDeltas = await sampleFrames(frames);
  const worldSorted = [...worldDeltas].sort((a, b) => a - b);
  const worldAverage = worldDeltas.reduce((sum, value) => sum + value, 0) / worldDeltas.length;
  const world = {
    tier: worldSnapshot.quality?.tier ?? worldSnapshot.tier ?? 'unknown',
    frames: worldDeltas.length,
    fps: round(1000 / worldAverage, 1),
    p95Ms: round(percentile(worldSorted, 0.95)),
    drawCalls: worldSnapshot.perf?.drawCalls ?? 0,
    triangles: worldSnapshot.perf?.triangles ?? 0,
    mix: round(worldSnapshot.world?.mix ?? 0, 3),
    props: worldSnapshot.world?.props ?? 0,
    light: round(worldSnapshot.world?.light ?? 0, 2),
  };
  console.info(
    `world     ${world.tier} ${String(world.fps).padStart(5)} fps · p95 ${String(world.p95Ms).padStart(5)} ms · ` +
      `draws ${world.drawCalls} · mix ${world.mix} · props ${world.props}`,
  );
  await page.evaluate(() => window.__NOEL__.closeMessage());
  await sleep(400);

  // Every authored world, measured on the same final tier. Only one world is
  // visible at a time, so each run pays for its own props and its own light.
  const worlds = [];
  for (const id of ['ember', 'pine', 'ivory', 'midnight', 'gilded', 'plum', 'frost']) {
    await page.evaluate((gift) => {
      const api = window.__NOEL__;
      api.closeMessage();
      api.selectGift(gift);
      api.skipPassage();
    }, id);
    await sleep(1100);

    const snapshot = await page.evaluate(() => window.__NOEL__.snapshot());
    await sampleFrames(24);
    const deltas = await sampleFrames(Math.min(frames, 120));
    const sorted = [...deltas].sort((a, b) => a - b);
    const average = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
    const record = {
      id,
      frames: deltas.length,
      fps: round(1000 / average, 1),
      p95Ms: round(percentile(sorted, 0.95)),
      drawCalls: snapshot.perf?.drawCalls ?? 0,
      triangles: snapshot.perf?.triangles ?? 0,
      mix: round(snapshot.world?.mix ?? 0, 3),
      props: snapshot.world?.props ?? 0,
      light: round(snapshot.world?.light ?? 0, 2),
    };
    worlds.push(record);
    console.info(
      `world ${id.padEnd(8)} ${String(record.fps).padStart(5)} fps · p95 ${String(record.p95Ms).padStart(5)} ms · ` +
        `draws ${record.drawCalls} · mix ${record.mix} · props ${record.props}`,
    );

    await page.evaluate(() => window.__NOEL__.closeMessage());
    await sleep(700);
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
      viewport: `${viewportWidth}x${viewportHeight}`,
      deviceScaleFactor,
      ...environment,
    },
    settings: { framesPerTier: frames, tiers: results.map((result) => result.requested) },
    results,
    focusPull,
    world,
    worlds,
    consoleErrors,
  };

  const outputDirectory = path.join(root, 'docs', 'benchmarks');
  await mkdir(outputDirectory, { recursive: true });
  const outputFile = path.join(outputDirectory, options.get('out') ?? 'p5-atelier.json');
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

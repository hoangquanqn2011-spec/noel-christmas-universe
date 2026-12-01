#!/usr/bin/env node
/**
 * P1 particle benchmark.
 *
 * Measures the real frame cadence of the shipped particle engine in a real
 * browser, at a stated viewport and quality tier. It records the environment,
 * the app's own perf samples and an independent requestAnimationFrame sampler,
 * then writes the raw evidence to docs/benchmarks/.
 *
 * Usage:
 *   npm run benchmark:particles
 *   npm run benchmark:particles -- --tiers=high,ultra --states=tree,galaxy
 *   npm run benchmark:particles -- --url=http://127.0.0.1:4173/ --no-build
 *   npm run benchmark:particles -- --headed --browser=chromium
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
const port = Number(options.get('port') ?? 4175);
const url = explicitUrl ?? `http://127.0.0.1:${port}/`;
const tiers = (options.get('tiers') ?? 'high,ultra,cinematic').split(',');
const states = (options.get('states') ?? 'tree,galaxy,snowfall').split(',');
const sampleMs = Number(options.get('sample-ms') ?? 6000);
const settleMs = Number(options.get('settle-ms') ?? 2500);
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

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};

const percentile = (values, ratio) => {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)));
  return sorted[index];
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
      capabilities: snapshot.capabilities,
      glRenderer: debug
        ? `${gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)} / ${gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)}`
        : null,
    };
  });

  const setTier = async (tier) => {
    await page.evaluate((next) => window.__NOEL__.setQuality(next), tier);
    await page.waitForFunction(
      (next) => {
        const snapshot = window.__NOEL__.snapshot();
        return snapshot.quality.tier === next && snapshot.particles?.ready === true;
      },
      tier,
      { timeout: 60_000 },
    );
    await sleep(800);
  };

  const setState = async (state) => {
    await page.evaluate((next) => window.__NOEL__.setParticleState(next), state);
    await page.waitForFunction(
      (next) => {
        const snapshot = window.__NOEL__.snapshot();
        return (
          snapshot.particles?.ready === true &&
          snapshot.particles.state === next &&
          snapshot.particles.fromState === null &&
          snapshot.particles.morph === 0 &&
          snapshot.particles.targetPending === false
        );
      },
      state,
      { timeout: 60_000 },
    );
    await sleep(settleMs);
  };

  const readParticles = () => page.evaluate(() => window.__NOEL__.snapshot().particles);

  const results = [];
  for (const tier of tiers) {
    await setTier(tier);

    for (const state of states) {
      await setState(state);

      await page.evaluate(() => {
        window.__bench = { frames: [], last: performance.now(), running: true };
        const tick = (now) => {
          if (!window.__bench.running) return;
          window.__bench.frames.push(now - window.__bench.last);
          window.__bench.last = now;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      const appSamples = [];
      const started = Date.now();
      while (Date.now() - started < sampleMs) {
        await sleep(500);
        const sample = await page.evaluate(() => window.__NOEL__.snapshot().perf);
        if (sample && sample.tier === tier && sample.particleState === state) {
          appSamples.push(sample);
        }
      }

      const frames = await page.evaluate(() => {
        window.__bench.running = false;
        return window.__bench.frames;
      });

      const particles = await readParticles();
      const warm = frames.slice(5);
      const fpsValues = appSamples.map((sample) => sample.fps);
      const frameValues = appSamples.map((sample) => sample.frameMs);
      const p95Values = appSamples.map((sample) => sample.p95FrameMs);

      const result = {
        tier,
        state,
        particles: particles?.count ?? 0,
        simulation: `${particles?.simulationWidth ?? 0}x${particles?.simulationHeight ?? 0}`,
        targetType: particles?.targetType ?? 'none',
        appSamples: appSamples.length,
        appFpsMedian: Number(median(fpsValues).toFixed(2)),
        appFrameMsMedian: Number(median(frameValues).toFixed(2)),
        appP95Max: Number(Math.max(...p95Values).toFixed(2)),
        rafFrames: warm.length,
        rafAvgMs: Number(
          (warm.reduce((total, value) => total + value, 0) / warm.length).toFixed(2),
        ),
        rafP50Ms: Number(percentile(warm, 0.5).toFixed(2)),
        rafP95Ms: Number(percentile(warm, 0.95).toFixed(2)),
        rafP99Ms: Number(percentile(warm, 0.99).toFixed(2)),
        rafWorstMs: Number(Math.max(...warm).toFixed(2)),
        drawCalls: appSamples.at(-1)?.drawCalls ?? 0,
        textures: particles?.textures ?? 0,
        programs: particles?.programs ?? 0,
        geometries: particles?.geometries ?? 0,
      };

      results.push(result);
      console.info(
        `${tier.padEnd(9)} ${state.padEnd(9)} ${String(result.particles).padStart(9)} particles  ` +
          `rAF p50 ${result.rafP50Ms} ms · p95 ${result.rafP95Ms} ms · p99 ${result.rafP99Ms} ms  ` +
          `app fps ${result.appFpsMedian} · p95 ${result.appP95Max} ms`,
      );
    }
  }

  const leaks = {};
  await setTier('high');
  await setState('tree');
  const before = await readParticles();
  for (let cycle = 0; cycle < 2; cycle += 1) {
    for (const state of ['explosion', 'galaxy', 'snowfall', 'aurora', 'star', 'gift', 'tree']) {
      await page.evaluate((next) => window.__NOEL__.setParticleState(next), state);
      await page.waitForFunction(
        (next) => {
          const snapshot = window.__NOEL__.snapshot();
          return (
            snapshot.particles?.state === next &&
            snapshot.particles.fromState === null &&
            snapshot.particles.targetPending === false
          );
        },
        state,
        { timeout: 60_000 },
      );
      await sleep(250);
    }
  }
  await sleep(1000);
  const afterStates = await readParticles();

  await setTier('ultra');
  await setTier('high');
  await sleep(800);
  await setState('galaxy');
  await setState('tree');
  const afterTiers = await readParticles();

  leaks.before = before;
  leaks.afterStates = afterStates;
  leaks.afterTiers = afterTiers;
  console.info(
    `\nLeak check: textures ${before?.textures} → ${afterStates?.textures} → ${afterTiers?.textures}, ` +
      `programs ${before?.programs} → ${afterStates?.programs} → ${afterTiers?.programs}, ` +
      `geometries ${before?.geometries} → ${afterStates?.geometries} → ${afterTiers?.geometries}.`,
  );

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
    settings: { tiers, states, sampleMs, settleMs },
    results,
    leaks,
    consoleErrors,
  };

  const outputDirectory = path.join(root, 'docs', 'benchmarks');
  await mkdir(outputDirectory, { recursive: true });
  const outputFile = path.join(outputDirectory, 'p1-particles.json');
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

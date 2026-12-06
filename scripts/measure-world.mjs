#!/usr/bin/env node
/**
 * Procedural world measurement.
 *
 * Records what the 3D clearing actually costs in a real browser: rAF frame
 * percentiles per environment, the built budget, renderer resources across a
 * tier rebuild, and pointer parallax. It never repeats a design value as a
 * measurement.
 *
 * Usage:
 *   npm run measure:world
 *   npm run measure:world -- --url=http://127.0.0.1:4173/ --no-build
 *   npm run measure:world -- --headed --port=4177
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
const headed = options.has('headed');
const browserName = options.get('browser') ?? 'chrome';
const skipBuild = options.has('no-build');
const outputFile = path.resolve(root, options.get('out') ?? 'docs/benchmarks/world.json');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const ENVIRONMENTS = ['golden', 'frozen', 'classic', 'cyber'];
const SAMPLE_MS = 2000;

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

const sampleFrames = (page, durationMs) =>
  page.evaluate(async (duration) => {
    const frames = [];
    await new Promise((resolve) => {
      let last = 0;
      let started = 0;
      const tick = (now) => {
        if (started === 0) {
          started = now;
          last = now;
          requestAnimationFrame(tick);
          return;
        }
        frames.push(now - last);
        last = now;
        if (now - started < duration) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });

    const sorted = [...frames].sort((a, b) => a - b);
    const pick = (percentile) =>
      sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * percentile)))] ?? 0;
    const total = frames.reduce((sum, value) => sum + value, 0);

    return {
      frames: frames.length,
      fps: Number((frames.length / (total / 1000)).toFixed(2)),
      p50FrameMs: Number(pick(0.5).toFixed(2)),
      p95FrameMs: Number(pick(0.95).toFixed(2)),
      worstFrameMs: Number(Math.max(...frames, 0).toFixed(2)),
    };
  }, durationMs);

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
  await page.waitForFunction(
    () =>
      window.__NOEL__?.snapshot().particles?.ready === true &&
      window.__NOEL__.snapshot().world?.ready === true,
    null,
    { timeout: 30_000 },
  );
  await sleep(1500);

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

  const readState = () =>
    page.evaluate(() => {
      const snapshot = window.__NOEL__.snapshot();
      return {
        environment: snapshot.environment,
        motion: snapshot.motion,
        world: snapshot.world,
        perf: snapshot.perf,
        textures: snapshot.particles?.textures ?? 0,
        programs: snapshot.particles?.programs ?? 0,
        geometries: snapshot.particles?.geometries ?? 0,
      };
    });

  // Warm up every environment so shader compilation is not attributed to a
  // measured sample.
  for (const environmentId of ENVIRONMENTS) {
    await page.evaluate((next) => window.__NOEL__.setEnvironment(next), environmentId);
    await page.waitForFunction(
      (next) => {
        const current = window.__NOEL__.snapshot().environment;
        return current.id === next && current.fromId === null && current.progress === 1;
      },
      environmentId,
      { timeout: 30_000 },
    );
  }
  await page.evaluate(() => window.__NOEL__.setEnvironment('golden'));
  await page.waitForFunction(
    () => {
      const current = window.__NOEL__.snapshot().environment;
      return current.id === 'golden' && current.fromId === null && current.progress === 1;
    },
    null,
    { timeout: 30_000 },
  );
  await sleep(800);

  const before = await readState();
  const results = [];

  for (const environmentId of ENVIRONMENTS) {
    await page.evaluate((next) => window.__NOEL__.setEnvironment(next), environmentId);
    await page.waitForFunction(
      (next) => {
        const current = window.__NOEL__.snapshot().environment;
        return current.id === next && current.fromId === null && current.progress === 1;
      },
      environmentId,
      { timeout: 30_000 },
    );
    await sleep(500);

    const frames = await sampleFrames(page, SAMPLE_MS);
    const state = await readState();
    results.push({ environment: environmentId, ...frames, ...state });
    console.info(
      `${environmentId.padEnd(8)} ${String(frames.fps).padStart(6)} fps · ` +
        `p50 ${frames.p50FrameMs} ms · p95 ${frames.p95FrameMs} ms · ` +
        `draws ${state.perf?.drawCalls ?? 0} · world ${state.world?.triangles ?? 0} tris`,
    );
  }

  const quality = [];
  for (const tier of ['low', 'high']) {
    await page.evaluate((next) => window.__NOEL__.setQuality(next), tier);
    await page.waitForFunction(
      (next) => {
        const snapshot = window.__NOEL__.snapshot();
        return snapshot.quality.tier === next && snapshot.world?.tier === next;
      },
      tier,
      { timeout: 30_000 },
    );
    await sleep(600);
    quality.push({ tier, ...(await readState()) });
  }

  await page.evaluate(() => window.__NOEL__.setQuality('auto'));
  await page.waitForFunction(() => window.__NOEL__.snapshot().world?.ready === true, null, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__NOEL__.setEnvironment('golden'));
  await page.waitForFunction(
    () => {
      const current = window.__NOEL__.snapshot().environment;
      return current.id === 'golden' && current.fromId === null && current.progress === 1;
    },
    null,
    { timeout: 30_000 },
  );
  await sleep(800);

  const readCameraX = () => page.evaluate(() => window.__NOEL__.snapshot().world?.camera.x ?? 0);

  await page.mouse.move(320, 400);
  await page.waitForFunction(
    () => (window.__NOEL__.snapshot().world?.camera.x ?? 0) < -0.05,
    null,
    { timeout: 5_000 },
  );
  await sleep(900);
  const leftX = await readCameraX();

  await page.mouse.move(960, 400);
  await page.waitForFunction(() => (window.__NOEL__.snapshot().world?.camera.x ?? 0) > 0.05, null, {
    timeout: 5_000,
  });
  await sleep(900);
  const rightX = await readCameraX();

  await page.evaluate(() => window.__NOEL__.setMotion('reduce'));
  await page.mouse.move(160, 400);
  await sleep(500);
  const reducedX = await readCameraX();
  const reduced = await readState();

  await page.evaluate(() => window.__NOEL__.setMotion('system'));
  await page.mouse.move(720, 450);
  await sleep(800);

  const after = await readState();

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
    settings: { environments: ENVIRONMENTS, sampleMs: SAMPLE_MS },
    results,
    quality,
    parallax: {
      leftX: Number(leftX.toFixed(3)),
      rightX: Number(rightX.toFixed(3)),
      reducedX: Number(reducedX.toFixed(3)),
      reducedMotion: reduced.motion,
      note: 'Camera x is the rendered position, not a latency measurement.',
    },
    resources: {
      before: {
        textures: before.textures,
        programs: before.programs,
        geometries: before.geometries,
      },
      after: {
        textures: after.textures,
        programs: after.programs,
        geometries: after.geometries,
      },
    },
    consoleErrors,
  };

  await mkdir(path.dirname(outputFile), { recursive: true });
  await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const high = quality.find((entry) => entry.tier === 'high');
  const low = quality.find((entry) => entry.tier === 'low');
  console.info(
    `\nWorld triangles: low ${low?.world?.triangles ?? '—'} → high ${high?.world?.triangles ?? '—'}.`,
  );
  console.info(
    `Particle resources: textures ${report.resources.before.textures} → ` +
      `${report.resources.after.textures}, programs ${report.resources.before.programs} → ` +
      `${report.resources.after.programs}, geometries ${report.resources.before.geometries} → ` +
      `${report.resources.after.geometries}.`,
  );
  console.info(
    `Parallax camera x: left ${report.parallax.leftX} · right ${report.parallax.rightX} · ` +
      `reduced ${report.parallax.reducedX}.`,
  );
  console.info(`Wrote ${path.relative(root, outputFile)}.`);
  if (consoleErrors.length > 0) {
    console.info(`Console errors: ${consoleErrors.length}`);
    for (const error of consoleErrors) console.info(`  ${error}`);
  }

  await browser.close();
} finally {
  await stopPreview();
}

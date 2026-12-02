#!/usr/bin/env node
/**
 * P2 environment transition benchmark.
 *
 * Measures how long the four environment crossfades actually take in a real
 * browser, and checks that switching worlds does not allocate renderer
 * resources. The authored duration is 1.2 s; this script records the observed
 * wall-clock time instead of repeating the design value.
 *
 * Usage:
 *   npm run benchmark:environments
 *   npm run benchmark:environments -- --url=http://127.0.0.1:4173/ --no-build
 *   npm run benchmark:environments -- --cycles=2 --headed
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
const cycles = Math.max(1, Number(options.get('cycles') ?? 3));
const headed = options.has('headed');
const browserName = options.get('browser') ?? 'chrome';
const skipBuild = options.has('no-build');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const ENVIRONMENTS = ['golden', 'frozen', 'classic', 'cyber'];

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

  const readResources = () =>
    page.evaluate(() => {
      const snapshot = window.__NOEL__.snapshot();
      return {
        environment: snapshot.environment,
        textures: snapshot.particles?.textures ?? 0,
        programs: snapshot.particles?.programs ?? 0,
        geometries: snapshot.particles?.geometries ?? 0,
        drawCalls: snapshot.perf?.drawCalls ?? 0,
      };
    });

  // Warm up every environment once before measuring, so shader and texture
  // setup is not attributed to the transition.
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
  await sleep(500);

  const before = await readResources();
  const results = [];

  for (let cycle = 0; cycle < cycles; cycle += 1) {
    for (const target of ENVIRONMENTS) {
      const from = (await page.evaluate(() => window.__NOEL__.snapshot().environment.id)) ?? target;
      if (from === target) continue;

      const started = await page.evaluate((next) => {
        const start = performance.now();
        window.__NOEL__.setEnvironment(next);
        return start;
      }, target);

      await page.waitForFunction(
        (next) => {
          const current = window.__NOEL__.snapshot().environment;
          return current.id === next && current.fromId === null && current.progress === 1;
        },
        target,
        { timeout: 30_000, polling: 'raf' },
      );

      const ended = await page.evaluate(() => performance.now());
      const durationMs = Number((ended - started).toFixed(1));
      results.push({ from, to: target, durationMs });
      console.info(
        `${String(cycle + 1).padStart(2)}  ${from.padEnd(8)} → ${target.padEnd(8)} ${durationMs.toFixed(1)} ms`,
      );
    }
  }

  await sleep(800);
  const after = await readResources();
  const durations = results.map((result) => result.durationMs);
  const average = durations.reduce((total, value) => total + value, 0) / durations.length;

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
    settings: { cycles, authoredTransitionMs: 1200 },
    results,
    summary: {
      samples: durations.length,
      averageMs: Number(average.toFixed(1)),
      minMs: Number(Math.min(...durations).toFixed(1)),
      maxMs: Number(Math.max(...durations).toFixed(1)),
    },
    resources: { before, after },
    consoleErrors,
  };

  const outputDirectory = path.join(root, 'docs', 'benchmarks');
  await mkdir(outputDirectory, { recursive: true });
  const outputFile = path.join(outputDirectory, 'p2-environments.json');
  await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.info(
    `\n${durations.length} transitions · average ${report.summary.averageMs} ms · ` +
      `range ${report.summary.minMs}–${report.summary.maxMs} ms.`,
  );
  console.info(
    `Resources: textures ${before.textures} → ${after.textures}, ` +
      `programs ${before.programs} → ${after.programs}, ` +
      `geometries ${before.geometries} → ${after.geometries}.`,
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

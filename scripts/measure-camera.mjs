#!/usr/bin/env node
/**
 * P3 real-camera evidence capture.
 *
 * Opens a visible Chrome window, asks for the same explicit consent as the app,
 * then guides a person through three short phases: one open hand, pinch pulses
 * and two hands. It records tracker snapshots and gesture controls only; no
 * frame, image or video is written to disk or leaves the machine.
 *
 * This is a local evidence tool, not a CI test. It needs a physical camera and
 * the generated `public/mediapipe` assets:
 *
 *   npm run setup:assets
 *   npm run measure:camera
 *
 * The output is `docs/benchmarks/p3-camera.json`. Coverage is not accuracy:
 * there is no ground-truth annotation and end-to-end camera/display latency is
 * not measured. See `docs/P3-GATE.md` for what the numbers mean.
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
const seconds = Number(options.get('seconds') ?? 8);
// Four seconds at 24 fps flushes the tracker's 90-sample inference window, so
// the reported percentiles do not include model loading or the first shader
// compile.
const warmupMs = Number(options.get('warmup') ?? 4000);
const headed = !options.has('headless');
const browserName = options.get('browser') ?? 'chrome';
const skipBuild = options.has('no-build');
const outputFile = path.resolve(
  root,
  options.get('output') ?? path.join('docs', 'benchmarks', 'p3-camera.json'),
);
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

const quantile = (values, ratio) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)));
  return sorted[index];
};

const round = (value) => Number(value.toFixed(4));

const summarize = (samples) => {
  const withHands = samples.filter((sample) => sample.hands > 0);
  const inference = samples.map((sample) => sample.inferenceMs);
  const fps = samples.map((sample) => sample.fps).filter((value) => value > 0);
  const confidence = withHands.map((sample) => sample.confidence);
  const scales = samples.map((sample) => sample.scale);
  const rotations = samples.map((sample) => sample.rotation);

  let burstEvents = 0;
  let previousBurst = 0;
  for (const sample of samples) {
    if (sample.burst >= 0.5 && previousBurst < 0.5) burstEvents += 1;
    previousBurst = sample.burst;
  }

  return {
    samples: samples.length,
    handCoverage: round(withHands.length / Math.max(1, samples.length)),
    twoHandCoverage: round(
      samples.filter((sample) => sample.hands >= 2).length / Math.max(1, samples.length),
    ),
    meanHands: round(
      samples.reduce((sum, sample) => sum + sample.hands, 0) / Math.max(1, samples.length),
    ),
    maxHands: samples.reduce((max, sample) => Math.max(max, sample.hands), 0),
    inferenceP50Ms: round(quantile(inference, 0.5)),
    inferenceP95Ms: round(quantile(inference, 0.95)),
    inferenceWorstMs: round(inference.length === 0 ? 0 : Math.max(...inference)),
    fpsMedian: round(quantile(fps, 0.5)),
    confidenceP50: round(quantile(confidence, 0.5)),
    burstEvents,
    scaleMin: round(Math.min(...scales)),
    scaleMax: round(Math.max(...scales)),
    rotationMin: round(Math.min(...rotations)),
    rotationMax: round(Math.max(...rotations)),
  };
};

const phases = [
  {
    id: 'one-hand',
    title: 'Một bàn tay mở',
    instruction: 'Giơ một bàn tay mở trong khung, di chuyển chậm.',
    instructionEn: 'Hold one open hand in frame and move it slowly.',
  },
  {
    id: 'pinch',
    title: 'Chụm và mở',
    instruction: 'Chụm ngón cái với ngón trỏ rồi mở ra, lặp lại.',
    instructionEn: 'Pinch thumb and index together, release, and repeat.',
  },
  {
    id: 'two-hands',
    title: 'Hai bàn tay',
    instruction: 'Giơ hai bàn tay, để hai tay cách nhau.',
    instructionEn: 'Hold both hands in frame, apart from each other.',
  },
].map((phase) => ({ ...phase, durationMs: seconds * 1000 }));

let preview = null;
let browser = null;
let measurementFinished = false;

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

  const launchOptions = {
    headless: !headed,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  };
  if (browserName === 'chrome') launchOptions.channel = 'chrome';

  browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    permissions: ['camera'],
  });
  const page = await context.newPage();
  await page.bringToFront();

  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
      console.error(`[browser console] ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => {
    consoleErrors.push(error.message);
    console.error(`[browser page error] ${error.message}`);
  });
  page.on('requestfailed', (request) => {
    const message = `${request.url()}: ${request.failure()?.errorText ?? 'request failed'}`;
    consoleErrors.push(message);
    console.error(`[browser request failed] ${message}`);
  });
  page.on('crash', () => {
    if (!measurementFinished) console.error('[browser] The camera test page crashed.');
  });
  page.on('close', () => {
    if (!measurementFinished)
      console.error('[browser] The camera test page closed before results.');
  });
  browser.on('disconnected', () => {
    if (!measurementFinished) console.error('[browser] Chrome disconnected before results.');
  });

  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
  await page.locator('[data-action="enter"]').click();
  await page.waitForFunction(() => window.__NOEL__?.snapshot().particles?.ready === true, null, {
    timeout: 30_000,
  });

  await page.locator('[data-action="settings"]').click();
  await page.locator('[data-action="camera-toggle"]').click();
  await page.locator('[data-action="camera-allow"]').click();

  await page.waitForFunction(
    () => {
      const gesture = window.__NOEL__?.gesture();
      return gesture?.tracker === 'ready' || gesture?.tracker === 'error';
    },
    null,
    { timeout: 45_000 },
  );

  const tracker = await page.evaluate(() => window.__NOEL__?.gesture() ?? null);
  if (tracker?.tracker !== 'ready') {
    throw new Error(
      `The hand tracker did not become ready: ${tracker?.error ?? 'unknown error'}. ` +
        'Run `npm run setup:assets` and check that the camera is available.',
    );
  }

  try {
    await page.waitForFunction(
      () => {
        const gesture = window.__NOEL__?.gesture();
        return (
          gesture?.tracker === 'ready' &&
          gesture.inferenceMs > 0 &&
          gesture.fps > 0 &&
          gesture.p95InferenceMs < 500
        );
      },
      null,
      { timeout: 20_000 },
    );
  } catch {
    console.warn('Warm inference did not settle within 20s; continuing with the timed warmup.');
  }

  const camera = await page.evaluate(() => window.__NOEL__?.camera() ?? null);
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

  if (camera) {
    console.info(
      `Camera ${camera.width}×${camera.height} · tracker ${tracker.delegate} · ` +
        `${environment.quality.tier} tier · ${environment.quality.maxParticles.toLocaleString('en-US')} particles`,
    );
  }

  console.info(
    `\nWarming up for ${warmupMs / 1000}s, then ${phases.length} phases × ${seconds}s. ` +
      'Follow the prompts in the Chrome window.',
  );
  console.info(
    'The window shows only the local camera preview; nothing is recorded and only numbers are stored.\n',
  );

  const samples = await page.evaluate(
    async ({ phases: schedule, sampleMs, warmupMs: warmup }) => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const overlay = document.createElement('div');
      overlay.setAttribute('data-noel-measure', 'true');
      overlay.style.cssText = [
        'position:fixed',
        'left:50%',
        'bottom:28px',
        'transform:translateX(-50%)',
        'z-index:2147483647',
        'min-width:min(520px,90vw)',
        'padding:18px 24px 16px',
        'border:1px solid rgba(255,255,255,0.16)',
        'border-radius:14px',
        'background:rgba(5,7,14,0.86)',
        'box-shadow:0 24px 80px rgba(0,0,0,0.55)',
        'backdrop-filter:blur(14px)',
        'color:#f4f1ea',
        "font-family:'Be Vietnam Pro',system-ui,sans-serif",
        'text-align:center',
        'pointer-events:none',
      ].join(';');
      overlay.innerHTML =
        '<p data-measure-title style="margin:0;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#d7b56d"></p>' +
        '<p data-measure-hint style="margin:8px 0 0;font-size:15px;line-height:1.5"></p>' +
        '<p data-measure-status style="margin:10px 0 0;font-size:12px;color:#9aa4b2"></p>' +
        '<div style="margin-top:12px;height:3px;background:rgba(255,255,255,0.12);border-radius:999px;overflow:hidden">' +
        '<div data-measure-bar style="height:100%;width:0;background:linear-gradient(90deg,#d7b56d,#9fd4f2);transition:width .1s linear"></div>' +
        '</div>';
      document.body.append(overlay);

      const title = overlay.querySelector('[data-measure-title]');
      const hint = overlay.querySelector('[data-measure-hint]');
      const status = overlay.querySelector('[data-measure-status]');
      const bar = overlay.querySelector('[data-measure-bar]');
      const collected = [];

      title.textContent = 'Đang khởi động';
      hint.textContent = 'Giữ tay ra khỏi khung để ổn định tracker. / Keep hands out of frame.';
      status.textContent = 'Warming up';
      await wait(warmup);

      for (const phase of schedule) {
        const started = performance.now();
        let nextSample = started;
        while (performance.now() - started < phase.durationMs) {
          const now = performance.now();
          const elapsed = now - started;
          const remaining = Math.max(0, Math.ceil((phase.durationMs - elapsed) / 1000));
          title.textContent = `${phase.title} · ${remaining}s`;
          hint.textContent = phase.instruction;
          bar.style.width = `${Math.min(100, (elapsed / phase.durationMs) * 100)}%`;

          if (now >= nextSample) {
            const gesture = window.__NOEL__?.gesture() ?? null;
            const control = window.__NOEL__?.gestureControl() ?? null;
            collected.push({
              phase: phase.id,
              atMs: Math.round(elapsed),
              hands: gesture?.hands ?? 0,
              confidence: Number((gesture?.confidence ?? 0).toFixed(4)),
              inferenceMs: Number((gesture?.inferenceMs ?? 0).toFixed(3)),
              p95InferenceMs: Number((gesture?.p95InferenceMs ?? 0).toFixed(3)),
              fps: Number((gesture?.fps ?? 0).toFixed(2)),
              tracker: gesture?.tracker ?? 'idle',
              delegate: gesture?.delegate ?? null,
              source: control?.source ?? 'pointer',
              present: control?.present ?? false,
              strength: Number((control?.strength ?? 0).toFixed(4)),
              burst: Number((control?.burst ?? 0).toFixed(4)),
              scale: Number((control?.scale ?? 1).toFixed(4)),
              rotation: Number((control?.rotation ?? 0).toFixed(4)),
              pointerX: Number((control?.pointer.x ?? 0.5).toFixed(4)),
              pointerY: Number((control?.pointer.y ?? 0.5).toFixed(4)),
            });
            nextSample = now + sampleMs;

            if (gesture && gesture.hands === 0 && elapsed > 3_000) {
              status.textContent = 'Chưa thấy bàn tay — đưa tay vào khung. / No hand yet.';
              status.style.color = '#e2a08a';
            } else {
              status.textContent = `${gesture?.hands ?? 0} tay · ${gesture?.fps ?? 0} fps · ${gesture?.inferenceMs ?? 0} ms`;
              status.style.color = '#9aa4b2';
            }
          }

          await wait(50);
        }
      }

      overlay.remove();
      return collected;
    },
    { phases, sampleMs: 250, warmupMs },
  );

  await page.evaluate(() => {
    document.querySelector('[data-action="camera-stop"]')?.click();
  });
  await page.waitForFunction(() => window.__NOEL__?.camera().status === 'stopped', null, {
    timeout: 10_000,
  });

  const byPhase = phases.map((phase) => {
    const phaseSamples = samples.filter((sample) => sample.phase === phase.id);
    return {
      id: phase.id,
      title: phase.title,
      instruction: phase.instruction,
      instructionEn: phase.instructionEn,
      seconds,
      ...summarize(phaseSamples),
    };
  });
  const overall = summarize(samples);
  const finalTracker = samples.at(-1) ?? tracker;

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
    camera: camera
      ? {
          width: camera.width,
          height: camera.height,
          trackStates: camera.trackStates,
        }
      : null,
    tracker: {
      status: finalTracker.tracker,
      delegate: finalTracker.delegate,
      p95InferenceMs: finalTracker.p95InferenceMs,
      fps: finalTracker.fps,
    },
    settings: {
      warmupMs,
      phases: phases.map(({ id, title, durationMs }) => ({ id, title, durationMs })),
      sampleMs: 250,
      notes: [
        'Only tracker snapshots and gesture controls are recorded; no image or video is stored.',
        'The top-level tracker block is the final sample; phase summaries are below it.',
        'The warmup keeps hands out of frame so model loading is not in the percentiles.',
        'Coverage is the share of samples with at least one hand, not detection accuracy.',
        'There is no ground-truth annotation, so false positives and false negatives are not computed.',
        'End-to-end latency from camera exposure to the rendered frame is not measured.',
        'Run on the stated hardware, in the stated lighting and framing; results are a single session.',
      ],
    },
    overall,
    phases: byPhase,
    samples,
    consoleErrors,
  };

  await mkdir(path.dirname(outputFile), { recursive: true });
  await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  measurementFinished = true;

  console.info('\nResults');
  for (const phase of byPhase) {
    console.info(
      `  ${phase.id.padEnd(10)} coverage ${(phase.handCoverage * 100).toFixed(0)}% · ` +
        `${phase.fpsMedian} fps · inference p95 ${phase.inferenceP95Ms} ms · ` +
        `${phase.burstEvents} bursts`,
    );
  }
  console.info(
    `\nOverall: ${(overall.handCoverage * 100).toFixed(0)}% one-hand coverage, ` +
      `${(overall.twoHandCoverage * 100).toFixed(0)}% two-hand coverage, ` +
      `inference p95 ${overall.inferenceP95Ms} ms.`,
  );
  console.info(`Wrote ${path.relative(root, outputFile)}.`);
  console.info(
    'Coverage is not accuracy; there is no ground truth and end-to-end latency is not measured.',
  );
  if (consoleErrors.length > 0) {
    console.info(`Console errors: ${consoleErrors.length}`);
    for (const error of consoleErrors) console.info(`  ${error}`);
  }
} finally {
  if (browser?.isConnected()) await browser.close();
  await stopPreview();
}

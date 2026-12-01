#!/usr/bin/env node
/**
 * Captures the documentation screenshots.
 *
 * Start a server first:
 *   npm run dev -- --port 4173
 *   npm run docs:screenshots
 *
 * The P1 captures require a browser with float render targets. When the particle
 * engine is unsupported, the script skips them and leaves the P0 evidence in
 * `docs/assets` untouched.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const readFlag = (flag, fallback) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : fallback;
};

const url = readFlag('--url', 'http://127.0.0.1:4173');
const output = path.resolve(root, readFlag('--out', 'docs/assets'));
const useChromium = args.includes('--chromium');
const states = ['tree', 'explosion', 'galaxy', 'snowfall', 'aurora', 'star', 'gift'];

await mkdir(output, { recursive: true });

const browser = await chromium.launch(useChromium ? {} : { channel: 'chrome' });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
});

const settleState = async (state) => {
  await page.evaluate((next) => window.__NOEL__.setParticleState(next), state);
  await page.waitForFunction(
    (next) => {
      const particles = window.__NOEL__.snapshot().particles;
      return (
        particles?.ready === true &&
        particles.state === next &&
        particles.fromState === null &&
        particles.morph === 0 &&
        particles.targetPending === false
      );
    },
    state,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(2000);
};

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('html[data-ready="true"]');
  await page.waitForTimeout(1400);

  const supported = await page.evaluate(
    () => window.__NOEL__.snapshot().particles?.supported === true,
  );

  if (supported) {
    await page.screenshot({ path: path.join(output, 'p1-intro.jpg'), type: 'jpeg', quality: 86 });

    await page.locator('[data-action="enter"]').click();
    await page.locator('[data-ui="intro"]').waitFor({ state: 'hidden' });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(output, 'p1-stage.jpg'), type: 'jpeg', quality: 86 });

    await page.waitForFunction(() => window.__NOEL__.snapshot().particles?.ready === true, null, {
      timeout: 30_000,
    });
    for (const state of states) {
      await settleState(state);
      await page.screenshot({
        path: path.join(output, `p1-${state}.jpg`),
        type: 'jpeg',
        quality: 86,
      });
    }
    console.info(`✓ Screenshots written to ${path.relative(root, output)}`);
  } else {
    console.warn(
      'Particles are unsupported in this browser; P1 captures were skipped and ' +
        'the P0 evidence was left untouched.',
    );
  }
} finally {
  await browser.close();
}

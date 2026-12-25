#!/usr/bin/env node
/**
 * Captures the documentation screenshots for the shipped Atelier scene.
 *
 * Start a server first:
 *   npm run dev -- --port 4173
 *   npm run docs:screenshots
 *
 * The captures require WebGL2. If the scene is unavailable, the script exits
 * without overwriting the existing evidence.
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

await mkdir(output, { recursive: true });

const browser = await chromium.launch(useChromium ? {} : { channel: 'chrome' });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
});

const shot = async (name, quality = 88) => {
  await page.screenshot({
    path: path.join(output, name),
    type: 'jpeg',
    quality,
  });
  console.info(`✓ ${name}`);
};

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('html[data-ready="true"]');
  await page.waitForTimeout(1600);

  const available = await page.evaluate(() => window.__NOEL__.snapshot().webglAvailable === true);

  if (!available) {
    console.warn('WebGL2 is unavailable in this browser; no screenshots were written.');
    process.exitCode = 0;
  } else {
    await shot('p4-intro.jpg', 86);

    await page.locator('[data-action="enter"]').click();
    await page.waitForFunction(() => window.__NOEL__.snapshot().introVisible === false);
    await page.waitForTimeout(1400);
    await shot('p4-stage.jpg');
    await shot('showcase-stage.jpg', 90);

    await page.setViewportSize({ width: 1280, height: 640 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(output, 'social-preview.png'), type: 'png' });
    console.info('✓ social-preview.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(1000);

    await page.evaluate(() => {
      const params = new URLSearchParams({
        to: 'Mẹ',
        from: 'Quân',
        msg: 'Giáng sinh an lành bên gia đình mình.',
      });
      location.hash = params.toString();
    });
    await page.waitForSelector('[data-ui="greeting"][open]');
    await page.waitForTimeout(400);
    await shot('p4-greeting.jpg', 88);
    await page.evaluate(() => {
      const dialog = document.querySelector('[data-ui="greeting"]');
      if (dialog instanceof HTMLDialogElement && dialog.open) dialog.close();
      history.replaceState(null, '', location.pathname);
    });
    await page.waitForTimeout(400);

    await page.evaluate(() => window.__NOEL__.selectGift('ember'));
    await page.waitForFunction(() => window.__NOEL__.snapshot().selected === 'ember');
    await page.waitForTimeout(1000);
    await shot('p4-gift.jpg', 86);

    await page.evaluate(() => window.__NOEL__.closeMessage());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    await shot('p4-mobile.jpg', 84);

    console.info(`\nScreenshots written to ${path.relative(root, output)}.`);
  }
} finally {
  await browser.close();
}

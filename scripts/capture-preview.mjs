#!/usr/bin/env node
/**
 * Captures the two P0 documentation screenshots.
 *
 * Start a server first:
 *   npm run dev -- --port 4173
 *   npm run docs:screenshots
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

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('html[data-ready="true"]');
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(output, 'p0-intro.jpg'), type: 'jpeg', quality: 86 });

  await page.locator('[data-action="enter"]').click();
  await page.locator('[data-ui="intro"]').waitFor({ state: 'hidden' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(output, 'p0-stage.jpg'), type: 'jpeg', quality: 86 });

  console.info(`✓ Screenshots written to ${path.relative(root, output)}`);
} finally {
  await browser.close();
}

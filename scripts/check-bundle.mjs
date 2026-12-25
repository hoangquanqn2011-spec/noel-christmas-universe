#!/usr/bin/env node
/**
 * Bundle budget check.
 *
 * Reads the built `dist/index.html`, sums the JavaScript and CSS the first
 * paint needs, and asserts the MediaPipe vision bundle stays a lazy chunk that
 * is not preloaded. This is a byte budget, not a performance claim.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

// v7.3.0 adds the shareable greeting card, native share/copy fallbacks, the
// light ribbon and shooting-star shader (~7.9 kB raw / ~5.5 kB gzip of initial
// JS). The CSS stays inside its original 40 kB raw budget; only the JS budget
// is raised by 10 kB raw / 2 kB gzip, keeping the same tight-margin policy.
const BUDGETS = {
  initialJsRaw: 1_060_000,
  initialJsGzip: 287_000,
  initialCssRaw: 40_000,
  initialCssGzip: 9_000,
  lazyVisionRaw: 220_000,
  lazyVisionGzip: 65_000,
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const main = async () => {
  const html = await readFile(path.join(dist, 'index.html'), 'utf8');
  const initialJs = new Set();
  const initialCss = new Set();

  for (const match of html.matchAll(/<(script|link)\b([^>]*)>/gi)) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const reference = /(?:src|href)="\.\/(assets\/[^"]+)"/i.exec(attrs)?.[1];
    if (!reference) continue;
    if (tag === 'script' || /rel="modulepreload"/i.test(attrs)) initialJs.add(reference);
    else if (/rel="stylesheet"/i.test(attrs)) initialCss.add(reference);
  }

  assert(initialJs.size > 0, 'dist/index.html does not reference an entry script.');
  assert(initialCss.size > 0, 'dist/index.html does not reference a stylesheet.');

  const totals = async (files) => {
    let raw = 0;
    let gzip = 0;
    for (const file of files) {
      const bytes = await readFile(path.join(dist, file));
      raw += bytes.length;
      gzip += gzipSync(bytes, { level: 9 }).length;
    }
    return { raw, gzip, count: files.size ?? files.length };
  };

  const js = await totals(initialJs);
  const css = await totals(initialCss);
  const assets = await readdir(path.join(dist, 'assets'));
  const visionChunks = assets.filter((name) => /^vision_bundle-.*\.js$/.test(name));

  assert(visionChunks.length > 0, 'The lazy MediaPipe vision chunk is missing from dist/assets.');
  for (const chunk of visionChunks) {
    assert(
      !html.includes(chunk),
      `The lazy MediaPipe chunk ${chunk} must not be referenced by index.html.`,
    );
  }
  const vision = await totals(visionChunks.map((chunk) => `assets/${chunk}`));

  assert(
    js.raw <= BUDGETS.initialJsRaw,
    `Initial JS is ${js.raw} bytes raw, over the ${BUDGETS.initialJsRaw} budget.`,
  );
  assert(
    js.gzip <= BUDGETS.initialJsGzip,
    `Initial JS is ${js.gzip} bytes gzip, over the ${BUDGETS.initialJsGzip} budget.`,
  );
  assert(
    css.raw <= BUDGETS.initialCssRaw,
    `Initial CSS is ${css.raw} bytes raw, over the ${BUDGETS.initialCssRaw} budget.`,
  );
  assert(
    css.gzip <= BUDGETS.initialCssGzip,
    `Initial CSS is ${css.gzip} bytes gzip, over the ${BUDGETS.initialCssGzip} budget.`,
  );
  assert(
    vision.raw <= BUDGETS.lazyVisionRaw,
    `Lazy vision JS is ${vision.raw} bytes raw, over the ${BUDGETS.lazyVisionRaw} budget.`,
  );
  assert(
    vision.gzip <= BUDGETS.lazyVisionGzip,
    `Lazy vision JS is ${vision.gzip} bytes gzip, over the ${BUDGETS.lazyVisionGzip} budget.`,
  );

  console.info(
    `Bundle budget passed: initial JS ${js.raw} B raw / ${js.gzip} B gzip ` +
      `(${js.count} files), CSS ${css.raw} B / ${css.gzip} B, ` +
      `lazy vision ${vision.raw} B / ${vision.gzip} B.`,
  );
};

try {
  await main();
} catch (error) {
  console.error(`check-bundle — ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

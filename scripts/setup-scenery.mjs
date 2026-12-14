#!/usr/bin/env node
/**
 * Downloads the pinned CC0 scenery into public/scenery.
 *
 * Runtime requests stay same-origin: the browser only asks this site for the
 * HDRI and textures. The download happens at build time and is verified against
 * the byte length and SHA-256 in scripts/scenery-manifest.mjs.
 *
 * Usage:
 *   npm run setup:scenery
 *   npm run setup:scenery -- --strict
 *   npm run setup:scenery -- --force
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { SCENERY_ASSETS, SCENERY_BUDGET_BYTES, SCENERY_ROOT } from './scenery-manifest.mjs';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const force = args.includes('--force');
const destinationRoot = path.join(root, SCENERY_ROOT);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const fail = (message) => {
  console.error(`setup:scenery — ${message}`);
  process.exit(1);
};

const verify = async (asset) => {
  const target = path.join(destinationRoot, asset.dest);

  if (!force) {
    try {
      const bytes = await readFile(target);
      if (bytes.byteLength === asset.bytes && sha256(bytes) === asset.sha256) {
        console.info(`✓ ${asset.dest} (${formatSize(asset.bytes)}; sha256 verified)`);
        return true;
      }
      console.warn(`! ${asset.dest} is stale or corrupt; re-downloading.`);
    } catch {
      // Missing file: fall through to the download.
    }
  }

  let response;
  try {
    response = await fetch(asset.url, { redirect: 'follow' });
  } catch (error) {
    const message = `Could not download ${asset.dest}: ${
      error instanceof Error ? error.message : error
    }`;
    if (strict) fail(message);
    console.warn(`! ${message}`);
    return false;
  }

  if (!response.ok) {
    const message = `Could not download ${asset.dest}: HTTP ${response.status}.`;
    if (strict) fail(message);
    console.warn(`! ${message}`);
    return false;
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength !== asset.bytes) {
    const message = `${asset.dest} is ${bytes.byteLength} bytes; expected ${asset.bytes}. Refusing an unpinned file.`;
    if (strict) fail(message);
    console.warn(`! ${message}`);
    return false;
  }

  const digest = sha256(bytes);
  if (digest !== asset.sha256) {
    const message = `${asset.dest} checksum ${digest}; expected ${asset.sha256}.`;
    if (strict) fail(message);
    console.warn(`! ${message}`);
    return false;
  }

  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  console.info(`↓ ${asset.dest} (${formatSize(bytes.byteLength)}; sha256 verified)`);
  return true;
};

const results = [];
for (const asset of SCENERY_ASSETS) {
  results.push(await verify(asset));
}

const ready = results.every(Boolean);
const readyBytes = SCENERY_ASSETS.reduce(
  (total, asset, index) => (results[index] ? total + asset.bytes : total),
  0,
);

if (!ready) {
  const missing = SCENERY_ASSETS.filter((_, index) => !results[index]).map((asset) => asset.dest);
  console.warn(
    `\nScenery is incomplete (${missing.join(', ')}). The Atelier falls back to its procedural sky, snow and bark. Pass --strict to make this fatal.`,
  );
  process.exit(strict ? 1 : 0);
}

console.info(
  `\nAll ${SCENERY_ASSETS.length} scenery files ready in ${path.relative(root, destinationRoot)} (${formatSize(readyBytes)}; budget ${formatSize(SCENERY_BUDGET_BYTES)}).`,
);

#!/usr/bin/env node
/**
 * Verifies that a built site contains the pinned CC0 scenery.
 *
 * Deploy and Release run this after `npm run build`, so a pipeline that forgets
 * `npm run setup:scenery` fails before publishing a build that would fall back to
 * the procedural environment at runtime.
 *
 * Usage:
 *   node scripts/check-scenery.mjs dist
 */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { SCENERY_ASSETS, SCENERY_DIST_ROOT } from './scenery-manifest.mjs';

const root = path.resolve(process.argv[2] ?? 'dist');
const failures = [];

for (const asset of SCENERY_ASSETS) {
  const target = path.join(root, SCENERY_DIST_ROOT, asset.dest);

  try {
    const info = await stat(target);
    if (!info.isFile() || info.size !== asset.bytes) {
      failures.push(`${asset.dest} (${info.size} bytes, expected ${asset.bytes})`);
      continue;
    }

    const digest = createHash('sha256')
      .update(await readFile(target))
      .digest('hex');
    if (digest !== asset.sha256) {
      failures.push(`${asset.dest} (sha256 ${digest}, expected ${asset.sha256})`);
      continue;
    }

    console.info(`✓ ${asset.dest} (${(info.size / 1024 / 1024).toFixed(2)} MB)`);
  } catch {
    failures.push(`${asset.dest} (missing)`);
  }
}

if (failures.length > 0) {
  console.error('Scenery assets are incomplete:');
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  console.error('Run "npm run setup:scenery -- --strict" before building.');
  process.exit(1);
}

console.info(`Scenery is complete in ${path.relative(process.cwd(), root) || '.'}.`);

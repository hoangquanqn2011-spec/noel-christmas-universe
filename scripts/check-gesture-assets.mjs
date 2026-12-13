#!/usr/bin/env node
/**
 * Verifies that a built site contains the local MediaPipe runtime and hand
 * model. The deploy and release workflows run this after `npm run build`, so a
 * pipeline that forgets `npm run setup:assets` fails before it publishes.
 *
 * Usage:
 *   node scripts/check-gesture-assets.mjs dist
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(process.argv[2] ?? 'dist');
const expected = [
  { file: 'mediapipe/wasm/vision_wasm_internal.js', minimum: 100_000 },
  { file: 'mediapipe/wasm/vision_wasm_internal.wasm', minimum: 1_000_000 },
  { file: 'mediapipe/models/hand_landmarker.task', minimum: 1_000_000 },
];

const missing = [];

for (const entry of expected) {
  const target = path.join(root, entry.file);
  try {
    const info = await stat(target);
    if (!info.isFile() || info.size < entry.minimum) {
      missing.push(`${entry.file} (${info.size} bytes, expected at least ${entry.minimum})`);
      continue;
    }
    console.info(`✓ ${entry.file} (${(info.size / 1024 / 1024).toFixed(2)} MB)`);
  } catch {
    missing.push(`${entry.file} (missing)`);
  }
}

if (missing.length > 0) {
  console.error('Gesture assets are incomplete:');
  for (const item of missing) console.error(`  ✗ ${item}`);
  console.error('Run "npm run setup:assets -- --download-model --strict" before building.');
  process.exit(1);
}

console.info(`Gesture assets are complete in ${path.relative(process.cwd(), root) || '.'}.`);

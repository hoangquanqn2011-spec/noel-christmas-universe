#!/usr/bin/env node
/**
 * Copies the MediaPipe runtime and the hand landmark model into public/mediapipe.
 *
 * P0 does not load these files. They are prepared here so P3 (gesture input)
 * can be developed offline without calling a CDN. The generated directory is
 * ignored by git; CI never needs to run this script.
 *
 * Usage:
 *   npm run setup:assets
 *   npm run setup:assets -- --model "C:\path\to\hand_landmarker.task"
 *   npm run setup:assets -- --strict
 */
import { cp, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);

const readFlagValue = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const strict = args.includes('--strict');
const wasmSource = path.resolve(
  root,
  readFlagValue('--wasm-source') ?? 'node_modules/@mediapipe/tasks-vision/wasm',
);
const destinationRoot = path.join(root, 'public', 'mediapipe');
const wasmDestination = path.join(destinationRoot, 'wasm');
const modelDestination = path.join(destinationRoot, 'models', 'hand_landmarker.task');

const modelCandidates = [
  readFlagValue('--model'),
  process.env.NOEL_HAND_MODEL,
  path.resolve(root, '..', '10A14-INFINITE-PARTICLE', 'public', 'models', 'hand_landmarker.task'),
  path.resolve(root, 'public', 'models', 'hand_landmarker.task'),
].filter(Boolean);

const isFile = async (file) => {
  try {
    const info = await stat(file);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
};

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

const fail = (message) => {
  console.error(`setup:assets — ${message}`);
  process.exit(1);
};

if (!(await isFile(path.join(wasmSource, 'vision_wasm_module_internal.js')))) {
  fail(
    `MediaPipe WASM was not found at ${wasmSource}. Run "npm ci" first or pass --wasm-source <dir>.`,
  );
}

await mkdir(destinationRoot, { recursive: true });
await cp(wasmSource, wasmDestination, { recursive: true, force: true });

const wasmInfo = await stat(path.join(wasmDestination, 'vision_wasm_module_internal.wasm'));
console.info(
  `✓ MediaPipe WASM  → ${path.relative(root, wasmDestination)} (${formatSize(wasmInfo.size)})`,
);

let modelSource;
for (const candidate of modelCandidates) {
  if (await isFile(candidate)) {
    modelSource = candidate;
    break;
  }
}

if (!modelSource) {
  const message = [
    'Hand landmark model was not found.',
    'Pass --model <path>, set NOEL_HAND_MODEL, or place it at public/models/hand_landmarker.task.',
    'P0 does not need this file; gestures arrive in P3.',
  ].join('\n');

  if (strict) fail(message);
  console.warn(`! ${message}`);
  process.exit(0);
}

await mkdir(path.dirname(modelDestination), { recursive: true });
await cp(modelSource, modelDestination, { force: true });

const modelInfo = await stat(modelDestination);
console.info(
  `✓ Hand model      → ${path.relative(root, modelDestination)} (${formatSize(modelInfo.size)})`,
);
console.info(`  Source: ${modelSource}`);
console.info(
  'Assets are ready for the P3 gesture phase. Nothing was uploaded or modified outside this repository.',
);

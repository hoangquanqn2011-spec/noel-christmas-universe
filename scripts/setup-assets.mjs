#!/usr/bin/env node
/**
 * Copies the MediaPipe runtime and the hand landmark model into public/mediapipe.
 *
 * The WASM comes from the locked `@mediapipe/tasks-vision` package. The model can
 * come from a local file (--model, NOEL_HAND_MODEL, public/models) or, for a
 * deployment build, from the official MediaPipe URL with --download-model. The
 * download is pinned by byte length and SHA-256; a mismatch fails the build.
 *
 * The generated directory is ignored by git. Runtime requests stay same-origin:
 * this script runs at build time only.
 *
 * Usage:
 *   npm run setup:assets
 *   npm run setup:assets -- --download-model --strict
 *   npm run setup:assets -- --model "C:\path\to\hand_landmarker.task"
 */
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);

const readFlagValue = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const strict = args.includes('--strict');
const downloadModel = args.includes('--download-model');
const wasmSource = path.resolve(
  root,
  readFlagValue('--wasm-source') ?? 'node_modules/@mediapipe/tasks-vision/wasm',
);
const destinationRoot = path.join(root, 'public', 'mediapipe');
const wasmDestination = path.join(destinationRoot, 'wasm');
const modelDestination = path.join(destinationRoot, 'models', 'hand_landmarker.task');

/**
 * Google's MediaPipe Hand Landmarker, float16, model version 1. Pinning both the
 * URL and the digest keeps deployment builds reproducible and makes an upstream
 * replacement fail loudly instead of silently changing the shipped model.
 */
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const MODEL_BYTES = 7_819_105;
const MODEL_SHA256 = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';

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

const hashFile = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

const fail = (message) => {
  console.error(`setup:assets — ${message}`);
  process.exit(1);
};

if (!(await isFile(path.join(wasmSource, 'vision_wasm_internal.js')))) {
  fail(
    `MediaPipe WASM was not found at ${wasmSource}. Run "npm ci" first or pass --wasm-source <dir>.`,
  );
}

await mkdir(destinationRoot, { recursive: true });
await cp(wasmSource, wasmDestination, { recursive: true, force: true });

const wasmInfo = await stat(path.join(wasmDestination, 'vision_wasm_internal.wasm'));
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

let modelReady = false;

if (!modelSource && (await isFile(modelDestination))) {
  if ((await hashFile(modelDestination)) === MODEL_SHA256) {
    modelReady = true;
  }
}

if (!modelSource && !modelReady && downloadModel) {
  console.info(`↓ Hand model      ← ${MODEL_URL}`);
  let response;
  try {
    response = await fetch(MODEL_URL, { redirect: 'follow' });
  } catch (error) {
    fail(`Could not download the hand model: ${error instanceof Error ? error.message : error}`);
  }

  if (!response.ok) {
    fail(`Could not download the hand model: HTTP ${response.status}.`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength !== MODEL_BYTES) {
    fail(
      `Downloaded hand model is ${bytes.byteLength} bytes; expected ${MODEL_BYTES}. Refusing an unpinned file.`,
    );
  }

  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== MODEL_SHA256) {
    fail(`Downloaded hand model checksum ${digest}; expected ${MODEL_SHA256}.`);
  }

  await mkdir(path.dirname(modelDestination), { recursive: true });
  await writeFile(modelDestination, bytes);
  modelSource = modelDestination;
}

if (modelSource) {
  await mkdir(path.dirname(modelDestination), { recursive: true });
  if (modelSource !== modelDestination) {
    await cp(modelSource, modelDestination, { force: true });
  }

  const modelInfo = await stat(modelDestination);
  console.info(
    `✓ Hand model      → ${path.relative(root, modelDestination)} (${formatSize(modelInfo.size)})`,
  );
  console.info(`  Source: ${modelSource === modelDestination ? MODEL_URL : modelSource}`);
} else if (modelReady) {
  const modelInfo = await stat(modelDestination);
  console.info(
    `✓ Hand model      → ${path.relative(root, modelDestination)} (${formatSize(modelInfo.size)}; sha256 verified)`,
  );
} else {
  const message = [
    'Hand landmark model was not found.',
    'Pass --model <path>, set NOEL_HAND_MODEL, place it at public/models/hand_landmarker.task,',
    'or pass --download-model to fetch the pinned official file.',
  ].join('\n');

  if (strict) fail(message);
  console.warn(`! ${message}`);
  process.exit(0);
}

console.info(
  '  Assets are ready for the gesture pipeline. The runtime still loads only same-origin files.',
);

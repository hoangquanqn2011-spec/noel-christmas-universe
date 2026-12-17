#!/usr/bin/env node
/**
 * Release preflight.
 *
 * Checks that the tag, package.json, src/config/app.ts and CHANGELOG agree,
 * packages `dist/` twice to prove byte reproducibility, writes the release zip
 * and its sibling `.sha256`, then verifies both the checksum and a deterministic
 * rebuild against `dist/`.
 *
 * Usage:
 *   node scripts/check-release.mjs --tag v6.0.0 --out release/noel-v6.0.0-dist.zip
 */
import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { packageDirectory, removeFileIfPresent, verifyReleaseZip } from './package-release.mjs';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);

const readOption = (name, fallback) => {
  const prefix = `--${name}=`;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === `--${name}`) return args[index + 1] ?? fallback;
    if (argument.startsWith(prefix)) return argument.slice(prefix.length);
  }
  return fallback;
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const main = async () => {
  const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const version = packageJson.version;
  const tag = readOption('tag', `v${version}`);
  const distDir = path.resolve(root, readOption('dist', 'dist'));
  const out = path.resolve(root, readOption('out', `release/noel-v${version}-dist.zip`));

  assert(tag === `v${version}`, `Tag ${tag} does not match package version v${version}.`);

  const appSource = await readFile(path.join(root, 'src/config/app.ts'), 'utf8');
  const appVersion = /APP_VERSION = '([^']+)'/.exec(appSource)?.[1];
  assert(
    appVersion === version,
    `APP_VERSION ${appVersion} does not match package version ${version}.`,
  );

  const changelog = await readFile(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert(changelog.includes(`## [${version}]`), `CHANGELOG.md has no ## [${version}] section.`);

  try {
    await access(path.join(distDir, 'index.html'), constants.F_OK);
  } catch {
    throw new Error(
      `No built site found at ${distDir} (missing index.html). Run npm run build first.`,
    );
  }

  const first = await packageDirectory(distDir, out);
  const tempOut = path.join(os.tmpdir(), `noel-repro-${process.pid}-${Date.now()}-dist.zip`);

  try {
    const second = await packageDirectory(distDir, tempOut);
    assert(
      first.sha256 === second.sha256,
      `Release archive is not reproducible: ${first.sha256} vs ${second.sha256}.`,
    );
  } finally {
    await removeFileIfPresent(tempOut);
    await removeFileIfPresent(`${tempOut}.sha256`);
  }

  const verified = await verifyReleaseZip(out, { distDir });
  console.info(`Release preflight passed for ${tag}.`);
  console.info(`Archive: ${path.relative(root, verified.zipPath)} (${verified.bytes} bytes)`);
  console.info(`Files: ${first.files}`);
  console.info(`SHA-256: ${verified.sha256}`);
  console.info(`Checksum: ${path.relative(root, first.checksumPath)}`);
  console.info('Reproducibility: two independent packages produced identical bytes.');
};

try {
  await main();
} catch (error) {
  console.error(`check-release — ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

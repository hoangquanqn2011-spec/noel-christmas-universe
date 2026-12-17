#!/usr/bin/env node
/**
 * Deterministic release packager.
 *
 * Builds a byte-reproducible zip from `dist/` and writes a sibling `.sha256`
 * checksum file in `sha256sum -c` format. Re-running on the same `dist/` tree
 * and Node/zlib toolchain produces the exact same archive bytes: entries are
 * sorted by path, timestamps are pinned to 1980-01-01, permissions are pinned
 * to 0644, and compression uses a fixed zlib level.
 *
 * Usage:
 *   node scripts/package-release.mjs --dist dist --out release/noel-v6.0.0-dist.zip
 *   node scripts/package-release.mjs --verify release/noel-v6.0.0-dist.zip --dist dist
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { deflateRawSync } from 'node:zlib';

const FIXED_DOS_TIME = 0;
const FIXED_DOS_DATE = (1 << 5) | 1; // 1980-01-01
const UTF8_FLAG = 0x0800;
const VERSION_NEEDED = 20;
const VERSION_MADE_BY = (3 << 8) | 20; // Unix, spec 2.0
const FILE_MODE = 0o100644;
const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

export const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

export const collectReleaseFiles = async (root) => {
  const absoluteRoot = path.resolve(root);
  const files = [];

  const walk = async (directory) => {
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);

      if (entry.isSymbolicLink()) {
        throw new Error(`Refusing to package symlink: ${absolute}`);
      }
      if (entry.isDirectory()) {
        await walk(absolute);
      } else if (entry.isFile()) {
        const relative = path.relative(absoluteRoot, absolute).split(path.sep).join('/');
        files.push({ name: relative, data: await readFile(absolute) });
      }
    }
  };

  await walk(absoluteRoot);
  files.sort(byName);

  if (files.length === 0) {
    throw new Error(`Refusing to package an empty directory: ${absoluteRoot}`);
  }

  return files;
};

export const buildReleaseZip = (files) => {
  const sorted = [...files].sort(byName);

  if (sorted.length === 0) throw new Error('Cannot build an empty release archive.');
  if (sorted.length > 0xffff) throw new Error('Release archive has too many entries for ZIP32.');

  const chunks = [];
  const central = [];
  let offset = 0;

  for (const file of sorted) {
    const name = Buffer.from(file.name, 'utf8');
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data);
    const compressed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL_SIGNATURE, 0);
    local.writeUInt16LE(VERSION_NEEDED, 4);
    local.writeUInt16LE(UTF8_FLAG, 6);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(FIXED_DOS_TIME, 10);
    local.writeUInt16LE(FIXED_DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    const entryOffset = offset;
    chunks.push(local, name, compressed);
    offset += local.length + name.length + compressed.length;

    if (offset > 0xffffffff) throw new Error('Release archive exceeds ZIP32 size.');

    const header = Buffer.alloc(46);
    header.writeUInt32LE(CENTRAL_SIGNATURE, 0);
    header.writeUInt16LE(VERSION_MADE_BY, 4);
    header.writeUInt16LE(VERSION_NEEDED, 6);
    header.writeUInt16LE(UTF8_FLAG, 8);
    header.writeUInt16LE(8, 10);
    header.writeUInt16LE(FIXED_DOS_TIME, 12);
    header.writeUInt16LE(FIXED_DOS_DATE, 14);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(compressed.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(0, 30);
    header.writeUInt16LE(0, 32);
    header.writeUInt16LE(0, 34);
    header.writeUInt16LE(0, 36);
    header.writeUInt32LE((FILE_MODE << 16) >>> 0, 38);
    header.writeUInt32LE(entryOffset, 42);
    central.push(header, name);
  }

  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END_SIGNATURE, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(sorted.length, 8);
  end.writeUInt16LE(sorted.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...chunks, ...central, end]);
};

export const packageDirectory = async (distDir, outPath) => {
  const files = await collectReleaseFiles(distDir);
  const archive = buildReleaseZip(files);
  const absoluteOut = path.resolve(outPath);
  const checksumPath = `${absoluteOut}.sha256`;
  const digest = sha256(archive);

  await mkdir(path.dirname(absoluteOut), { recursive: true });
  await writeFile(absoluteOut, archive);
  await writeFile(checksumPath, `${digest}  ${path.basename(absoluteOut)}\n`, 'utf8');

  return {
    outPath: absoluteOut,
    checksumPath,
    sha256: digest,
    bytes: archive.length,
    files: files.length,
  };
};

export const verifyReleaseZip = async (zipPath, options = {}) => {
  const absoluteZip = path.resolve(zipPath);
  const archive = await readFile(absoluteZip);
  const checksumPath = `${absoluteZip}.sha256`;
  const checksumLine = (await readFile(checksumPath, 'utf8')).trim();
  const match = /^([a-f0-9]{64}) {2}(.+)$/.exec(checksumLine);

  if (!match) {
    throw new Error(`Malformed checksum file: ${checksumPath}`);
  }

  const [, expectedDigest, listedName] = match;
  if (path.basename(listedName) !== path.basename(absoluteZip)) {
    throw new Error(`Checksum file names ${listedName}, expected ${path.basename(absoluteZip)}.`);
  }

  const actualDigest = sha256(archive);
  if (actualDigest !== expectedDigest) {
    throw new Error(
      `Checksum mismatch for ${path.basename(absoluteZip)}: expected ${expectedDigest}, got ${actualDigest}.`,
    );
  }

  if (options.distDir) {
    const files = await collectReleaseFiles(options.distDir);
    const rebuilt = buildReleaseZip(files);
    if (!archive.equals(rebuilt)) {
      throw new Error(
        `Release archive does not match a deterministic rebuild of ${path.resolve(options.distDir)}.`,
      );
    }
  }

  return {
    zipPath: absoluteZip,
    checksumPath,
    sha256: actualDigest,
    bytes: archive.length,
  };
};

const readOption = (args, name) => {
  const prefix = `--${name}=`;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === `--${name}`) {
      const next = args[index + 1];
      return next && !next.startsWith('--') ? next : true;
    }
    if (argument.startsWith(prefix)) return argument.slice(prefix.length);
  }
  return undefined;
};

const main = async () => {
  const args = process.argv.slice(2);
  const verify = readOption(args, 'verify');

  if (verify !== undefined) {
    if (verify === true) throw new Error('Usage: --verify <zip> [--dist <dir>]');
    const distDir = readOption(args, 'dist');
    const result = await verifyReleaseZip(verify, {
      ...(typeof distDir === 'string' ? { distDir } : {}),
    });
    console.info(
      `Verified ${path.basename(result.zipPath)} (${result.bytes} bytes, sha256 ${result.sha256}).`,
    );
    return;
  }

  const distDir = readOption(args, 'dist') ?? 'dist';
  const out = readOption(args, 'out') ?? 'release/noel-dist.zip';
  if (out === true) throw new Error('Usage: --out <path>');

  const result = await packageDirectory(distDir, out);
  console.info(
    `Packaged ${result.files} files into ${path.basename(result.outPath)} (${result.bytes} bytes).`,
  );
  console.info(`sha256 ${result.sha256}`);
  console.info(`Checksum written to ${result.checksumPath}`);
};

export { main as runPackageCli };

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  try {
    await main();
  } catch (error) {
    console.error(`package-release — ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

// Keep helper available for scripts that import the module in tests/tools.
export const removeFileIfPresent = (file) => rm(file, { force: true });

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inflateRawSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..', '..');
const script = path.join(root, 'scripts', 'package-release.mjs');
const tempDirs: string[] = [];

const makeTempDir = async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'noel-release-package-'));
  tempDirs.push(dir);
  return dir;
};

const runScript = (args: string[]) =>
  spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8',
  });

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

const parseZip = (archive: Buffer) => {
  const endOffset = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(endOffset).toBeGreaterThanOrEqual(0);
  const count = archive.readUInt16LE(endOffset + 10);
  const centralOffset = archive.readUInt32LE(endOffset + 16);
  const entries: Array<{
    name: string;
    data: Buffer;
    method: number;
    time: number;
    date: number;
    externalAttrs: number;
  }> = [];

  let cursor = centralOffset;
  for (let index = 0; index < count; index += 1) {
    expect(archive.readUInt32LE(cursor)).toBe(0x02014b50);
    const method = archive.readUInt16LE(cursor + 10);
    const time = archive.readUInt16LE(cursor + 12);
    const date = archive.readUInt16LE(cursor + 14);
    const compressedSize = archive.readUInt32LE(cursor + 20);
    const nameLength = archive.readUInt16LE(cursor + 28);
    const extraLength = archive.readUInt16LE(cursor + 30);
    const commentLength = archive.readUInt16LE(cursor + 32);
    const externalAttrs = archive.readUInt32LE(cursor + 38);
    const localOffset = archive.readUInt32LE(cursor + 42);
    const name = archive.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8');

    expect(archive.readUInt32LE(localOffset)).toBe(0x04034b50);
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = archive.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(compressed) : Buffer.from(compressed);

    entries.push({ name, data, method, time, date, externalAttrs });
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('release packaging', () => {
  it('packages dist deterministically with fixed metadata and sorted entries', async () => {
    const temp = await makeTempDir();
    const dist = path.join(temp, 'dist');
    await mkdir(path.join(dist, 'assets', 'nested'), { recursive: true });
    await writeFile(path.join(dist, 'index.html'), '<!doctype html><title>NOËL</title>');
    await writeFile(path.join(dist, 'assets', 'app.js'), 'console.log("noel");\n');
    await writeFile(
      path.join(dist, 'assets', 'nested', 'data.bin'),
      Buffer.from([0, 1, 2, 3, 255]),
    );
    await writeFile(path.join(dist, 'zeta.txt'), 'last but one');

    const firstOut = path.join(temp, 'out', 'noel-v9.9.9-dist.zip');
    const secondOut = path.join(temp, 'out2', 'noel-v9.9.9-dist.zip');
    const first = runScript(['--dist', dist, '--out', firstOut]);
    expect(first.status, first.stderr).toBe(0);
    const second = runScript(['--dist', dist, '--out', secondOut]);
    expect(second.status, second.stderr).toBe(0);

    const firstBytes = await readFile(firstOut);
    const secondBytes = await readFile(secondOut);
    expect(firstBytes.equals(secondBytes)).toBe(true);
    expect(sha256(firstBytes)).toBe(sha256(secondBytes));

    const checksum = await readFile(`${firstOut}.sha256`, 'utf8');
    expect(checksum).toBe(`${sha256(firstBytes)}  noel-v9.9.9-dist.zip\n`);

    const entries = parseZip(firstBytes);
    expect(entries.map((entry) => entry.name)).toEqual([
      'assets/app.js',
      'assets/nested/data.bin',
      'index.html',
      'zeta.txt',
    ]);
    expect(entries.find((entry) => entry.name === 'index.html')?.data.toString('utf8')).toBe(
      '<!doctype html><title>NOËL</title>',
    );
    expect(entries.find((entry) => entry.name === 'assets/nested/data.bin')?.data).toEqual(
      Buffer.from([0, 1, 2, 3, 255]),
    );
    for (const entry of entries) {
      expect(entry.method).toBe(8);
      expect(entry.time).toBe(0);
      expect(entry.date).toBe(0x21);
      expect(entry.externalAttrs).toBe((0o100644 << 16) >>> 0);
    }
  });

  it('verifies a matching archive against dist and rejects drift or tampering', async () => {
    const temp = await makeTempDir();
    const dist = path.join(temp, 'dist');
    await mkdir(dist, { recursive: true });
    await writeFile(path.join(dist, 'index.html'), '<!doctype html>');

    const out = path.join(temp, 'noel-dist.zip');
    expect(runScript(['--dist', dist, '--out', out]).status).toBe(0);
    const verified = runScript(['--verify', out, '--dist', dist]);
    expect(verified.status, verified.stderr).toBe(0);
    expect(verified.stdout).toContain('Verified noel-dist.zip');

    // Check a different output name would have a mismatch only in the naming line;
    // the sibling checksum protects the archive itself.
    const tampered = await readFile(out);
    tampered.writeUInt8(tampered.readUInt8(tampered.length - 1) ^ 0xff, tampered.length - 1);
    const tamperedOut = path.join(temp, 'tampered.zip');
    await writeFile(tamperedOut, tampered);
    await writeFile(`${tamperedOut}.sha256`, `${sha256(await readFile(out))}  tampered.zip\n`);
    const badChecksum = runScript(['--verify', tamperedOut, '--dist', dist]);
    expect(badChecksum.status).not.toBe(0);
    expect(badChecksum.stderr).toContain('Checksum mismatch');

    // Drift in dist no longer matches the packaged archive even though the
    // archive's own checksum is intact: the deterministic rebuild check fails.
    await writeFile(path.join(dist, 'index.html'), '<!doctype html><!-- changed -->');
    const drifted = runScript(['--verify', out, '--dist', dist]);
    expect(drifted.status).not.toBe(0);
    expect(drifted.stderr).toContain('deterministic rebuild');

    // Re-package at a second path, then drift dist: checksum matches archive but
    // the deterministic rebuild check must still fail.
    const rebuiltOut = path.join(temp, 'rebuilt.zip');
    expect(runScript(['--dist', dist, '--out', rebuiltOut]).status).toBe(0);
    await writeFile(path.join(dist, 'index.html'), '<!doctype html><!-- drifted again -->');
    const driftVsRebuild = runScript(['--verify', rebuiltOut, '--dist', dist]);
    expect(driftVsRebuild.status).not.toBe(0);
    expect(driftVsRebuild.stderr).toContain('deterministic rebuild');
  });

  it('refuses empty directories and bad checksum files', async () => {
    const temp = await makeTempDir();
    const empty = path.join(temp, 'empty');
    await mkdir(empty);
    const emptyRun = runScript(['--dist', empty, '--out', path.join(temp, 'empty.zip')]);
    expect(emptyRun.status).not.toBe(0);
    expect(emptyRun.stderr).toContain('empty directory');

    const dist = path.join(temp, 'dist');
    await mkdir(dist);
    await writeFile(path.join(dist, 'index.html'), '<!doctype html>');
    const out = path.join(temp, 'bad.zip');
    expect(runScript(['--dist', dist, '--out', out]).status).toBe(0);
    await writeFile(`${out}.sha256`, 'not a checksum\n');
    const bad = runScript(['--verify', out, '--dist', dist]);
    expect(bad.status).not.toBe(0);
    expect(bad.stderr).toContain('Malformed checksum');
  });
});

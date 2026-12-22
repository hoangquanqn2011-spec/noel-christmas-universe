#!/usr/bin/env node
/**
 * Generates the brand raster assets without any dependency.
 *
 * The app icon, the maskable icon, the Apple touch icon and the social preview
 * are drawn procedurally and encoded as PNG with Node's built-in zlib. Run
 * `npm run icons:generate` after changing the artwork; the generated files are
 * committed so the build never needs this script.
 */
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outputDirectory = path.join(root, 'public');

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
};

const encodePng = (width, height, pixels) => {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(pixels.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const mix = (from, to, t) => from + (to - from) * t;
const mixColour = (from, to, t) => from.map((channel, index) => mix(channel, to[index], t));

class Raster {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  blend(x, y, colour, alpha = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const index = (y * this.width + x) * 4;
    const source = clamp01((alpha * (colour[3] ?? 255)) / 255);
    if (source <= 0) return;
    const target = this.data;
    target[index] = mix(target[index], colour[0], source);
    target[index + 1] = mix(target[index + 1], colour[1], source);
    target[index + 2] = mix(target[index + 2], colour[2], source);
    target[index + 3] = Math.min(255, target[index + 3] + source * 255);
  }

  fillBackground(top, bottom, glow) {
    for (let y = 0; y < this.height; y += 1) {
      const t = y / Math.max(1, this.height - 1);
      const base = mixColour(top, bottom, t);
      for (let x = 0; x < this.width; x += 1) {
        const nx = (x + 0.5) / this.width;
        const ny = (y + 0.5) / this.height;
        const distance = Math.hypot(nx - glow.x, ny - glow.y);
        const strength = Math.max(0, 1 - distance / glow.radius) ** 2 * glow.strength;
        const index = (y * this.width + x) * 4;
        this.data[index] = base[0] + glow.colour[0] * strength;
        this.data[index + 1] = base[1] + glow.colour[1] * strength;
        this.data[index + 2] = base[2] + glow.colour[2] * strength;
        this.data[index + 3] = 255;
      }
    }
  }

  disc(cx, cy, radius, colour, softness = 1) {
    const left = Math.floor(cx - radius - softness);
    const right = Math.ceil(cx + radius + softness);
    const top = Math.floor(cy - radius - softness);
    const bottom = Math.ceil(cy + radius + softness);
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const coverage = clamp01((radius + softness - distance) / softness);
        if (coverage > 0) this.blend(x, y, colour, coverage);
      }
    }
  }

  polygon(points, colour) {
    const ys = points.map((point) => point[1]);
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(...ys)));
    for (let y = minY; y <= maxY; y += 1) {
      const crossings = [];
      for (let index = 0; index < points.length; index += 1) {
        const [x1, y1] = points[index];
        const [x2, y2] = points[(index + 1) % points.length];
        if (y1 === y2) continue;
        if (y + 0.5 >= Math.min(y1, y2) && y + 0.5 < Math.max(y1, y2)) {
          crossings.push(x1 + ((y + 0.5 - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      crossings.sort((a, b) => a - b);
      for (let index = 0; index + 1 < crossings.length; index += 2) {
        const from = Math.max(0, Math.ceil(crossings[index] - 0.5));
        const to = Math.min(this.width - 1, Math.floor(crossings[index + 1] - 0.5));
        for (let x = from; x <= to; x += 1) this.blend(x, y, colour);
      }
    }
  }

  star(cx, cy, outer, inner, colour, points = 5) {
    const vertices = [];
    for (let index = 0; index < points * 2; index += 1) {
      const radius = index % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (index * Math.PI) / points;
      vertices.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
    }
    this.polygon(vertices, colour);
  }

  line(x1, y1, x2, y2, width, colour) {
    const half = width / 2;
    const left = Math.floor(Math.min(x1, x2) - half - 1);
    const right = Math.ceil(Math.max(x1, x2) + half + 1);
    const top = Math.floor(Math.min(y1, y2) - half - 1);
    const bottom = Math.ceil(Math.max(y1, y2) + half + 1);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy || 1;
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const t = clamp01(((x + 0.5 - x1) * dx + (y + 0.5 - y1) * dy) / lengthSquared);
        const distance = Math.hypot(x + 0.5 - (x1 + dx * t), y + 0.5 - (y1 + dy * t));
        const coverage = clamp01(half + 0.7 - distance);
        if (coverage > 0) this.blend(x, y, colour, coverage);
      }
    }
  }

  ring(cx, cy, radius, width, colour) {
    const outer = radius + width / 2;
    const inner = radius - width / 2;
    const left = Math.floor(cx - outer - 1);
    const right = Math.ceil(cx + outer + 1);
    const top = Math.floor(cy - outer - 1);
    const bottom = Math.ceil(cy + outer + 1);
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const coverage = clamp01(outer - distance) * clamp01(distance - inner);
        if (coverage > 0) this.blend(x, y, colour, coverage);
      }
    }
  }

  downsample(factor) {
    const width = Math.floor(this.width / factor);
    const height = Math.floor(this.height / factor);
    const out = new Raster(width, height);
    const samples = factor * factor;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const totals = [0, 0, 0, 0];
        for (let sy = 0; sy < factor; sy += 1) {
          for (let sx = 0; sx < factor; sx += 1) {
            const index = ((y * factor + sy) * this.width + x * factor + sx) * 4;
            for (let channel = 0; channel < 4; channel += 1) {
              totals[channel] += this.data[index + channel];
            }
          }
        }
        const index = (y * width + x) * 4;
        for (let channel = 0; channel < 4; channel += 1) {
          out.data[index + channel] = totals[channel] / samples;
        }
      }
    }
    return out;
  }
}

const GOLD = [242, 223, 174];
const GOLD_DEEP = [216, 179, 106];
const PINE = [26, 62, 48];
const PINE_LIGHT = [38, 84, 63];

const seeded = (seed) => {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0xffffffff;
  };
};

const paintField = (raster, seed) => {
  const random = seeded(seed);
  const count = Math.round((raster.width * raster.height) / 5200);
  for (let index = 0; index < count; index += 1) {
    const x = random() * raster.width;
    const y = random() * raster.height * 0.9;
    const size = 0.6 + random() * 1.5;
    const alpha = 0.12 + random() * 0.42;
    raster.disc(x, y, size, [255, 246, 222, Math.round(alpha * 255)], 0.9);
  }
};

const paintTree = (raster, cx, baseY, height, width) => {
  const tiers = 4;
  for (let tier = 0; tier < tiers; tier += 1) {
    const t = tier / (tiers - 1);
    const tierBase = baseY - height * 0.06 - t * height * 0.58;
    const tierTop = tierBase - height * (0.4 - t * 0.08);
    const half = width * (0.5 - t * 0.3);
    raster.polygon(
      [
        [cx, tierTop],
        [cx + half, tierBase],
        [cx - half, tierBase],
      ],
      tier === 0 ? PINE : tier % 2 === 0 ? PINE : PINE_LIGHT,
    );
  }

  // Trunk.
  raster.polygon(
    [
      [cx - width * 0.035, baseY],
      [cx + width * 0.035, baseY],
      [cx + width * 0.028, baseY - height * 0.1],
      [cx - width * 0.028, baseY - height * 0.1],
    ],
    [42, 30, 22],
  );

  // A quiet string of warm lights.
  const lights = 26;
  for (let index = 0; index < lights; index += 1) {
    const t = index / (lights - 1);
    const y = baseY - height * 0.12 - t * height * 0.72;
    const spread = width * (0.44 - t * 0.3);
    const x = cx + Math.sin(index * 2.4) * spread;
    raster.disc(x, y, Math.max(1, width * 0.008), [255, 214, 140, 235], 0.8);
  }
};

const paintGifts = (raster, cx, y, width) => {
  const count = 7;
  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1) - 0.5;
    const x = cx + t * width;
    const size = width * 0.052;
    const lift = Math.abs(t) * size * 0.5;
    raster.polygon(
      [
        [x - size / 2, y - lift],
        [x + size / 2, y - lift],
        [x + size / 2, y - lift - size],
        [x - size / 2, y - lift - size],
      ],
      index % 2 === 0 ? GOLD_DEEP : [122, 44, 58],
    );
    raster.line(
      x - size / 2,
      y - lift - size * 0.5,
      x + size / 2,
      y - lift - size * 0.5,
      1.2,
      GOLD,
    );
  }
};

const paintWordmark = (raster, cx, baseline, height, colour) => {
  const width = height * 0.62;
  const gap = height * 0.34;
  const stroke = Math.max(2, height * 0.075);
  let x = cx - (width * 3 + gap * 3) / 2;

  // N
  raster.line(x, baseline, x, baseline - height, stroke, colour);
  raster.line(x, baseline - height, x + width, baseline, stroke, colour);
  raster.line(x + width, baseline, x + width, baseline - height, stroke, colour);
  x += width + gap;

  // O
  raster.ring(x + width / 2, baseline - height / 2, height * 0.5 - stroke / 2, stroke, colour);
  x += width + gap;

  // Ë
  raster.line(x, baseline, x, baseline - height, stroke, colour);
  raster.line(x, baseline - height, x + width * 0.82, baseline - height, stroke, colour);
  raster.line(
    x,
    baseline - height * 0.5,
    x + width * 0.68,
    baseline - height * 0.5,
    stroke,
    colour,
  );
  raster.line(x, baseline, x + width * 0.82, baseline, stroke, colour);
  raster.disc(x + width * 0.22, baseline - height - stroke * 1.6, stroke * 0.5, colour, 0.8);
  raster.disc(x + width * 0.58, baseline - height - stroke * 1.6, stroke * 0.5, colour, 0.8);
  x += width + gap;

  // L
  raster.line(x, baseline - height, x, baseline, stroke, colour);
  raster.line(x, baseline, x + width * 0.82, baseline, stroke, colour);
};

const renderIcon = (size, maskable) => {
  const supersample = 3;
  const raster = new Raster(size * supersample, size * supersample);
  raster.fillBackground([4, 5, 10], [10, 18, 30], {
    x: 0.5,
    y: 0.88,
    radius: 0.62,
    strength: 0.32,
    colour: [206, 132, 66],
  });
  paintField(raster, 0x126f3a);

  const scale = maskable ? 0.72 : 0.88;
  const centre = raster.width / 2;
  const treeHeight = raster.height * 0.58 * scale;
  const treeWidth = raster.width * 0.52 * scale;
  const baseY = raster.height * (maskable ? 0.78 : 0.8);
  paintTree(raster, centre, baseY, treeHeight, treeWidth);
  paintGifts(raster, centre, baseY + raster.height * 0.035, treeWidth * 1.25);

  const starY = baseY - treeHeight * 0.98;
  raster.disc(
    centre,
    starY,
    raster.width * 0.055 * scale,
    [255, 238, 190, 60],
    raster.width * 0.04,
  );
  raster.star(centre, starY, raster.width * 0.048 * scale, raster.width * 0.02 * scale, GOLD);

  return raster.downsample(supersample);
};

const renderSocial = () => {
  const supersample = 2;
  const width = 1280;
  const height = 640;
  const raster = new Raster(width * supersample, height * supersample);
  raster.fillBackground([4, 5, 10], [9, 16, 28], {
    x: 0.28,
    y: 0.86,
    radius: 0.58,
    strength: 0.3,
    colour: [206, 132, 66],
  });
  paintField(raster, 0x5eed);

  const treeHeight = raster.height * 0.62;
  const treeWidth = raster.width * 0.24;
  const baseY = raster.height * 0.84;
  const treeX = raster.width * 0.26;
  paintTree(raster, treeX, baseY, treeHeight, treeWidth);
  paintGifts(raster, treeX, baseY + raster.height * 0.03, treeWidth * 1.4);
  raster.disc(treeX, baseY - treeHeight * 0.98, raster.width * 0.02, [255, 238, 190, 50], 20);
  raster.star(treeX, baseY - treeHeight * 0.98, raster.width * 0.022, raster.width * 0.009, GOLD);

  paintWordmark(raster, raster.width * 0.68, raster.height * 0.55, raster.height * 0.17, GOLD);
  raster.line(
    raster.width * 0.5,
    raster.height * 0.66,
    raster.width * 0.87,
    raster.height * 0.66,
    raster.height * 0.0016,
    [216, 179, 106, 120],
  );

  // Seven points of light beneath the wordmark: the seven worlds.
  for (let index = 0; index < 7; index += 1) {
    const t = index / 6 - 0.5;
    raster.disc(
      raster.width * 0.68 + t * raster.width * 0.24,
      raster.height * 0.73,
      raster.height * 0.006,
      index === 6 ? GOLD : [216, 179, 106, 150],
      1,
    );
  }

  return raster.downsample(supersample);
};

await mkdir(path.join(outputDirectory, 'icons'), { recursive: true });

const write = async (file, buffer) => {
  await writeFile(path.join(outputDirectory, file), buffer);
  console.info(`  ${file} — ${buffer.length.toLocaleString('en-US')} bytes`);
};

console.info('NOËL brand assets');
await write('icons/icon-192.png', encodePng(192, 192, renderIcon(192, false).data));
await write('icons/icon-512.png', encodePng(512, 512, renderIcon(512, false).data));
await write('icons/maskable-512.png', encodePng(512, 512, renderIcon(512, true).data));
await write('icons/apple-touch-icon.png', encodePng(180, 180, renderIcon(180, false).data));
await write('social-preview.png', encodePng(1280, 640, renderSocial().data));

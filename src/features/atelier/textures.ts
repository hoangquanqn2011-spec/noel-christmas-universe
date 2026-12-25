import * as THREE from 'three';

/** A soft radial falloff generated in a canvas; no binary asset is needed. */
export const createGlowTexture = (
  inner = 'rgba(255, 250, 224, 1)',
  mid = 'rgba(255, 227, 168, 0.82)',
  outer = 'rgba(255, 160, 80, 0)',
): THREE.CanvasTexture => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');

  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.2, mid);
    gradient.addColorStop(0.56, 'rgba(255, 186, 108, 0.18)');
    gradient.addColorStop(1, outer);
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/** A tiny four-point sparkle used by gift bursts and the star. */
export const createSparkleTexture = (): THREE.CanvasTexture => {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');

  if (context) {
    context.clearRect(0, 0, size, size);
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, 'rgba(255, 255, 245, 1)');
    gradient.addColorStop(0.18, 'rgba(255, 229, 174, 0.9)');
    gradient.addColorStop(1, 'rgba(255, 196, 110, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/**
 * A procedural flame card: a soft teardrop of light on a transparent field.
 *
 * The Hearth draws it on two crossed additive planes, so the fire reads as a
 * volume from the passage camera without a sprite sheet or a texture download.
 * The shape is a closed-form profile rather than noise, which keeps it
 * deterministic across browsers and cheap enough for the low tier.
 */
export const createFlameTexture = (width = 128, height = 192): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  if (context) {
    const image = context.createImageData(width, height);

    for (let y = 0; y < height; y += 1) {
      // t = 0 at the coals, 1 at the tip.
      const t = 1 - y / (height - 1);
      const bulge = Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.98));
      const halfWidth = (0.3 + 0.7 * bulge) * (1 - Math.pow(t, 1.4));
      const heat = Math.pow(1 - t, 1.35);
      const tipFade = Math.min(1, (1 - t) / 0.08);

      for (let x = 0; x < width; x += 1) {
        const u = (x / (width - 1)) * 2 - 1;
        const edge = 1 - Math.min(1, Math.abs(u) / Math.max(0.001, halfWidth));
        const alpha = Math.pow(edge, 1.4) * tipFade;
        const index = (y * width + x) * 4;
        image.data[index] = 255;
        image.data[index + 1] = Math.round(118 + 124 * heat);
        image.data[index + 2] = Math.round(24 + 150 * heat * heat * heat);
        image.data[index + 3] = Math.round(alpha * 255);
      }
    }

    context.putImageData(image, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/**
 * A four-point diffraction flare for the tree star: a warm core, long vertical
 * and horizontal spikes and two shorter diagonal rays.
 */
export const createStarFlareTexture = (): THREE.CanvasTexture => {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');

  if (context) {
    const center = size / 2;
    const glow = context.createRadialGradient(center, center, 0, center, center, center);
    glow.addColorStop(0, 'rgba(255, 252, 238, 1)');
    glow.addColorStop(0.12, 'rgba(255, 232, 180, 0.85)');
    glow.addColorStop(0.34, 'rgba(255, 196, 108, 0.22)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, size, size);

    context.globalCompositeOperation = 'lighter';
    const ray = (angle: number, length: number, width: number, alpha: number): void => {
      context.save();
      context.translate(center, center);
      context.rotate(angle);
      const gradient = context.createLinearGradient(-length, 0, length, 0);
      gradient.addColorStop(0, 'rgba(255, 214, 148, 0)');
      gradient.addColorStop(0.42, `rgba(255, 236, 196, ${alpha * 0.45})`);
      gradient.addColorStop(0.5, `rgba(255, 250, 232, ${alpha})`);
      gradient.addColorStop(0.58, `rgba(255, 236, 196, ${alpha * 0.45})`);
      gradient.addColorStop(1, 'rgba(255, 214, 148, 0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(-length, 0);
      context.quadraticCurveTo(0, -width, length, 0);
      context.quadraticCurveTo(0, width, -length, 0);
      context.fill();
      context.restore();
    };

    ray(0, 122, 5.5, 0.85);
    ray(Math.PI / 2, 122, 5.5, 0.85);
    ray(Math.PI / 4, 62, 3.2, 0.45);
    ray(-Math.PI / 4, 62, 3.2, 0.45);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export type WrapPattern =
  'pinstripe' | 'snowdots' | 'lattice' | 'constellation' | 'damask' | 'plaid' | 'crystal';

const hexToRgb = (hex: number): [number, number, number] => [
  (hex >> 16) & 255,
  (hex >> 8) & 255,
  hex & 255,
];

const rgba = (rgb: readonly [number, number, number], alpha: number): string =>
  `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;

const mixRgb = (
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/**
 * Deterministic printed gift-wrap patterns (v7.2.0). Each map bakes its own
 * base hue so the gift material can keep a plain white albedo and share one
 * paper-grain normal map. No binary asset is loaded.
 */
export const createWrapTexture = (
  pattern: WrapPattern,
  baseHex: number,
  accentHex: number,
  size = 256,
): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const base = hexToRgb(baseHex);
  const accent = hexToRgb(accentHex);
  const light = mixRgb(base, [255, 255, 255], 0.55);
  const dark = mixRgb(base, [0, 0, 0], 0.34);

  if (context) {
    const gradient = context.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, rgba(mixRgb(base, [255, 255, 255], 0.08), 1));
    gradient.addColorStop(1, rgba(dark, 1));
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);

    context.lineJoin = 'round';
    context.lineCap = 'round';

    if (pattern === 'pinstripe') {
      for (let x = 8; x < size; x += 16) {
        context.fillStyle = rgba(accent, 0.5);
        context.fillRect(x, 0, 2, size);
        context.fillStyle = rgba(dark, 0.4);
        context.fillRect(x + 6, 0, 1, size);
      }
      context.fillStyle = rgba(accent, 0.55);
      for (let y = 12; y < size; y += 32) {
        for (let x = 16; x < size; x += 64) {
          context.beginPath();
          context.arc(x + ((y / 32) % 2) * 32, y, 1.5, 0, Math.PI * 2);
          context.fill();
        }
      }
    } else if (pattern === 'snowdots') {
      let seed = 1337;
      const next = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4_294_967_295;
      };
      for (let index = 0; index < 110; index += 1) {
        const x = next() * size;
        const y = next() * size;
        const r = 1.2 + next() * 2.2;
        context.fillStyle = rgba(next() > 0.5 ? accent : light, 0.55 + next() * 0.35);
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = rgba(accent, 0.4);
      context.lineWidth = 1.2;
      for (let index = 0; index < 14; index += 1) {
        const x = (index * 71.3) % size;
        const y = (index * 43.9) % size;
        context.beginPath();
        context.moveTo(x - 5, y);
        context.lineTo(x + 5, y);
        context.moveTo(x, y - 5);
        context.lineTo(x, y + 5);
        context.stroke();
      }
    } else if (pattern === 'lattice') {
      context.strokeStyle = rgba(accent, 0.42);
      context.lineWidth = 1.4;
      const step = 22;
      for (let offset = -size; offset < size * 2; offset += step) {
        context.beginPath();
        context.moveTo(offset, 0);
        context.lineTo(offset + size, size);
        context.stroke();
        context.beginPath();
        context.moveTo(offset, 0);
        context.lineTo(offset - size, size);
        context.stroke();
      }
      context.fillStyle = rgba(accent, 0.55);
      for (let y = 11; y < size; y += 44) {
        for (let x = 11; x < size; x += 44) {
          context.beginPath();
          context.arc(x, y, 2.4, 0, Math.PI * 2);
          context.fill();
        }
      }
    } else if (pattern === 'constellation') {
      let seed = 4242;
      const next = (): number => {
        seed = (seed * 1103515245 + 12345) >>> 0;
        return seed / 4_294_967_295;
      };
      const points: [number, number][] = [];
      for (let index = 0; index < 26; index += 1) {
        points.push([next() * size, next() * size]);
      }
      context.strokeStyle = rgba(accent, 0.28);
      context.lineWidth = 1;
      points.forEach((point, index) => {
        if (index % 2 === 0) return;
        const previous = points[index - 1]!;
        context.beginPath();
        context.moveTo(previous[0], previous[1]);
        context.lineTo(point[0], point[1]);
        context.stroke();
      });
      points.forEach((point, index) => {
        const r = index % 5 === 0 ? 2.8 : 1.3;
        context.fillStyle = rgba(index % 5 === 0 ? accent : light, 0.9);
        context.beginPath();
        context.arc(point[0], point[1], r, 0, Math.PI * 2);
        context.fill();
        if (index % 5 === 0) {
          context.strokeStyle = rgba(light, 0.6);
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(point[0] - 7, point[1]);
          context.lineTo(point[0] + 7, point[1]);
          context.moveTo(point[0], point[1] - 7);
          context.lineTo(point[0], point[1] + 7);
          context.stroke();
        }
      });
    } else if (pattern === 'damask') {
      const drawMotif = (cx: number, cy: number, scale: number): void => {
        context.save();
        context.translate(cx, cy);
        context.scale(scale, scale);
        context.fillStyle = rgba(accent, 0.38);
        context.beginPath();
        context.moveTo(0, -18);
        context.bezierCurveTo(11, -9, 11, 5, 0, 18);
        context.bezierCurveTo(-11, 5, -11, -9, 0, -18);
        context.fill();
        context.fillStyle = rgba(light, 0.4);
        context.beginPath();
        context.moveTo(0, -10);
        context.bezierCurveTo(5, -5, 5, 3, 0, 10);
        context.bezierCurveTo(-5, 3, -5, -5, 0, -10);
        context.fill();
        context.strokeStyle = rgba(accent, 0.42);
        context.lineWidth = 1.4;
        context.beginPath();
        context.arc(0, 0, 23, 0.2, Math.PI - 0.2);
        context.stroke();
        context.restore();
      };
      for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col < 5; col += 1) {
          drawMotif(col * 56 + (row % 2) * 28 + 18, row * 56 + 22, row % 2 === 0 ? 1 : 0.82);
        }
      }
    } else if (pattern === 'plaid') {
      context.fillStyle = rgba(accent, 0.26);
      for (let x = 0; x < size; x += 64) context.fillRect(x, 0, 22, size);
      for (let y = 0; y < size; y += 64) context.fillRect(0, y, size, 22);
      context.fillStyle = rgba(dark, 0.28);
      for (let x = 40; x < size; x += 64) context.fillRect(x, 0, 3, size);
      for (let y = 40; y < size; y += 64) context.fillRect(0, y, size, 3);
      context.fillStyle = rgba(accent, 0.5);
      for (let x = 32; x < size; x += 64) context.fillRect(x, 0, 1.5, size);
      for (let y = 32; y < size; y += 64) context.fillRect(0, y, size, 1.5);
    } else {
      const drawFlake = (cx: number, cy: number, radius: number, alpha: number): void => {
        context.save();
        context.translate(cx, cy);
        context.strokeStyle = rgba(accent, alpha);
        context.lineWidth = 1.6;
        for (let arm = 0; arm < 6; arm += 1) {
          context.rotate(Math.PI / 3);
          context.beginPath();
          context.moveTo(0, 0);
          context.lineTo(0, -radius);
          context.moveTo(0, -radius * 0.55);
          context.lineTo(-radius * 0.24, -radius * 0.76);
          context.moveTo(0, -radius * 0.55);
          context.lineTo(radius * 0.24, -radius * 0.76);
          context.stroke();
        }
        context.restore();
      };
      drawFlake(64, 64, 34, 0.6);
      drawFlake(192, 64, 26, 0.5);
      drawFlake(128, 160, 38, 0.62);
      drawFlake(48, 208, 22, 0.45);
      drawFlake(212, 214, 28, 0.55);
      let seed = 909;
      const next = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4_294_967_295;
      };
      context.fillStyle = rgba(light, 0.55);
      for (let index = 0; index < 70; index += 1) {
        const x = next() * size;
        const y = next() * size;
        context.beginPath();
        context.arc(x, y, 0.8 + next() * 1.1, 0, Math.PI * 2);
        context.fill();
      }
    }

    // Fine print grain over every pattern.
    let grainSeed = 20261224;
    const grainNext = (): number => {
      grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
      return grainSeed / 4_294_967_295;
    };
    for (let index = 0; index < 1800; index += 1) {
      const x = grainNext() * size;
      const y = grainNext() * size;
      const alpha = 0.03 + grainNext() * 0.05;
      context.fillStyle =
        grainNext() > 0.5 ? `rgba(255, 255, 255, ${alpha})` : `rgba(0, 0, 0, ${alpha})`;
      context.fillRect(x, y, 1, 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
};

/**
 * A tileable paper-grain normal map generated in a canvas.
 *
 * Gift wrap is the one surface where a flat physical material reads as plastic.
 * A little tangent-space grain at 256² costs almost nothing and is enough to
 * catch the ribbon glow and the HDRI highlights.
 */
export const createPaperNormalTexture = (size = 256): THREE.CanvasTexture => {
  const hash = (x: number, y: number): number => {
    let value = (x * 374761393 + y * 668265263) | 0;
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4_294_967_295;
  };
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const valueNoise = (x: number, y: number): number => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = smooth(x - xi);
    const yf = smooth(y - yi);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return (a * (1 - xf) + b * xf) * (1 - yf) + (c * (1 - xf) + d * xf) * yf;
  };
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      height[y * size + x] =
        valueNoise(x / 11, y / 11) * 0.5 +
        valueNoise(x / 3.7, y / 3.7 + 13.1) * 0.32 +
        hash(x, y) * 0.18;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context?.createImageData(size, size);

  if (context && image) {
    const strength = 2.4;

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const left = height[y * size + ((x - 1 + size) % size)]!;
        const right = height[y * size + ((x + 1) % size)]!;
        const up = height[((y - 1 + size) % size) * size + x]!;
        const down = height[((y + 1) % size) * size + x]!;
        let nx = (left - right) * strength;
        let ny = (up - down) * strength;
        const length = Math.hypot(nx, ny, 1) || 1;
        nx /= length;
        ny /= length;
        const index = (y * size + x) * 4;
        image.data[index] = Math.round((nx * 0.5 + 0.5) * 255);
        image.data[index + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        image.data[index + 2] = Math.round((1 / length) * 0.5 * 255 + 127.5);
        image.data[index + 3] = 255;
      }
    }

    context.putImageData(image, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
};

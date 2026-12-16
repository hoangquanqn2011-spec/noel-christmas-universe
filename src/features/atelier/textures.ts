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

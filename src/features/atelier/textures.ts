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

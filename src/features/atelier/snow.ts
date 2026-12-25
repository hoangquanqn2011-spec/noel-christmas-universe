import * as THREE from 'three';
import { createRng } from '@/shared/rng';
import type { AtelierDetail } from './detail';

export interface SnowfallHandles {
  readonly object3d: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  setColor(color: number): void;
  setPixelRatio(pixelRatio: number): void;
  setReducedMotion(reduced: boolean): void;
  update(elapsed: number): void;
  dispose(): void;
}

/**
 * A slow, voluminous snowfall. Positions are wrapped inside the shader, so the
 * count never changes at runtime and no per-frame CPU attribute uploads occur.
 *
 * v7.2.0: three depth layers share one draw call — far fine flakes, mid snow
 * and a handful of large soft foreground bokeh flakes close to the camera.
 */
export const buildSnowfall = (detail: AtelierDetail): SnowfallHandles => {
  const count = detail.snow;
  const rng = createRng(`noel-atelier-snow-${detail.tier}`);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const speeds = new Float32Array(count);
  const seeds = new Float32Array(count);
  const layers = new Float32Array(count);

  for (let index = 0; index < count; index += 1) {
    const near = index % 7 === 0;
    layers[index] = near ? 1 : 0;

    if (near) {
      positions[index * 3] = rng.range(-11, 11);
      positions[index * 3 + 1] = rng.range(0, 12);
      positions[index * 3 + 2] = rng.range(8.2, 11.6);
      sizes[index] = rng.range(0.9, 1.7);
      speeds[index] = rng.range(0.28, 0.52);
    } else {
      positions[index * 3] = rng.range(-12, 12);
      positions[index * 3 + 1] = rng.range(0, 12);
      positions[index * 3 + 2] = rng.range(-6.5, 7.5);
      sizes[index] = rng.range(0.48, 1.6);
      speeds[index] = rng.range(0.15, 0.46);
    }
    seeds[index] = rng.next();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uPixelRatio: { value: 1 },
      uColor: { value: new THREE.Color(0xcfe0f2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aSeed;
      attribute float aLayer;

      uniform float uTime;
      uniform float uMotion;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vLayer;
      varying float vSeed;

      void main() {
        float time = uTime * uMotion;
        float fall = mod(position.y - time * aSpeed + 60.0, 12.0);
        float sway = mix(0.32, 0.5, aLayer);
        vec3 p = vec3(
          position.x + sin(time * 0.32 + aSeed * 6.2831) * sway * uMotion,
          fall - 1.0,
          position.z + cos(time * 0.22 + aSeed * 5.117) * (sway * 0.7) * uMotion
        );

        vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewPosition;
        float distanceToCamera = max(1.1, -viewPosition.z);
        float rawSize = aSize * uPixelRatio * (34.0 / distanceToCamera);
        float size = mix(clamp(rawSize, 1.0, 5.5), clamp(rawSize * 1.55, 4.0, 30.0), aLayer);
        gl_PointSize = size;

        float edgeFade = smoothstep(0.0, 1.4, fall) * smoothstep(12.0, 9.3, fall);
        float depthFade = smoothstep(1.0, 3.4, -viewPosition.z);
        vAlpha = edgeFade * mix(depthFade, 1.0, aLayer);
        vLayer = aLayer;
        vSeed = aSeed;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;

      varying float vAlpha;
      varying float vLayer;
      varying float vSeed;

      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float radius = length(centered);
        float disc = smoothstep(0.5, 0.16, radius);
        float core = smoothstep(0.2, 0.0, radius);
        float soft = smoothstep(0.5, 0.02, radius);
        float sharpAlpha = (disc * 0.62 + core * 0.3) * vAlpha;
        float bokehAlpha = soft * soft * 0.26 * vAlpha;
        float alpha = mix(sharpAlpha, bokehAlpha, vLayer);
        vec3 tint = mix(uColor, vec3(0.84, 0.92, 1.0), vSeed * 0.55);
        vec3 color = tint * mix(0.72 + core * 0.5, 1.0, vLayer);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.userData.skipDepth = true;
  points.layers.set(1);

  const uniforms = material.uniforms as {
    uTime: { value: number };
    uMotion: { value: number };
    uPixelRatio: { value: number };
    uColor: { value: THREE.Color };
  };

  const setReducedMotion = (reduced: boolean): void => {
    uniforms.uMotion.value = reduced ? 0 : 1;
  };

  const dispose = (): void => {
    geometry.dispose();
    material.dispose();
  };

  return {
    object3d: points,
    setColor: (color) => {
      uniforms.uColor.value.setHex(color);
    },
    setPixelRatio: (pixelRatio) => {
      uniforms.uPixelRatio.value = pixelRatio;
    },
    setReducedMotion,
    update: (elapsed) => {
      uniforms.uTime.value = elapsed;
    },
    dispose,
  };
};

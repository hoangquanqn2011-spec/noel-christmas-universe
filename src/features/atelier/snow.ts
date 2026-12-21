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
 */
export const buildSnowfall = (detail: AtelierDetail): SnowfallHandles => {
  const count = detail.snow;
  const rng = createRng(`noel-atelier-snow-${detail.tier}`);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const speeds = new Float32Array(count);
  const seeds = new Float32Array(count);

  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = rng.range(-10.5, 10.5);
    positions[index * 3 + 1] = rng.range(0, 12);
    positions[index * 3 + 2] = rng.range(-5.5, 7.5);
    sizes[index] = rng.range(0.55, 1.65);
    speeds[index] = rng.range(0.16, 0.48);
    seeds[index] = rng.next();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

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

      uniform float uTime;
      uniform float uMotion;
      uniform float uPixelRatio;

      varying float vAlpha;

      void main() {
        float time = uTime * uMotion;
        float fall = mod(position.y - time * aSpeed + 60.0, 12.0);
        vec3 p = vec3(
          position.x + sin(time * 0.34 + aSeed * 6.2831) * 0.34 * uMotion,
          fall - 1.0,
          position.z + cos(time * 0.24 + aSeed * 5.117) * 0.22 * uMotion
        );

        vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewPosition;
        gl_PointSize = clamp(aSize * uPixelRatio * (30.0 / max(1.5, -viewPosition.z)), 1.0, 5.0);

        float edgeFade = smoothstep(0.0, 1.4, fall) * smoothstep(12.0, 9.5, fall);
        float depthFade = smoothstep(1.5, 4.0, -viewPosition.z);
        vAlpha = edgeFade * depthFade;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;

      varying float vAlpha;

      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float radius = length(centered);
        float disc = smoothstep(0.5, 0.16, radius);
        float core = smoothstep(0.2, 0.0, radius);
        gl_FragColor = vec4(uColor * (0.7 + core * 0.5), disc * vAlpha * 0.62);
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

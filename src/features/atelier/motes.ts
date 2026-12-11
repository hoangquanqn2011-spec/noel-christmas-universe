import * as THREE from 'three';
import { clamp } from '@/shared/math';
import { createRng } from '@/shared/rng';
import type { PassageMotes } from './passages';

export interface PassageMotesHandles {
  readonly object3d: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  setSpec(spec: PassageMotes, count: number): void;
  setOrigin(origin: THREE.Vector3): void;
  setIntensity(intensity: number): void;
  setReducedMotion(reduced: boolean): void;
  setPixelRatio(pixelRatio: number): void;
  update(elapsed: number): void;
  dispose(): void;
}

/** One shared point cloud; every gift only swaps uniforms and the draw range. */
const MAX_MOTES = 200;

const vertexShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uMotion;
  uniform float uSize;
  uniform float uSpeed;
  uniform float uRise;
  uniform float uSwirl;
  uniform float uSpread;
  uniform float uHeight;
  uniform float uDrift;
  uniform float uPixelRatio;
  uniform vec3 uOrigin;

  attribute vec3 aSeed;
  attribute float aPhase;
  attribute float aScale;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float time = uTime * uMotion;
    float travel = fract(aSeed.y + time * uSpeed * 0.16);
    float rise = step(0.0, uRise);
    float y = mix(uHeight * (1.0 - travel), uHeight * travel, rise);

    float sway = sin(time * (0.55 + aScale * 0.8) + aPhase * 6.2831 + travel * 5.0);
    float orbit = cos(time * 0.43 + aPhase * 6.2831) * 0.5;

    vec3 offset = vec3(
      aSeed.x * uSpread + sway * uSwirl,
      y,
      aSeed.z * uSpread + orbit * uSwirl
    );
    offset.x += sin(time * 0.16 + aPhase * 2.0) * uDrift;

    vec4 mvPosition = modelViewMatrix * vec4(uOrigin + offset, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float edge = smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(uHeight * 0.68, uHeight, y));
    float twinkle = 0.55 + 0.45 * sin(time * (1.1 + aScale * 2.2) + aPhase * 31.0);
    vAlpha = edge * (0.32 + twinkle * 0.68);
    vColor = mix(
      vec3(0.0),
      vec3(1.0),
      smoothstep(0.0, 1.0, fract(aPhase * 3.7))
    );

    gl_PointSize = clamp(
      uSize * uPixelRatio * (9.0 / max(1.0, -mvPosition.z)),
      1.0,
      52.0 * uPixelRatio
    );
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uIntensity;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 point = gl_PointCoord - 0.5;
    float distanceToCenter = length(point);
    float core = smoothstep(0.5, 0.0, distanceToCenter);
    float halo = smoothstep(0.5, 0.16, distanceToCenter) * 0.32;
    float alpha = (core + halo) * vAlpha * uIntensity;

    if (alpha < 0.003) discard;

    vec3 color = mix(uColorA, uColorB, vColor.r);
    gl_FragColor = vec4(color * (0.82 + core * 0.6), alpha);
  }
`;

const createGeometry = (): THREE.BufferGeometry => {
  const rng = createRng('noel-passage-motes');
  const seeds = new Float32Array(MAX_MOTES * 3);
  const phases = new Float32Array(MAX_MOTES);
  const scales = new Float32Array(MAX_MOTES);

  for (let index = 0; index < MAX_MOTES; index += 1) {
    seeds[index * 3] = rng.range(-1, 1);
    seeds[index * 3 + 1] = rng.range(0, 1);
    seeds[index * 3 + 2] = rng.range(-1, 1);
    phases[index] = rng.range(0, 1);
    scales[index] = rng.range(0, 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  // The shader derives every position from the attributes; a bogus position
  // attribute keeps Three.js from computing an invalid bounding sphere.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_MOTES * 3), 3));
  geometry.setDrawRange(0, 0);
  return geometry;
};

export const buildPassageMotes = (): PassageMotesHandles => {
  const geometry = createGeometry();
  const uniforms = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uSize: { value: 6 },
    uSpeed: { value: 0.5 },
    uRise: { value: 1 },
    uSwirl: { value: 0.35 },
    uSpread: { value: 1.8 },
    uHeight: { value: 3 },
    uDrift: { value: 0.25 },
    uPixelRatio: { value: 1 },
    uOrigin: { value: new THREE.Vector3(0, 0.6, 2) },
    uColorA: { value: new THREE.Color(0xffe7c0) },
    uColorB: { value: new THREE.Color(0xff8a3d) },
    uIntensity: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.layers.set(1);
  points.userData.skipDepth = true;

  return {
    object3d: points,
    setSpec: (spec, count) => {
      uniforms.uSize.value = spec.size;
      uniforms.uSpeed.value = spec.speed;
      uniforms.uRise.value = spec.rise;
      uniforms.uSwirl.value = spec.swirl;
      uniforms.uSpread.value = spec.spread;
      uniforms.uHeight.value = spec.height;
      uniforms.uDrift.value = spec.drift;
      uniforms.uColorA.value.setHex(spec.colorA);
      uniforms.uColorB.value.setHex(spec.colorB);
      geometry.setDrawRange(0, clamp(count, 0, MAX_MOTES));
    },
    setOrigin: (origin) => {
      uniforms.uOrigin.value.copy(origin);
    },
    setIntensity: (intensity) => {
      uniforms.uIntensity.value = clamp(intensity, 0, 1);
    },
    setReducedMotion: (reduced) => {
      uniforms.uMotion.value = reduced ? 0 : 1;
    },
    setPixelRatio: (pixelRatio) => {
      uniforms.uPixelRatio.value = pixelRatio;
    },
    update: (elapsed) => {
      uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
};

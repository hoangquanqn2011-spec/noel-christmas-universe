import * as THREE from 'three';
import type { QualityTier } from '@/contracts';
import { TREE_HEIGHT, treeRadiusAt } from './detail';

/** Authored light-ribbon point budgets per quality tier (v7.3.0). */
export const RIBBON_COUNTS: Readonly<Record<QualityTier, number>> = {
  low: 320,
  balanced: 460,
  high: 620,
  ultra: 780,
  cinematic: 920,
};

/** A point on the light ribbon wound around the tree, `t` in [0, 1] bottom to top. */
export const spiralPoint = (t: number): [number, number, number] => {
  const y = 0.35 + t * (TREE_HEIGHT - 0.45);
  const radius = treeRadiusAt(y) * 1.08 + 0.06;
  const angle = t * Math.PI * 12;
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
};

export interface LightRibbonHandles {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  setPixelRatio(pixelRatio: number): void;
  update(time: number): void;
  dispose(): void;
}

export const createLightRibbon = (count: number): LightRibbonHandles => {
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    position.set(spiralPoint(i / count), i * 3);
    seed[i] = (i * 0.618034) % 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vGlow;
      void main() {
        float a = uTime * 0.22;
        vec3 p = position;
        p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
        p.y += sin(uTime * 1.4 + seed * 30.0) * 0.025;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vGlow = 0.6 + 0.3 * sin(uTime * (1.5 + seed * 3.0) + seed * 40.0);
        vGlow += 1.5 * pow(max(0.0, sin(position.y * 2.4 - uTime * 1.8)), 12.0);
        gl_PointSize = clamp(
          (2.0 + seed * 3.0) * uPixelRatio * (13.0 / max(0.8, -mv.z)),
          1.5,
          16.0
        );
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main() {
        float alpha = 1.0 - smoothstep(0.05, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * vGlow * 1.6, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  // Additive lights stay off the depth layer so DOF never draws halos.
  object.layers.set(1);
  return {
    object,
    setPixelRatio(pixelRatio: number): void {
      material.uniforms.uPixelRatio!.value = pixelRatio;
    },
    update(time: number): void {
      material.uniforms.uTime!.value = time;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
};

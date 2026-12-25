import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '@/shared/rng';

/**
 * Shared staging pieces for the seven authored worlds (v7.2.0): a snow dais
 * under each centrepiece, a drifting aurora/veil card behind it, accent glow
 * sprites and a stand of silhouetted backdrop pines. Everything is procedural
 * and registered on the owning kit so disposal stays in one place.
 */
export interface StageResources {
  readonly group: THREE.Group;
  readonly geometries: THREE.BufferGeometry[];
  readonly materials: THREE.Material[];
  readonly textures: THREE.Texture[];
}

const softGlowTexture = (): THREE.CanvasTexture => {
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
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.72)');
    gradient.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/** A soft additive accent glow placed in a world's local space. */
export const addStageGlow = (
  resources: StageResources,
  color: number,
  position: readonly [number, number, number],
  scale: number,
  opacity: number,
): THREE.Sprite => {
  const texture = softGlowTexture();
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(position[0], position[1], position[2]);
  sprite.scale.setScalar(scale);
  sprite.layers.set(1);
  sprite.userData.baseOpacity = opacity;
  resources.group.add(sprite);
  resources.textures.push(texture);
  resources.materials.push(material);
  return sprite;
};

/**
 * A translucent shader curtain behind the centrepiece: drifting light shafts
 * tinted with each world's accent, fading to nothing at the plane's edges.
 */
export const addBackdropVeil = (
  resources: StageResources,
  color: number,
  options: {
    width?: number;
    height?: number;
    z?: number;
    y?: number;
    opacity?: number;
    seed?: number;
  } = {},
): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> => {
  const geometry = new THREE.PlaneGeometry(options.width ?? 8.6, options.height ?? 5.4);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: options.opacity ?? 0.5 },
      uSeed: { value: options.seed ?? 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      varying vec2 vUv;

      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSeed;
      uniform float uTime;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm3(vec2 p) {
        float value = 0.0;
        float amplitude = 0.5;
        for (int i = 0; i < 3; i++) {
          value += amplitude * valueNoise(p);
          p = p * 2.07 + 13.1;
          amplitude *= 0.5;
        }
        return value;
      }

      void main() {
        float x = vUv.x;
        float y = vUv.y;
        float drift = uTime * 0.016;
        // Waves, shafts and fine rays all vary along Y so the card reads as
        // soft breathing light instead of hard vertical bands.
        float waves = fbm3(vec2(x * 3.4 + uSeed + drift, y * 1.3 + 1.2 + uSeed * 0.31));
        float shaft = valueNoise(vec2(x * 15.0 - drift * 0.9 + uSeed * 2.0, y * 0.9 + 0.5 + uSeed * 0.17));
        float rays = valueNoise(vec2(x * 27.0 + sin(x * 6.0 + uSeed) * 1.2 + drift * 1.6, y * 2.2 + uSeed * 2.3));
        float curtain = smoothstep(0.16, 0.94, waves * 0.62 + shaft * 0.26 + rays * 0.12);
        float body = smoothstep(0.04, 0.34, y) * (1.0 - smoothstep(0.42, 0.92, y));
        float edge = smoothstep(0.04, 0.32, x) * smoothstep(0.96, 0.68, x);
        float alpha = curtain * body * edge * uOpacity;
        vec3 tint = mix(uColor, vec3(1.0), 0.12 * rays);
        gl_FragColor = vec4(tint, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  material.userData.animated = true;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, options.y ?? 2.6, options.z ?? -5.2);
  mesh.renderOrder = -2;
  mesh.frustumCulled = false;
  resources.group.add(mesh);
  resources.geometries.push(geometry);
  resources.materials.push(material);
  return mesh;
};

const createBackdropPineGeometry = (): THREE.BufferGeometry => {
  const parts: THREE.BufferGeometry[] = [];
  const tiers: readonly (readonly [number, number, number])[] = [
    [0.62, 1.1, 1.0],
    [0.47, 0.98, 1.64],
    [0.32, 0.86, 2.2],
  ];
  for (const [radius, height, y] of tiers) {
    const cone = new THREE.ConeGeometry(radius, height, 7, 1);
    cone.translate(0, y, 0);
    parts.push(cone);
  }
  const trunk = new THREE.CylinderGeometry(0.07, 0.1, 0.55, 6, 1);
  trunk.translate(0, 0.27, 0);
  parts.push(trunk);
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  for (const part of parts) part.dispose();
  return merged;
};

/** Silhouetted firs flanking the stage at its back, fading into the veil. */
export const addBackdropPines = (
  resources: StageResources,
  options: {
    count: number;
    color: number;
    seed: string;
    spread?: number;
    height?: number;
    zNear?: number;
    zFar?: number;
  },
): THREE.InstancedMesh => {
  const count = Math.max(0, Math.floor(options.count));
  const geometry = createBackdropPineGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: options.color,
    roughness: 0.94,
    metalness: 0,
    emissive: options.color,
    emissiveIntensity: 0.06,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const rng = createRng(options.seed);
  const dummy = new THREE.Object3D();
  const spread = options.spread ?? 3.4;
  const baseHeight = options.height ?? 2.9;
  const zNear = options.zNear ?? -1.8;
  const zFar = options.zFar ?? -4.2;

  for (let index = 0; index < count; index += 1) {
    const side = index % 2 === 0 ? -1 : 1;
    const lane = Math.floor(index / 2) / Math.max(1, Math.ceil(count / 2) - 1 || 1);
    const x = side * (1.15 + lane * (spread - 1.15) + rng.range(-0.25, 0.25));
    const z = rng.range(zFar, zNear);
    const scale = rng.range(0.62, 1.12) * (1 - lane * 0.18);
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
    dummy.scale.set(scale, scale * (baseHeight / 2.9) * rng.range(0.9, 1.18), scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  resources.group.add(mesh);
  resources.geometries.push(geometry);
  resources.materials.push(material);
  return mesh;
};

/**
 * A low sculpted snow mound under a centrepiece. The lathed profile is broken
 * by slow lobes and ripples so the mound reads as trampled drift blending into
 * the surrounding snow — never a crisp disc or serving plate — and it carries
 * no emissive rim ring that would trace the outline.
 */
export const addSnowDais = (
  resources: StageResources,
  radius: number,
  options: { color?: number; seed?: number } = {},
): void => {
  const seed = options.seed ?? 0;
  const lip = radius * 1.04;
  const profile = [
    new THREE.Vector2(lip * 1.1, 0),
    new THREE.Vector2(lip * 1.04, 0.012),
    new THREE.Vector2(lip * 0.93, 0.03),
    new THREE.Vector2(radius * 0.76, 0.044),
    new THREE.Vector2(radius * 0.46, 0.052),
    new THREE.Vector2(0, 0.056),
  ];
  const snowGeometry = new THREE.LatheGeometry(profile, 44);
  const position = snowGeometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    const reach = Math.min(1, r / (lip * 0.38));
    const swell =
      1 +
      (0.085 * Math.sin(angle * 3 + seed * 1.7 + 0.4) +
        0.05 * Math.sin(angle * 5 - seed * 1.1 - 0.6) +
        0.026 * Math.sin(angle * 9 + seed * 2.3)) *
        reach;
    const ripple =
      0.007 * Math.sin(angle * 4 + r * 5.5 + seed) + 0.004 * Math.sin(r * 11.0 + seed * 1.9);
    position.setXYZ(index, x * swell, Math.max(0, y + ripple * reach), z * swell);
  }
  snowGeometry.computeVertexNormals();

  const snowMaterial = new THREE.MeshStandardMaterial({
    color: options.color ?? 0x3f4a56,
    roughness: 0.97,
    metalness: 0,
    envMapIntensity: 0.1,
  });
  const dais = new THREE.Mesh(snowGeometry, snowMaterial);
  dais.receiveShadow = true;
  dais.castShadow = false;
  resources.group.add(dais);
  resources.geometries.push(snowGeometry);
  resources.materials.push(snowMaterial);
};

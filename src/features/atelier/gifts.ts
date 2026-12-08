import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GIFT_IDS, type GiftId } from '@/contracts';
import { clamp, damp } from '@/shared/math';
import type { AtelierDetail } from './detail';
import { createGlowTexture } from './textures';

export { GIFT_IDS };
export type { GiftId };

export interface GiftSpec {
  readonly id: GiftId;
  /** One-based order used by the visible labels and the keyboard shortcuts. */
  readonly number: number;
  readonly position: readonly [number, number, number];
  readonly rotationY: number;
  readonly size: readonly [number, number, number];
  readonly color: number;
  readonly ribbon: number;
}

/**
 * Hand-placed, deterministic layout. The gifts sit on the snow in front of the
 * tree; the x spread is reduced on narrow screens so every gift stays inside
 * the camera frustum.
 */
export const GIFT_LAYOUT: readonly GiftSpec[] = [
  {
    id: 'ember',
    number: 1,
    position: [-2.35, 0, 2.05],
    rotationY: 0.22,
    size: [1.15, 0.7, 0.92],
    color: 0x8e1f2b,
    ribbon: 0xd8b36a,
  },
  {
    id: 'pine',
    number: 2,
    position: [2.1, 0, 1.7],
    rotationY: -0.3,
    size: [0.95, 0.58, 0.82],
    color: 0x1d4a3c,
    ribbon: 0xc9a45f,
  },
  {
    id: 'ivory',
    number: 3,
    position: [0.15, 0, 2.85],
    rotationY: 0.08,
    size: [0.64, 0.92, 0.6],
    color: 0xe4d7bd,
    ribbon: 0x9d5a38,
  },
  {
    id: 'midnight',
    number: 4,
    position: [-0.95, 0, 2.55],
    rotationY: -0.12,
    size: [1.28, 0.5, 0.95],
    color: 0x1b2d4d,
    ribbon: 0xc8a566,
  },
  {
    id: 'gilded',
    number: 5,
    position: [2.78, 0, 0.62],
    rotationY: 0.42,
    size: [0.78, 0.74, 0.76],
    color: 0xa97a32,
    ribbon: 0x5a1c2a,
  },
  {
    id: 'plum',
    number: 6,
    position: [-2.9, 0, 0.68],
    rotationY: -0.48,
    size: [1.0, 0.6, 0.82],
    color: 0x55233d,
    ribbon: 0xd2ae71,
  },
  {
    id: 'frost',
    number: 7,
    position: [1.28, 0, 2.95],
    rotationY: 0.31,
    size: [0.6, 0.46, 0.56],
    color: 0xb9c6d4,
    ribbon: 0x7c2f3a,
  },
] as const;

export const GIFT_BY_ID: Readonly<Record<GiftId, GiftSpec>> = Object.fromEntries(
  GIFT_LAYOUT.map((gift) => [gift.id, gift]),
) as Record<GiftId, GiftSpec>;

const buildBow = (spec: GiftSpec, tubularSegments: number): THREE.BufferGeometry => {
  const scale = clamp(Math.min(spec.size[0], spec.size[2]) * 0.92, 0.38, 0.95);
  const geometries: THREE.BufferGeometry[] = [];
  const loopRadius = 0.052 * scale;
  const tailRadius = 0.034 * scale;

  for (const sign of [-1, 1] as const) {
    const loop = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(sign * 0.17 * scale, 0.12 * scale, 0.04 * scale),
        new THREE.Vector3(sign * 0.33 * scale, 0.03 * scale, 0.01 * scale),
        new THREE.Vector3(sign * 0.19 * scale, -0.055 * scale, -0.035 * scale),
        new THREE.Vector3(0, -0.015 * scale, 0),
      ],
      false,
      'catmullrom',
      0.55,
    );
    geometries.push(new THREE.TubeGeometry(loop, tubularSegments * 2, loopRadius, 6, false));

    const tail = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, -0.01 * scale, 0),
        new THREE.Vector3(sign * 0.09 * scale, -0.14 * scale, 0.03 * scale),
        new THREE.Vector3(sign * 0.15 * scale, -0.31 * scale, 0.065 * scale),
      ],
      false,
      'catmullrom',
      0.5,
    );
    geometries.push(new THREE.TubeGeometry(tail, tubularSegments, tailRadius, 6, false));
  }

  // A small knot where the loops and tails meet, so the bow reads as tied.
  const knot = new THREE.SphereGeometry(0.062 * scale, 10, 7);
  knot.scale(1.15, 0.9, 0.85);
  geometries.push(knot);

  const merged = mergeGeometries(geometries, false);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) return new THREE.BufferGeometry();

  // RoundedBoxGeometry is non-indexed; flatten the tube loops so the ribbon
  // merge never mixes indexed and non-indexed attributes.
  const flat = merged.toNonIndexed();
  merged.dispose();
  return flat;
};

export interface GiftHandle {
  readonly spec: GiftSpec;
  readonly group: THREE.Group;
  readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly ribbonMaterial: THREE.MeshPhysicalMaterial;
  readonly glow: THREE.Sprite;
  readonly anchor: THREE.Vector3;
  readonly basePosition: THREE.Vector3;
  hovered: boolean;
  selected: boolean;
}

export interface GiftFieldHandles {
  readonly group: THREE.Group;
  readonly gifts: readonly GiftHandle[];
  readonly hitMeshes: readonly THREE.Mesh[];
  update(delta: number, elapsed: number, hovered: GiftId | null, selected: GiftId | null): void;
  setViewport(spread: number): void;
  getGift(id: GiftId): GiftHandle | undefined;
  getAnchor(id: GiftId, target: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const createContactShadowTexture = (): THREE.CanvasTexture => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');

  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    gradient.addColorStop(0.48, 'rgba(0, 0, 0, 0.32)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/**
 * Seven procedural gift boxes with rounded corners, satin ribbon bands,
 * tube-built bows, a dusting of snow and a soft contact shadow. No texture
 * atlas, model file or network request is involved.
 */
export const buildGiftField = (detail: AtelierDetail): GiftFieldHandles => {
  const group = new THREE.Group();
  const gifts: GiftHandle[] = [];
  const hitMeshes: THREE.Mesh[] = [];
  const shadowTexture = createContactShadowTexture();
  const glowTexture = createGlowTexture();
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const snowMaterial = new THREE.MeshStandardMaterial({
    color: 0xdfe9f2,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.3,
  });

  for (const spec of GIFT_LAYOUT) {
    const [width, height, depth] = spec.size;
    const gift = new THREE.Group();
    gift.position.set(spec.position[0], 0, spec.position[2]);
    gift.rotation.y = spec.rotationY;

    const boxGeometry = new RoundedBoxGeometry(
      width,
      height,
      depth,
      detail.giftSegments,
      Math.min(width, height, depth) * 0.075,
    );
    const boxMaterial = new THREE.MeshPhysicalMaterial({
      color: spec.color,
      roughness: 0.48,
      metalness: 0.03,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.9,
    });
    const box = new THREE.Mesh(boxGeometry, boxMaterial);
    box.position.y = height * 0.5 + 0.008;
    box.userData.giftId = spec.id;
    gift.add(box);
    hitMeshes.push(box);

    const ribbonMaterial = new THREE.MeshPhysicalMaterial({
      color: spec.ribbon,
      roughness: 0.42,
      metalness: 0.18,
      clearcoat: 0.35,
      clearcoatRoughness: 0.45,
      sheen: 0.4,
      sheenColor: new THREE.Color(spec.ribbon).offsetHSL(0, -0.1, 0.16),
      envMapIntensity: 1.0,
    });
    const bandThickness = Math.max(0.055, Math.min(width, depth) * 0.16);
    const bandA = new RoundedBoxGeometry(bandThickness, height + 0.014, depth + 0.02, 2, 0.018);
    bandA.translate(0, height * 0.5 + 0.008, 0);
    const bandB = new RoundedBoxGeometry(width + 0.02, height + 0.014, bandThickness, 2, 0.018);
    bandB.translate(0, height * 0.5 + 0.008, 0);
    const bow = buildBow(spec, detail.bowSegments);
    if (bow) bow.translate(0, height + 0.026, 0);
    const parts = bow ? [bandA, bandB, bow] : [bandA, bandB];
    const ribbonGeometry = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
    for (const part of parts) part.dispose();
    const ribbon = new THREE.Mesh(ribbonGeometry, ribbonMaterial);
    gift.add(ribbon);

    const capGeometry = new RoundedBoxGeometry(width * 0.9, 0.018, depth * 0.9, 2, 0.024);
    const cap = new THREE.Mesh(capGeometry, snowMaterial);
    cap.position.y = height + 0.016;
    cap.rotation.y = 0.03;
    gift.add(cap);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: spec.ribbon,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
      }),
    );
    glow.position.set(0, height + 0.2, 0);
    glow.scale.setScalar(Math.max(width, depth) * 0.78);
    glow.userData.skipDepth = true;
    glow.layers.set(1);
    gift.add(glow);

    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    });
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(spec.position[0], 0.006, spec.position[2] + 0.04);
    shadow.scale.set(width * 1.9, depth * 1.65, 1);
    shadow.renderOrder = 1;
    shadow.userData.skipDepth = true;
    shadow.layers.set(1);
    group.add(shadow);

    group.add(gift);
    gifts.push({
      spec,
      group: gift,
      shadow,
      ribbonMaterial,
      glow,
      anchor: new THREE.Vector3(),
      basePosition: new THREE.Vector3(spec.position[0], 0, spec.position[2]),
      hovered: false,
      selected: false,
    });
  }

  const setViewport = (spread: number): void => {
    const scale = clamp(spread, 0.45, 1);

    for (const gift of gifts) {
      const baseX = gift.spec.position[0] * scale;
      const baseZ = gift.spec.position[2] * (0.86 + scale * 0.14);
      gift.basePosition.set(baseX, 0, baseZ);
      gift.group.position.x = baseX;
      gift.group.position.z = baseZ;
      gift.shadow.position.x = baseX;
      gift.shadow.position.z = baseZ + 0.04;
    }
  };

  const update = (
    delta: number,
    elapsed: number,
    hovered: GiftId | null,
    selected: GiftId | null,
  ): void => {
    for (const gift of gifts) {
      const isHovered = hovered === gift.spec.id;
      const isSelected = selected === gift.spec.id;
      const lift = isSelected ? 0.115 : isHovered ? 0.038 : 0;
      gift.group.position.y = damp(gift.group.position.y, lift, 8, delta);
      gift.group.rotation.y =
        gift.spec.rotationY + (isSelected ? Math.sin(elapsed * 0.6) * 0.008 : 0);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.6 + gift.spec.number * 1.3);
      gift.ribbonMaterial.emissiveIntensity =
        (isSelected ? 0.52 : isHovered ? 0.2 : 0.06) + pulse * (isSelected ? 0.1 : 0.015);
      gift.glow.material.opacity =
        (isSelected ? 0.62 : isHovered ? 0.28 : 0.12) + pulse * (isSelected ? 0.08 : 0.02);
      gift.glow.scale.setScalar(
        Math.max(gift.spec.size[0], gift.spec.size[2]) *
          (isSelected ? 1.08 : isHovered ? 0.94 : 0.78),
      );
      gift.shadow.material.opacity = isSelected ? 0.24 : isHovered ? 0.3 : 0.38;
    }
  };

  const getGift = (id: GiftId): GiftHandle | undefined => gifts.find((gift) => gift.spec.id === id);

  const getAnchor = (id: GiftId, target: THREE.Vector3): THREE.Vector3 => {
    const gift = getGift(id);
    if (!gift) return target.set(0, 0, 0);

    gift.group.updateWorldMatrix(true, false);
    return target.set(0, gift.spec.size[1] + 0.2, 0).applyMatrix4(gift.group.matrixWorld);
  };

  const dispose = (): void => {
    for (const gift of gifts) {
      gift.group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          const mesh = object as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            for (const material of mesh.material) material.dispose();
          } else {
            mesh.material.dispose();
          }
        } else if (object instanceof THREE.Sprite) {
          object.material.dispose();
        }
      });
      gift.shadow.material.dispose();
      gift.group.clear();
    }

    shadowGeometry.dispose();
    snowMaterial.dispose();
    shadowTexture.dispose();
    glowTexture.dispose();
    group.clear();
  };

  return {
    group,
    gifts,
    hitMeshes,
    update,
    setViewport,
    getGift,
    getAnchor,
    dispose,
  };
};

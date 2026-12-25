import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GIFT_IDS, type GiftId } from '@/contracts';
import { clamp, damp } from '@/shared/math';
import type { AtelierDetail } from './detail';
import {
  createGlowTexture,
  createPaperNormalTexture,
  createWrapTexture,
  type WrapPattern,
} from './textures';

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

export const GIFT_WRAP_PATTERNS: Readonly<Record<GiftId, WrapPattern>> = {
  ember: 'pinstripe',
  pine: 'snowdots',
  ivory: 'lattice',
  midnight: 'constellation',
  gilded: 'damask',
  plum: 'plaid',
  frost: 'crystal',
};

const buildBow = (spec: GiftSpec, tubularSegments: number): THREE.BufferGeometry => {
  const scale = clamp(Math.min(spec.size[0], spec.size[2]) * 0.92, 0.38, 0.95);
  const geometries: THREE.BufferGeometry[] = [];
  const loopRadius = 0.056 * scale;
  const tailRadius = 0.036 * scale;

  for (const sign of [-1, 1] as const) {
    // Upper, fuller loop.
    const loop = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(sign * 0.16 * scale, 0.15 * scale, 0.045 * scale),
        new THREE.Vector3(sign * 0.35 * scale, 0.055 * scale, 0.015 * scale),
        new THREE.Vector3(sign * 0.21 * scale, -0.065 * scale, -0.03 * scale),
        new THREE.Vector3(0, -0.018 * scale, 0),
      ],
      false,
      'catmullrom',
      0.55,
    );
    geometries.push(new THREE.TubeGeometry(loop, tubularSegments * 2, loopRadius, 6, false));

    // A smaller drooping loop layered under it.
    const lowerLoop = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, -0.015 * scale, 0.01 * scale),
        new THREE.Vector3(sign * 0.13 * scale, -0.1 * scale, 0.095 * scale),
        new THREE.Vector3(sign * 0.27 * scale, -0.085 * scale, 0.07 * scale),
        new THREE.Vector3(sign * 0.17 * scale, -0.01 * scale, -0.02 * scale),
        new THREE.Vector3(0, 0.005 * scale, 0),
      ],
      false,
      'catmullrom',
      0.5,
    );
    geometries.push(
      new THREE.TubeGeometry(lowerLoop, tubularSegments, loopRadius * 0.82, 6, false),
    );

    // Trailing tails with a gentle outward curl.
    const tail = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, -0.015 * scale, 0.005 * scale),
        new THREE.Vector3(sign * 0.085 * scale, -0.15 * scale, 0.045 * scale),
        new THREE.Vector3(sign * 0.19 * scale, -0.3 * scale, 0.075 * scale),
        new THREE.Vector3(sign * 0.22 * scale, -0.36 * scale, 0.06 * scale),
      ],
      false,
      'catmullrom',
      0.5,
    );
    geometries.push(new THREE.TubeGeometry(tail, tubularSegments, tailRadius, 6, false));

    // A narrow centre fold on each loop catches highlights.
    const fold = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(sign * 0.06 * scale, 0.03 * scale, 0.04 * scale),
        new THREE.Vector3(sign * 0.18 * scale, 0.065 * scale, 0.06 * scale),
        new THREE.Vector3(sign * 0.3 * scale, 0.025 * scale, 0.03 * scale),
      ],
      false,
      'catmullrom',
      0.5,
    );
    geometries.push(new THREE.TubeGeometry(fold, tubularSegments, tailRadius * 0.7, 5, false));
  }

  // A wider knot where the loops and tails meet, so the bow reads as tied.
  const knot = new THREE.SphereGeometry(0.066 * scale, 12, 8);
  knot.scale(1.42, 0.86, 0.95);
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
  readonly lid: THREE.Group;
  readonly beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  readonly bodyHeight: number;
  readonly lidHeight: number;
  readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly ribbonMaterial: THREE.MeshPhysicalMaterial;
  readonly glow: THREE.Sprite;
  readonly anchor: THREE.Vector3;
  readonly basePosition: THREE.Vector3;
  hovered: boolean;
  selected: boolean;
  /** Smoothed lid/beam opening in [0, 1]. */
  opened: number;
}

export interface GiftFieldHandles {
  readonly group: THREE.Group;
  readonly gifts: readonly GiftHandle[];
  readonly hitMeshes: readonly THREE.Mesh[];
  update(
    delta: number,
    elapsed: number,
    hovered: GiftId | null,
    selected: GiftId | null,
    opening?: number,
    preview?: { readonly gift: GiftId; readonly amount: number } | null,
    worldFocus?: { readonly id: GiftId; readonly mix: number } | null,
  ): void;
  setViewport(spread: number): void;
  getGift(id: GiftId): GiftHandle | undefined;
  getAnchor(id: GiftId, target: THREE.Vector3): THREE.Vector3;
  /** Optional CC0 fabric normal/roughness maps for ribbon weave. */
  setFabricMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void;
  dispose(): void;
}

/** A soft vertical shaft: bright at the box, dissolving before it reaches the sky. */
const createBeamTexture = (): THREE.CanvasTexture => {
  const width = 32;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
    gradient.addColorStop(0.45, 'rgba(255, 246, 228, 0.22)');
    gradient.addColorStop(0.82, 'rgba(255, 250, 240, 0.72)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);

    const edge = context.createLinearGradient(0, 0, width, 0);
    edge.addColorStop(0, 'rgba(0, 0, 0, 1)');
    edge.addColorStop(0.24, 'rgba(0, 0, 0, 0)');
    edge.addColorStop(0.76, 'rgba(0, 0, 0, 0)');
    edge.addColorStop(1, 'rgba(0, 0, 0, 1)');
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = edge;
    context.fillRect(0, 0, width, height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
};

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

/** A lumpy, banked snow cap instead of a flat slab (v7.2.0). */
const createSnowCapGeometry = (width: number, depth: number): THREE.BufferGeometry => {
  const geometry = new RoundedBoxGeometry(width * 0.9, 0.062, depth * 0.9, 3, 0.025);
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    let x = position.getX(index);
    let y = position.getY(index);
    let z = position.getZ(index);
    const edge = Math.min(1, Math.max(Math.abs(x / (width * 0.45)), Math.abs(z / (depth * 0.45))));
    const lump =
      Math.sin(x * 14.3 + z * 8.1 + 0.6) * 0.5 + Math.sin(z * 19.7 - x * 6.4 + 1.7) * 0.5;
    if (y > 0) {
      y += (0.011 + lump * 0.011) * (1 - edge * edge * 0.72);
    } else {
      y += lump * 0.004;
      x *= 0.965;
      z *= 0.965;
    }
    position.setXYZ(index, x, y, z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
};

const createSealStarGeometry = (): THREE.ExtrudeGeometry => {
  const shape = new THREE.Shape();
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const radius = index % 2 === 0 ? 0.5 : 0.21;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.024,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometry.center();
  return geometry;
};

const createSealDiscGeometry = (): THREE.BufferGeometry => {
  const geometry = new THREE.CylinderGeometry(1, 1.04, 0.06, 22, 1);
  geometry.rotateX(Math.PI / 2);
  return geometry;
};

/**
 * Seven procedural gift boxes with rounded corners, printed wrap patterns,
 * satin ribbon bands, four-loop bows, wax seals, lumpy snow caps and a soft
 * contact shadow. No texture atlas, model file or network request is involved.
 */
export const buildGiftField = (detail: AtelierDetail): GiftFieldHandles => {
  const group = new THREE.Group();
  const gifts: GiftHandle[] = [];
  const hitMeshes: THREE.Mesh[] = [];
  const shadowTexture = createContactShadowTexture();
  const glowTexture = createGlowTexture();
  const beamTexture = createBeamTexture();
  const paperNormal = createPaperNormalTexture();
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const ribbonMaterials: THREE.MeshPhysicalMaterial[] = [];
  const wrapTextures: THREE.CanvasTexture[] = [];
  const sealStarGeometry = createSealStarGeometry();
  const sealDiscGeometry = createSealDiscGeometry();
  const sealStarMaterial = new THREE.MeshStandardMaterial({
    color: 0xf0d08a,
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 1.45,
  });
  const snowMaterial = new THREE.MeshStandardMaterial({
    color: 0xe6eff7,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.42,
  });

  for (const spec of GIFT_LAYOUT) {
    const [width, height, depth] = spec.size;
    const bodyHeight = height * 0.86;
    const lidHeight = Math.max(0.075, height * 0.16);
    const gift = new THREE.Group();
    gift.position.set(spec.position[0], 0, spec.position[2]);
    gift.rotation.y = spec.rotationY;

    const wrapTexture = detail.wrapPatterns
      ? createWrapTexture(GIFT_WRAP_PATTERNS[spec.id], spec.color, spec.ribbon)
      : null;
    if (wrapTexture) wrapTextures.push(wrapTexture);
    const boxMaterial = new THREE.MeshPhysicalMaterial({
      color: wrapTexture ? 0xffffff : spec.color,
      map: wrapTexture,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.58,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.1,
      normalMap: paperNormal,
      normalScale: new THREE.Vector2(0.26, 0.26),
    });

    const boxGeometry = new RoundedBoxGeometry(
      width,
      bodyHeight,
      depth,
      detail.giftSegments,
      Math.min(width, bodyHeight, depth) * 0.075,
    );
    const box = new THREE.Mesh(boxGeometry, boxMaterial);
    box.position.y = bodyHeight * 0.5 + 0.008;
    box.userData.giftId = spec.id;
    gift.add(box);
    hitMeshes.push(box);

    const ribbonMaterial = new THREE.MeshPhysicalMaterial({
      color: spec.ribbon,
      roughness: 0.46,
      metalness: 0.14,
      clearcoat: 0.28,
      clearcoatRoughness: 0.38,
      sheen: 0.55,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(spec.ribbon).offsetHSL(0, -0.1, 0.16),
      envMapIntensity: 1.0,
    });
    ribbonMaterial.userData.baseColor = spec.ribbon;
    ribbonMaterials.push(ribbonMaterial);
    const bandThickness = Math.max(0.055, Math.min(width, depth) * 0.16);
    const bodyBandA = new RoundedBoxGeometry(
      bandThickness,
      bodyHeight + 0.014,
      depth + 0.02,
      2,
      0.018,
    );
    bodyBandA.translate(0, bodyHeight * 0.5 + 0.008, 0);
    const bodyBandB = new RoundedBoxGeometry(
      width + 0.02,
      bodyHeight + 0.014,
      bandThickness,
      2,
      0.018,
    );
    bodyBandB.translate(0, bodyHeight * 0.5 + 0.008, 0);
    const bodyRibbonGeometry =
      mergeGeometries([bodyBandA, bodyBandB], false) ?? new THREE.BufferGeometry();
    bodyBandA.dispose();
    bodyBandB.dispose();
    gift.add(new THREE.Mesh(bodyRibbonGeometry, ribbonMaterial));

    // Wax seal on the front face, offset clear of the crossing ribbon bands:
    // a glossy disc in the ribbon hue stamped with a gold star (v7.2.0).
    const seal = new THREE.Group();
    const sealRadius = clamp(Math.min(width, depth) * 0.13, 0.068, 0.135);
    const sealDiscMaterial = new THREE.MeshPhysicalMaterial({
      color: spec.ribbon,
      roughness: 0.3,
      metalness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.3,
    });
    const sealDisc = new THREE.Mesh(sealDiscGeometry, sealDiscMaterial);
    sealDisc.scale.set(sealRadius, sealRadius, 1);
    const sealStar = new THREE.Mesh(sealStarGeometry, sealStarMaterial);
    sealStar.scale.setScalar(sealRadius * 0.74);
    sealStar.position.z = 0.036;
    seal.add(sealDisc, sealStar);
    seal.position.set(width * 0.27, bodyHeight * 0.52, depth * 0.5 + 0.018);
    gift.add(seal);

    // The lid owns its own ribbon and bow, so the whole top can lift away in
    // one motion without stretching the body bands.
    const lid = new THREE.Group();
    lid.position.y = bodyHeight + 0.008;
    const lidGeometry = new RoundedBoxGeometry(
      width * 1.012,
      lidHeight,
      depth * 1.012,
      detail.giftSegments,
      Math.min(width, lidHeight, depth) * 0.075,
    );
    const lidMesh = new THREE.Mesh(lidGeometry, boxMaterial);
    lidMesh.position.y = lidHeight * 0.5;
    lidMesh.userData.giftId = spec.id;
    lid.add(lidMesh);
    hitMeshes.push(lidMesh);

    const lidBandA = new RoundedBoxGeometry(
      bandThickness,
      lidHeight + 0.012,
      depth * 1.012 + 0.02,
      2,
      0.016,
    );
    lidBandA.translate(0, lidHeight * 0.5, 0);
    const lidBandB = new RoundedBoxGeometry(
      width * 1.012 + 0.02,
      lidHeight + 0.012,
      bandThickness,
      2,
      0.016,
    );
    lidBandB.translate(0, lidHeight * 0.5, 0);
    const bow = buildBow(spec, detail.bowSegments);
    if (bow) bow.translate(0, lidHeight + 0.02, 0);
    const lidParts = bow ? [lidBandA, lidBandB, bow] : [lidBandA, lidBandB];
    const lidRibbonGeometry = mergeGeometries(lidParts, false) ?? new THREE.BufferGeometry();
    for (const part of lidParts) part.dispose();
    lid.add(new THREE.Mesh(lidRibbonGeometry, ribbonMaterial));

    const capGeometry = createSnowCapGeometry(width * 1.012, depth * 1.012);
    const cap = new THREE.Mesh(capGeometry, snowMaterial);
    cap.position.y = lidHeight + 0.026;
    cap.rotation.y = 0.03;
    lid.add(cap);
    gift.add(lid);

    // A soft shaft of light escapes while the lid is open. It shares one
    // procedural texture across all seven gifts and uses additive blending.
    const beamGeometry = new THREE.CylinderGeometry(
      Math.min(width, depth) * 0.26,
      Math.min(width, depth) * 0.1,
      1,
      12,
      1,
      true,
    );
    beamGeometry.translate(0, 0.5, 0);
    const beamMaterial = new THREE.MeshBasicMaterial({
      map: beamTexture,
      color: spec.ribbon,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.y = bodyHeight + 0.004;
    beam.scale.y = 0.001;
    beam.renderOrder = 2;
    beam.userData.skipDepth = true;
    beam.layers.set(1);
    gift.add(beam);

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

    if (detail.shadows) {
      gift.traverse((object) => {
        if (object instanceof THREE.Mesh && (object.layers.mask & 1) !== 0) {
          object.castShadow = true;
        }
      });
    }

    group.add(gift);
    gifts.push({
      spec,
      group: gift,
      lid,
      beam,
      bodyHeight,
      lidHeight,
      shadow,
      ribbonMaterial,
      glow,
      anchor: new THREE.Vector3(),
      basePosition: new THREE.Vector3(spec.position[0], 0, spec.position[2]),
      hovered: false,
      selected: false,
      opened: 0,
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
    opening = 0,
    preview: { readonly gift: GiftId; readonly amount: number } | null = null,
    worldFocus: { readonly id: GiftId; readonly mix: number } | null = null,
  ): void => {
    for (const gift of gifts) {
      const isHovered = hovered === gift.spec.id;
      const isSelected = selected === gift.spec.id;
      const grabbed =
        preview !== null && preview.gift === gift.spec.id ? clamp(preview.amount, 0, 1) : 0;
      const targetOpen = isSelected ? Math.max(clamp(opening, 0, 1), grabbed) : grabbed;
      gift.opened = damp(gift.opened, targetOpen, 7, delta);

      const open = gift.opened;
      const lift = isSelected ? 0.115 + open * 0.035 : isHovered ? 0.038 : 0;
      gift.group.position.y = damp(gift.group.position.y, lift, 8, delta);
      gift.group.rotation.y =
        gift.spec.rotationY + (isSelected ? Math.sin(elapsed * 0.6) * 0.008 : 0);

      gift.lid.position.y = gift.bodyHeight + 0.008 + open * (gift.spec.size[1] * 0.36 + 0.13);
      gift.lid.rotation.x = open * -0.07;
      gift.lid.rotation.y = open * 0.06;
      gift.lid.rotation.z = open * 0.18;

      gift.beam.position.y = gift.bodyHeight + 0.004;
      gift.beam.scale.y = 0.001 + open * (gift.spec.size[1] * 1.7 + 1.15);
      gift.beam.rotation.y = elapsed * 0.18 + gift.spec.number * 0.4;
      gift.beam.material.opacity = open * 0.27;

      const focusMix = worldFocus ? clamp(worldFocus.mix, 0, 1) : 0;
      const isFocus = worldFocus?.id === gift.spec.id;
      const dim = worldFocus ? (isFocus ? 0 : focusMix * 0.55) : 0;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.6 + gift.spec.number * 1.3);
      gift.ribbonMaterial.emissiveIntensity =
        ((isSelected ? 0.52 : isHovered ? 0.2 : 0.06) +
          open * 0.32 +
          pulse * (isSelected ? 0.1 : 0.015)) *
        (1 - dim * 0.75);
      gift.glow.material.opacity =
        ((isSelected ? 0.62 : isHovered ? 0.28 : 0.12) +
          open * 0.22 +
          pulse * (isSelected ? 0.08 : 0.02)) *
        (1 - dim);
      gift.glow.scale.setScalar(
        Math.max(gift.spec.size[0], gift.spec.size[2]) *
          (isSelected ? 1.08 + open * 0.24 : isHovered ? 0.94 : 0.78) *
          (1 - dim * 0.18),
      );
      gift.shadow.material.opacity =
        (isSelected ? 0.24 : isHovered ? 0.3 : 0.38) * (1 - open * 0.5) * (1 - dim * 0.4);
      gift.group.scale.setScalar(1 - dim * 0.05);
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
    sealStarGeometry.dispose();
    sealDiscGeometry.dispose();
    sealStarMaterial.dispose();
    for (const texture of wrapTextures) texture.dispose();
    shadowTexture.dispose();
    glowTexture.dispose();
    beamTexture.dispose();
    paperNormal.dispose();
    group.clear();
  };

  const setFabricMaps = (
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void => {
    for (const material of ribbonMaterials) {
      const base = (material.userData.baseColor as number | undefined) ?? 0xffffff;
      material.map = maps?.diffuse ?? null;
      material.normalMap = maps?.normal ?? null;
      material.roughnessMap = maps?.roughness ?? null;
      material.normalScale.set(maps ? 0.65 : 1, maps ? 0.65 : 1);
      material.roughness = maps ? 0.92 : 0.46;
      material.sheen = maps ? 0.9 : 0.55;
      material.sheenRoughness = maps ? 0.55 : 0.45;
      // Tint the real fabric albedo with the gift ribbon hue.
      material.color.setHex(maps ? base : base);
      material.color.lerp(new THREE.Color(0xffffff), maps ? 0.25 : 0);
      material.needsUpdate = true;
    }
  };

  return {
    group,
    gifts,
    hitMeshes,
    update,
    setViewport,
    getGift,
    getAnchor,
    setFabricMaps,
    dispose,
  };
};

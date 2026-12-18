import * as THREE from 'three';
import type { GiftId } from '@/contracts';
import { clamp } from '@/shared/math';
import { createRng } from '@/shared/rng';
import type { AtelierDetail } from './detail';
import { buildHearth } from './hearth';

/**
 * The seven authored worlds.
 *
 * The Ember Hearth lives in `hearth.ts`; the other six sets are built here from
 * shared primitives. Every set is procedural, deterministic and hidden until its
 * gift's passage selects it, so the scene carries one world's light at a time.
 * No binary asset and no network request is involved.
 */

export interface WorldHandles {
  readonly group: THREE.Group;
  /** Authored props, counting instances rather than meshes. */
  readonly props: number;
  readonly lightIntensity: number;
  update(elapsed: number, mix: number): void;
  setReducedMotion(reduced: boolean): void;
  /** Optional CC0 stone PBR maps (used by hearth world; no-op elsewhere). */
  setStoneMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void;
  /** Optional CC0 glTF stone model (used by hearth world; no-op elsewhere). */
  setRockModel(model: THREE.Object3D | null): void;
  dispose(): void;
}

interface PineTreeSpec {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly radius: number;
  readonly tone: number;
}

/** A stand of three firs: the tallest at the back, two shorter in front. */
export const PINE_TREES: readonly PineTreeSpec[] = [
  { x: 0.08, z: -0.34, height: 2.4, radius: 0.66, tone: 0.2 },
  { x: -0.72, z: 0.16, height: 1.72, radius: 0.5, tone: 0.34 },
  { x: 0.74, z: 0.24, height: 1.32, radius: 0.4, tone: 0.46 },
];

export interface BlossomSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
}

/** Golden-angle clusters around the three plum branches. */
export const plumBlossomLayout = (count: number): readonly BlossomSpec[] => {
  const total = clamp(Math.floor(count), 6, 72);
  const rng = createRng('plum-blossoms');
  const blossoms: BlossomSpec[] = [];
  const tips: readonly (readonly [number, number, number])[] = [
    [-0.62, 1.62, 0.08],
    [0.58, 1.5, -0.12],
    [0.02, 1.9, 0.26],
  ];

  for (let index = 0; index < total; index += 1) {
    const tip = tips[index % tips.length]!;
    const angle = index * 2.399_963_23;
    const radius = 0.12 + rng.range(0, 0.34);
    blossoms.push({
      x: tip[0] + Math.cos(angle) * radius,
      y: tip[1] + rng.range(-0.26, 0.34),
      z: tip[2] + Math.sin(angle) * radius,
      size: rng.range(0.035, 0.07),
    });
  }

  return blossoms;
};

export interface IcicleSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly length: number;
}

/** Icicles hang from the frost lintel with a deterministic spacing. */
export const frostIcicleLayout = (count: number): readonly IcicleSpec[] => {
  const total = clamp(Math.floor(count), 4, 24);
  const rng = createRng('frost-icicles');
  const icicles: IcicleSpec[] = [];

  for (let index = 0; index < total; index += 1) {
    const t = total === 1 ? 0.5 : index / (total - 1);
    icicles.push({
      x: -0.82 + t * 1.64 + rng.range(-0.03, 0.03),
      y: 1.86,
      z: rng.range(-0.1, 0.1),
      length: rng.range(0.16, 0.46),
    });
  }

  return icicles;
};

export interface StandingStoneSpec {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly width: number;
  readonly rotation: number;
}

/** The midnight ring: low stones around the telescope dais. */
export const midnightStoneLayout = (count: number): readonly StandingStoneSpec[] => {
  const total = clamp(Math.floor(count), 4, 14);
  const rng = createRng('midnight-stones');
  const stones: StandingStoneSpec[] = [];

  for (let index = 0; index < total; index += 1) {
    const angle = (index / total) * Math.PI * 1.82 + 0.32;
    const radius = 0.62 + rng.range(-0.04, 0.04);
    stones.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius * 0.82,
      height: rng.range(0.28, 0.58),
      width: rng.range(0.14, 0.24),
      rotation: rng.range(-0.18, 0.18),
    });
  }

  return stones;
};

interface WorldStage {
  /** Lateral offset from the gift; signs alternate so the sets flank the tree. */
  readonly dx: number;
  readonly dz: number;
  readonly scale: number;
}

const WORLD_STAGE: Readonly<Record<GiftId, WorldStage>> = {
  ember: { dx: 0, dz: -0.95, scale: 1 },
  pine: { dx: 0.95, dz: -0.8, scale: 0.95 },
  ivory: { dx: -1.85, dz: -1.35, scale: 0.86 },
  midnight: { dx: -1.8, dz: -1.1, scale: 1 },
  gilded: { dx: 0.8, dz: -0.5, scale: 1.05 },
  plum: { dx: -0.5, dz: -0.95, scale: 1 },
  frost: { dx: 1, dz: -0.95, scale: 0.82 },
};

/**
 * Every authored set stands just behind its gift and to one side of the journey
 * panel: the left flank for the hearth, ivory, midnight and plum, the right
 * flank for the pine stand, the candelabra and the ice door. On a narrow frame
 * the lateral step shrinks so the set stays inside the horizontal field of view.
 */
export const worldPosition = (
  id: GiftId,
  giftX: number,
  giftZ: number,
  aspect: number,
): readonly [number, number, number] => {
  const squeeze = clamp((aspect - 0.55) / 1.05, 0.55, 1);
  const stage = WORLD_STAGE[id];
  return [giftX + stage.dx * squeeze, 0, giftZ + stage.dz];
};

interface Kit {
  readonly group: THREE.Group;
  readonly geometries: THREE.BufferGeometry[];
  readonly materials: THREE.Material[];
  props: number;
}

const createKit = (name: string): Kit => {
  const group = new THREE.Group();
  group.name = name;
  group.visible = false;
  return { group, geometries: [], materials: [], props: 0 };
};

const addGeometry = (kit: Kit, geometry: THREE.BufferGeometry): THREE.BufferGeometry => {
  kit.geometries.push(geometry);
  return geometry;
};

const addMaterial = (kit: Kit, material: THREE.Material): THREE.Material => {
  kit.materials.push(material);
  return material;
};

const standard = (
  kit: Kit,
  color: number,
  options: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    depthWrite?: boolean;
  } = {},
): THREE.MeshStandardMaterial => {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.82,
    metalness: options.metalness ?? 0,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    depthWrite: options.depthWrite ?? true,
  });
  return addMaterial(kit, material) as THREE.MeshStandardMaterial;
};

const addMesh = (
  kit: Kit,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: readonly [number, number, number],
  rotation: readonly [number, number, number] = [0, 0, 0],
  options: { castShadow?: boolean; receiveShadow?: boolean; props?: number } = {},
): THREE.Mesh => {
  const mesh = new THREE.Mesh(addGeometry(kit, geometry), material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  kit.group.add(mesh);
  kit.props += options.props ?? 1;
  return mesh;
};

const addLight = (
  kit: Kit,
  color: number,
  distance = 6,
  position: readonly [number, number, number] = [0, 1.15, 0.42],
): THREE.PointLight => {
  const light = new THREE.PointLight(color, 0, distance, 2);
  light.position.set(position[0], position[1], position[2]);
  kit.group.add(light);
  return light;
};

interface FinishOptions {
  readonly baseIntensity: number;
  readonly scale?: number;
  /** Optional multiplicative flicker for a live flame. */
  lightFactor?: (elapsed: number, reduced: boolean) => number;
  step?: (elapsed: number, mix: number, reduced: boolean) => void;
  /** Materials that should receive real stone PBR maps when available. */
  stoneMaterials?: readonly THREE.MeshStandardMaterial[];
}

const finishWorld = (kit: Kit, light: THREE.PointLight, options: FinishOptions): WorldHandles => {
  let lightIntensity = 0;
  let reduced = false;
  const baseScale = options.scale ?? 1;
  const stoneMaterials = options.stoneMaterials ?? [];

  return {
    group: kit.group,
    get props() {
      return kit.props;
    },
    get lightIntensity() {
      return lightIntensity;
    },
    update(elapsed: number, mix: number) {
      const value = clamp(mix, 0, 1);
      kit.group.visible = value > 0.004;

      if (!kit.group.visible) {
        lightIntensity = 0;
        light.intensity = 0;
        return;
      }

      const factor = options.lightFactor?.(elapsed, reduced) ?? 1;
      lightIntensity = value * options.baseIntensity * factor;
      light.intensity = lightIntensity;
      const reveal = value * value * (3 - 2 * value);
      kit.group.scale.setScalar(baseScale * (0.94 + 0.06 * reveal));
      options.step?.(elapsed, value, reduced);
    },
    setReducedMotion(value: boolean) {
      reduced = value;
    },
    setStoneMaps(maps) {
      for (const material of stoneMaterials) {
        material.map = maps?.diffuse ?? null;
        material.normalMap = maps?.normal ?? null;
        material.roughnessMap = maps?.roughness ?? null;
        material.normalScale.set(maps ? 0.8 : 1, maps ? 0.8 : 1);
        material.roughness = maps
          ? 1
          : ((material.userData.baseRoughness as number) ?? material.roughness);
        material.color.setHex(
          maps
            ? 0xe8e2da
            : ((material.userData.baseColor as number | undefined) ?? material.color.getHex()),
        );
        material.needsUpdate = true;
      }
    },
    setRockModel() {
      // Only the Ember Hearth carries the photogrammetry rocks.
    },
    dispose() {
      kit.group.removeFromParent();
      kit.geometries.forEach((geometry) => geometry.dispose());
      kit.materials.forEach((material) => material.dispose());
    },
  };
};

const buildPines = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-pines');
  const trunkMaterial = standard(kit, 0x3a2b1d, { roughness: 0.95 });
  const needleMaterials = PINE_TREES.map((tree) =>
    standard(kit, 0x24463a, {
      roughness: 0.9,
      emissive: 0x05120b,
      emissiveIntensity: 0.22 + tree.tone * 0.18,
    }),
  );
  const snowMaterial = standard(kit, 0xc9dade, { roughness: 0.9 });

  PINE_TREES.forEach((tree, index) => {
    const scale = tree.height / 2.4;
    addMesh(
      kit,
      new THREE.CylinderGeometry(0.06 * scale, 0.12 * scale, tree.height * 0.42, 7),
      trunkMaterial,
      [tree.x, tree.height * 0.21, tree.z],
    );

    for (let layer = 0; layer < 4; layer += 1) {
      const radius = tree.radius * (1 - layer * 0.2);
      const height = tree.height * 0.34;
      addMesh(kit, new THREE.ConeGeometry(radius, height, 9), needleMaterials[index]!, [
        tree.x,
        tree.height * (0.32 + layer * 0.19),
        tree.z,
      ]);
    }

    const cap = addMesh(
      kit,
      new THREE.ConeGeometry(tree.radius * 0.34, tree.height * 0.14, 8),
      snowMaterial,
      [tree.x, tree.height * 0.985, tree.z],
      [0, 0, 0],
      { props: 0 },
    );
    cap.scale.y = 0.6;
  });

  const moundCount = clamp(Math.floor(detail.worldProps / 5), 1, 4);
  for (let index = 0; index < moundCount; index += 1) {
    const mound = addMesh(
      kit,
      new THREE.SphereGeometry(0.34 + index * 0.06, 8, 5),
      snowMaterial,
      [-0.95 + index * 0.72, 0.06, 0.4 + (index % 2) * 0.18],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    mound.scale.y = 0.45;
  }

  const lanternBody = standard(kit, 0x584431, { roughness: 0.7, metalness: 0.2 });
  const lanternGlow = standard(kit, 0xffd9a0, {
    roughness: 0.25,
    emissive: 0xffb45e,
    emissiveIntensity: 1.4,
  });
  addMesh(kit, new THREE.BoxGeometry(0.42, 0.2, 0.42), lanternBody, [1.02, 0.1, 0.12]);
  addMesh(kit, new THREE.BoxGeometry(0.3, 0.42, 0.3), lanternGlow, [1.02, 0.42, 0.12]);
  addMesh(
    kit,
    new THREE.ConeGeometry(0.28, 0.24, 4),
    lanternBody,
    [1.02, 0.75, 0.12],
    [0, 0.78, 0],
  );

  const light = addLight(kit, 0xbfe3a0, 5.5, [1.02, 0.62, 0.12]);
  return finishWorld(kit, light, { baseIntensity: 1.1, scale: WORLD_STAGE.pine.scale });
};

const buildIvory = (): WorldHandles => {
  const kit = createKit('world-ivory');
  const stone = standard(kit, 0xd9cdb9, { roughness: 0.56 });
  const shadowStone = standard(kit, 0xc2b39c, { roughness: 0.66 });
  const gold = standard(kit, 0xa77f3f, { roughness: 0.34, metalness: 0.72 });
  const flame = standard(kit, 0xffe4b0, {
    roughness: 0.2,
    emissive: 0xffb060,
    emissiveIntensity: 1.8,
  });

  for (const side of [-1, 1] as const) {
    addMesh(kit, new THREE.BoxGeometry(0.46, 0.14, 0.46), shadowStone, [side * 0.82, 0.07, 0]);
    addMesh(kit, new THREE.CylinderGeometry(0.14, 0.18, 1.78, 10), stone, [side * 0.82, 1.0, 0]);
    addMesh(kit, new THREE.BoxGeometry(0.42, 0.12, 0.42), stone, [side * 0.82, 1.94, 0]);
  }

  addMesh(kit, new THREE.BoxGeometry(2.14, 0.2, 0.5), stone, [0, 2.1, 0]);
  addMesh(kit, new THREE.BoxGeometry(2.3, 0.09, 0.56), shadowStone, [0, 2.24, 0]);

  const wreath = addMesh(
    kit,
    new THREE.TorusGeometry(0.2, 0.045, 6, 14),
    standard(kit, 0x33503c, { roughness: 0.8 }),
    [0, 1.72, 0.27],
    [0, 0, 0],
  );
  wreath.castShadow = false;

  addMesh(kit, new THREE.BoxGeometry(0.42, 0.52, 0.42), shadowStone, [0, 0.26, 0.24]);
  addMesh(kit, new THREE.CylinderGeometry(0.07, 0.08, 0.34, 8), gold, [0, 0.69, 0.24]);
  addMesh(kit, new THREE.SphereGeometry(0.055, 7, 5), flame, [0, 0.9, 0.24], [0, 0, 0], {
    castShadow: false,
  });

  const light = addLight(kit, 0xfff0d6, 5.4, [0, 1.18, 0.28]);
  return finishWorld(kit, light, { baseIntensity: 0.78, scale: WORLD_STAGE.ivory.scale });
};

const buildMidnight = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-midnight');
  const darkStone = standard(kit, 0x262b38, { roughness: 0.9 });
  const cutStone = standard(kit, 0x545c6d, { roughness: 0.76 });
  const brass = standard(kit, 0x9a7b46, { roughness: 0.3, metalness: 0.8 });
  const lens = standard(kit, 0xcfe0ff, {
    roughness: 0.16,
    emissive: 0x86a8ff,
    emissiveIntensity: 1.6,
  });

  addMesh(kit, new THREE.CylinderGeometry(0.46, 0.52, 0.16, 12), darkStone, [0, 0.08, 0]);

  for (let index = 0; index < 3; index += 1) {
    const angle = index * ((Math.PI * 2) / 3) + 0.4;
    addMesh(
      kit,
      new THREE.CylinderGeometry(0.03, 0.035, 1.02, 5),
      brass,
      [Math.cos(angle) * 0.27, 0.62, Math.sin(angle) * 0.27],
      [Math.cos(angle) * 0.34, 0, -Math.sin(angle) * 0.34],
    );
  }

  addMesh(kit, new THREE.BoxGeometry(0.24, 0.2, 0.2), brass, [0, 1.12, 0]);

  // The tube leans left across the frame so its silhouette reads beside the
  // journey panel instead of vanishing into the tree.
  const tubeAngle = 0.4;
  addMesh(
    kit,
    new THREE.CylinderGeometry(0.1, 0.13, 1.18, 12),
    brass,
    [0, 1.52, 0.1],
    [0, 0, tubeAngle],
  );
  addMesh(
    kit,
    new THREE.CylinderGeometry(0.145, 0.145, 0.14, 12),
    darkStone,
    [-0.23, 2.06, 0.1],
    [0, 0, tubeAngle],
  );
  addMesh(kit, new THREE.SphereGeometry(0.115, 10, 7), lens, [-0.23, 2.12, 0.1], [0, 0, 0], {
    castShadow: false,
  });
  addMesh(
    kit,
    new THREE.CylinderGeometry(0.045, 0.05, 0.16, 8),
    brass,
    [0.22, 0.99, 0.1],
    [0, 0, tubeAngle],
  );
  addMesh(kit, new THREE.SphereGeometry(0.07, 7, 5), darkStone, [0.22, 0.88, 0.1]);

  const stones = midnightStoneLayout(detail.worldProps);
  const stoneGeometry = new THREE.BoxGeometry(1, 1, 1);
  const stoneMesh = new THREE.InstancedMesh(stoneGeometry, cutStone, stones.length);
  const dummy = new THREE.Object3D();
  stones.forEach((stone, index) => {
    dummy.position.set(stone.x, stone.height * 0.5, stone.z);
    dummy.rotation.set(0, stone.rotation, 0);
    dummy.scale.set(stone.width, stone.height, stone.width * 0.7);
    dummy.updateMatrix();
    stoneMesh.setMatrixAt(index, dummy.matrix);
  });
  stoneMesh.instanceMatrix.needsUpdate = true;
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  kit.group.add(stoneMesh);
  addGeometry(kit, stoneGeometry);
  kit.props += stones.length;

  const light = addLight(kit, 0x9fb6ff, 5.2, [0, 1.7, 0.1]);
  return finishWorld(kit, light, { baseIntensity: 1.2, scale: WORLD_STAGE.midnight.scale });
};

const buildGilded = (): WorldHandles => {
  const kit = createKit('world-gilded');
  const gold = standard(kit, 0xc99a3f, { roughness: 0.28, metalness: 0.82 });
  const darkGold = standard(kit, 0x7c5621, { roughness: 0.34, metalness: 0.78 });
  const wax = standard(kit, 0xe9d9b8, { roughness: 0.6 });
  const flame = standard(kit, 0xffe6ae, {
    roughness: 0.2,
    emissive: 0xffb45e,
    emissiveIntensity: 1.8,
  });

  addMesh(kit, new THREE.CylinderGeometry(0.34, 0.42, 0.14, 10), darkGold, [0, 0.07, 0]);
  addMesh(kit, new THREE.CylinderGeometry(0.045, 0.06, 1.82, 8), gold, [0, 1.0, 0]);
  addMesh(kit, new THREE.BoxGeometry(1.72, 0.05, 0.06), gold, [0, 1.22, 0]);
  addMesh(kit, new THREE.BoxGeometry(1.28, 0.05, 0.06), gold, [0, 1.58, 0]);

  const candles: readonly (readonly [number, number])[] = [
    [-0.85, 1.26],
    [0.85, 1.26],
    [-0.62, 1.62],
    [0.62, 1.62],
    [0, 1.98],
  ];

  candles.forEach(([x, y], index) => {
    addMesh(kit, new THREE.CylinderGeometry(0.075, 0.09, 0.05, 8), gold, [x, y, 0]);
    addMesh(kit, new THREE.CylinderGeometry(0.035, 0.04, 0.3, 7), wax, [x, y + 0.17, 0]);
    const height = index === 4 ? 0.1 : 0.08;
    addMesh(kit, new THREE.ConeGeometry(0.035, height, 7), flame, [x, y + 0.37, 0], [0, 0, 0], {
      castShadow: false,
    });
  });

  const light = addLight(kit, 0xffcf7a, 5.8, [0, 1.78, 0.1]);
  return finishWorld(kit, light, {
    baseIntensity: 1.3,
    scale: WORLD_STAGE.gilded.scale,
    lightFactor(elapsed, reduced) {
      if (reduced) return 1;
      return 0.93 + Math.sin(elapsed * 7.3) * 0.04 + Math.sin(elapsed * 12.7) * 0.03;
    },
  });
};

const buildPlum = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-plum');
  const bark = standard(kit, 0x3d2630, { roughness: 0.92 });
  const benchStone = standard(kit, 0x6b6168, { roughness: 0.8 });
  const blossom = standard(kit, 0xe8a8c4, {
    roughness: 0.45,
    emissive: 0x4a1529,
    emissiveIntensity: 0.3,
  });

  addMesh(kit, new THREE.CylinderGeometry(0.09, 0.17, 1.38, 7), bark, [0, 0.69, 0], [0, 0, 0.06]);

  const branches: readonly (readonly [number, number, number, number])[] = [
    [-0.31, 1.34, 0.06, 0.72],
    [0.28, 1.3, -0.06, -0.68],
    [0.02, 1.48, 0.12, 0.2],
  ];
  branches.forEach(([x, y, z, tilt]) => {
    addMesh(
      kit,
      new THREE.CylinderGeometry(0.035, 0.055, 0.78, 5),
      bark,
      [x, y, z],
      [0.18, 0, tilt],
    );
  });

  const blossoms = plumBlossomLayout(detail.worldProps * 3);
  const blossomGeometry = new THREE.SphereGeometry(1, 6, 4);
  const blossomMesh = new THREE.InstancedMesh(blossomGeometry, blossom, blossoms.length);
  const dummy = new THREE.Object3D();
  blossoms.forEach((item, index) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(index * 0.7, index * 1.3, index * 0.4);
    dummy.scale.setScalar(item.size);
    dummy.updateMatrix();
    blossomMesh.setMatrixAt(index, dummy.matrix);
  });
  blossomMesh.instanceMatrix.needsUpdate = true;
  blossomMesh.castShadow = false;
  kit.group.add(blossomMesh);
  addGeometry(kit, blossomGeometry);
  kit.props += blossoms.length;

  addMesh(kit, new THREE.BoxGeometry(1.0, 0.1, 0.36), benchStone, [0.92, 0.38, 0.18]);
  addMesh(kit, new THREE.BoxGeometry(0.12, 0.34, 0.3), benchStone, [0.56, 0.17, 0.18]);
  addMesh(kit, new THREE.BoxGeometry(0.12, 0.34, 0.3), benchStone, [1.28, 0.17, 0.18]);

  const light = addLight(kit, 0xe6a0c0, 5.2, [0, 1.45, 0.2]);
  return finishWorld(kit, light, {
    baseIntensity: 1.12,
    scale: WORLD_STAGE.plum.scale,
    step(elapsed, mix, reduced) {
      if (reduced) return;
      blossomMesh.rotation.y = Math.sin(elapsed * 0.32) * 0.02 * mix;
    },
  });
};

const buildFrost = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-frost');
  const ice = standard(kit, 0x9ed3e4, {
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.82,
  });
  const snow = standard(kit, 0xd3e4ea, { roughness: 0.9 });
  const pane = standard(kit, 0x8fdcf5, {
    roughness: 0.04,
    metalness: 0.2,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });

  for (const side of [-1, 1] as const) {
    addMesh(kit, new THREE.CylinderGeometry(0.16, 0.2, 1.9, 8), ice, [side * 0.88, 0.95, 0]);
    addMesh(kit, new THREE.SphereGeometry(0.24, 8, 5), snow, [side * 0.88, 1.94, 0], [0, 0, 0], {
      props: 0,
    });
  }

  addMesh(kit, new THREE.BoxGeometry(2.06, 0.2, 0.38), ice, [0, 2.02, 0]);
  addMesh(kit, new THREE.BoxGeometry(2.12, 0.1, 0.42), snow, [0, 2.16, 0], [0, 0, 0], {
    props: 0,
  });

  const paneMesh = addMesh(kit, new THREE.PlaneGeometry(1.54, 1.6), pane, [0, 1.12, 0], [0, 0, 0], {
    castShadow: false,
    receiveShadow: false,
  });
  paneMesh.renderOrder = 1;

  const icicles = frostIcicleLayout(detail.worldProps);
  const icicleGeometry = new THREE.ConeGeometry(0.035, 1, 6);
  const icicleMesh = new THREE.InstancedMesh(icicleGeometry, ice, icicles.length);
  const dummy = new THREE.Object3D();
  icicles.forEach((icicle, index) => {
    dummy.position.set(icicle.x, icicle.y - icicle.length * 0.5, icicle.z);
    dummy.rotation.set(Math.PI, 0, 0);
    dummy.scale.set(1, icicle.length, 1);
    dummy.updateMatrix();
    icicleMesh.setMatrixAt(index, dummy.matrix);
  });
  icicleMesh.instanceMatrix.needsUpdate = true;
  icicleMesh.castShadow = false;
  kit.group.add(icicleMesh);
  addGeometry(kit, icicleGeometry);
  kit.props += icicles.length;

  const light = addLight(kit, 0x9fe6ff, 5.2, [0, 1.45, 0.1]);
  return finishWorld(kit, light, {
    baseIntensity: 0.92,
    scale: WORLD_STAGE.frost.scale,
    step(elapsed, mix, reduced) {
      if (reduced) return;
      pane.opacity = (0.12 + Math.sin(elapsed * 1.4) * 0.03) * mix;
    },
  });
};

/** Build every authored world once; only the selected one is visible. */
export const buildWorlds = (detail: AtelierDetail): Readonly<Record<GiftId, WorldHandles>> => ({
  ember: buildHearth(detail),
  pine: buildPines(detail),
  ivory: buildIvory(),
  midnight: buildMidnight(detail),
  gilded: buildGilded(),
  plum: buildPlum(detail),
  frost: buildFrost(detail),
});

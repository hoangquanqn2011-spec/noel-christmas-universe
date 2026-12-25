import * as THREE from 'three';
import type { GiftId } from '@/contracts';
import { clamp } from '@/shared/math';
import { createRng } from '@/shared/rng';
import type { AtelierDetail } from './detail';
import { buildHearth } from './hearth';
import { GIFT_PASSAGES } from './passages';
import { addBackdropPines, addBackdropVeil, addSnowDais, addStageGlow } from './world-staging';

/**
 * The seven authored worlds.
 *
 * The Ember Hearth lives in `hearth.ts`; the other six sets are built here from
 * shared primitives. Every set is procedural, deterministic and hidden until its
 * gift's passage selects it, so the scene carries one world's light at a time.
 * Each set stands on its own stage on a ring around the clearing; the passage
 * camera flies there and looks outward, away from the tree. No binary asset and
 * no network request is involved.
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

/**
 * The stage centre of an authored world. Stages sit on a ring around the
 * clearing (`GIFT_PASSAGES[id].stage`); the passage camera arrives on the side
 * facing the clearing and looks toward the set, leaving the tree and the gift
 * row behind the camera.
 */
export const worldPosition = (id: GiftId): readonly [number, number, number] => {
  const stage = GIFT_PASSAGES[id].stage;
  return [stage.x, 0, stage.z];
};

interface Kit {
  readonly group: THREE.Group;
  readonly geometries: THREE.BufferGeometry[];
  readonly materials: THREE.Material[];
  readonly textures: THREE.Texture[];
  props: number;
}

const createKit = (name: string): Kit => {
  const group = new THREE.Group();
  group.name = name;
  group.visible = false;
  return { group, geometries: [], materials: [], textures: [], props: 0 };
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
    envMapIntensity?: number;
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
    envMapIntensity: options.envMapIntensity ?? 1,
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
      for (const material of kit.materials) {
        if (!material.userData.animated) continue;
        const uniforms = (material as THREE.ShaderMaterial).uniforms;
        if (uniforms?.uTime) uniforms.uTime.value = elapsed;
      }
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
      kit.textures.forEach((texture) => texture.dispose());
    },
  };
};

const buildPines = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-pines');
  addBackdropVeil(kit, 0x8fd8aa, { opacity: 0.11, seed: 0.8 });
  addBackdropPines(kit, {
    count: 5,
    color: 0x1d3f34,
    seed: 'world-pines-backdrop',
    spread: 3.9,
    height: 3.3,
  });
  addSnowDais(kit, 1.06, { color: 0x49605a, seed: 0.8 });
  addStageGlow(kit, 0x9fe0b0, [0, 2.3, -0.6], 2.4, 0.055);
  addStageGlow(kit, 0xffc98a, [1.02, 0.5, 0.16], 0.4, 0.12);
  const trunkMaterial = standard(kit, 0x4a3622, { roughness: 0.94 });
  const needleMaterials = PINE_TREES.map((tree) =>
    standard(kit, 0x2b5a45, {
      roughness: 0.86,
      emissive: 0x0a2418,
      emissiveIntensity: 0.28 + tree.tone * 0.2,
    }),
  );
  const snowMaterial = standard(kit, 0x83999c, {
    roughness: 0.9,
    emissive: 0x1c2a38,
    emissiveIntensity: 0.03,
  });
  const driftSnow = standard(kit, 0x5d746e, { roughness: 0.92 });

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

  const moundCount = clamp(Math.floor(detail.worldProps / 7), 1, 3);
  for (let index = 0; index < moundCount; index += 1) {
    const mound = addMesh(
      kit,
      new THREE.SphereGeometry(0.18 + index * 0.03, 8, 5),
      driftSnow,
      [-0.85 + index * 0.72, 0.03, 0.42 + (index % 2) * 0.16],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    mound.scale.y = 0.22;
  }

  const lanternBody = standard(kit, 0x5c4632, { roughness: 0.62, metalness: 0.28 });
  const lanternGlow = standard(kit, 0xffd596, {
    roughness: 0.22,
    emissive: 0xffb45e,
    emissiveIntensity: 0.8,
  });
  const orbGlow = standard(kit, 0xffd596, {
    roughness: 0.22,
    emissive: 0xffb45e,
    emissiveIntensity: 0.58,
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
  // A second lantern hangs from the tall fir's middle whorl.
  const hangingOrb = addMesh(
    kit,
    new THREE.SphereGeometry(0.06, 10, 8),
    orbGlow,
    [-0.36, 1.48, 0.36],
    [0, 0, 0],
    { castShadow: false },
  );
  hangingOrb.scale.y = 1.2;
  addStageGlow(kit, 0xffd08a, [-0.36, 1.48, 0.38], 0.2, 0.07);
  // Snow drifts tuck into the dais edge and the lantern base.
  for (let index = 0; index < 3; index += 1) {
    const drift = addMesh(
      kit,
      new THREE.SphereGeometry(0.15 + index * 0.018, 8, 5),
      driftSnow,
      [-0.92 + index * 0.7, 0.045, 0.74 + (index % 2) * 0.16],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    drift.scale.y = 0.22;
  }
  kit.props += 5;

  const light = addLight(kit, 0xd2e8ad, 4.6, [1.02, 0.62, 0.14]);
  return finishWorld(kit, light, {
    baseIntensity: 0.86,
    scale: GIFT_PASSAGES.pine.stage.scale,
    lightFactor(elapsed, reduced) {
      if (reduced) return 1;
      return 0.95 + Math.sin(elapsed * 2.1) * 0.035 + Math.sin(elapsed * 5.3) * 0.02;
    },
  });
};

const buildIvory = (): WorldHandles => {
  const kit = createKit('world-ivory');
  addBackdropVeil(kit, 0xffdcae, { opacity: 0.07, seed: 1.7 });
  addBackdropPines(kit, {
    count: 4,
    color: 0x2b3a3c,
    seed: 'world-ivory-backdrop',
    spread: 3.7,
    height: 3.0,
  });
  addSnowDais(kit, 1.04, { color: 0x738394, seed: 1.7 });
  addStageGlow(kit, 0xffe6c4, [0, 2.08, 0.18], 0.9, 0.04);
  addStageGlow(kit, 0xffc47a, [0, 0.92, 0.26], 0.32, 0.13);
  const stone = standard(kit, 0x9aa6b6, {
    roughness: 0.58,
    emissive: 0x2a2114,
    emissiveIntensity: 0.02,
    envMapIntensity: 0.35,
  });
  const shadowStone = standard(kit, 0x707a8c, { roughness: 0.68, envMapIntensity: 0.3 });
  const gold = standard(kit, 0xc59a52, {
    roughness: 0.28,
    metalness: 0.78,
    emissive: 0x3a2708,
    emissiveIntensity: 0.12,
  });
  const driftSnow = standard(kit, 0x7c8fa3, {
    roughness: 0.92,
    emissive: 0x1c2530,
    emissiveIntensity: 0.02,
    envMapIntensity: 0.35,
  });
  const flame = standard(kit, 0xffe8bc, {
    roughness: 0.18,
    emissive: 0xffb45e,
    emissiveIntensity: 1.05,
  });

  for (const side of [-1, 1] as const) {
    addMesh(kit, new THREE.BoxGeometry(0.46, 0.14, 0.46), shadowStone, [side * 0.82, 0.07, 0]);
    addMesh(kit, new THREE.CylinderGeometry(0.14, 0.18, 1.78, 12), stone, [side * 0.82, 1.0, 0]);
    addMesh(kit, new THREE.BoxGeometry(0.42, 0.12, 0.42), stone, [side * 0.82, 1.94, 0]);
    addMesh(kit, new THREE.SphereGeometry(0.075, 9, 7), gold, [side * 0.82, 2.04, 0]);
    // A small snowbank wraps the foot of each pier.
    const drift = addMesh(
      kit,
      new THREE.SphereGeometry(0.2, 9, 6),
      driftSnow,
      [side * 0.86, 0.045, 0.26],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    drift.scale.set(1.2, 0.24, 0.8);
  }

  addMesh(kit, new THREE.BoxGeometry(2.14, 0.2, 0.5), stone, [0, 2.1, 0]);
  addMesh(kit, new THREE.BoxGeometry(2.3, 0.09, 0.56), shadowStone, [0, 2.24, 0]);
  // Snow settles in three soft lumps along the lintel.
  for (const [x, sx] of [
    [-0.7, 0.26],
    [0.02, 0.32],
    [0.7, 0.24],
  ] as const) {
    const cap = addMesh(
      kit,
      new THREE.SphereGeometry(1, 10, 6),
      driftSnow,
      [x, 2.292, 0.02],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    cap.scale.set(sx, 0.028, 0.15);
  }

  const wreath = addMesh(
    kit,
    new THREE.TorusGeometry(0.2, 0.045, 8, 18),
    standard(kit, 0x3b6046, {
      roughness: 0.72,
      emissive: 0x0a1e10,
      emissiveIntensity: 0.3,
    }),
    [0, 1.72, 0.27],
    [0, 0, 0],
  );
  wreath.castShadow = false;
  // Gold star at the wreath's heart and a few warm berries.
  addMesh(kit, new THREE.OctahedronGeometry(0.075, 0), gold, [0, 1.72, 0.31], [0, 0, 0], {
    castShadow: false,
  }).scale.set(1, 1.5, 0.5);
  addMesh(kit, new THREE.SphereGeometry(0.032, 7, 5), flame, [0, 1.72, 0.33], [0, 0, 0], {
    castShadow: false,
    props: 0,
  });
  for (let index = 0; index < 4; index += 1) {
    const angle = index * (Math.PI / 2) + 0.4;
    addMesh(
      kit,
      new THREE.SphereGeometry(0.028, 6, 4),
      flame,
      [Math.cos(angle) * 0.2, 1.72 + Math.sin(angle) * 0.2, 0.3],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
  }

  addMesh(kit, new THREE.BoxGeometry(0.42, 0.52, 0.42), shadowStone, [0, 0.26, 0.24]);
  addMesh(kit, new THREE.CylinderGeometry(0.07, 0.08, 0.34, 8), gold, [0, 0.68, 0.24]);
  addMesh(kit, new THREE.SphereGeometry(0.06, 8, 6), flame, [0, 0.9, 0.24], [0, 0, 0], {
    castShadow: false,
  });
  kit.props += 4;

  // The candle adds only a small warm pool at its own base; the arch above
  // stays cool ivory under the moon and fill instead of turning peach.
  const light = addLight(kit, 0xffd7a0, 2.6, [0, 0.86, 0.4]);
  return finishWorld(kit, light, {
    baseIntensity: 0.2,
    scale: GIFT_PASSAGES.ivory.stage.scale,
    lightFactor(elapsed, reduced) {
      if (reduced) return 1;
      return 0.96 + Math.sin(elapsed * 3.4) * 0.025 + Math.sin(elapsed * 7.9) * 0.02;
    },
  });
};

const buildMidnight = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-midnight');
  addBackdropVeil(kit, 0x8298ff, { opacity: 0.12, seed: 2.6 });
  addBackdropPines(kit, {
    count: 5,
    color: 0x18253d,
    seed: 'world-midnight-backdrop',
    spread: 3.9,
    height: 3.4,
  });
  addSnowDais(kit, 1.04, { color: 0x4a5f96, seed: 2.6 });
  addStageGlow(kit, 0x8a7dff, [0, 2.5, -0.9], 2.2, 0.06);
  addStageGlow(kit, 0x9bbcff, [-0.23, 2.12, 0.15], 0.36, 0.1);
  const darkStone = standard(kit, 0x2b3140, { roughness: 0.88, envMapIntensity: 0.45 });
  const cutStone = standard(kit, 0x5d667a, { roughness: 0.72, envMapIntensity: 0.45 });
  const brass = standard(kit, 0xb08d50, {
    roughness: 0.26,
    metalness: 0.82,
    emissive: 0x2c1d06,
    emissiveIntensity: 0.22,
  });
  const lens = standard(kit, 0x4a6496, {
    roughness: 0.62,
    metalness: 0.08,
    emissive: 0x6f90d8,
    emissiveIntensity: 0.5,
    envMapIntensity: 0.4,
  });

  addMesh(kit, new THREE.CylinderGeometry(0.46, 0.52, 0.16, 14), darkStone, [0, 0.08, 0]);
  const compassRing = addMesh(
    kit,
    new THREE.TorusGeometry(0.62, 0.02, 6, 40),
    brass,
    [0, 0.14, 0],
    [Math.PI / 2, 0, 0],
    { castShadow: false, props: 0 },
  );
  compassRing.scale.y = 0.86;
  // Four brass compass ticks around the pedestal.
  for (let index = 0; index < 4; index += 1) {
    const angle = index * (Math.PI / 2) + 0.4;
    addMesh(
      kit,
      new THREE.BoxGeometry(0.07, 0.03, 0.14),
      brass,
      [Math.cos(angle) * 0.62, 0.15, Math.sin(angle) * 0.62 * 0.86],
      [0, -angle, 0],
      { castShadow: false, props: 0 },
    );
  }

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
  const stoneColor = new THREE.Color();
  stones.forEach((stone, index) => {
    dummy.position.set(stone.x, stone.height * 0.5, stone.z);
    dummy.rotation.set(0, stone.rotation, 0);
    dummy.scale.set(stone.width, stone.height, stone.width * 0.7);
    dummy.updateMatrix();
    stoneMesh.setMatrixAt(index, dummy.matrix);
    stoneColor.setHSL(0.61, 0.14, 0.32 + (index % 4) * 0.045);
    stoneMesh.setColorAt(index, stoneColor);
  });
  stoneMesh.instanceMatrix.needsUpdate = true;
  if (stoneMesh.instanceColor) stoneMesh.instanceColor.needsUpdate = true;
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  kit.group.add(stoneMesh);
  addGeometry(kit, stoneGeometry);
  kit.props += stones.length;

  // Loose constellation beads float behind the telescope and echo the lens.
  const starMaterial = standard(kit, 0xc8d6f6, {
    roughness: 0.34,
    emissive: 0x8aa6f0,
    emissiveIntensity: 0.78,
  });
  const starGeometry = new THREE.SphereGeometry(1, 6, 5);
  const starPositions: readonly (readonly [number, number, number, number])[] = [
    [-1.35, 2.45, -1.6, 0.038],
    [-0.78, 2.92, -2.1, 0.05],
    [-0.12, 2.62, -1.9, 0.034],
    [0.58, 2.86, -2.3, 0.045],
    [1.22, 2.38, -1.7, 0.04],
    [1.62, 1.92, -2.2, 0.03],
    [-1.72, 1.82, -2.0, 0.028],
  ];
  const stars = new THREE.InstancedMesh(starGeometry, starMaterial, starPositions.length);
  starPositions.forEach(([x, y, z, size], index) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    stars.setMatrixAt(index, dummy.matrix);
  });
  stars.instanceMatrix.needsUpdate = true;
  stars.castShadow = false;
  kit.group.add(stars);
  addGeometry(kit, starGeometry);
  kit.props += starPositions.length + 5;

  const light = addLight(kit, 0x9fb6ff, 4.8, [0.45, 1.65, 0.75]);
  return finishWorld(kit, light, {
    baseIntensity: 0.86,
    scale: GIFT_PASSAGES.midnight.stage.scale,
    step(elapsed, mix, reduced) {
      if (reduced) return;
      starMaterial.emissiveIntensity = 0.72 + Math.sin(elapsed * 1.5) * 0.16 * mix;
    },
  });
};

const buildGilded = (): WorldHandles => {
  const kit = createKit('world-gilded');
  addBackdropVeil(kit, 0xffc978, { opacity: 0.07, seed: 3.5 });
  addBackdropPines(kit, {
    count: 3,
    color: 0x2c2219,
    seed: 'world-gilded-backdrop',
    spread: 3.7,
    height: 2.9,
  });
  addSnowDais(kit, 1.04, { color: 0x5f5340, seed: 3.5 });
  addStageGlow(kit, 0xffd58a, [0, 1.98, 0.14], 0.5, 0.035);
  addStageGlow(kit, 0xffc56e, [0, 1.32, 0.02], 0.85, 0.022);
  const gold = standard(kit, 0xd9aa4c, {
    roughness: 0.24,
    metalness: 0.84,
    emissive: 0x3c2708,
    emissiveIntensity: 0.08,
  });
  const darkGold = standard(kit, 0x8a6127, { roughness: 0.32, metalness: 0.8 });
  const wax = standard(kit, 0xf2e4c6, {
    roughness: 0.54,
    emissive: 0x3a2b18,
    emissiveIntensity: 0.08,
    envMapIntensity: 0.5,
  });
  const flame = standard(kit, 0xffe8b4, {
    roughness: 0.18,
    emissive: 0xffb45e,
    emissiveIntensity: 0.9,
  });
  const ornament = standard(kit, 0xb42c38, {
    roughness: 0.24,
    metalness: 0.32,
    emissive: 0x3c090e,
    emissiveIntensity: 0.35,
  });

  addMesh(kit, new THREE.CylinderGeometry(0.34, 0.42, 0.14, 12), darkGold, [0, 0.07, 0]);
  addMesh(kit, new THREE.CylinderGeometry(0.045, 0.06, 1.92, 8), gold, [0, 1.04, 0]);
  addMesh(kit, new THREE.BoxGeometry(1.72, 0.05, 0.06), gold, [0, 1.22, 0]);
  addMesh(kit, new THREE.BoxGeometry(1.28, 0.05, 0.06), gold, [0, 1.58, 0]);
  // Scrolled feet at the base and five-point star finial.
  for (const side of [-1, 1] as const) {
    const foot = addMesh(
      kit,
      new THREE.TorusGeometry(0.16, 0.025, 6, 16, Math.PI * 1.1),
      gold,
      [side * 0.3, 0.07, 0],
      [0, 0, side > 0 ? Math.PI : 0.1],
      { castShadow: false, props: 0 },
    );
    foot.scale.z = 0.8;
  }
  addMesh(kit, new THREE.OctahedronGeometry(0.12, 0), gold, [0, 2.12, 0], [0, 0, 0], {
    castShadow: false,
  }).scale.set(1, 1.5, 0.55);
  addMesh(kit, new THREE.SphereGeometry(0.04, 7, 5), flame, [0, 2.12, 0.05], [0, 0, 0], {
    castShadow: false,
    props: 0,
  });

  const candles: readonly (readonly [number, number])[] = [
    [-0.85, 1.26],
    [0.85, 1.26],
    [-0.62, 1.62],
    [0.62, 1.62],
    [0, 1.98],
  ];

  candles.forEach(([x, y], index) => {
    addMesh(kit, new THREE.CylinderGeometry(0.075, 0.09, 0.05, 9), gold, [x, y, 0]);
    addMesh(kit, new THREE.CylinderGeometry(0.035, 0.04, 0.3, 8), wax, [x, y + 0.17, 0]);
    const height = index === 4 ? 0.11 : 0.085;
    addMesh(kit, new THREE.ConeGeometry(0.035, height, 8), flame, [x, y + 0.37, 0], [0, 0, 0], {
      castShadow: false,
    });
    if (index < 4) {
      addMesh(
        kit,
        new THREE.SphereGeometry(0.05, 8, 6),
        ornament,
        [x * 0.58, y - 0.12, 0.02],
        [0, 0, 0],
        { castShadow: false, props: 0 },
      );
    }
  });

  const light = addLight(kit, 0xffd07c, 4.2, [0, 1.8, 0.14]);
  return finishWorld(kit, light, {
    baseIntensity: 0.78,
    scale: GIFT_PASSAGES.gilded.stage.scale,
    lightFactor(elapsed, reduced) {
      if (reduced) return 1;
      return 0.93 + Math.sin(elapsed * 7.3) * 0.04 + Math.sin(elapsed * 12.7) * 0.03;
    },
  });
};

const buildPlum = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-plum');
  addBackdropVeil(kit, 0xf0a6cb, { opacity: 0.1, seed: 4.3 });
  addBackdropPines(kit, {
    count: 4,
    color: 0x2c2536,
    seed: 'world-plum-backdrop',
    spread: 3.8,
    height: 3.1,
  });
  addSnowDais(kit, 1.04, { color: 0x5b4e68, seed: 4.3 });
  addStageGlow(kit, 0xf3b3d0, [0, 1.82, -0.2], 2.1, 0.055);
  addStageGlow(kit, 0xffc2c8, [0.98, 0.62, 0.22], 0.34, 0.13);
  const bark = standard(kit, 0x4c2f3a, { roughness: 0.9 });
  const benchStone = standard(kit, 0x7e747c, { roughness: 0.76 });
  const driftSnow = standard(kit, 0x7b6a84, {
    roughness: 0.92,
    emissive: 0x221a2c,
    emissiveIntensity: 0.02,
  });
  const blossom = standard(kit, 0xf0b2cc, {
    roughness: 0.4,
    emissive: 0x5a1d34,
    emissiveIntensity: 0.36,
  });

  addMesh(kit, new THREE.CylinderGeometry(0.09, 0.17, 1.38, 8), bark, [0, 0.69, 0], [0, 0, 0.06]);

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
  const blossomGeometry = new THREE.SphereGeometry(1, 7, 5);
  const blossomMesh = new THREE.InstancedMesh(blossomGeometry, blossom, blossoms.length);
  const dummy = new THREE.Object3D();
  const blossomPalette = [0xffd3e2, 0xf2a9c5, 0xe28bb0, 0xffe9f0] as const;
  const blossomColor = new THREE.Color();
  blossoms.forEach((item, index) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(index * 0.7, index * 1.3, index * 0.4);
    dummy.scale.setScalar(item.size);
    dummy.updateMatrix();
    blossomMesh.setMatrixAt(index, dummy.matrix);
    blossomColor.setHex(blossomPalette[index % blossomPalette.length]!);
    blossomMesh.setColorAt(index, blossomColor);
  });
  blossomMesh.instanceMatrix.needsUpdate = true;
  if (blossomMesh.instanceColor) blossomMesh.instanceColor.needsUpdate = true;
  blossomMesh.castShadow = false;
  kit.group.add(blossomMesh);
  addGeometry(kit, blossomGeometry);
  kit.props += blossoms.length;

  addMesh(kit, new THREE.BoxGeometry(1.0, 0.1, 0.36), benchStone, [0.92, 0.38, 0.18]);
  addMesh(kit, new THREE.BoxGeometry(0.12, 0.34, 0.3), benchStone, [0.56, 0.17, 0.18]);
  addMesh(kit, new THREE.BoxGeometry(0.12, 0.34, 0.3), benchStone, [1.28, 0.17, 0.18]);
  // Snow rests on the bench, beside a small paper lantern.
  const benchSnow = addMesh(
    kit,
    new THREE.SphereGeometry(1, 10, 6),
    driftSnow,
    [0.82, 0.442, 0.18],
    [0, 0, 0],
    { castShadow: false, props: 0 },
  );
  benchSnow.scale.set(0.18, 0.02, 0.075);
  const lanternGlow = standard(kit, 0xffe0e6, {
    roughness: 0.2,
    emissive: 0xffb0bc,
    emissiveIntensity: 1.05,
  });
  addMesh(kit, new THREE.CylinderGeometry(0.055, 0.065, 0.14, 8), benchStone, [1.08, 0.5, 0.18]);
  addMesh(kit, new THREE.SphereGeometry(0.07, 9, 7), lanternGlow, [1.08, 0.63, 0.18], [0, 0, 0], {
    castShadow: false,
  });
  addMesh(kit, new THREE.ConeGeometry(0.075, 0.07, 8), benchStone, [1.08, 0.73, 0.18], [0, 0, 0], {
    castShadow: false,
    props: 0,
  });
  // Two low snow drifts nestle against the plum root.
  for (const [x, z, scale] of [
    [-0.48, 0.46, 0.15],
    [0.42, 0.42, 0.12],
  ] as const) {
    const drift = addMesh(
      kit,
      new THREE.SphereGeometry(scale, 9, 6),
      driftSnow,
      [x, 0.035, z],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    drift.scale.y = 0.2;
  }

  const light = addLight(kit, 0xf0a8c4, 4.6, [0, 1.55, 0.25]);
  return finishWorld(kit, light, {
    baseIntensity: 0.86,
    scale: GIFT_PASSAGES.plum.stage.scale,
    step(elapsed, mix, reduced) {
      if (reduced) return;
      blossomMesh.rotation.y = Math.sin(elapsed * 0.32) * 0.02 * mix;
      blossom.emissiveIntensity = 0.36 + Math.sin(elapsed * 1.1) * 0.06 * mix;
    },
  });
};

const buildFrost = (detail: AtelierDetail): WorldHandles => {
  const kit = createKit('world-frost');
  addBackdropVeil(kit, 0x8fe0ff, { opacity: 0.08, seed: 5.2 });
  addBackdropPines(kit, {
    count: 5,
    color: 0x1e3449,
    seed: 'world-frost-backdrop',
    spread: 3.9,
    height: 3.3,
  });
  addSnowDais(kit, 1.04, { color: 0x5e788c, seed: 5.2 });
  addStageGlow(kit, 0xb6efff, [0, 2.2, 0.02], 0.9, 0.025);
  const ice = standard(kit, 0x8ec6da, {
    roughness: 0.62,
    metalness: 0,
    transparent: true,
    opacity: 0.86,
    emissive: 0x1d647e,
    emissiveIntensity: 0.06,
    envMapIntensity: 0.32,
  });
  const snow = standard(kit, 0xa6c4d4, {
    roughness: 0.9,
    emissive: 0x1c2d3a,
    emissiveIntensity: 0.02,
    envMapIntensity: 0.32,
  });
  const driftSnow = standard(kit, 0x7f9aab, {
    roughness: 0.92,
    emissive: 0x1c2d3a,
    emissiveIntensity: 0.02,
    envMapIntensity: 0.32,
  });
  const pane = standard(kit, 0x8fdcf5, {
    roughness: 0.62,
    metalness: 0,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    emissive: 0x4ab8df,
    emissiveIntensity: 0.04,
    envMapIntensity: 0.1,
  });
  const crystal = standard(kit, 0x84c4df, {
    roughness: 0.38,
    metalness: 0.04,
    emissive: 0x2a85a8,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 0.3,
  });

  for (const side of [-1, 1] as const) {
    addMesh(kit, new THREE.CylinderGeometry(0.16, 0.2, 1.9, 9), ice, [side * 0.88, 0.95, 0]);
    const drift = addMesh(
      kit,
      new THREE.SphereGeometry(0.19, 9, 6),
      driftSnow,
      [side * 0.92, 0.05, 0.26],
      [0, 0, 0],
      { castShadow: false, props: 0 },
    );
    drift.scale.set(1.12, 0.24, 0.78);
  }

  addMesh(kit, new THREE.BoxGeometry(2.06, 0.2, 0.38), ice, [0, 2.02, 0]);
  addMesh(kit, new THREE.BoxGeometry(2.08, 0.055, 0.36), snow, [0, 2.145, 0], [0, 0, 0], {
    props: 0,
  });

  const paneMesh = addMesh(kit, new THREE.PlaneGeometry(1.54, 1.6), pane, [0, 1.12, 0], [0, 0, 0], {
    castShadow: false,
    receiveShadow: false,
  });
  paneMesh.renderOrder = 1;
  // A frosted mullion cross divides the door pane.
  for (const x of [-0.32, 0.32]) {
    addMesh(kit, new THREE.BoxGeometry(0.035, 1.6, 0.035), ice, [x, 1.12, 0.035], [0, 0, 0], {
      castShadow: false,
      props: 0,
    });
  }
  for (const y of [0.72, 1.52]) {
    addMesh(kit, new THREE.BoxGeometry(1.54, 0.035, 0.035), ice, [0, y, 0.035], [0, 0, 0], {
      castShadow: false,
      props: 0,
    });
  }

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

  // Ice shards fan out around the threshold.
  const crystalLayout: readonly (readonly [number, number, number, number])[] = [
    [-1.45, 0.56, 0.34, 0.36],
    [-1.18, 0.38, 0.72, 0.24],
    [1.4, 0.52, 0.44, 0.32],
    [1.08, 0.34, 0.78, 0.22],
    [-0.62, 0.3, 0.86, 0.2],
    [0.66, 0.28, 0.84, 0.18],
    [0.12, 0.26, 0.96, 0.16],
    [-1.68, 0.3, -0.4, 0.26],
    [1.72, 0.34, -0.5, 0.28],
  ];
  const crystalGeometry = new THREE.OctahedronGeometry(1, 0);
  const crystalMesh = new THREE.InstancedMesh(crystalGeometry, crystal, crystalLayout.length);
  crystalLayout.forEach(([x, height, z, width], index) => {
    dummy.position.set(x, height * 0.5, z);
    dummy.rotation.set(0.12 * (index % 3) - 0.1, index * 0.9, 0.08 * (index % 2 === 0 ? 1 : -1));
    dummy.scale.set(width, height * 0.75, width);
    dummy.updateMatrix();
    crystalMesh.setMatrixAt(index, dummy.matrix);
  });
  crystalMesh.instanceMatrix.needsUpdate = true;
  crystalMesh.castShadow = false;
  kit.group.add(crystalMesh);
  addGeometry(kit, crystalGeometry);
  kit.props += crystalLayout.length + 5;

  // Keep the point light almost a metre in front of the frosted pane: a light
  // hugging a glossy plane produces an inverse-square specular hotspot that
  // blooms into a white flare over the doorway.
  const light = addLight(kit, 0xa8e9ff, 4.8, [0, 1.45, 0.95]);
  return finishWorld(kit, light, {
    baseIntensity: 0.86,
    scale: GIFT_PASSAGES.frost.stage.scale,
    step(elapsed, mix, reduced) {
      if (reduced) return;
      pane.opacity = (0.065 + Math.sin(elapsed * 1.4) * 0.015) * mix;
      crystal.emissiveIntensity = 0.26 + Math.sin(elapsed * 1.8 + 0.7) * 0.07 * mix;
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

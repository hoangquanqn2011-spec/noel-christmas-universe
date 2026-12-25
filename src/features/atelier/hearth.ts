import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '@/shared/math';
import { createRng } from '@/shared/rng';
import type { AtelierDetail } from './detail';
import { createFlameTexture, createGlowTexture } from './textures';
import { addBackdropPines, addBackdropVeil, addSnowDais, addStageGlow } from './world-staging';

/**
 * The Ember Hearth.
 *
 * The first authored world in P5: a fieldstone fireplace with a mantel, a
 * chimney, a bed of coals and a real point light, built once at scene start and
 * revealed by the passage mix. It is procedural, deterministic and free of
 * binary assets, and it never touches the DOM outside the generated textures.
 */

export interface HearthStoneLayout {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly rotation: number;
  /** 0 = darkest stone, 1 = lightest stone. */
  readonly tone: number;
}

export interface HearthCoalLayout {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  /** 0 = dim coal, 1 = hottest. */
  readonly heat: number;
}

export interface HearthHandles {
  readonly group: THREE.Group;
  /** Stones, coals and mantel bulbs actually built for this tier. */
  readonly stones: number;
  readonly coals: number;
  readonly bulbs: number;
  readonly props: number;
  readonly lightIntensity: number;
  readonly mix: number;
  update(elapsed: number, mix: number): void;
  setReducedMotion(reduced: boolean): void;
  setStoneMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void;
  /** Place three instances of the optional CC0 photogrammetry rock. */
  setRockModel(model: THREE.Object3D | null): void;
  dispose(): void;
}

const PIER_ROWS = 3;
const chimneyRows: readonly (readonly number[])[] = [
  [-0.4, 0, 0.4],
  [-0.4, 0, 0.4],
  [-0.37, 0, 0.37],
  [-0.19, 0.19],
];

const buildMainStones = (): HearthStoneLayout[] => {
  const stones: HearthStoneLayout[] = [];

  for (const side of [-1, 1] as const) {
    for (let row = 0; row < PIER_ROWS; row += 1) {
      stones.push({
        x: side * 0.76 + (row % 2 === 0 ? -0.012 : 0.014),
        y: 0.16 + row * 0.32,
        z: row % 2 === 0 ? 0.008 : -0.01,
        width: 0.46,
        height: 0.32,
        depth: 0.56,
        rotation: (row % 2 === 0 ? -1 : 1) * 0.018,
        tone: 0.38 + row * 0.1,
      });
    }
  }

  // One long mantel stone closes the piers and reads as the shelf.
  stones.push({
    x: 0,
    y: 1.1,
    z: 0,
    width: 2.2,
    height: 0.26,
    depth: 0.64,
    rotation: 0,
    tone: 0.58,
  });

  chimneyRows.forEach((columns, row) => {
    columns.forEach((column, index) => {
      stones.push({
        x: column,
        y: 1.37 + row * 0.29,
        z: 0,
        width: row === chimneyRows.length - 1 ? 0.42 : 0.4,
        height: 0.28,
        depth: 0.56,
        rotation: (index % 2 === 0 ? 1 : -1) * 0.012,
        tone: 0.3 + ((row + index) % 3) * 0.13,
      });
    });
  });

  return stones;
};

const MAIN_STONES = buildMainStones();

/** Deterministic stone layout; extra stones become rubble at the sides and back. */
export const hearthStoneLayout = (count: number): readonly HearthStoneLayout[] => {
  const target = clamp(Math.floor(count), 0, 64);
  const stones = MAIN_STONES.slice(0, target);
  const rng = createRng('ember-hearth-rubble');

  for (let index = stones.length; index < target; index += 1) {
    const angle = rng.range(1.5, 4.8);
    const radius = rng.range(1.05, 1.52);
    const height = rng.range(0.12, 0.2);

    stones.push({
      x: Math.sin(angle) * radius,
      y: height * 0.5 + 0.01,
      z: Math.cos(angle) * radius * 0.78,
      width: rng.range(0.26, 0.46),
      height,
      depth: rng.range(0.24, 0.4),
      rotation: rng.range(-0.5, 0.5),
      tone: rng.range(0.15, 0.85),
    });
  }

  return stones;
};

/** A golden-angle spiral keeps the coals evenly spread for any count. */
export const hearthCoalLayout = (count: number): readonly HearthCoalLayout[] => {
  const total = clamp(Math.floor(count), 0, 40);
  const rng = createRng('ember-hearth-coals');
  const coals: HearthCoalLayout[] = [];

  for (let index = 0; index < total; index += 1) {
    const angle = index * 2.399_963_23;
    const radius = 0.34 * Math.sqrt((index + 0.5) / Math.max(1, total));
    coals.push({
      x: Math.cos(angle) * radius,
      y: 0.055 + rng.range(0, 0.035),
      z: Math.sin(angle) * radius * 0.66,
      size: rng.range(0.055, 0.105),
      heat: rng.next(),
    });
  }

  return coals;
};

/**
 * A deterministic fire flicker in [0.42, 1]. Reduced motion gets a steady
 * value so the Hearth never pulses for people who ask for stillness.
 */
export const hearthFlicker = (elapsed: number, reduced = false): number => {
  if (reduced) return 0.82;
  const value =
    Math.sin(elapsed * 6.7) * 0.16 +
    Math.sin(elapsed * 11.3 + 1.7) * 0.08 +
    Math.sin(elapsed * 17.9 + 4.1) * 0.05;
  return clamp(0.74 + value, 0.42, 1);
};

/** How far the Hearth has risen out of the snow, in [0, 1]. */
export const hearthReveal = (mix: number): number => {
  const t = clamp(mix, 0, 1);
  return t * t * (3 - 2 * t);
};

export const buildHearth = (detail: AtelierDetail): HearthHandles => {
  const group = new THREE.Group();
  group.name = 'ember-hearth';
  group.visible = false;

  const textures: THREE.Texture[] = [createFlameTexture(), createGlowTexture()];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const stageResources = { group, geometries, materials, textures };

  // Staging (v7.2.0): warm veil, silhouetted firs, snow dais and ember halos.
  addBackdropVeil(stageResources, 0xff8f52, {
    width: 10.5,
    height: 6.2,
    opacity: 0.12,
    seed: 6.1,
    y: 2.7,
    z: -5.2,
  });
  addBackdropPines(stageResources, {
    count: 4,
    color: 0x2a2024,
    seed: 'ember-hearth-backdrop',
    spread: 3.8,
    height: 3.3,
    zNear: -2.3,
    zFar: -4.7,
  });
  addSnowDais(stageResources, 1.08, {
    color: 0x3b312d,
    seed: 6.1,
  });
  addStageGlow(stageResources, 0xff7b3c, [0, 1.1, -0.45], 1.3, 0.055);
  addStageGlow(stageResources, 0xffa05a, [0, 2.5, -0.9], 0.9, 0.035);

  const stoneLayout = hearthStoneLayout(detail.hearthStones);
  const coalLayout = hearthCoalLayout(detail.hearthCoals);

  const stoneGeometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.09);
  const stoneMaterial = new THREE.MeshStandardMaterial({
    color: 0xd8d6d2,
    roughness: 0.96,
    metalness: 0,
  });
  geometries.push(stoneGeometry);
  materials.push(stoneMaterial);

  const stones = new THREE.InstancedMesh(stoneGeometry, stoneMaterial, stoneLayout.length);
  const dummy = new THREE.Object3D();
  const stoneColor = new THREE.Color();

  stoneLayout.forEach((stone, index) => {
    dummy.position.set(stone.x, stone.y, stone.z);
    dummy.rotation.set(0, stone.rotation, 0);
    dummy.scale.set(stone.width, stone.height, stone.depth);
    dummy.updateMatrix();
    stones.setMatrixAt(index, dummy.matrix);
    stoneColor.setHSL(0.58, 0.06, 0.1 + stone.tone * 0.11);
    stones.setColorAt(index, stoneColor);
  });

  stones.instanceMatrix.needsUpdate = true;
  if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
  stones.castShadow = true;
  stones.receiveShadow = true;
  group.add(stones);

  // Charred logs: a dark silhouette under the additive fire planes.
  const logGeometry = new THREE.CylinderGeometry(0.075, 0.1, 0.82, 8, 1);
  const logA = logGeometry.clone();
  logA.rotateZ(Math.PI / 2);
  logA.rotateY(0.24);
  logA.translate(0, 0.11, 0.02);
  const logB = logGeometry.clone();
  logB.rotateZ(Math.PI / 2);
  logB.rotateY(-0.42);
  logB.translate(0, 0.14, -0.04);
  const logC = new THREE.CylinderGeometry(0.052, 0.068, 0.62, 8, 1);
  logC.rotateZ(Math.PI / 2);
  logC.rotateY(0.68);
  logC.translate(0.06, 0.075, 0.18);
  const mergedLogs = mergeGeometries([logA, logB, logC]);
  logA.dispose();
  logB.dispose();
  logC.dispose();
  logGeometry.dispose();

  if (mergedLogs) {
    const logMaterial = new THREE.MeshStandardMaterial({
      color: 0x34211a,
      roughness: 0.86,
      metalness: 0,
      emissive: 0x1c0a04,
      emissiveIntensity: 0.3,
    });
    const logs = new THREE.Mesh(mergedLogs, logMaterial);
    logs.castShadow = true;
    logs.receiveShadow = true;
    group.add(logs);
    geometries.push(mergedLogs);
    materials.push(logMaterial);
  }

  // A flat slab under the firebox grounds the fireplace in the snow.
  const slabGeometry = new THREE.BoxGeometry(2.1, 0.12, 0.45);
  const slabMaterial = new THREE.MeshStandardMaterial({
    color: 0x2b2b31,
    roughness: 0.95,
    metalness: 0,
  });
  const slab = new THREE.Mesh(slabGeometry, slabMaterial);
  slab.position.set(0, 0.06, 0.56);
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);
  geometries.push(slabGeometry);
  materials.push(slabMaterial);

  // A dark backing panel turns the gap between the piers into a firebox.
  const fireboxGeometry = new THREE.BoxGeometry(1.06, 0.94, 0.08);
  const fireboxMaterial = new THREE.MeshStandardMaterial({
    color: 0x0a0705,
    roughness: 1,
    metalness: 0,
  });
  const firebox = new THREE.Mesh(fireboxGeometry, fireboxMaterial);
  firebox.position.set(0, 0.5, -0.28);
  firebox.receiveShadow = true;
  group.add(firebox);
  geometries.push(fireboxGeometry);
  materials.push(fireboxMaterial);

  const coalGeometry = new THREE.IcosahedronGeometry(1, 0);
  const coalMaterial = new THREE.MeshStandardMaterial({
    color: 0x180804,
    emissive: 0xff4a14,
    emissiveIntensity: 2.4,
    roughness: 0.72,
    metalness: 0,
  });
  const coals = new THREE.InstancedMesh(coalGeometry, coalMaterial, coalLayout.length);
  const coalColor = new THREE.Color();

  coalLayout.forEach((coal, index) => {
    dummy.position.set(coal.x, coal.y, coal.z);
    dummy.rotation.set(coal.heat * 2.4, coal.heat * 3.1, coal.heat * 1.7);
    dummy.scale.setScalar(coal.size);
    dummy.updateMatrix();
    coals.setMatrixAt(index, dummy.matrix);
    coalColor.setRGB(0.22 + coal.heat * 0.5, 0.06 + coal.heat * 0.2, 0.03 + coal.heat * 0.08);
    coals.setColorAt(index, coalColor);
  });

  coals.instanceMatrix.needsUpdate = true;
  if (coals.instanceColor) coals.instanceColor.needsUpdate = true;
  group.add(coals);
  geometries.push(coalGeometry);
  materials.push(coalMaterial);

  const fireGeometry = new THREE.PlaneGeometry(1, 1);
  const fireMaterial = new THREE.MeshBasicMaterial({
    map: textures[0]!,
    color: 0xff8a3a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const fireA = new THREE.Mesh(fireGeometry, fireMaterial);
  fireA.position.set(0, 0.5, 0.04);
  const fireB = new THREE.Mesh(fireGeometry, fireMaterial);
  fireB.position.set(0, 0.46, -0.04);
  fireB.rotation.y = Math.PI / 2;
  const fireC = new THREE.Mesh(fireGeometry, fireMaterial);
  fireC.position.set(0.06, 0.4, 0.16);
  fireC.rotation.z = -0.05;
  const fireD = new THREE.Mesh(fireGeometry, fireMaterial);
  fireD.position.set(-0.08, 0.4, 0.1);
  fireD.rotation.z = 0.07;
  const fireE = new THREE.Mesh(fireGeometry, fireMaterial);
  fireE.position.set(0.16, 0.46, -0.1);
  fireE.rotation.y = 0.46;
  group.add(fireA, fireB, fireC, fireD, fireE);
  geometries.push(fireGeometry);
  materials.push(fireMaterial);

  const glowGeometry = new THREE.PlaneGeometry(1, 1);
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: textures[1]!,
    color: 0xff6a2e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const glow = new THREE.Mesh(glowGeometry, glowMaterial);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.03, 0.18);
  glow.scale.set(2.1, 1.5, 1);
  glow.renderOrder = 2;
  group.add(glow);
  geometries.push(glowGeometry);
  materials.push(glowMaterial);

  // A low dusting of snow clings to the chimney crown; it stays dark and matte
  // so firelight does not turn it into a pale disc.
  const capGeometries: THREE.BufferGeometry[] = [];
  const capSpecs = [{ x: 0, y: 2.36, z: 0, sx: 0.38, sy: 0.032, sz: 0.24 }];
  for (const spec of capSpecs) {
    const capGeometry = new THREE.SphereGeometry(1, 14, 8);
    capGeometry.scale(spec.sx, spec.sy, spec.sz);
    capGeometry.translate(spec.x, spec.y, spec.z);
    capGeometries.push(capGeometry);
  }
  const mergedCaps = mergeGeometries(capGeometries);
  capGeometries.forEach((cap) => cap.dispose());

  if (mergedCaps) {
    const capMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a7b73,
      roughness: 0.95,
      metalness: 0,
      emissive: 0x1a1412,
      emissiveIntensity: 0.04,
    });
    const caps = new THREE.Mesh(mergedCaps, capMaterial);
    caps.castShadow = true;
    caps.receiveShadow = true;
    group.add(caps);
    geometries.push(mergedCaps);
    materials.push(capMaterial);
  }

  const light = new THREE.PointLight(0xff8a42, 0, 7.5, 2);
  light.position.set(0, 0.86, 0.34);
  group.add(light);

  // A small warm garland along the mantel; it is the one purely decorative
  // prop, and it keeps the fireplace legible as part of this Christmas world.
  const bulbCount = 15;
  const bulbGeometry = new THREE.SphereGeometry(0.028, 6, 5);
  const bulbMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd9a4,
    transparent: true,
    opacity: 0,
    toneMapped: true,
  });
  const bulbs = new THREE.InstancedMesh(bulbGeometry, bulbMaterial, bulbCount);
  for (let index = 0; index < bulbCount; index += 1) {
    const t = index / (bulbCount - 1);
    const x = (t * 2 - 1) * 1.02;
    const sag = 1 - Math.pow(Math.abs(x) / 1.02, 2);
    dummy.position.set(x, 1.24 - sag * 0.17, 0.36);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.8 + (index % 3) * 0.12);
    dummy.updateMatrix();
    bulbs.setMatrixAt(index, dummy.matrix);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(bulbs);
  geometries.push(bulbGeometry);
  materials.push(bulbMaterial);

  // A dark evergreen swag carries the mantel lights, with gold baubles woven
  // through it so the garland reads as foliage rather than floating dots.
  const swagPoints: THREE.Vector3[] = [];
  for (let index = 0; index <= 18; index += 1) {
    const t = index / 18;
    const x = (t * 2 - 1) * 1.04;
    const sag = 1 - Math.pow(Math.abs(x) / 1.04, 2);
    swagPoints.push(new THREE.Vector3(x, 1.25 - sag * 0.18, 0.34));
  }
  const swagGeometry = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(swagPoints, false, 'catmullrom', 0.5),
    44,
    0.032,
    6,
    false,
  );
  const swagMaterial = new THREE.MeshStandardMaterial({
    color: 0x254a37,
    roughness: 0.82,
    metalness: 0,
    emissive: 0x08180e,
    emissiveIntensity: 0.3,
  });
  const swag = new THREE.Mesh(swagGeometry, swagMaterial);
  swag.castShadow = true;
  swag.receiveShadow = true;
  group.add(swag);
  geometries.push(swagGeometry);
  materials.push(swagMaterial);

  const baubleCount = 9;
  const baubleGeometry = new THREE.SphereGeometry(0.036, 8, 6);
  const baubleMaterial = new THREE.MeshStandardMaterial({
    color: 0xe0b86c,
    roughness: 0.2,
    metalness: 0.86,
    emissive: 0x3a2607,
    emissiveIntensity: 0.3,
  });
  const baubles = new THREE.InstancedMesh(baubleGeometry, baubleMaterial, baubleCount);
  for (let index = 0; index < baubleCount; index += 1) {
    const t = index / (baubleCount - 1);
    const x = (t * 2 - 1) * 0.94;
    const sag = 1 - Math.pow(Math.abs(x) / 1.04, 2);
    dummy.position.set(x, 1.235 - sag * 0.18 - 0.035, 0.37);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(index % 3 === 0 ? 1.2 : 0.9);
    dummy.updateMatrix();
    baubles.setMatrixAt(index, dummy.matrix);
  }
  baubles.instanceMatrix.needsUpdate = true;
  group.add(baubles);
  geometries.push(baubleGeometry);
  materials.push(baubleMaterial);

  let reducedMotion = false;
  let lightIntensity = 0;
  let mixValue = 0;
  let rocks: THREE.Object3D | null = null;

  const applyStoneMaps = (
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void => {
    stoneMaterial.map = maps?.diffuse ?? null;
    stoneMaterial.normalMap = maps?.normal ?? null;
    stoneMaterial.roughnessMap = maps?.roughness ?? null;
    stoneMaterial.normalScale.set(maps ? 0.85 : 1, maps ? 0.85 : 1);
    stoneMaterial.roughness = maps ? 1 : 0.96;
    stoneMaterial.color.setHex(maps ? 0xe8e2d8 : 0xd8d6d2);
    stoneMaterial.needsUpdate = true;
  };

  const applyRockModel = (model: THREE.Object3D | null): void => {
    if (rocks) group.remove(rocks);
    rocks = null;
    if (!model) return;

    // Three placed copies read as natural rubble around a fieldstone hearth.
    // Geometry and materials stay owned by the scenery handle.
    const cluster = new THREE.Group();
    cluster.name = 'ember-rock-model';
    const placements = [
      { x: -1.16, y: 0, z: 0.52, scale: 0.42, rotation: 0.6 },
      { x: 1.14, y: 0, z: 0.58, scale: 0.38, rotation: 2.1 },
      { x: 0.82, y: 0, z: -0.98, scale: 0.34, rotation: 4.4 },
    ] as const;

    for (const placement of placements) {
      const rock = model.clone(true);
      rock.position.set(placement.x, placement.y, placement.z);
      rock.scale.setScalar(placement.scale);
      rock.rotation.y = placement.rotation;
      cluster.add(rock);
    }

    rocks = cluster;
    group.add(cluster);
  };

  return {
    group,
    stones: stoneLayout.length,
    coals: coalLayout.length,
    bulbs: bulbCount,
    get props() {
      return stoneLayout.length + coalLayout.length + bulbCount;
    },
    get lightIntensity() {
      return lightIntensity;
    },
    get mix() {
      return mixValue;
    },
    setStoneMaps: applyStoneMaps,
    setRockModel: applyRockModel,
    update(elapsed: number, mix: number) {
      mixValue = clamp(mix, 0, 1);
      group.visible = mixValue > 0.004;

      if (!group.visible) {
        lightIntensity = 0;
        light.intensity = 0;
        return;
      }

      const reveal = hearthReveal(mixValue);
      const flicker = hearthFlicker(elapsed, reducedMotion);
      lightIntensity = mixValue * (1.65 + 0.85 * flicker);
      light.intensity = lightIntensity;
      coalMaterial.emissiveIntensity = mixValue * (1.1 + 1.1 * flicker);
      fireMaterial.opacity = mixValue * (0.2 + 0.2 * flicker);
      glowMaterial.opacity = mixValue * (0.07 + 0.05 * flicker);
      bulbMaterial.opacity = mixValue;
      group.scale.setScalar(0.92 + 0.08 * reveal);

      for (const material of materials) {
        if (!material.userData.animated) continue;
        const uniforms = (material as THREE.ShaderMaterial).uniforms;
        if (uniforms?.uTime) uniforms.uTime.value = elapsed;
      }

      const pulse = 0.94 + 0.12 * flicker;
      fireA.scale.set(1.02, 1.06 * pulse, 1);
      fireB.scale.set(0.86, 0.88 * pulse, 1);
      fireB.rotation.z = (flicker - 0.7) * 0.12;
      fireC.scale.set(0.64, 0.68 * pulse, 1);
      fireC.position.x = 0.06 + (reducedMotion ? 0 : Math.sin(elapsed * 3.1) * 0.05);
      fireC.rotation.z = -0.05 + (flicker - 0.7) * 0.2;
      fireD.scale.set(0.8, 0.86 * pulse, 1);
      fireD.rotation.z = 0.07 - (flicker - 0.7) * 0.22;
      fireD.position.x = -0.08 + (reducedMotion ? 0 : Math.sin(elapsed * 2.3 + 1.2) * 0.04);
      fireE.scale.set(0.54, 0.62 * pulse, 1);
      fireE.rotation.y = 0.46 + (flicker - 0.7) * 0.16;
      glow.scale.set(2.1 * (0.96 + reveal * 0.04), 1.5, 1);
    },
    setReducedMotion(reduced: boolean) {
      reducedMotion = reduced;
    },
    dispose() {
      group.removeFromParent();
      rocks = null;
      stones.dispose();
      coals.dispose();
      bulbs.dispose();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
    },
  };
};

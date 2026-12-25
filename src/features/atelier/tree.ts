import * as THREE from 'three';
import { createRng, type SeededRng } from '@/shared/rng';
import { TREE_BASE_Y, TREE_HEIGHT, treeRadiusAt, type AtelierDetail } from './detail';
import { createGlowTexture, createStarFlareTexture } from './textures';

export interface TreePalette {
  readonly warm: readonly [number, number, number];
  readonly cool: readonly [number, number, number];
  readonly key: readonly [number, number, number];
}

interface BranchPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface Branch {
  readonly start: BranchPoint;
  readonly mid: BranchPoint;
  readonly end: BranchPoint;
  readonly length: number;
}

export interface ChristmasTreeHandles {
  readonly group: THREE.Group;
  readonly star: THREE.Group;
  update(delta: number, elapsed: number, energy: number): void;
  setPalette(palette: TreePalette): void;
  /** Optional CC0 bark albedo, normal and roughness maps for the trunk. */
  setBarkMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void;
  /** Real shadows are only rendered on tiers that can afford the extra pass. */
  setShadowCasting(enabled: boolean): void;
  dispose(): void;
}

const NEEDLE_BLADES = 4;
const TREE_LAYERS = 34;
const TREE_TIP_Y = TREE_HEIGHT - 0.16;
const ORNAMENT_COLORS = [
  0x9e1f2a, 0xb8862f, 0xefe2c5, 0x1e5945, 0x29456d, 0x8c2f4f, 0xc56a35, 0xe7d7b1,
] as const;

const createNeedleGeometry = (): THREE.BufferGeometry => {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let blade = 0; blade < NEEDLE_BLADES; blade += 1) {
    const angle = (blade / NEEDLE_BLADES) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const base = positions.length / 3;
    // A thin blade that widens at the base and tapers to a soft point.
    positions.push(-0.08 * sin, 0, 0.08 * cos);
    positions.push(0.08 * sin, 0, -0.08 * cos);
    positions.push(0.012 * cos, 1, 0.012 * sin);
    positions.push(-0.012 * cos, 1, -0.012 * sin);
    indices.push(base, base + 1, base + 2);
    indices.push(base, base + 2, base + 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

const createBranches = (rng: SeededRng): Branch[] => {
  const branches: Branch[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let layer = 0; layer < TREE_LAYERS; layer += 1) {
    const t = layer / (TREE_LAYERS - 1);
    const y = TREE_BASE_Y + 0.34 + t * (TREE_TIP_Y - TREE_BASE_Y - 0.34);
    const radius = treeRadiusAt(y) * rng.range(0.82, 1.03);
    const count = Math.max(5, Math.round(THREE.MathUtils.lerp(15, 6, t) + rng.range(-1, 1)));
    const offset = layer * goldenAngle;

    for (let index = 0; index < count; index += 1) {
      const angle = offset + (index / count) * Math.PI * 2 + rng.range(-0.14, 0.14);
      const length = radius * rng.range(0.86, 1.16);
      const droop = length * rng.range(0.1, 0.26) * (1 - t * 0.35);
      const startRadius = Math.max(0.05, radius * 0.045);
      const start: BranchPoint = {
        x: Math.cos(angle) * startRadius,
        y,
        z: Math.sin(angle) * startRadius,
      };
      const end: BranchPoint = {
        x: Math.cos(angle) * length,
        y: y - droop,
        z: Math.sin(angle) * length,
      };
      const mid: BranchPoint = {
        x: Math.cos(angle) * length * 0.52,
        y: y + length * rng.range(0.01, 0.07) - droop * 0.25,
        z: Math.sin(angle) * length * 0.52,
      };
      branches.push({
        start,
        mid,
        end,
        length: Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z),
      });
    }
  }

  // A tight crown closes the silhouette above the last whorl.
  const crownY = TREE_TIP_Y - 0.16;
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const start: BranchPoint = {
      x: Math.cos(angle) * 0.03,
      y: crownY,
      z: Math.sin(angle) * 0.03,
    };
    const end: BranchPoint = {
      x: Math.cos(angle) * 0.12,
      y: crownY + 0.24,
      z: Math.sin(angle) * 0.12,
    };
    branches.push({
      start,
      mid: { x: (start.x + end.x) * 0.5, y: crownY + 0.14, z: (start.z + end.z) * 0.5 },
      end,
      length: 0.26,
    });
  }

  return branches;
};

const branchAt = (branch: Branch, t: number): BranchPoint => {
  const oneMinus = 1 - t;
  return {
    x:
      oneMinus * oneMinus * branch.start.x + 2 * oneMinus * t * branch.mid.x + t * t * branch.end.x,
    y:
      oneMinus * oneMinus * branch.start.y + 2 * oneMinus * t * branch.mid.y + t * t * branch.end.y,
    z:
      oneMinus * oneMinus * branch.start.z + 2 * oneMinus * t * branch.mid.z + t * t * branch.end.z,
  };
};

const buildTrunk = (): THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial> => {
  const geometry = new THREE.CylinderGeometry(0.07, 0.24, TREE_HEIGHT + 0.18, 14, 14);
  const position = geometry.getAttribute('position');

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const angle = Math.atan2(z, x);
    const radius = Math.hypot(x, z);
    const ridge = 1 + Math.sin(angle * 5 + y * 2.8) * 0.06 + Math.sin(angle * 11 - y * 1.4) * 0.025;
    position.setX(index, Math.cos(angle) * radius * ridge);
    position.setZ(index, Math.sin(angle) * radius * ridge);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: 0x2a1a11,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: false,
  });

  const trunk = new THREE.Mesh(geometry, material);
  trunk.position.y = TREE_HEIGHT * 0.5 + 0.06;
  trunk.castShadow = false;
  trunk.receiveShadow = false;
  return trunk;
};

const buildFoliageCore = (): THREE.Mesh<THREE.ConeGeometry, THREE.MeshStandardMaterial> => {
  const baseY = TREE_BASE_Y + 0.28;
  const tipY = TREE_TIP_Y;
  const height = tipY - baseY;
  const baseRadius = treeRadiusAt(baseY) * 0.84;
  const geometry = new THREE.ConeGeometry(1, 1, 72, 30, true);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const angle = Math.atan2(z, x);
    const t = y + 0.5;
    const ridge = 1 + Math.sin(angle * 7 + t * 13) * 0.05 + Math.sin(angle * 19 - t * 9) * 0.024;

    position.setX(index, x * ridge);
    position.setZ(index, z * ridge);

    const shade = 0.64 + Math.sin(angle * 11 + t * 17) * 0.18 + t * 0.3;
    color.setRGB(0.022 * shade, 0.072 * shade, 0.043 * shade);
    const topFrost = Math.max(0, (t - 0.55) / 0.45) * 0.28;
    color.lerp(new THREE.Color(0.17, 0.26, 0.3), topFrost);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }

  position.needsUpdate = true;
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.scale(baseRadius, height, baseRadius);
  geometry.translate(0, baseY + height * 0.5, 0);

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
    side: THREE.DoubleSide,
  });

  const core = new THREE.Mesh(geometry, material);
  core.castShadow = false;
  core.receiveShadow = false;
  return core;
};

const buildBranchSpines = (
  branches: readonly Branch[],
  detail: AtelierDetail,
): THREE.InstancedMesh => {
  const geometry = new THREE.CylinderGeometry(1, 0.55, 1, 5, 1, true);
  const material = new THREE.MeshStandardMaterial({
    color: 0x3a2819,
    roughness: 0.92,
    metalness: 0,
    flatShading: true,
  });

  const count = Math.min(detail.branchSegments, branches.length * 2);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  for (let index = 0; index < count; index += 1) {
    const branch = branches[Math.floor((index / count) * branches.length)];
    if (!branch) continue;

    const segment = index % 2;
    const t0 = segment === 0 ? 0.02 : 0.48;
    const t1 = segment === 0 ? 0.52 : 0.99;
    const a = branchAt(branch, t0);
    const b = branchAt(branch, t1);
    from.set(a.x, a.y, a.z);
    to.set(b.x, b.y, b.z);
    direction.subVectors(to, from);
    const length = direction.length();

    if (length < 0.0001) continue;

    quaternion.setFromUnitVectors(up, direction.clone().normalize());
    dummy.position.copy(from).addScaledVector(direction, 0.5);
    dummy.quaternion.copy(quaternion);
    const radius = 0.022 * (1 - (index / count) * 0.35);
    dummy.scale.set(radius, length, radius);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
};

const buildNeedles = (
  branches: readonly Branch[],
  detail: AtelierDetail,
  rng: SeededRng,
): THREE.InstancedMesh => {
  const geometry = createNeedleGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.64,
    metalness: 0,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  const cumulative: number[] = [];
  let totalLength = 0;
  for (const branch of branches) {
    totalLength += branch.length;
    cumulative.push(totalLength);
  }

  const mesh = new THREE.InstancedMesh(geometry, material, detail.needleTufts);
  const dummy = new THREE.Object3D();
  const direction = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const tilt = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  const frostColor = new THREE.Color(0.5, 0.66, 0.72);
  const snowColor = new THREE.Color(0.8, 0.88, 0.94);
  let branchIndex = 0;

  for (let cursor = 0; cursor < detail.needleTufts; cursor += 1) {
    const target = ((cursor + rng.next()) / detail.needleTufts) * totalLength;
    while (branchIndex < cumulative.length - 1 && (cumulative[branchIndex] ?? 0) < target) {
      branchIndex += 1;
    }
    const branch = branches[branchIndex];
    if (!branch) continue;

    const t = rng.range(0.22, 0.98);
    const point = branchAt(branch, t);
    const a = branchAt(branch, 0.12);
    const b = branchAt(branch, 0.96);
    direction.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    radial
      .set(
        Math.cos(t * 31 + branchIndex * 1.7),
        rng.range(-0.34, 0.22),
        Math.sin(t * 31 + branchIndex * 1.7),
      )
      .normalize();
    tilt.copy(direction).lerp(radial, rng.range(0.25, 0.62)).normalize();
    quaternion.setFromUnitVectors(up, tilt);
    const scale = rng.range(0.18, 0.37) * (1 - t * 0.16);

    dummy.position.set(point.x, point.y, point.z);
    dummy.quaternion.copy(quaternion);
    dummy.scale.set(scale * rng.range(0.8, 1.25), scale * rng.range(0.8, 1.08), scale);
    dummy.rotateY(rng.range(0, Math.PI * 2));
    dummy.updateMatrix();
    mesh.setMatrixAt(cursor, dummy.matrix);

    const frost = Math.min(
      0.76,
      Math.max(0, (point.y - 2.1) / 2.6) * 0.42 + rng.range(0, 0.16) + (point.y > 3.2 ? 0.1 : 0),
    );
    const shade = rng.range(0.72, 1.2);
    color.setRGB(0.036 * shade, 0.122 * shade, 0.076 * shade);
    color.lerp(frostColor, frost);
    // A deterministic sprinkle of snow-dusted tips catches the moonlight.
    const dusting = rng.next();
    if (dusting < 0.05 && point.y > 1.1) {
      color.lerp(snowColor, rng.range(0.55, 0.88));
    }
    mesh.setColorAt(cursor, color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
};

const buildBaubles = (
  branches: readonly Branch[],
  detail: AtelierDetail,
  rng: SeededRng,
): {
  mesh: THREE.InstancedMesh;
  caps: THREE.InstancedMesh;
  threads: THREE.LineSegments;
} => {
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.66,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.55,
  });
  const capGeometry = new THREE.CylinderGeometry(0.27, 0.36, 0.24, 8);
  capGeometry.translate(0, 1.0, 0);
  const capMaterial = new THREE.MeshStandardMaterial({
    color: 0xe0bb72,
    roughness: 0.26,
    metalness: 0.88,
    envMapIntensity: 1.4,
  });

  const count = Math.min(detail.baubles, branches.length);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const caps = new THREE.InstancedMesh(capGeometry, capMaterial, count);
  const threadPositions = new Float32Array(count * 6);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const candidates = branches
    .map((branch, index) => ({ branch, index }))
    .sort((a, b) => a.branch.length - b.branch.length);

  for (let index = 0; index < count; index += 1) {
    const candidate = candidates[Math.floor((index / count) * candidates.length)];
    if (!candidate) continue;

    const branch = candidate.branch;
    const point = branchAt(branch, rng.range(0.58, 0.94));
    const radius = rng.range(0.055, 0.105) * (index % 11 === 0 ? 1.5 : 1);
    const drop = radius + rng.range(0.1, 0.24);
    const x = point.x + rng.range(-0.05, 0.05);
    const y = point.y - drop;
    const z = point.z + rng.range(-0.05, 0.05);
    // Round, elongated drop and flattened ornaments break the sphere row.
    const shape = index % 7;
    const stretchX = shape === 0 ? 0.88 : shape === 3 ? 1.06 : rng.range(0.95, 1.05);
    const stretchY = shape === 0 ? 1.3 : shape === 3 ? 0.8 : rng.range(0.95, 1.06);
    const stretchZ = shape === 0 ? 0.88 : shape === 3 ? 1.06 : rng.range(0.95, 1.05);

    dummy.position.set(x, y, z);
    dummy.rotation.set(rng.range(-0.1, 0.1), rng.range(0, Math.PI * 2), rng.range(-0.1, 0.1));
    dummy.scale.set(radius * stretchX, radius * stretchY, radius * stretchZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    caps.setMatrixAt(index, dummy.matrix);

    color.setHex(ORNAMENT_COLORS[index % ORNAMENT_COLORS.length] ?? ORNAMENT_COLORS[0]);
    color.offsetHSL(rng.range(-0.02, 0.02), rng.range(-0.08, 0.06), rng.range(-0.08, 0.08));
    mesh.setColorAt(index, color);

    const top = radius * stretchY;
    threadPositions[index * 6] = x;
    threadPositions[index * 6 + 1] = y + top;
    threadPositions[index * 6 + 2] = z;
    threadPositions[index * 6 + 3] = point.x;
    threadPositions[index * 6 + 4] = point.y + 0.02;
    threadPositions[index * 6 + 5] = point.z;
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  caps.instanceMatrix.needsUpdate = true;
  caps.frustumCulled = false;

  const threadGeometry = new THREE.BufferGeometry();
  threadGeometry.setAttribute('position', new THREE.BufferAttribute(threadPositions, 3));
  const threads = new THREE.LineSegments(
    threadGeometry,
    new THREE.LineBasicMaterial({
      color: 0xe3c484,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  );

  return { mesh, caps, threads };
};

const buildSnowClumps = (
  branches: readonly Branch[],
  detail: AtelierDetail,
  rng: SeededRng,
): THREE.InstancedMesh | null => {
  const count = Math.min(detail.snowClumps, branches.length * 2);
  if (count <= 0) return null;

  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: 0xdce8f3,
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.45,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const snowBright = new THREE.Color(0xeef6fd);
  const snowCool = new THREE.Color(0xa9c2dd);

  for (let index = 0; index < count; index += 1) {
    const branch = branches[Math.floor(rng.next() * branches.length)];
    if (!branch) continue;
    const t = rng.range(0.32, 0.92);
    const point = branchAt(branch, t);
    const sx = rng.range(0.07, 0.15);
    const sy = rng.range(0.035, 0.062);
    const sz = rng.range(0.06, 0.13);
    dummy.position.set(point.x, point.y + sy * 0.55 + 0.018, point.z);
    dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    color.copy(snowCool).lerp(snowBright, rng.range(0.35, 0.9));
    mesh.setColorAt(index, color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
};

const buildGarland = (): THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial> => {
  const points: THREE.Vector3[] = [];
  const segments = 150;
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const y = 0.62 + t * (TREE_TIP_Y - 0.78);
    const radius = treeRadiusAt(y) * 0.99 + 0.025;
    const angle = t * Math.PI * 2 * 8.4 - 0.05;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, y - 0.045, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.4);
  const geometry = new THREE.TubeGeometry(curve, 220, 0.011, 4, false);
  const material = new THREE.MeshStandardMaterial({
    color: 0xd8b873,
    roughness: 0.34,
    metalness: 0.8,
    emissive: 0x3d2808,
    emissiveIntensity: 0.35,
    envMapIntensity: 1.2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
};

const buildFairyLights = (
  detail: AtelierDetail,
  rng: SeededRng,
  uniforms: {
    time: { value: number };
    pixelRatio: { value: number };
    intensity: { value: number };
    warm: THREE.Color;
    cool: THREE.Color;
  },
): THREE.Points => {
  const count = detail.fairyLights;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const mixes = new Float32Array(count);

  for (let index = 0; index < count; index += 1) {
    const t = index / Math.max(1, count - 1);
    const y = 0.55 + t * (TREE_TIP_Y - 0.7);
    const radius = treeRadiusAt(y) * rng.range(0.88, 1.02) + rng.range(0.015, 0.075);
    const angle = t * Math.PI * 2 * 8.4 + rng.range(-0.6, 0.6);
    positions[index * 3] = Math.cos(angle) * radius;
    positions[index * 3 + 1] = y + rng.range(-0.05, 0.05);
    positions[index * 3 + 2] = Math.sin(angle) * radius;
    sizes[index] = rng.range(0.55, 1.25) * (index % 19 === 0 ? 1.3 : 1);
    phases[index] = rng.range(0, Math.PI * 2);
    speeds[index] = rng.range(0.55, 1.8);
    mixes[index] = rng.next();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.time,
      uPixelRatio: uniforms.pixelRatio,
      uIntensity: uniforms.intensity,
      uWarm: { value: uniforms.warm },
      uCool: { value: uniforms.cool },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aMix;

      uniform float uTime;
      uniform float uPixelRatio;

      varying float vTwinkle;
      varying float vMix;

      void main() {
        vMix = aMix;
        vTwinkle = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewPosition;
        gl_PointSize = clamp(aSize * (168.0 / max(0.6, -viewPosition.z)) * uPixelRatio, 1.0, 7.5);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      uniform vec3 uWarm;
      uniform vec3 uCool;

      varying float vTwinkle;
      varying float vMix;

      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float distanceToCenter = length(centered);
        float halo = smoothstep(0.5, 0.0, distanceToCenter);
        float core = smoothstep(0.12, 0.0, distanceToCenter);
        vec3 color = mix(uWarm, uCool, vMix * vMix * 0.2);
        float alpha = (halo * 0.5 + core * 0.85) * vTwinkle * uIntensity;
        gl_FragColor = vec4(color * (1.0 + core * 1.4), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.layers.set(1);
  return points;
};

const buildStar = (): {
  group: THREE.Group;
  light: THREE.PointLight;
  glow: THREE.Sprite;
  halo: THREE.Sprite;
  flare: THREE.Sprite;
  material: THREE.MeshStandardMaterial;
  texture: THREE.CanvasTexture;
} => {
  const shape = new THREE.Shape();

  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const radius = index % 2 === 0 ? 0.3 : 0.125;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.082,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.024,
    bevelSegments: 3,
  });
  geometry.center();

  const material = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffbf63,
    emissiveIntensity: 1.7,
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.4,
  });
  const star = new THREE.Mesh(geometry, material);

  const glowTexture = createGlowTexture();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffdca8,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.scale.setScalar(1.2);
  glow.layers.set(1);

  // A wider, cooler outer halo gives the star a cinematic bloom source.
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffc978,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.setScalar(2.6);
  halo.layers.set(1);

  // Four-point diffraction flare (v7.2.0): a thin optical cross over the glow.
  const flareTexture = createStarFlareTexture();
  const flare = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flareTexture,
      color: 0xffe9c4,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  flare.scale.setScalar(2.1);
  flare.layers.set(1);

  const light = new THREE.PointLight(0xffd39a, 2.4, 12, 2);

  const group = new THREE.Group();
  group.position.y = TREE_HEIGHT + 0.26;
  group.add(star, glow, halo, flare, light);

  return { group, light, glow, halo, flare, material, texture: glowTexture };
};

const buildSkirt = (): THREE.Group => {
  const group = new THREE.Group();
  const skirtGeometry = new THREE.CircleGeometry(1.98, 72);
  skirtGeometry.rotateX(-Math.PI / 2);
  const skirt = new THREE.Mesh(
    skirtGeometry,
    new THREE.MeshStandardMaterial({
      color: 0x2a0910,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  skirt.position.y = 0.035;

  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(1.94, 0.012, 6, 72),
    new THREE.MeshStandardMaterial({
      color: 0xc9a45f,
      roughness: 0.3,
      metalness: 0.9,
    }),
  );
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.045;

  group.add(skirt, trim);
  return group;
};

/**
 * A procedural Christmas tree with layered branch whorls, instanced needle
 * clusters, glass baubles, a warm fairy-light spiral and a beveled star.
 * No textures or external models are loaded.
 */
export class ChristmasTree implements ChristmasTreeHandles {
  readonly group = new THREE.Group();
  readonly star: THREE.Group;

  /** Opaque foliage mass; the hand camera raycasts it to rack focus. */
  get focusMesh(): THREE.Mesh<THREE.ConeGeometry, THREE.MeshStandardMaterial> {
    return this.core;
  }

  private readonly needleMesh: THREE.InstancedMesh;
  private readonly baubleMesh: THREE.InstancedMesh;
  private readonly baubleCaps: THREE.InstancedMesh;
  private readonly snowClumps: THREE.InstancedMesh | null;
  private readonly garland: THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial> | null;
  private readonly threadMesh: THREE.LineSegments;
  private readonly fairyLights: THREE.Points;
  private readonly starHandle: ReturnType<typeof buildStar>;
  private readonly trunk: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly core: THREE.Mesh<THREE.ConeGeometry, THREE.MeshStandardMaterial>;
  private readonly branchMesh: THREE.InstancedMesh;
  private readonly skirt: THREE.Group;
  private readonly keyLight: THREE.PointLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fairyTime = { value: 0 };
  private readonly fairyPixelRatio = { value: 1 };
  private readonly fairyIntensity = { value: 1 };
  private readonly warm = new THREE.Color(1, 0.79, 0.46);
  private readonly cool = new THREE.Color(0.64, 0.82, 1);
  private energy = 0;
  private disposed = false;

  constructor(detail: AtelierDetail) {
    const rng = createRng(`noel-atelier-tree-${detail.tier}`);
    const branches = createBranches(rng);

    this.trunk = buildTrunk();
    this.core = buildFoliageCore();
    this.skirt = buildSkirt();
    this.needleMesh = buildNeedles(branches, detail, rng);
    this.needleMesh.layers.set(0);
    this.needleMesh.frustumCulled = false;

    this.branchMesh = buildBranchSpines(branches, detail);
    this.branchMesh.frustumCulled = false;

    const baubles = buildBaubles(branches, detail, rng);
    this.baubleMesh = baubles.mesh;
    this.baubleCaps = baubles.caps;
    this.threadMesh = baubles.threads;
    this.baubleMesh.frustumCulled = false;
    this.snowClumps = buildSnowClumps(branches, detail, rng);
    this.garland = detail.garland > 0 ? buildGarland() : null;

    this.fairyLights = buildFairyLights(detail, rng, {
      time: this.fairyTime,
      pixelRatio: this.fairyPixelRatio,
      intensity: this.fairyIntensity,
      warm: this.warm,
      cool: this.cool,
    });

    this.starHandle = buildStar();
    this.star = this.starHandle.group;

    this.keyLight = new THREE.PointLight(0xffc887, 2.8, 10, 2);
    this.keyLight.position.set(0.4, 2.2, 1.8);
    this.rimLight = new THREE.DirectionalLight(0x9ec8ff, 1.5);
    // Rim light comes from the moon in the upper-right of the frame.
    this.rimLight.position.set(6, 6, -6);

    this.group.add(
      this.trunk,
      this.core,
      this.skirt,
      this.branchMesh,
      this.needleMesh,
      this.baubleMesh,
      this.baubleCaps,
      this.threadMesh,
      this.fairyLights,
      this.star,
      this.keyLight,
      this.rimLight,
    );
    if (this.snowClumps) this.group.add(this.snowClumps);
    if (this.garland) this.group.add(this.garland);
    this.group.position.y = TREE_BASE_Y;
  }

  setPixelRatio(pixelRatio: number): void {
    this.fairyPixelRatio.value = pixelRatio;
  }

  setPalette(palette: TreePalette): void {
    this.warm.setRGB(palette.warm[0], palette.warm[1], palette.warm[2]);
    this.cool.setRGB(palette.cool[0], palette.cool[1], palette.cool[2]);
    this.starHandle.light.color
      .setRGB(palette.warm[0], palette.warm[1], palette.warm[2])
      .lerp(new THREE.Color(1, 0.92, 0.78), 0.35);
    this.keyLight.color
      .setRGB(palette.key[0], palette.key[1], palette.key[2])
      .lerp(this.warm, 0.72);
    this.rimLight.color
      .setRGB(palette.cool[0], palette.cool[1], palette.cool[2])
      .lerp(this.warm, 0.12);
    this.rimLight.intensity = 1.75;
  }

  setBarkMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void {
    const material = this.trunk.material;

    if (maps) {
      for (const texture of [maps.diffuse, maps.normal, maps.roughness]) {
        texture.repeat.set(2.6, 1.8);
        texture.needsUpdate = true;
      }
    }

    material.map = maps?.diffuse ?? null;
    material.normalMap = maps?.normal ?? null;
    material.roughnessMap = maps?.roughness ?? null;
    material.normalScale.set(maps ? 0.85 : 1, maps ? 0.85 : 1);
    material.color.setHex(maps ? 0x9b8168 : 0x1d120c);
    material.roughness = maps ? 0.84 : 0.96;
    material.needsUpdate = true;
  }

  setShadowCasting(enabled: boolean): void {
    this.trunk.castShadow = enabled;
    this.core.castShadow = enabled;
    this.branchMesh.castShadow = enabled;
    this.baubleMesh.castShadow = enabled;
  }

  update(delta: number, elapsed: number, energy: number): void {
    if (this.disposed) return;

    const eased = Math.min(1, Math.max(0, energy));
    this.energy += (eased - this.energy) * (1 - Math.exp(-delta * 3.2));
    this.fairyTime.value = elapsed;
    this.fairyIntensity.value = 0.85 + this.energy * 0.55 + Math.sin(elapsed * 1.7) * 0.03;
    this.starHandle.material.emissiveIntensity = 1.5 + this.energy * 1.9;
    this.starHandle.light.intensity = 2.0 + this.energy * 3.4;
    const pulse = 1 + Math.sin(elapsed * 1.4) * 0.035;
    this.starHandle.glow.scale.setScalar((1.0 + this.energy * 0.55) * pulse);
    this.starHandle.halo.scale.setScalar((2.4 + this.energy * 1.1) * pulse);
    this.starHandle.halo.material.opacity = 0.22 + this.energy * 0.12;
    const flareScale = (1.8 + this.energy * 0.7) * (1 + Math.sin(elapsed * 0.9 + 1.2) * 0.04);
    this.starHandle.flare.scale.set(flareScale, flareScale, 1);
    this.starHandle.flare.material.opacity = 0.62 + this.energy * 0.22;
    this.star.rotation.y = elapsed * 0.16;
    this.star.rotation.z = Math.sin(elapsed * 0.45) * 0.035;
    this.baubleMesh.rotation.y = Math.sin(elapsed * 0.12) * 0.006;
    this.keyLight.intensity = 2.4 + this.energy * 2.2;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const materials = new Set<THREE.Material>();
    this.group.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        const mesh = object as THREE.Mesh | THREE.Points;
        mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) {
          for (const entry of material) materials.add(entry);
        } else {
          materials.add(material);
        }
      }
      if (object instanceof THREE.Sprite) {
        object.material.map?.dispose();
        materials.add(object.material);
      }
    });
    for (const material of materials) material.dispose();
    this.group.clear();
  }
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnvironmentFrame } from '@/features/environments/EnvironmentMixer';
import type { GestureControl, QualitySnapshot, WorldSnapshot } from '@/contracts';
import { clamp } from '@/shared/math';
import type { Disposable } from '@/shared/ResourceRegistry';
import { createRng, type SeededRng } from '@/shared/rng';
import { getWorldDetail, snowVertexColor, terrainHeight, type WorldDetail } from './world-detail';
import {
  auroraFragmentShader,
  auroraVertexShader,
  fairyFragmentShader,
  fairyVertexShader,
  lightPoolFragmentShader,
  moonFragmentShader,
  moonVertexShader,
  shadowVertexShader,
  snowfallFragmentShader,
  snowfallVertexShader,
} from './world-shaders';

export interface WinterWorldOptions {
  readonly quality: QualitySnapshot;
  readonly reducedMotion: boolean;
}

interface AuroraHandle {
  readonly colorA: THREE.Color;
  readonly colorB: THREE.Color;
  readonly opacity: { value: number };
  readonly speed: { value: number };
}

const GROUND_SIZE = 90;
const SNOW_HEIGHT = 22;
const BASE_CAMERA_Z = 10.8;
const BASE_CAMERA_Y = 2.9;
const LOOK_AT_Y = 2.45;
const PINE_GEOMETRY_HEIGHT = 2.65;

const GIFT_SLOTS = [
  { x: -1.45, z: 1.65, size: 0.82 },
  { x: 0.12, z: 2.1, size: 0.6 },
  { x: 1.35, z: 1.5, size: 0.94 },
  { x: 0.82, z: 1.02, size: 0.46 },
  { x: -0.72, z: 0.98, size: 0.5 },
] as const;

const GIFT_COLORS = [0x6d2026, 0x1e3d33, 0xd6c5a4, 0x2a2f4a, 0x7a2c2c] as const;

type Renderable =
  | THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>
  | THREE.Points<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;

const disposeObject = (object: THREE.Object3D, materials: Set<THREE.Material>): void => {
  if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Points)) return;

  const renderable = object as Renderable;
  renderable.geometry.dispose();
  const material = renderable.material;
  if (Array.isArray(material)) {
    for (const entry of material) materials.add(entry);
  } else {
    materials.add(material);
  }
};

/**
 * The procedural winter clearing behind the particle instrument.
 *
 * Everything is generated locally: a displaced snow field, a ring of pines,
 * additive aurora ribbons, a moon, snowfall, diamond dust and a small gift
 * pile. The hero tree is still the GPGPU particle formation; this stage adds
 * parallax, fog and a physical horizon around it.
 */
export class WinterWorld implements Disposable {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 140);

  private readonly root = new THREE.Group();
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly treeLight: THREE.PointLight;
  private readonly fog = new THREE.Fog(0x0a1220, 10, 38);
  private readonly targetPosition = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();

  private readonly snowTime = { value: 0 };
  private readonly snowPixelRatio = { value: 1 };
  private readonly snowGust = { value: 0 };
  private readonly snowColor = new THREE.Color(0.85, 0.9, 1);
  private readonly snowHeight = { value: SNOW_HEIGHT };
  private readonly sparkleTime = { value: 0 };
  private readonly sparklePixelRatio = { value: 1 };
  private readonly sparkleWarm = new THREE.Color();
  private readonly sparkleCool = new THREE.Color();
  private readonly auroraTime = { value: 0 };
  private readonly moonColor = new THREE.Color();
  private readonly moonOpacity = { value: 0.82 };
  private readonly poolColor = new THREE.Color();
  private readonly poolOpacity = { value: 0.3 };
  private readonly auroraHandles: AuroraHandle[] = [];
  private readonly ribbonMaterials: THREE.MeshStandardMaterial[] = [];

  private detail: WorldDetail;
  private tier: QualitySnapshot['tier'];
  private reducedMotion: boolean;
  private frameZ = BASE_CAMERA_Z;
  private built = false;
  private disposed = false;
  private burst = 0;
  private triangles = 0;
  private drawables = 0;

  constructor(options: WinterWorldOptions) {
    this.detail = getWorldDetail(options.quality.tier);
    this.tier = options.quality.tier;
    this.reducedMotion = options.reducedMotion;

    this.camera.position.set(0, BASE_CAMERA_Y, BASE_CAMERA_Z);
    this.camera.lookAt(0, LOOK_AT_Y, 0);

    this.scene.fog = this.fog;
    this.scene.add(this.root);

    this.hemisphere = new THREE.HemisphereLight(0x9fc4ff, 0x1a2333, 0.4);
    this.moonLight = new THREE.DirectionalLight(0xbfd8ff, 1.1);
    this.moonLight.position.set(8, 14, -20);
    this.treeLight = new THREE.PointLight(0xffc27a, 16, 14, 2);
    this.treeLight.position.set(0, 1.4, 1.2);
    this.scene.add(this.hemisphere, this.moonLight, this.treeLight);

    this.build();
  }

  setQuality(quality: QualitySnapshot): void {
    if (this.disposed || quality.tier === this.tier) return;

    this.tier = quality.tier;
    this.detail = getWorldDetail(quality.tier);
    this.build();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;

    if (reduced) {
      this.burst = 0;
      this.camera.position.set(0, BASE_CAMERA_Y, this.frameZ);
      this.camera.lookAt(0, LOOK_AT_Y, 0);
      this.snowGust.value = 0;
    }
  }

  setViewport(aspect: number, pixelRatio: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    // Only portrait and narrow windows pull the camera back; a wide desktop
    // keeps the authored framing instead of moving closer to the gifts.
    this.frameZ = BASE_CAMERA_Z + Math.max(0, 1.15 - aspect) * 9;
    this.snowPixelRatio.value = pixelRatio;
    this.sparklePixelRatio.value = pixelRatio;

    if (this.reducedMotion) {
      this.camera.position.z = this.frameZ;
    }
  }

  setEnvironment(frame: EnvironmentFrame): void {
    if (this.disposed) return;

    const backdrop = frame.backdrop;
    this.fog.color
      .fromArray(backdrop.fogColor)
      .lerp(this.tmpColor.fromArray(backdrop.skyBottom), 0.55);
    this.fog.near = 16;
    this.fog.far = 60;

    this.hemisphere.color.fromArray(backdrop.starCool);
    this.hemisphere.groundColor.fromArray(backdrop.fogColor).multiplyScalar(0.3);
    this.hemisphere.intensity = 0.25 + backdrop.starDensity * 0.2;

    this.moonLight.color.fromArray(backdrop.starCool);
    this.moonLight.intensity = 0.7 + backdrop.starDensity * 0.5;

    this.treeLight.color
      .fromArray(backdrop.starWarm)
      .lerp(this.tmpColor.fromArray(backdrop.centerColor), 0.3);
    this.treeLight.intensity = 8 + backdrop.centerStrength * 16 + this.burst * 16;

    this.snowColor.fromArray(backdrop.starCool).lerp(this.tmpColor.setRGB(0.5, 0.58, 0.72), 0.5);
    this.sparkleWarm.fromArray(backdrop.starWarm);
    this.sparkleCool.fromArray(backdrop.starCool);
    this.moonColor
      .fromArray(backdrop.starCool)
      .lerp(this.tmpColor.fromArray(backdrop.skyTop), 0.25);
    this.moonOpacity.value = 0.45 + backdrop.starDensity * 0.2;
    this.poolColor.fromArray(backdrop.starWarm);
    this.poolOpacity.value = 0.06 + backdrop.centerStrength * 0.22;

    for (const material of this.ribbonMaterials) {
      material.emissive.fromArray(backdrop.starWarm).multiplyScalar(0.22);
    }

    for (const handle of this.auroraHandles) {
      handle.colorA.fromArray(backdrop.auroraColor);
      handle.colorB.fromArray(backdrop.starCool);
      handle.opacity.value = 0.18 + backdrop.auroraStrength * 1.2;
      handle.speed.value = backdrop.auroraSpeed;
    }
  }

  update(delta: number, elapsed: number, control: GestureControl): void {
    if (!this.built || this.disposed) return;

    const reduced = this.reducedMotion;
    const targetBurst = reduced ? 0 : clamp(control.burst, 0, 1);
    this.burst += (targetBurst - this.burst) * (1 - Math.exp(-delta * 5));

    const pointerX = reduced ? 0 : control.pointer.x * 2 - 1;
    const pointerY = reduced ? 0 : -(control.pointer.y * 2 - 1);
    const scale = reduced ? 1 : clamp(control.scale, 0.7, 1.5);
    const rotation = reduced ? 0 : clamp(control.rotation, -1, 1);

    const orbit = rotation * 0.18;
    this.targetPosition.set(
      Math.sin(orbit) * 1.2 + pointerX * 0.55,
      BASE_CAMERA_Y + pointerY * 0.22 - (scale - 1) * 0.2,
      this.frameZ - (scale - 1) * 2.2,
    );

    const smoothing = reduced ? 1 : 1 - Math.exp(-delta * 4);
    this.camera.position.lerp(this.targetPosition, smoothing);
    this.camera.lookAt(pointerX * 0.12, LOOK_AT_Y + pointerY * 0.06, 0);

    this.snowTime.value = elapsed;
    this.snowGust.value = this.burst * 0.7;
    this.sparkleTime.value = elapsed;
    this.auroraTime.value = elapsed;
  }

  snapshot(): WorldSnapshot {
    return {
      ready: this.built,
      tier: this.tier,
      triangles: this.triangles,
      pines: this.detail.pines,
      snow: this.detail.snow,
      sparkle: this.detail.sparkle,
      aurora: this.detail.aurora,
      gifts: this.detail.gifts,
      drawables: this.drawables,
      camera: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
      },
    };
  }

  dispose(): void {
    if (this.disposed) return;

    this.disposed = true;
    this.clearRoot();
    this.scene.remove(this.root, this.hemisphere, this.moonLight, this.treeLight);
    this.scene.fog = null;
    this.built = false;
  }

  private build(): void {
    this.clearRoot();
    const rng = createRng('noel-winter-clearing');

    this.root.add(this.buildGround());
    this.root.add(this.buildPines(rng));
    this.root.add(this.buildSnow(rng));
    this.root.add(this.buildSparkle(rng));
    this.root.add(this.buildAurora(rng));
    this.root.add(this.buildMoon());
    this.root.add(this.buildGifts(rng));
    this.root.add(this.buildLightPool());

    this.countScene();
    this.built = true;
  }

  private clearRoot(): void {
    const materials = new Set<THREE.Material>();
    this.root.traverse((object) => disposeObject(object, materials));

    for (const material of materials) {
      material.dispose();
    }

    this.root.clear();
    this.auroraHandles.length = 0;
    this.ribbonMaterials.length = 0;
    this.triangles = 0;
    this.drawables = 0;
    this.built = false;
  }

  private countScene(): void {
    let triangles = 0;
    let drawables = 0;

    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) {
        if (object instanceof THREE.Points) drawables += 1;
        return;
      }

      drawables += 1;
      const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
      const geometry = mesh.geometry;
      const base = geometry.index
        ? geometry.index.count / 3
        : (geometry.attributes.position?.count ?? 0) / 3;
      const instances = object instanceof THREE.InstancedMesh ? object.count : 1;
      triangles += base * instances;
    });

    this.triangles = Math.round(triangles);
    this.drawables = drawables;
  }

  private buildGround(): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
    const segments = this.detail.groundSegments;
    const geometry = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const position = geometry.getAttribute('position');
    const colors = new Float32Array(position.count * 3);

    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const z = position.getZ(index);
      const height = terrainHeight(x, z);
      position.setY(index, height);

      const [r, g, b] = snowVertexColor(height, Math.hypot(x, z));
      colors[index * 3] = r;
      colors[index * 3 + 1] = g;
      colors[index * 3 + 2] = b;
    }

    position.needsUpdate = true;
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0,
      fog: true,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  private buildPines(rng: SeededRng): THREE.InstancedMesh {
    const geometry = this.createPineGeometry();
    const material = new THREE.MeshStandardMaterial({
      color: 0x8a9a92,
      roughness: 0.98,
      metalness: 0,
      flatShading: true,
      fog: true,
    });

    const count = this.detail.pines;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let index = 0; index < count; index += 1) {
      const angle = rng.range(0.4, Math.PI - 0.4);
      const radius = rng.range(17, 34);
      const x = Math.cos(angle) * radius;
      const z = -Math.sin(angle) * radius + rng.range(-1, 1.5);
      const height = rng.range(2.6, 5.4) + (radius - 17) * 0.16;
      const width = height * rng.range(0.22, 0.3);

      dummy.position.set(x, terrainHeight(x, z) - 0.05, z);
      dummy.rotation.y = rng.range(0, Math.PI * 2);
      dummy.scale.set(width, height / PINE_GEOMETRY_HEIGHT, width);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);

      const shade = rng.range(0.55, 1);
      color.setRGB(0.012 * shade, 0.04 * shade, 0.045 * shade);
      mesh.setColorAt(index, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  private createPineGeometry(): THREE.BufferGeometry {
    const layers = [
      { radius: 1, height: 1.7, y: 0.85 },
      { radius: 0.72, height: 1.35, y: 1.55 },
      { radius: 0.46, height: 1, y: 2.15 },
    ];
    const parts = layers.map(({ radius, height, y }) => {
      const geometry = new THREE.ConeGeometry(radius, height, 7, 1, false);
      geometry.translate(0, y, 0);
      return geometry;
    });
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();

    if (!merged) {
      throw new Error('Unable to build the procedural pine geometry.');
    }

    return merged;
  }

  private buildSnow(rng: SeededRng): THREE.Points {
    const count = this.detail.snow;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let index = 0; index < count; index += 1) {
      positions[index * 3] = rng.range(-16, 16);
      positions[index * 3 + 1] = rng.range(0, SNOW_HEIGHT);
      positions[index * 3 + 2] = rng.range(-16, 6);
      phases[index] = rng.next();
      speeds[index] = rng.range(0.35, 1.5);
      sizes[index] = rng.range(1.1, 3.4);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.snowTime,
        uPixelRatio: this.snowPixelRatio,
        uHeight: this.snowHeight,
        uGust: this.snowGust,
        uColor: { value: this.snowColor },
      },
      vertexShader: snowfallVertexShader,
      fragmentShader: snowfallFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 4;
    return points;
  }

  private buildSparkle(rng: SeededRng): THREE.Points {
    const count = this.detail.sparkle;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    const mixes = new Float32Array(count);

    for (let index = 0; index < count; index += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const radius = rng.range(3, 19);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      positions[index * 3] = x;
      positions[index * 3 + 1] = terrainHeight(x, z) + 0.035;
      positions[index * 3 + 2] = z;
      phases[index] = rng.next();
      sizes[index] = rng.range(1.4, 3.8);
      mixes[index] = rng.next();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.sparkleTime,
        uPixelRatio: this.sparklePixelRatio,
        uColorWarm: { value: this.sparkleWarm },
        uColorCool: { value: this.sparkleCool },
      },
      vertexShader: fairyVertexShader,
      fragmentShader: fairyFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 3;
    return points;
  }

  private buildAurora(rng: SeededRng): THREE.Group {
    const group = new THREE.Group();
    const count = this.detail.aurora;

    for (let index = 0; index < count; index += 1) {
      const geometry = new THREE.PlaneGeometry(34, 7, 40, 8);
      const colorA = new THREE.Color();
      const colorB = new THREE.Color();
      const opacity = { value: 0.3 };
      const speed = { value: 1 };
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.auroraTime,
          uSeed: { value: rng.range(0, 20) },
          uSpeed: speed,
          uColorA: { value: colorA },
          uColorB: { value: colorB },
          uOpacity: opacity,
        },
        vertexShader: auroraVertexShader,
        fragmentShader: auroraFragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      });

      const mesh = new THREE.Mesh(geometry, material);
      const spread = count > 1 ? index / (count - 1) - 0.5 : 0;
      mesh.position.set(spread * 30, 9.5 + index * 0.7, -22 - index * 2.5);
      mesh.rotation.z = (index % 2 === 0 ? 1 : -1) * 0.08;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      group.add(mesh);

      this.auroraHandles.push({ colorA, colorB, opacity, speed });
    }

    return group;
  }

  private buildMoon(): THREE.Mesh {
    const geometry = new THREE.CircleGeometry(1, 48);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: this.moonColor },
        uOpacity: this.moonOpacity,
      },
      vertexShader: moonVertexShader,
      fragmentShader: moonFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(8, 11.5, -32);
    mesh.scale.setScalar(2.6);
    mesh.renderOrder = 0;
    return mesh;
  }

  private buildGifts(rng: SeededRng): THREE.Group {
    const group = new THREE.Group();
    const count = this.detail.gifts;

    for (let index = 0; index < count; index += 1) {
      const slot = GIFT_SLOTS[index % GIFT_SLOTS.length];
      if (!slot) continue;

      const size = slot.size * 0.86;
      const height = size * 0.7;
      const boxGeometry = new THREE.BoxGeometry(size, height, size * 0.82);
      const color = GIFT_COLORS[index % GIFT_COLORS.length] ?? GIFT_COLORS[0];
      const boxMaterial = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.62,
        metalness: 0.04,
        fog: true,
      });
      const box = new THREE.Mesh(boxGeometry, boxMaterial);

      const ribbonMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a1410,
        emissive: 0xffc27a,
        emissiveIntensity: 0.4,
        roughness: 0.35,
        metalness: 0.2,
        fog: true,
      });
      this.ribbonMaterials.push(ribbonMaterial);

      const bandAcross = new THREE.Mesh(
        new THREE.BoxGeometry(size * 1.03, height * 1.03, size * 0.13),
        ribbonMaterial,
      );
      const bandDepth = new THREE.Mesh(
        new THREE.BoxGeometry(size * 0.13, height * 1.03, size * 0.85),
        ribbonMaterial,
      );

      const x = slot.x + rng.range(-0.05, 0.05);
      const z = slot.z + rng.range(-0.05, 0.05);
      box.position.set(x, terrainHeight(x, z) + height / 2, z);
      box.rotation.y = rng.range(-0.4, 0.4);
      bandAcross.position.copy(box.position);
      bandAcross.rotation.copy(box.rotation);
      bandDepth.position.copy(box.position);
      bandDepth.rotation.copy(box.rotation);

      group.add(box, bandAcross, bandDepth);
    }

    return group;
  }

  private buildLightPool(): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: this.poolColor },
        uOpacity: this.poolOpacity,
      },
      vertexShader: shadowVertexShader,
      fragmentShader: lightPoolFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.04;
    mesh.scale.setScalar(14);
    mesh.renderOrder = 2;
    return mesh;
  }
}

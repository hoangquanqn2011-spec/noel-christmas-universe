import * as THREE from 'three';
import type {
  Capabilities,
  EnvironmentId,
  EnvironmentSnapshot,
  GestureControl,
  ParticleEngineSnapshot,
  ParticleStateId,
  PerfSample,
  QualitySnapshot,
} from '@/contracts';
import { ENVIRONMENT_IDS, NEUTRAL_GESTURE_CONTROL } from '@/contracts';
import { colorToRgb, ENVIRONMENT_PRESETS } from '@/config/environments';
import { getQualityTier } from '@/config/quality';
import { EnvironmentMixer, type EnvironmentFrame } from '@/features/environments/EnvironmentMixer';
import { ParticleEngine } from '@/features/particles/ParticleEngine';
import { FrameMonitor } from '@/shared/FrameMonitor';
import { clamp } from '@/shared/math';
import type { Disposable } from '@/shared/ResourceRegistry';
import { Backdrop } from './Backdrop';
import { JOURNEY_ANCHORS, type JourneySnapshot } from '@/journey/JourneyStateMachine';

export interface RuntimeOptions {
  readonly canvas: HTMLCanvasElement;
  readonly quality: QualitySnapshot;
  readonly capabilities: Capabilities;
  readonly reducedMotion: boolean;
  readonly initialState: ParticleStateId;
  readonly initialEnvironment: EnvironmentId;
  readonly onPerf: (sample: PerfSample) => void;
  readonly onContextLost: () => void;
  readonly onContextRestored: () => void;
  /** Merged pointer/gesture control, sampled once per frame. */
  readonly gesture?: (nowMs: number) => GestureControl;
}

const PERF_INTERVAL_SECONDS = 0.5;

const finaleGrade: EnvironmentFrame['particles'] = {
  tint: averageEnvironmentColor('tint'),
  accentA: averageEnvironmentColor('accentA'),
  accentB: averageEnvironmentColor('accentB'),
  mix: averageEnvironmentNumber('mix'),
  glow: averageEnvironmentNumber('glow'),
  size: averageEnvironmentNumber('size'),
};

function averageEnvironmentColor(key: 'tint' | 'accentA' | 'accentB'): Float32Array {
  const result = new Float32Array(3);
  for (const id of ENVIRONMENT_IDS) {
    const color = colorToRgb(ENVIRONMENT_PRESETS[id].particles[key]);
    result[0] = (result[0] ?? 0) + color[0] / ENVIRONMENT_IDS.length;
    result[1] = (result[1] ?? 0) + color[1] / ENVIRONMENT_IDS.length;
    result[2] = (result[2] ?? 0) + color[2] / ENVIRONMENT_IDS.length;
  }
  return result;
}

function averageEnvironmentNumber(key: 'mix' | 'glow' | 'size'): number {
  return (
    ENVIRONMENT_IDS.reduce((sum, id) => sum + ENVIRONMENT_PRESETS[id].particles[key], 0) /
    ENVIRONMENT_IDS.length
  );
}

export class Runtime implements Disposable {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private readonly environment: EnvironmentMixer;
  private readonly backdrop: Backdrop;
  private readonly particles: ParticleEngine;
  private readonly anchorGroup = new THREE.Group();
  private readonly anchorMeshes: THREE.InstancedMesh[] = [];
  private readonly anchorPositions: THREE.Vector3[] = [];
  private readonly anchorMatrix = new THREE.Matrix4();
  private readonly anchorQuaternion = new THREE.Quaternion();
  private readonly anchorScale = new THREE.Vector3(1, 1, 1);
  private readonly monitor = new FrameMonitor();
  private readonly pointer = new THREE.Vector2();
  private pointerStrength = 0;
  private burst = 0;
  private scale = 1;
  private rotation = 0;
  private readonly resizeObserver: ResizeObserver;
  private quality: QualitySnapshot;
  private reducedMotion: boolean;
  private finalePalette = false;
  private journeySnapshot: JourneySnapshot | null = null;
  private cameraWarp = 0;
  private running = false;
  private disposed = false;
  private raf = 0;
  private lastFrame = 0;
  private elapsed = 0;
  private perfElapsed = 0;

  constructor(private readonly options: RuntimeOptions) {
    this.quality = options.quality;
    this.reducedMotion = options.reducedMotion;

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      stencil: false,
    });
    this.renderer.setClearColor(0x030304, 1);
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.camera.position.z = 2;

    this.environment = new EnvironmentMixer(options.initialEnvironment);
    this.backdrop = new Backdrop();
    this.backdrop.applyEnvironment(this.environment.frame);
    this.anchorGroup.visible = false;

    this.particles = new ParticleEngine({
      renderer: this.renderer,
      quality: this.quality,
      capabilities: options.capabilities,
      reducedMotion: this.reducedMotion,
      initialState: options.initialState,
    });
    this.particles.setEnvironmentGrade(this.environment.frame.particles);

    this.scene.add(this.backdrop.object3d);
    this.scene.add(this.particles.object3d);
    this.createJourneyAnchors();
    this.scene.add(this.anchorGroup);
    this.backdrop.setReducedMotion(this.reducedMotion);

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });
    this.resizeObserver.observe(options.canvas);

    options.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    options.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resize();
  }

  start(): void {
    if (this.running || this.disposed) return;

    this.running = true;
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  setQuality(quality: QualitySnapshot): void {
    this.quality = quality;
    this.particles.setQuality(quality);
    this.resize();
  }

  setParticleState(state: ParticleStateId): void {
    this.particles.setState(state);
  }

  setEnvironment(environment: EnvironmentId): void {
    this.environment.setEnvironment(environment, this.reducedMotion);
    this.applyEnvironment();
  }

  setFinalePalette(enabled: boolean): void {
    if (this.finalePalette === enabled) return;
    this.finalePalette = enabled;
    this.applyEnvironment();
  }

  setJourneyScene(snapshot: JourneySnapshot, control: GestureControl): void {
    this.journeySnapshot = snapshot;
    const anchorsVisible = snapshot.stage === 'TREE_HUB' || snapshot.stage === 'ANCHOR_CONVERGE';
    this.anchorGroup.visible = anchorsVisible;

    let anchorPoint = snapshot.stage === 'ANCHOR_CONVERGE' ? snapshot.anchorPoint : null;
    let anchorStrength = snapshot.stage === 'ANCHOR_CONVERGE' ? snapshot.anchorProgress : 0;
    let anchorSwirl = snapshot.stage === 'ANCHOR_CONVERGE' ? snapshot.anchorProgress : 0;

    if (snapshot.stage === 'TREE_HUB' && control.present) {
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const point of Object.values(JOURNEY_ANCHORS)) {
        const distance = Math.hypot(point.x - control.pointer.x, point.y - control.pointer.y);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          anchorPoint = point;
        }
      }

      const proximity = clamp(1 - nearestDistance / 0.22, 0, 1);
      anchorStrength = proximity * clamp(control.strength, 0, 1) * 0.28;
      anchorSwirl = anchorStrength * 0.35;
      if (anchorStrength <= 0.001) anchorPoint = null;
    }

    const warp = snapshot.stage === 'PORTAL_WARP' ? Math.sin(Math.PI * snapshot.warpProgress) : 0;
    this.particles.setJourneyEffects(anchorPoint, anchorStrength, anchorSwirl, warp);

    if (Math.abs(warp - this.cameraWarp) > 0.001) {
      this.cameraWarp = warp;
      this.camera.fov = 45 + 60 * warp;
      this.camera.position.z = 2 - 0.55 * warp;
      this.camera.updateProjectionMatrix();
      this.updateJourneyAnchorPositions();
      this.updateBackdropFraming();
    }
  }

  getEnvironmentSnapshot(): EnvironmentSnapshot {
    return this.environment.snapshot();
  }

  getParticleSnapshot(): ParticleEngineSnapshot {
    return this.particles.snapshot();
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;

    this.reducedMotion = reduced;
    this.backdrop.setReducedMotion(reduced);
    this.particles.setReducedMotion(reduced);

    if (reduced) {
      this.pointer.set(0, 0);
      this.pointerStrength = 0;
      this.burst = 0;
      this.scale = 1;
      this.rotation = 0;
      this.cameraWarp = 0;
      this.camera.fov = 45;
      this.camera.position.z = 2;
      this.camera.updateProjectionMatrix();
      this.updateBackdropFraming();
      this.backdrop.setPointer(0, 0);
      this.environment.snap();
      this.applyEnvironment();
    }
  }

  getPixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  private resize(): void {
    if (this.disposed) return;

    const width = Math.max(1, this.options.canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, this.options.canvas.clientHeight || window.innerHeight);
    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      getQualityTier(this.quality.tier).dprCap,
    );
    const aspect = width / height;

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.backdrop.setResolution(width * pixelRatio, height * pixelRatio);
    this.particles.setViewport(aspect, height);
    this.updateJourneyAnchorPositions();
    this.updateBackdropFraming();
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.stop();
    this.options.onContextLost();
  };

  private readonly handleContextRestored = (): void => {
    this.particles.handleContextRestored();
    this.resize();
    this.start();
    this.options.onContextRestored();
  };

  private readonly frame = (now: number): void => {
    if (!this.running) return;

    const delta = Math.min(Math.max((now - this.lastFrame) / 1000, 0), 0.05);
    this.lastFrame = now;
    this.monitor.add(delta * 1000);

    const control = this.options.gesture?.(now) ?? NEUTRAL_GESTURE_CONTROL;

    if (!this.reducedMotion) {
      this.elapsed += delta;
      this.pointer.set(control.pointer.x * 2 - 1, -(control.pointer.y * 2 - 1));
      // `present` only describes whether a hand is visible. Strength, burst,
      // scale and rotation keep decaying after the hand leaves, so the stage
      // never snaps back to neutral.
      this.pointerStrength = clamp(control.strength, 0, 1);
      this.burst = clamp(control.burst, 0, 1);
      this.scale = clamp(control.scale, 0.5, 1.8);
      this.rotation = clamp(control.rotation, -1, 1);
    } else {
      this.pointerStrength = 0;
      this.burst = 0;
      this.scale = 1;
      this.rotation = 0;
    }

    this.renderer.info.reset();
    this.environment.update();
    this.applyEnvironment();
    this.particles.update(
      delta,
      this.elapsed,
      this.pointer,
      this.pointerStrength,
      this.burst,
      this.scale,
      this.rotation,
      control.effectors ?? [],
    );
    if (this.journeySnapshot && this.anchorGroup.visible) {
      this.anchorGroup.visible =
        this.journeySnapshot.stage === 'TREE_HUB' ||
        this.journeySnapshot.stage === 'ANCHOR_CONVERGE';
      this.updateJourneyAnchorPulse(this.elapsed);
    }
    this.backdrop.setTime(this.elapsed);
    this.backdrop.setPointer(this.pointer.x, this.pointer.y);
    this.renderer.render(this.scene, this.camera);

    this.perfElapsed += delta;
    if (this.perfElapsed >= PERF_INTERVAL_SECONDS) {
      this.perfElapsed = 0;
      this.emitPerf();
    }

    this.raf = requestAnimationFrame(this.frame);
  };

  private applyEnvironment(): void {
    this.backdrop.applyEnvironment(this.environment.frame);
    this.particles.setEnvironmentGrade(
      this.finalePalette ? finaleGrade : this.environment.frame.particles,
    );
  }

  private emitPerf(): void {
    const stats = this.monitor.snapshot();
    const particles = this.particles.snapshot();

    this.options.onPerf({
      fps: stats.fps,
      frameMs: stats.frameMs,
      p95FrameMs: stats.p95FrameMs,
      drawCalls: this.renderer.info.render.calls,
      points: this.renderer.info.render.points,
      triangles: this.renderer.info.render.triangles,
      tier: this.quality.tier,
      particleState: particles.state,
    });
  }

  dispose(): void {
    if (this.disposed) return;

    this.disposed = true;
    this.stop();
    this.resizeObserver.disconnect();
    this.options.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.options.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene.remove(this.particles.object3d);
    this.particles.dispose();
    this.scene.remove(this.anchorGroup);
    for (const mesh of this.anchorMeshes) {
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((material) => material.dispose());
      } else {
        mesh.material.dispose();
      }
    }
    this.scene.remove(this.backdrop.object3d);
    this.backdrop.dispose();
    this.renderer.dispose();
  }

  private createJourneyAnchors(): void {
    const sphere = new THREE.SphereGeometry(0.035, 14, 10);
    const haloSphere = new THREE.SphereGeometry(0.085, 14, 10);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const haloMaterial = material.clone();
    haloMaterial.opacity = 0.22;

    const core = new THREE.InstancedMesh(sphere, material, ENVIRONMENT_IDS.length);
    const halo = new THREE.InstancedMesh(haloSphere, haloMaterial, ENVIRONMENT_IDS.length);
    core.frustumCulled = false;
    halo.frustumCulled = false;
    core.renderOrder = 3;
    halo.renderOrder = 2;

    ENVIRONMENT_IDS.forEach((world, index) => {
      const color = new THREE.Color(ENVIRONMENT_PRESETS[world].ui.accentBright);
      core.setColorAt(index, color);
      halo.setColorAt(index, color);
    });

    this.anchorMeshes.push(core, halo);
    this.anchorGroup.add(halo, core);
    this.updateJourneyAnchorPositions();
  }

  private updateJourneyAnchorPositions(): void {
    const depth = this.camera.position.z - 0.05;
    const halfHeight = depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const aspect = this.camera.aspect;
    this.anchorScale.setScalar(1);

    ENVIRONMENT_IDS.forEach((world, index) => {
      const anchor = JOURNEY_ANCHORS[world];
      const position = this.anchorPositions[index] ?? new THREE.Vector3();
      position.set((anchor.x * 2 - 1) * halfHeight * aspect, (1 - anchor.y * 2) * halfHeight, 0.05);
      this.anchorPositions[index] = position;
      this.anchorMatrix.compose(position, this.anchorQuaternion, this.anchorScale);
      this.anchorMeshes[0]?.setMatrixAt(index, this.anchorMatrix);
      this.anchorMeshes[1]?.setMatrixAt(index, this.anchorMatrix);
    });

    for (const mesh of this.anchorMeshes) mesh.instanceMatrix.needsUpdate = true;
  }

  private updateJourneyAnchorPulse(elapsed: number): void {
    const halo = this.anchorMeshes[1];
    if (!halo) return;

    for (let index = 0; index < ENVIRONMENT_IDS.length; index += 1) {
      const position = this.anchorPositions[index];
      if (!position) continue;
      const pulse = 0.88 + 0.18 * (0.5 + 0.5 * Math.sin(elapsed * 1.8 + index * 1.4));
      this.anchorScale.setScalar(pulse);
      this.anchorMatrix.compose(position, this.anchorQuaternion, this.anchorScale);
      halo.setMatrixAt(index, this.anchorMatrix);
    }
    halo.instanceMatrix.needsUpdate = true;
  }

  private updateBackdropFraming(): void {
    const depth = this.camera.position.z - this.backdrop.object3d.position.z;
    const visibleHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.backdrop.object3d.scale.set(
      (visibleHeight * this.camera.aspect) / 2,
      visibleHeight / 2,
      1,
    );
  }
}

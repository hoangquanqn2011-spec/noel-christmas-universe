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
  WorldSnapshot,
} from '@/contracts';
import { NEUTRAL_GESTURE_CONTROL } from '@/contracts';
import { getQualityTier } from '@/config/quality';
import { EnvironmentMixer } from '@/features/environments/EnvironmentMixer';
import { ParticleEngine } from '@/features/particles/ParticleEngine';
import { WinterWorld } from '@/features/world/WinterWorld';
import { FrameMonitor } from '@/shared/FrameMonitor';
import { clamp } from '@/shared/math';
import type { Disposable } from '@/shared/ResourceRegistry';
import { Backdrop } from './Backdrop';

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

export class Runtime implements Disposable {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly skyScene = new THREE.Scene();
  private readonly stageScene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  private readonly environment: EnvironmentMixer;
  private readonly backdrop: Backdrop;
  private readonly particles: ParticleEngine;
  private readonly world: WinterWorld;
  private readonly monitor = new FrameMonitor();
  private readonly pointer = new THREE.Vector2();
  private pointerStrength = 0;
  private burst = 0;
  private scale = 1;
  private rotation = 0;
  private readonly resizeObserver: ResizeObserver;
  private quality: QualitySnapshot;
  private reducedMotion: boolean;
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
      depth: true,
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

    this.particles = new ParticleEngine({
      renderer: this.renderer,
      quality: this.quality,
      capabilities: options.capabilities,
      reducedMotion: this.reducedMotion,
      initialState: options.initialState,
    });
    this.particles.setEnvironmentGrade(this.environment.frame.particles);

    this.world = new WinterWorld({
      quality: this.quality,
      reducedMotion: this.reducedMotion,
    });
    this.world.setEnvironment(this.environment.frame);

    this.skyScene.add(this.backdrop.object3d);
    this.stageScene.add(this.particles.object3d);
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
    this.world.setQuality(quality);
    this.resize();
  }

  setParticleState(state: ParticleStateId): void {
    this.particles.setState(state);
  }

  setEnvironment(environment: EnvironmentId): void {
    this.environment.setEnvironment(environment, this.reducedMotion);
    this.applyEnvironment();
  }

  getEnvironmentSnapshot(): EnvironmentSnapshot {
    return this.environment.snapshot();
  }

  getParticleSnapshot(): ParticleEngineSnapshot {
    return this.particles.snapshot();
  }

  getWorldSnapshot(): WorldSnapshot {
    return this.world.snapshot();
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;

    this.reducedMotion = reduced;
    this.backdrop.setReducedMotion(reduced);
    this.particles.setReducedMotion(reduced);
    this.world.setReducedMotion(reduced);

    if (reduced) {
      this.pointer.set(0, 0);
      this.pointerStrength = 0;
      this.burst = 0;
      this.scale = 1;
      this.rotation = 0;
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

    this.camera.left = -aspect;
    this.camera.right = aspect;
    this.camera.top = 1;
    this.camera.bottom = -1;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.backdrop.setResolution(width * pixelRatio, height * pixelRatio);
    this.particles.setViewport(aspect, height);
    this.world.setViewport(aspect, pixelRatio);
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
    );
    this.backdrop.setTime(this.elapsed);
    this.backdrop.setPointer(this.pointer.x, this.pointer.y);
    this.world.update(delta, this.elapsed, control);

    // Three ordered passes: the shader sky, the perspective clearing with a
    // real depth buffer, then the additive particle instrument on top. The
    // depth buffer is cleared between the world and the stage so the particles
    // never test against the ground or the pines.
    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.skyScene, this.camera);
    this.renderer.render(this.world.scene, this.world.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.stageScene, this.camera);
    this.renderer.autoClear = true;

    this.perfElapsed += delta;
    if (this.perfElapsed >= PERF_INTERVAL_SECONDS) {
      this.perfElapsed = 0;
      this.emitPerf();
    }

    this.raf = requestAnimationFrame(this.frame);
  };

  private applyEnvironment(): void {
    this.backdrop.applyEnvironment(this.environment.frame);
    this.particles.setEnvironmentGrade(this.environment.frame.particles);
    this.world.setEnvironment(this.environment.frame);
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

    this.stageScene.remove(this.particles.object3d);
    this.particles.dispose();
    this.skyScene.remove(this.backdrop.object3d);
    this.backdrop.dispose();
    this.world.dispose();
    this.renderer.dispose();
  }
}

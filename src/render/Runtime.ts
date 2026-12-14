import * as THREE from 'three';
import type {
  AtelierAnchor,
  AtelierSnapshot,
  AtelierTargetId,
  Capabilities,
  GestureControl,
  GiftId,
  HandTrack,
  PassageSnapshot,
  PerfSample,
  QualitySnapshot,
} from '@/contracts';
import { NEUTRAL_GESTURE_CONTROL } from '@/contracts';
import { getQualityTier } from '@/config/quality';
import { AtelierScene } from '@/features/atelier/AtelierScene';
import { FrameMonitor } from '@/shared/FrameMonitor';
import type { Disposable } from '@/shared/ResourceRegistry';

export interface RuntimeOptions {
  readonly canvas: HTMLCanvasElement;
  readonly quality: QualitySnapshot;
  readonly capabilities: Capabilities;
  readonly reducedMotion: boolean;
  readonly onPerf: (sample: PerfSample) => void;
  readonly onContextLost: () => void;
  readonly onContextRestored: () => void;
  readonly onHover: (gift: GiftId | null) => void;
  readonly onSelect: (target: AtelierTargetId | null) => void;
  readonly onAnchors: (anchors: readonly AtelierAnchor[]) => void;
  readonly onPassage: (passage: PassageSnapshot) => void;
  /** Optional merged pointer/gesture control, sampled once per frame. */
  readonly gesture?: (nowMs: number) => GestureControl;
}

const PERF_INTERVAL_SECONDS = 0.5;
const NO_HANDS: readonly HandTrack[] = [];

/**
 * Owns the WebGL renderer, the frame loop and the authored Atelier scene.
 * Quality changes rebuild the scene but keep the GL context and canvas.
 */
export class Runtime implements Disposable {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly monitor = new FrameMonitor();
  private readonly resizeObserver: ResizeObserver;
  private scene: AtelierScene;
  private quality: QualitySnapshot;
  private reducedMotion: boolean;
  private running = false;
  private disposed = false;
  private raf = 0;
  private lastFrame = 0;
  private elapsed = 0;
  private perfElapsed = 0;
  private gesture: GestureControl = NEUTRAL_GESTURE_CONTROL;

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
    this.renderer.setClearColor(0x030407, 1);
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // AgX rolls the warm fairy lights and the moonlit snow off the top end
    // without the orange skew ACES gives a night scene. The grade pass still
    // owns the print look.
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.24;

    this.scene = this.createScene();

    this.resizeObserver = new ResizeObserver(() => {
      this.scene.resize();
    });
    this.resizeObserver.observe(options.canvas);

    options.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    options.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene.resize();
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
    if (quality.tier === this.quality.tier) {
      this.quality = quality;
      return;
    }

    this.quality = quality;
    const selected = this.scene.getSnapshot().selected;
    this.scene.dispose();
    this.scene = this.createScene();
    // A quality change rebuilds the scene but must not replay a journey the
    // viewer has already finished.
    this.scene.select(selected, false, selected !== null && selected !== 'star');
    this.scene.resize();
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;
    this.scene.setReducedMotion(reduced);
  }

  setGesture(control: GestureControl): void {
    this.gesture = control;
  }

  select(target: AtelierTargetId | null, announce = true): void {
    this.scene.select(target, announce);
  }

  holdPassage(hold: boolean): void {
    this.scene.holdPassage(hold);
  }

  /** End the active Gift Passage early and surface its message. */
  skipPassage(): void {
    this.scene.skipPassage();
  }

  resetIntro(): void {
    this.scene.resetIntro();
  }

  getSnapshot(): AtelierSnapshot {
    return this.scene.getSnapshot();
  }

  getPixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  dispose(): void {
    if (this.disposed) return;

    this.disposed = true;
    this.stop();
    this.resizeObserver.disconnect();
    this.options.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.options.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.scene.dispose();
    this.renderer.dispose();
  }

  private createScene(): AtelierScene {
    return new AtelierScene({
      renderer: this.renderer,
      capabilities: this.options.capabilities,
      tier: this.quality.tier,
      reducedMotion: this.reducedMotion,
      onHover: this.options.onHover,
      onSelect: this.options.onSelect,
      onAnchors: this.options.onAnchors,
      onPassage: this.options.onPassage,
    });
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.stop();
    this.options.onContextLost();
  };

  private readonly handleContextRestored = (): void => {
    this.scene.rebuildEnvironment();
    this.scene.resize();
    this.start();
    this.options.onContextRestored();
  };

  private readonly frame = (now: number): void => {
    if (!this.running) return;

    const delta = Math.min(Math.max((now - this.lastFrame) / 1000, 0), 0.05);
    this.lastFrame = now;
    this.monitor.add(delta * 1000);

    this.gesture = this.options.gesture?.(now) ?? NEUTRAL_GESTURE_CONTROL;
    this.elapsed += delta;
    this.scene.setPresence(this.gesture.strength);
    this.scene.setHands(this.gesture.hands ?? NO_HANDS);
    this.scene.update(delta, this.elapsed);

    this.perfElapsed += delta;
    if (this.perfElapsed >= PERF_INTERVAL_SECONDS) {
      this.perfElapsed = 0;
      this.emitPerf();
    }

    this.raf = requestAnimationFrame(this.frame);
  };

  private emitPerf(): void {
    const stats = this.monitor.snapshot();
    const scene = this.scene.getSnapshot();

    this.options.onPerf({
      fps: stats.fps,
      frameMs: stats.frameMs,
      p95FrameMs: stats.p95FrameMs,
      drawCalls: scene.drawCalls,
      points: this.renderer.info.render.points,
      triangles: scene.triangles,
      tier: this.quality.tier,
      focusDistance: scene.focusDistance,
    });
  }
}

// Keep the tier spec reachable for tooling that reports the active DPR cap.
export const getRuntimeDprCap = (quality: QualitySnapshot): number =>
  getQualityTier(quality.tier).dprCap;

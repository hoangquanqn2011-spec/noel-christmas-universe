import * as THREE from 'three';
import type {
  AtelierAnchor,
  AtelierSnapshot,
  AtelierTargetId,
  Capabilities,
  GestureControl,
  GiftId,
  GovernorDecision,
  GovernorSample,
  GovernorSnapshot,
  HandTrack,
  PassageSnapshot,
  PerfSample,
  QualitySnapshot,
} from '@/contracts';
import { NEUTRAL_GESTURE_CONTROL } from '@/contracts';
import { availableTiers, getQualityTier } from '@/config/quality';
import { AtelierScene } from '@/features/atelier/AtelierScene';
import { FrameMonitor } from '@/shared/FrameMonitor';
import type { Disposable } from '@/shared/ResourceRegistry';
import { QualityGovernor } from './QualityGovernor';

export interface RuntimeOptions {
  readonly canvas: HTMLCanvasElement;
  readonly quality: QualitySnapshot;
  readonly capabilities: Capabilities;
  readonly reducedMotion: boolean;
  readonly onPerf: (sample: PerfSample) => void;
  readonly onGovernor?: (snapshot: GovernorSnapshot) => void;
  /** Fired when the governor steps the effective tier in auto mode. */
  readonly onAutoTier?: (quality: QualitySnapshot) => void;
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
 * The quality governor adapts render scale (and auto tiers) from frame stats.
 */
export class Runtime implements Disposable {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly monitor = new FrameMonitor();
  private readonly governor: QualityGovernor;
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
    this.governor = new QualityGovernor({
      mode: options.quality.mode,
      tier: options.quality.tier,
      supportedTiers: availableTiers(options.capabilities),
    });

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
    const previousMode = this.quality.mode;
    const previousTier = this.quality.tier;
    this.quality = quality;

    if (quality.mode === previousMode && quality.tier === previousTier) {
      return;
    }

    // A user-selected quality resets the governor: manual selections start at
    // full resolution and auto starts from its recommended ceiling.
    this.governor.reset({
      mode: quality.mode,
      tier: quality.tier,
      supportedTiers: availableTiers(this.options.capabilities),
    });

    if (quality.tier !== previousTier) {
      this.rebuildScene();
    } else {
      this.scene.setRenderScale(this.governor.snapshot().scale);
      this.monitor.reset();
      this.perfElapsed = 0;
    }

    this.options.onGovernor?.(this.governor.snapshot());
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

  getGovernor(): GovernorSnapshot {
    return this.governor.snapshot();
  }

  /**
   * Debug/QA entry point: feeds synthetic frame samples through the same
   * governor path used by the frame loop. No sample is persisted.
   */
  injectPerf(samples: readonly GovernorSample[]): GovernorSnapshot {
    for (const sample of samples) {
      const decision = this.governor.observe(sample, {
        allowTierChange: this.isTierChangeAllowed(),
      });
      if (decision.changed) this.applyGovernorDecision(decision);
    }
    return this.governor.snapshot();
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

  private rebuildScene(): void {
    const selected = this.scene.getSnapshot().selected;
    this.scene.dispose();
    this.scene = this.createScene();
    // A quality change rebuilds the scene but must not replay a journey the
    // viewer has already finished. Tier changes are vetoed mid-passage.
    this.scene.select(selected, false, selected !== null && selected !== 'star');
    this.scene.setRenderScale(this.governor.snapshot().scale);
    this.scene.resize();
    this.monitor.reset();
    this.perfElapsed = 0;
  }

  private isTierChangeAllowed(): boolean {
    const phase = this.scene.getSnapshot().passage.phase;
    return phase === 'idle' || phase === 'arrived';
  }

  private applyGovernorDecision(decision: GovernorDecision): void {
    if (decision.action === 'scale-down' || decision.action === 'scale-up') {
      this.scene.setRenderScale(decision.snapshot.scale);
    } else if (decision.action === 'tier-down' || decision.action === 'tier-up') {
      const tier = decision.snapshot.tier;
      this.quality = {
        mode: this.quality.mode,
        tier,
        maxParticles: getQualityTier(tier).maxParticles,
      };
      this.rebuildScene();
      this.options.onAutoTier?.(this.quality);
    }

    this.options.onGovernor?.(decision.snapshot);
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
    const decision = this.governor.observe(
      { fps: stats.fps, p95FrameMs: stats.p95FrameMs },
      { allowTierChange: this.isTierChangeAllowed() },
    );
    if (decision.changed) this.applyGovernorDecision(decision);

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

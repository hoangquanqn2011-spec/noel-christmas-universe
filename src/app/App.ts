import type {
  AppEventMap,
  CameraSnapshot,
  Capabilities,
  DebugSnapshot,
  EnvironmentId,
  GestureControl,
  GestureSnapshot,
  HandFrame,
  HandFeatures,
  Locale,
  MotionPreference,
  ParticleStateId,
  PerfSample,
  QualityMode,
  QualitySnapshot,
  QualityTier,
  Settings,
} from '@/contracts';
import {
  ENVIRONMENT_IDS,
  IDLE_CAMERA_SNAPSHOT,
  IDLE_GESTURE_SNAPSHOT,
  NEUTRAL_GESTURE_CONTROL,
  PARTICLE_STATE_IDS,
} from '@/contracts';
import { getQualityTier, QUALITY_LABELS, resolveQuality } from '@/config/quality';
import { VISION_FPS } from '@/config/vision';
import { detectCapabilities } from '@/core/capabilities';
import { createBrowserStorage, SettingsStore } from '@/core/settings-store';
import { CameraManager } from '@/features/camera/CameraManager';
import { FeatureExtractor } from '@/features/gestures/FeatureExtractor';
import { GestureStateMachine } from '@/features/gestures/GestureStateMachine';
import { InputRouter } from '@/features/input/InputRouter';
import { AssetValidator } from '@/features/vision/AssetValidator';
import { HandTracker } from '@/features/vision/HandTracker';
import { JourneyStateMachine, type JourneyCommand } from '@/journey/JourneyStateMachine';
import { JourneyOverlay } from '@/journey/JourneyOverlay';
import { t } from '@/i18n';
import { Runtime } from '@/render/Runtime';
import { EventBus } from '@/shared/EventBus';
import { UI, type UIState } from '@/ui/UI';

export class App {
  private readonly bus = new EventBus<AppEventMap>();
  private readonly capabilities: Capabilities;
  private readonly store: SettingsStore;
  private readonly ui: UI;
  private readonly assetValidator = new AssetValidator();
  private readonly inputRouter: InputRouter;
  private readonly featureExtractor = new FeatureExtractor();
  private readonly handFeatures: HandFeatures[] = [];
  private readonly gestureMachine = new GestureStateMachine();
  private readonly journey = new JourneyStateMachine();
  private readonly journeyOverlay: JourneyOverlay;
  private camera: CameraManager | null = null;
  private handTracker: HandTracker | null = null;
  private gesture: GestureControl = NEUTRAL_GESTURE_CONTROL;
  private gestureSnapshot: GestureSnapshot = IDLE_GESTURE_SNAPSHOT;
  private trackerErrorShown = false;
  private readonly mediaQuery: MediaQueryList | null;
  private runtime: Runtime | null = null;
  private quality: QualitySnapshot;
  private perf: PerfSample | null = null;
  private ready = false;
  private lastLocale: Locale;
  private lastMotion: MotionPreference;
  private lastQualityTier: QualityTier;
  private lastEnvironment: EnvironmentId;
  private lastJourneyFrameAt: number | null = null;
  private particleState: ParticleStateId = 'tree';

  constructor(root: HTMLElement) {
    this.capabilities = detectCapabilities();
    this.store = new SettingsStore(createBrowserStorage(), this.capabilities.prefersReducedMotion);

    const requested = this.store.get().quality;
    const initialQuality = resolveQuality(requested, this.capabilities);
    if (requested !== 'auto' && initialQuality.tier !== requested) {
      this.store.update({ quality: initialQuality.tier });
    }
    this.quality = resolveQuality(this.store.get().quality, this.capabilities);
    this.lastLocale = this.store.get().locale;
    this.lastMotion = this.store.get().motion;
    this.lastQualityTier = this.quality.tier;
    this.lastEnvironment = this.store.get().environment;

    this.mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.mediaQuery?.addEventListener('change', this.handleSystemMotionChange);

    this.inputRouter = new InputRouter({
      enabled: () => this.store.resolvedMotion() === 'full',
    });

    this.ui = new UI(root, this.uiState(), {
      onEnter: () => this.dismissIntro(),
      onLocaleChange: (locale) => this.setLocale(locale),
      onMotionChange: (motion) => this.setMotion(motion),
      onParticleStateChange: (state) => this.setParticleState(state),
      onEnvironmentChange: (environment) => this.setEnvironment(environment),
      onJourneyModeToggle: () => this.toggleJourneyMode(),
      onQualityChange: (quality) => this.setQuality(quality),
      onPerfToggle: (showPerf) => this.setShowPerf(showPerf),
      onSettingsOpen: () => {
        this.bus.emit('settings:open', true);
      },
      onSettingsClose: () => {
        this.bus.emit('settings:open', false);
      },
      onCameraToggle: () => {
        void this.toggleCamera();
      },
      onCameraCancel: () => this.cancelCamera(),
      onCameraStop: () => this.stopCamera(),
    });

    this.journeyOverlay = new JourneyOverlay(root, {
      onWorldSelect: (world) =>
        this.runJourneyAction(() => this.journey.selectWorld(world, performance.now())),
      onWarp: () => this.runJourneyAction(() => this.journey.openPortal(performance.now())),
      onReveal: () => this.runJourneyAction(() => this.journey.revealMessage()),
      onFocusMessage: () => {
        this.journey.focusMessage();
        this.syncJourneyUI();
      },
      onNextWorld: () =>
        this.runJourneyAction(() => this.journey.advanceToNextWorld(performance.now())),
      onFinale: () =>
        this.runJourneyAction(() =>
          this.journey.enterFinale(performance.now(), this.store.resolvedMotion() === 'reduce'),
        ),
      onBackToTree: () => this.runJourneyAction(() => this.journey.returnToTree()),
      onSandbox: () => this.runJourneyAction(() => this.journey.enterSandbox()),
    });

    this.camera = new CameraManager({
      video: this.ui.cameraSource,
      validator: this.assetValidator,
      onChange: (snapshot) => {
        this.handleCameraChange(snapshot);
      },
    });
    this.ui.update(this.uiState());

    window.addEventListener('pagehide', this.handlePageHide, { once: true });
  }

  start(): void {
    if (this.ready) return;

    if (this.capabilities.webgl2) {
      const canvas = document.getElementById('scene');
      if (canvas instanceof HTMLCanvasElement) {
        try {
          this.runtime = new Runtime({
            canvas,
            quality: this.quality,
            capabilities: this.capabilities,
            reducedMotion: this.store.resolvedMotion() === 'reduce',
            initialState: this.particleState,
            initialEnvironment: this.store.get().environment,
            onPerf: this.handlePerf,
            onContextLost: this.handleContextLost,
            onContextRestored: this.handleContextRestored,
            gesture: (nowMs) => this.sampleGesture(nowMs),
          });
          this.runtime.start();

          if (!this.runtime.getParticleSnapshot().supported) {
            this.ui.toast(t(this.store.get().locale, 'toast.particlesUnsupported'), 'warning');
          }
        } catch (error) {
          console.error('Unable to start the WebGL2 runtime.', error);
          this.runtime = null;
        }
      }
    }

    if (!this.runtime) {
      this.ui.showFallback();
    }

    this.ready = true;
    document.documentElement.dataset.ready = 'true';
    document.documentElement.dataset.webgl = this.capabilities.webgl2 ? 'on' : 'off';
    this.ui.setPerfVisible(this.store.get().showPerf);
    this.bus.emit('app:ready', undefined);
  }

  dismissIntro(): void {
    if (!this.ui.isIntroVisible) return;

    this.ui.hideIntro();
    this.bus.emit('intro:dismissed', undefined);
  }

  setLocale(locale: Locale): void {
    if (locale !== 'vi' && locale !== 'en') return;

    const settings = this.store.setLocale(locale);
    this.applySettings(settings);

    if (!this.ui.isIntroVisible) {
      this.ui.toast(t(settings.locale, 'settings.languageChanged'), 'success');
    }
  }

  setMotion(motion: MotionPreference): void {
    const settings = this.store.setMotion(motion);
    this.applySettings(settings);
  }

  setQuality(mode: QualityMode): void {
    const resolved = resolveQuality(mode, this.capabilities);
    const fallback = mode !== 'auto' && resolved.tier !== mode;
    const settings = this.store.setQuality(fallback ? resolved.tier : mode);
    this.applySettings(settings);

    if (fallback) {
      this.ui.toast(
        t(settings.locale, 'toast.qualityFallback', {
          tier: QUALITY_LABELS[resolved.tier],
        }),
        'warning',
      );
    }
  }

  setShowPerf(showPerf: boolean): void {
    const settings = this.store.setShowPerf(showPerf);
    this.applySettings(settings);
  }

  setParticleState(state: ParticleStateId): void {
    if (!PARTICLE_STATE_IDS.includes(state)) return;

    this.particleState = state;
    this.runtime?.setParticleState(state);
    this.ui.update(this.uiState());
    this.bus.emit('particle:state-changed', state);
  }

  setEnvironment(environment: EnvironmentId): void {
    if (!ENVIRONMENT_IDS.includes(environment)) return;

    const settings = this.store.setEnvironment(environment);
    this.applySettings(settings);
  }

  openSettings(): void {
    this.ui.openSettings();
  }

  closeSettings(): void {
    this.ui.closeSettings();
  }

  async toggleCamera(): Promise<void> {
    const camera = this.camera;
    if (!camera) return;

    const { status } = camera.snapshot;

    if (status === 'active') {
      camera.stop('user');
      return;
    }
    if (status === 'requesting') return;
    if (status === 'consent') {
      await camera.start({ assetsChecked: true });
      return;
    }

    const assets = await this.assetValidator.validate();
    if (!assets.ok) {
      this.ui.toast(t(this.store.get().locale, 'camera.assetsMissing'), 'warning');
      return;
    }

    camera.requestConsent();
  }

  cancelCamera(): void {
    this.camera?.declineConsent();
  }

  stopCamera(): void {
    this.camera?.stop('user');
  }

  getCameraSnapshot(): CameraSnapshot {
    return this.camera?.snapshot ?? IDLE_CAMERA_SNAPSHOT;
  }

  getGestureSnapshot(): GestureSnapshot {
    return this.gestureSnapshot;
  }

  getGestureControl(): GestureControl {
    return this.gesture;
  }

  getRoutedGesture(): GestureControl {
    return this.inputRouter.current;
  }

  /**
   * Debug/QA entry point: feeds synthetic landmarks through the same feature,
   * gesture and router pipeline as the camera. No frame is stored or uploaded.
   */
  injectHands(frames: HandFrame[], timestampMs = performance.now()): void {
    if (!this.runtime) return;
    this.handleHandFrames(frames, timestampMs);
  }

  getSnapshot(): DebugSnapshot {
    const settings = this.store.get();

    return {
      ready: this.ready,
      webglAvailable: this.runtime !== null,
      locale: settings.locale,
      motion: settings.motion,
      quality: this.quality,
      perf: this.perf,
      introVisible: this.ui.isIntroVisible,
      capabilities: this.capabilities,
      environment: this.runtime?.getEnvironmentSnapshot() ?? {
        id: this.store.get().environment,
        fromId: null,
        progress: 1,
      },
      particles: this.runtime?.getParticleSnapshot() ?? null,
      camera: this.getCameraSnapshot(),
      gesture: this.gestureSnapshot,
    };
  }

  dispose(): void {
    this.mediaQuery?.removeEventListener('change', this.handleSystemMotionChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    this.runtime?.dispose();
    this.runtime = null;
    this.handTracker?.dispose();
    this.handTracker = null;
    this.camera?.dispose();
    this.camera = null;
    this.inputRouter.dispose();
    this.journeyOverlay.dispose();
    this.ui.dispose();
    this.bus.clear();
  }

  private handleCameraChange(snapshot: CameraSnapshot): void {
    this.ui.update(this.uiState());

    if (snapshot.status === 'active') {
      void this.startHandTracker();
      return;
    }

    if (
      snapshot.status === 'idle' ||
      snapshot.status === 'stopped' ||
      snapshot.status === 'denied' ||
      snapshot.status === 'error'
    ) {
      this.stopHandTracker();
    }
  }

  private async startHandTracker(): Promise<void> {
    if (this.handTracker || !this.runtime) return;
    if (this.store.resolvedMotion() !== 'full') return;

    const tracker = new HandTracker({
      video: this.ui.cameraSource,
      fps: VISION_FPS[this.quality.tier],
      onFrames: (frames, timestampMs) => {
        this.handleHandFrames(frames, timestampMs);
      },
      onSnapshot: (snapshot) => {
        this.handleTrackerSnapshot(snapshot);
      },
    });

    this.handTracker = tracker;
    await tracker.start();

    if (this.handTracker !== tracker) {
      tracker.dispose();
    }
  }

  private stopHandTracker(): void {
    const tracker = this.handTracker;
    this.handTracker = null;

    if (tracker) {
      tracker.dispose();
    }

    this.featureExtractor.reset();
    this.gestureMachine.reset();
    this.gesture = NEUTRAL_GESTURE_CONTROL;
    this.inputRouter.reset();
    this.gestureSnapshot = { ...IDLE_GESTURE_SNAPSHOT };
    this.trackerErrorShown = false;
    this.ui.update(this.uiState());
  }

  private handleHandFrames(frames: HandFrame[], timestampMs: number): void {
    if (!this.runtime) return;

    const previousHands = this.gestureSnapshot.hands;
    this.featureExtractor.pushInto(frames, timestampMs, this.handFeatures);
    this.gesture = this.gestureMachine.update(this.handFeatures, timestampMs);
    this.inputRouter.setGesture(this.gesture, performance.now());
    this.runJourneyAction(
      () => this.journey.handleGesture(this.handFeatures, this.gesture, timestampMs),
      false,
    );

    // Keep the debug snapshot current without touching the DOM at 30 Hz.
    this.gestureSnapshot = {
      ...this.gestureSnapshot,
      hands: frames.length,
      confidence: this.gesture.confidence,
      source: this.gesture.source,
    };

    if (previousHands > 0 !== frames.length > 0) {
      this.ui.update(this.uiState());
    }
  }

  private handleTrackerSnapshot(snapshot: GestureSnapshot): void {
    const next: GestureSnapshot = {
      ...snapshot,
      confidence: this.gesture.confidence,
      source: this.gesture.source,
    };
    const changed =
      next.tracker !== this.gestureSnapshot.tracker ||
      next.delegate !== this.gestureSnapshot.delegate ||
      next.hands !== this.gestureSnapshot.hands ||
      next.error !== this.gestureSnapshot.error;

    this.gestureSnapshot = next;
    if (!changed) return;

    this.ui.update(this.uiState());

    if (next.tracker === 'error') {
      if (!this.trackerErrorShown) {
        this.trackerErrorShown = true;
        this.ui.toast(t(this.store.get().locale, 'camera.trackerError'), 'warning');
      }
      // The camera and every fallback input stay usable. The user can stop and
      // restart the camera to retry the model, or keep using pointer/keyboard.
    } else if (next.tracker === 'ready') {
      this.trackerErrorShown = false;
    }
  }

  private applySettings(settings: Settings): void {
    const previousLocale = this.lastLocale;
    const previousMotion = this.lastMotion;
    const previousTier = this.lastQualityTier;
    const previousEnvironment = this.lastEnvironment;
    const nextQuality = resolveQuality(settings.quality, this.capabilities);

    if (settings.quality !== 'auto' && nextQuality.tier !== settings.quality) {
      this.store.update({ quality: nextQuality.tier });
    }

    this.quality = nextQuality;
    this.runtime?.setQuality(nextQuality);
    const reducedMotion = this.store.resolvedMotion() === 'reduce';
    this.runtime?.setReducedMotion(reducedMotion);
    this.journeyOverlay.render(this.journey.snapshot, settings.locale);
    this.runtime?.setEnvironment(settings.environment);

    if (nextQuality.tier !== previousTier) {
      this.handTracker?.setFps(VISION_FPS[nextQuality.tier]);
    }

    if (reducedMotion) {
      this.inputRouter.reset();
      this.stopHandTracker();
    } else if (this.camera?.snapshot.status === 'active') {
      void this.startHandTracker();
    }

    this.ui.update(this.uiState());
    this.ui.setPerfVisible(this.store.get().showPerf);

    if (settings.locale !== previousLocale) {
      this.bus.emit('locale:changed', settings.locale);
    }
    if (settings.motion !== previousMotion) {
      this.bus.emit('motion:changed', settings.motion);
    }
    if (nextQuality.tier !== previousTier) {
      this.bus.emit('quality:changed', nextQuality);
    }
    if (settings.environment !== previousEnvironment) {
      this.bus.emit('environment:changed', settings.environment);
    }

    this.lastLocale = settings.locale;
    this.lastMotion = settings.motion;
    this.lastQualityTier = nextQuality.tier;
    this.lastEnvironment = settings.environment;
  }

  private uiState(): UIState {
    const settings = this.store.get();

    return {
      locale: settings.locale,
      settings,
      quality: this.quality,
      capabilities: this.capabilities,
      resolvedMotion: this.store.resolvedMotion(),
      particleState: this.particleState,
      environment: settings.environment,
      journeyMode: this.journey.snapshot.stage !== 'SANDBOX',
      journeyProgress: this.journey.snapshot.completedWorlds.length,
      camera: this.getCameraSnapshot(),
      gesture: this.gestureSnapshot,
    };
  }

  private readonly handlePerf = (sample: PerfSample): void => {
    this.perf = sample;
    this.ui.setPerf(
      sample,
      this.quality,
      this.runtime?.getPixelRatio() ?? getQualityTier(this.quality.tier).dprCap,
    );
    this.bus.emit('perf:sample', sample);
  };

  private readonly handleContextLost = (): void => {
    this.camera?.stop('context-lost');
    this.ui.toast(t(this.store.get().locale, 'toast.contextLost'), 'warning');
    this.bus.emit('context:lost', undefined);
  };

  private readonly handleContextRestored = (): void => {
    this.ui.toast(t(this.store.get().locale, 'toast.contextRestored'), 'success');
    this.bus.emit('context:restored', undefined);
  };

  private readonly handleSystemMotionChange = (event: MediaQueryListEvent): void => {
    this.store.setSystemPrefersReducedMotion(event.matches);
    this.applySettings(this.store.get());
  };

  private readonly handlePageHide = (): void => {
    this.dispose();
  };

  private toggleJourneyMode(): void {
    const commands =
      this.journey.snapshot.stage === 'SANDBOX'
        ? this.journey.start()
        : this.journey.enterSandbox();
    this.runJourneyAction(() => commands);
  }

  private runJourneyAction(action: () => JourneyCommand[] | void, lockInput = true): void {
    if (lockInput) this.inputRouter.lock('pointer');

    const previousStage = this.journey.snapshot.stage;
    const commands = action() ?? [];
    this.applyJourneyCommands(commands);

    if (commands.length > 0 || previousStage !== this.journey.snapshot.stage) {
      this.syncJourneyUI();
    }
  }

  private applyJourneyCommands(commands: readonly JourneyCommand[]): void {
    for (const command of commands) {
      switch (command.type) {
        case 'environment':
          this.setEnvironment(command.world);
          break;
        case 'formation':
          this.setParticleState(command.state);
          break;
        case 'finale-palette':
          this.runtime?.setFinalePalette(command.enabled);
          break;
        case 'dual-hand-conductor':
          this.gestureMachine.setDualHandConductorUnlocked(command.enabled);
          break;
      }
    }
  }

  private sampleGesture(nowMs: number): GestureControl {
    const control = this.inputRouter.sample(nowMs);
    const previous = this.journey.snapshot;
    const previousFrameAt = this.lastJourneyFrameAt;
    this.lastJourneyFrameAt = nowMs;
    const delta =
      previousFrameAt === null
        ? 1 / 60
        : Math.max(0, Math.min(0.05, (nowMs - previousFrameAt) / 1000));
    const commands = this.journey.tick(nowMs, this.store.resolvedMotion() === 'reduce');
    this.journey.updateMessageClarity(control, delta);
    const snapshot = this.journey.snapshot;
    this.applyJourneyCommands(commands);
    this.runtime?.setJourneyScene(snapshot, control);

    if (
      commands.length > 0 ||
      previous.stage !== snapshot.stage ||
      previous.finaleComplete !== snapshot.finaleComplete
    ) {
      this.syncJourneyUI();
    } else {
      this.journeyOverlay.setProgress(snapshot.warpProgress);
      this.journeyOverlay.setClarity(snapshot.messageClarity);
    }

    return control;
  }

  private syncJourneyUI(): void {
    const snapshot = this.journey.snapshot;
    this.journeyOverlay.render(snapshot, this.store.get().locale);
    this.runtime?.setJourneyScene(snapshot, this.inputRouter.current);
    this.ui.update(this.uiState());
  }
}

import type {
  AppEventMap,
  AtelierAnchor,
  AtelierTargetId,
  AudioSnapshot,
  CameraSnapshot,
  Capabilities,
  DebugSnapshot,
  GestureControl,
  GestureSnapshot,
  GiftId,
  GovernorSample,
  GovernorSnapshot,
  HandCameraSnapshot,
  HandFrame,
  Locale,
  MotionPreference,
  PassageSnapshot,
  PerfSample,
  PwaSnapshot,
  QualityMode,
  QualitySnapshot,
  QualityTier,
  Settings,
  Unsubscribe,
} from '@/contracts';
import {
  ATELIER_TARGET_IDS,
  IDLE_CAMERA_SNAPSHOT,
  IDLE_GESTURE_SNAPSHOT,
  IDLE_GRAB_SNAPSHOT,
  IDLE_PASSAGE_SNAPSHOT,
  IDLE_RENDERER_MEMORY_SNAPSHOT,
  IDLE_WORLD_SNAPSHOT,
  NEUTRAL_GESTURE_CONTROL,
  PROCEDURAL_REALIS_SNAPSHOT,
  isAtelierTarget,
} from '@/contracts';
import { getQualityTier, QUALITY_LABELS, resolveQuality } from '@/config/quality';
import { PwaController } from '@/app/pwa';
import { VISION_FPS } from '@/config/vision';
import { detectCapabilities } from '@/core/capabilities';
import { createBrowserStorage, SettingsStore } from '@/core/settings-store';
import { isWorldComplete, VisitStore } from '@/core/visit-store';
import { AudioEngine } from '@/features/audio/AudioEngine';
import { CameraManager } from '@/features/camera/CameraManager';
import { FeatureExtractor } from '@/features/gestures/FeatureExtractor';
import { GestureStateMachine } from '@/features/gestures/GestureStateMachine';
import { InputRouter } from '@/features/input/InputRouter';
import { AssetValidator } from '@/features/vision/AssetValidator';
import { HandTracker } from '@/features/vision/HandTracker';
import { t } from '@/i18n';
import { initialGovernorSnapshot } from '@/render/QualityGovernor';
import { Runtime } from '@/render/Runtime';
import { EventBus } from '@/shared/EventBus';
import { UI, type UIState } from '@/ui/UI';

/** Read `?gift=ember` or `#gift=ember` / `#ember` from a shared link. */
const readDeepLink = (): AtelierTargetId | null => {
  try {
    const url = new URL(window.location.href);
    const query = url.searchParams.get('gift');
    const hash = url.hash.replace(/^#/, '');
    const hashGift = hash.startsWith('gift=') ? hash.slice('gift='.length) : hash;

    for (const candidate of [query, hashGift]) {
      if (candidate && isAtelierTarget(candidate)) return candidate;
    }
  } catch {
    // A malformed URL must never stop the app from booting.
  }

  return null;
};

export class App {
  private readonly bus = new EventBus<AppEventMap>();
  private readonly capabilities: Capabilities;
  private readonly store: SettingsStore;
  private readonly visits: VisitStore;
  private readonly ui: UI;
  private readonly audio: AudioEngine;
  private readonly pwa: PwaController;
  private pwaSnapshot: PwaSnapshot;
  private readonly subscriptions: Unsubscribe[] = [];
  private readonly assetValidator = new AssetValidator();
  private readonly inputRouter: InputRouter;
  private readonly featureExtractor = new FeatureExtractor();
  private readonly gestureMachine = new GestureStateMachine();
  private camera: CameraManager | null = null;
  private handTracker: HandTracker | null = null;
  private gesture: GestureControl = NEUTRAL_GESTURE_CONTROL;
  private gestureSnapshot: GestureSnapshot = IDLE_GESTURE_SNAPSHOT;
  private trackerErrorShown = false;
  private readonly mediaQuery: MediaQueryList | null;
  private runtime: Runtime | null = null;
  private quality: QualitySnapshot;
  private governor: GovernorSnapshot;
  private perf: PerfSample | null = null;
  private selected: AtelierTargetId | null = null;
  private hovered: GiftId | null = null;
  private passage: PassageSnapshot = IDLE_PASSAGE_SNAPSHOT;
  private ready = false;
  private lastLocale: Locale;
  private lastMotion: MotionPreference;
  private lastQualityTier: QualityTier;
  private lastQualitySetting: QualityMode;
  private lastSound: boolean;
  private lastVolume: number;
  private pendingTarget: AtelierTargetId | null = null;

  constructor(root: HTMLElement) {
    this.capabilities = detectCapabilities();
    this.store = new SettingsStore(createBrowserStorage(), this.capabilities.prefersReducedMotion);
    this.visits = new VisitStore(createBrowserStorage());
    this.pendingTarget = readDeepLink();

    const requested = this.store.get().quality;
    const initialQuality = resolveQuality(requested, this.capabilities);
    if (requested !== 'auto' && initialQuality.tier !== requested) {
      this.store.update({ quality: initialQuality.tier });
    }
    this.quality = resolveQuality(this.store.get().quality, this.capabilities);
    this.governor = initialGovernorSnapshot(this.quality);
    this.lastLocale = this.store.get().locale;
    this.lastMotion = this.store.get().motion;
    this.lastQualityTier = this.quality.tier;
    this.lastQualitySetting = this.store.get().quality;
    this.lastSound = this.store.get().sound;
    this.lastVolume = this.store.get().volume;
    this.audio = new AudioEngine({ enabled: this.lastSound, volume: this.lastVolume });

    this.mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.mediaQuery?.addEventListener('change', this.handleSystemMotionChange);

    this.inputRouter = new InputRouter({
      enabled: () => this.store.resolvedMotion() === 'full',
    });

    this.pwa = new PwaController((snapshot) => this.handlePwaChange(snapshot));
    this.pwaSnapshot = this.pwa.snapshot;

    this.ui = new UI(root, this.uiState(), {
      onEnter: () => this.dismissIntro(),
      onLocaleChange: (locale) => this.setLocale(locale),
      onMotionChange: (motion) => this.setMotion(motion),
      onQualityChange: (quality) => this.setQuality(quality),
      onPerfToggle: (showPerf) => this.setShowPerf(showPerf),
      onSoundToggle: (sound) => this.setSound(sound),
      onVolumeChange: (volume) => this.setVolume(volume),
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
      onInstallApp: () => {
        void this.pwa.install();
      },
      onApplyUpdate: () => this.pwa.reload(),
      onGiftSelect: (target) => this.selectGift(target),
      onAtlasSelect: (target) => this.selectGift(target),
      onPassageSkip: () => this.skipPassage(),
      onMessageClose: () => this.closeMessage(),
    });

    this.camera = new CameraManager({
      video: this.ui.cameraSource,
      validator: this.assetValidator,
      onChange: (snapshot) => {
        this.handleCameraChange(snapshot);
      },
    });
    this.ui.update(this.uiState());
    this.pwa.start();

    this.subscriptions.push(
      this.bus.on('gift:selected', (target) => {
        if (target === null) {
          this.audio.chime('close');
          this.audio.setScene(null);
          return;
        }
        const scene = target === 'star' ? 'star' : target;
        this.audio.setScene(scene);
        this.audio.chime(target === 'star' ? 'star' : 'select');
      }),
      this.bus.on('passage:changed', (passage) => {
        if (passage.phase === 'travelling') this.audio.chime('passage');
        if (passage.phase === 'arrived') this.audio.chime('arrive');
      }),
    );

    window.addEventListener('pagehide', this.handlePageHide);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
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
            onPerf: this.handlePerf,
            onGovernor: this.handleGovernor,
            onAutoTier: this.handleAutoTier,
            onContextLost: this.handleContextLost,
            onContextRestored: this.handleContextRestored,
            onHover: this.handleHover,
            onSelect: this.handleSceneSelect,
            onAnchors: this.handleAnchors,
            onPassage: this.handlePassage,
            gesture: (nowMs) => this.sampleGesture(nowMs),
          });
          this.runtime.start();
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

    // A shared link opens its world directly: dismiss the intro (the message
    // card needs the clearing behind it) and start the passage. The target is
    // read once, so a later URL edit never re-triggers it.
    const pending = this.pendingTarget;
    this.pendingTarget = null;
    if (pending) {
      this.dismissIntro();
      this.selectGift(pending);
    }
  }

  dismissIntro(): void {
    if (!this.ui.isIntroVisible) return;

    // The enter click is the gesture that may start the audio context.
    this.audio.unlock();
    this.audio.chime('enter');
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

  setSound(sound: boolean): void {
    const settings = this.store.update({ sound });
    // The checkbox change is a user gesture, so the engine may create or
    // resume its context while applying the setting.
    this.applySettings(settings);
  }

  setVolume(volume: number): void {
    const settings = this.store.update({ volume });
    this.applySettings(settings);
  }

  selectGift(target: AtelierTargetId): void {
    if (!ATELIER_TARGET_IDS.includes(target)) return;

    if (this.selected === target) {
      this.closeMessage();
      return;
    }

    if (target === 'star') this.visits.seeStar();
    this.selected = target;
    this.runtime?.select(target, false);
    this.ui.update(this.uiState());
    this.syncUrl();
    this.bus.emit('gift:selected', target);
  }

  closeMessage(): void {
    if (this.selected === null) return;
    this.selected = null;
    this.runtime?.select(null, false);
    this.ui.update(this.uiState());
    this.syncUrl();
    this.bus.emit('gift:selected', null);
  }

  /** Leave the travel sequence and reveal the gift message immediately. */
  skipPassage(): void {
    this.runtime?.skipPassage();
  }

  /** Freeze or resume passage time for tests and diagnostics. */
  holdPassage(hold: boolean): void {
    this.runtime?.holdPassage(hold);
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

    const retry = status === 'denied' || status === 'error';
    const assets = await this.assetValidator.validate();
    if (!assets.ok) {
      this.ui.toast(t(this.store.get().locale, 'camera.assetsMissing'), 'warning');
      return;
    }

    // The user may have cancelled while the assets were checked; never reopen
    // the consent screen or start the camera behind their back.
    if (camera.snapshot.status !== status) return;

    if (retry) {
      // The earlier dialog was already shown and the Allow click is a fresh,
      // explicit consent. Move straight to the request instead of making the
      // user click Allow twice.
      camera.requestConsent();
      await camera.start({ assetsChecked: true });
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

  /** Live depth-of-field focus distance; not sampled on the perf interval. */
  getFocusDistance(): number {
    return this.runtime?.getSnapshot().focusDistance ?? 0;
  }

  /** Debug view of the hand camera and where the focus rack came from. */
  getHandCamera(): HandCameraSnapshot {
    const snapshot = this.runtime?.getSnapshot();
    if (!snapshot) {
      return {
        hands: 0,
        framing: { x: 0.5, y: 0.5, spread: 0 },
        dolly: 0,
        offsets: { azimuth: 0, height: 0, shift: 0 },
        aperture: 0,
        focusDistance: 0,
        focusSource: 'tree',
      };
    }

    return {
      hands: snapshot.hands,
      framing: snapshot.handFraming,
      dolly: snapshot.handDolly,
      offsets: snapshot.handOffsets,
      aperture: snapshot.aperture,
      focusDistance: snapshot.focusDistance,
      focusSource: snapshot.focusSource,
    };
  }

  getPassage(): PassageSnapshot {
    return this.passage;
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

  getGovernor(): GovernorSnapshot {
    return this.governor;
  }

  getAudio(): AudioSnapshot {
    return this.audio.snapshot;
  }

  getPwa(): PwaSnapshot {
    return this.pwaSnapshot;
  }

  /**
   * Debug/QA entry point: feeds synthetic frame samples through the same
   * quality governor path used by the frame loop. Settings stay untouched.
   */
  injectPerf(samples: readonly GovernorSample[]): GovernorSnapshot {
    if (!this.runtime) return this.governor;
    return this.runtime.injectPerf(samples);
  }

  getSnapshot(): DebugSnapshot {
    const settings = this.store.get();
    const atelier = this.runtime?.getSnapshot();

    return {
      ready: this.ready,
      webglAvailable: this.runtime !== null,
      locale: settings.locale,
      motion: settings.motion,
      quality: this.quality,
      governor: this.governor,
      perf: this.perf,
      introVisible: this.ui.isIntroVisible,
      capabilities: this.capabilities,
      selected: this.selected,
      hovered: this.hovered,
      passage: this.passage,
      grab: atelier?.grab ?? IDLE_GRAB_SNAPSHOT,
      world: atelier?.world ?? IDLE_WORLD_SNAPSHOT,
      realis: atelier?.realis ?? PROCEDURAL_REALIS_SNAPSHOT,
      memory: atelier?.memory ?? IDLE_RENDERER_MEMORY_SNAPSHOT,
      frames: atelier?.frames ?? 0,
      camera: this.getCameraSnapshot(),
      gesture: this.gestureSnapshot,
      audio: this.getAudio(),
      visits: this.visits.get(),
      pwa: this.pwaSnapshot,
    };
  }

  dispose(): void {
    this.mediaQuery?.removeEventListener('change', this.handleSystemMotionChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    for (const unsubscribe of this.subscriptions.splice(0)) unsubscribe();
    this.audio.dispose();
    this.runtime?.dispose();
    this.runtime = null;
    this.handTracker?.dispose();
    this.handTracker = null;
    this.camera?.dispose();
    this.camera = null;
    this.pwa.dispose();
    this.inputRouter.dispose();
    this.ui.dispose();
    this.bus.clear();
  }

  private handlePwaChange(snapshot: PwaSnapshot): void {
    const previous = this.pwaSnapshot;
    this.pwaSnapshot = snapshot;
    this.ui.update(this.uiState());

    if (!previous.installed && snapshot.installed) {
      this.ui.toast(t(this.store.get().locale, 'toast.pwaInstalled'), 'success');
    }
    if (!previous.updateReady && snapshot.updateReady) {
      // The update notice points at Settings, so give the reader enough time
      // to open the dialog even on a heavily loaded device.
      this.ui.toast(t(this.store.get().locale, 'toast.pwaUpdateReady'), 'neutral', 9000);
    }
    this.bus.emit('pwa:changed', snapshot);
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

    this.clearHandPath();
    this.gestureSnapshot = { ...IDLE_GESTURE_SNAPSHOT };
    this.trackerErrorShown = false;
    this.ui.update(this.uiState());
  }

  /** Drops every in-memory hand signal without touching the camera stream. */
  private clearHandPath(): void {
    this.featureExtractor.reset();
    this.gestureMachine.reset();
    this.gesture = NEUTRAL_GESTURE_CONTROL;
    this.inputRouter.reset();
    this.ui.setHands([]);
  }

  private handleHandFrames(frames: HandFrame[], timestampMs: number): void {
    if (!this.runtime) return;

    const previousHands = this.gestureSnapshot.hands;
    const features = this.featureExtractor.push(frames, timestampMs);
    this.gesture = this.gestureMachine.update(features, timestampMs);
    this.inputRouter.setGesture(this.gesture, performance.now());

    // Keep the debug snapshot and the tracking frames current. `setHands` only
    // writes transforms, so it is cheap at tracker rate; the rest of the UI is
    // still re-rendered only when the hand count crosses zero.
    this.gestureSnapshot = {
      ...this.gestureSnapshot,
      hands: frames.length,
      confidence: this.gesture.confidence,
      source: this.gesture.source,
    };
    this.ui.setHands(this.gesture.hands ?? []);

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
      // The landmarker is already closed. Clear the frozen constellation and
      // camera pose so a failed tracker never leaves stale hands on screen.
      this.clearHandPath();
      if (!this.trackerErrorShown) {
        this.trackerErrorShown = true;
        this.ui.toast(t(this.store.get().locale, 'camera.trackerError'), 'warning');
      }
    } else if (next.tracker === 'ready') {
      this.trackerErrorShown = false;
    }
  }

  private applySettings(settings: Settings): void {
    const previousLocale = this.lastLocale;
    const previousMotion = this.lastMotion;
    const previousMode = this.quality.mode;
    const previousTier = this.lastQualityTier;
    const previousSound = this.lastSound;
    const previousVolume = this.lastVolume;
    const qualityChanged = settings.quality !== this.lastQualitySetting;
    let nextQuality = this.quality;

    if (qualityChanged) {
      nextQuality = resolveQuality(settings.quality, this.capabilities);

      if (settings.quality !== 'auto' && nextQuality.tier !== settings.quality) {
        this.store.update({ quality: nextQuality.tier });
      }

      this.quality = nextQuality;
      this.lastQualitySetting = this.store.get().quality;

      if (this.runtime) {
        this.runtime.setQuality(nextQuality);
      } else {
        this.governor = initialGovernorSnapshot(nextQuality);
      }
    }

    const reducedMotion = this.store.resolvedMotion() === 'reduce';
    this.runtime?.setReducedMotion(reducedMotion);

    if (settings.sound !== previousSound) this.audio.setEnabled(settings.sound);
    if (settings.volume !== previousVolume) this.audio.setVolume(settings.volume);

    if (nextQuality.tier !== previousTier) {
      this.handTracker?.setFps(VISION_FPS[nextQuality.tier]);
    }

    if (reducedMotion) {
      this.handTracker?.setEnabled(false);
      this.clearHandPath();
    } else {
      this.handTracker?.setEnabled(true);
      if (!this.handTracker && this.camera?.snapshot.status === 'active') {
        void this.startHandTracker();
      }
    }

    this.ui.update(this.uiState());
    this.ui.setPerfVisible(this.store.get().showPerf);

    if (settings.locale !== previousLocale) {
      this.bus.emit('locale:changed', settings.locale);
    }
    if (settings.motion !== previousMotion) {
      this.bus.emit('motion:changed', settings.motion);
    }
    if (nextQuality.tier !== previousTier || nextQuality.mode !== previousMode) {
      this.bus.emit('quality:changed', nextQuality);
    }

    this.lastLocale = settings.locale;
    this.lastMotion = settings.motion;
    this.lastQualityTier = nextQuality.tier;
    this.lastSound = settings.sound;
    this.lastVolume = settings.volume;
  }

  private uiState(): UIState {
    const settings = this.store.get();

    return {
      locale: settings.locale,
      settings,
      quality: this.quality,
      capabilities: this.capabilities,
      resolvedMotion: this.store.resolvedMotion(),
      selected: this.selected,
      hovered: this.hovered,
      passage: this.passage,
      camera: this.getCameraSnapshot(),
      gesture: this.gestureSnapshot,
      visits: this.visits.get(),
      pwa: this.pwaSnapshot,
    };
  }

  private readonly handlePerf = (sample: PerfSample): void => {
    this.perf = sample;
    this.ui.setPerf(
      sample,
      this.quality,
      this.runtime?.getPixelRatio() ??
        getQualityTier(this.quality.tier).dprCap * this.governor.scale,
      this.governor,
    );
    this.bus.emit('perf:sample', sample);
  };

  private readonly handleGovernor = (snapshot: GovernorSnapshot): void => {
    this.governor = snapshot;
    this.bus.emit('governor:changed', snapshot);
  };

  private readonly handleAutoTier = (quality: QualitySnapshot): void => {
    const previousTier = this.quality.tier;
    this.quality = quality;
    if (quality.tier === previousTier) return;

    this.lastQualityTier = quality.tier;
    this.handTracker?.setFps(VISION_FPS[quality.tier]);
    this.ui.update(this.uiState());
    this.bus.emit('quality:changed', quality);
  };

  private readonly handleHover = (gift: GiftId | null): void => {
    if (this.hovered === gift) return;
    this.hovered = gift;
    this.ui.update(this.uiState());
  };

  private readonly handleSceneSelect = (target: AtelierTargetId | null): void => {
    if (this.selected === target) return;
    if (target === 'star') this.visits.seeStar();
    this.selected = target;
    this.ui.update(this.uiState());
    this.syncUrl();
    this.bus.emit('gift:selected', target);
  };

  private readonly handleAnchors = (anchors: readonly AtelierAnchor[]): void => {
    this.ui.setAnchors(anchors);
  };

  private readonly handlePassage = (passage: PassageSnapshot): void => {
    const previous = this.passage;
    this.passage = passage;

    if (previous.gift === passage.gift && previous.phase === passage.phase) return;

    // A world counts as visited when its passage arrives, not when the key is
    // pressed, so a quick key sweep cannot complete the atlas.
    if (passage.phase === 'arrived' && passage.gift) {
      const before = isWorldComplete(this.visits.get());
      this.visits.visit(passage.gift);

      if (!before && isWorldComplete(this.visits.get())) {
        this.ui.toast(t(this.store.get().locale, 'toast.atlasComplete'), 'success');
      }
    }

    // The overlay and the message card only change on a phase or gift
    // boundary; per-frame progress stays inside the scene.
    this.ui.update(this.uiState());
    this.bus.emit('passage:changed', passage);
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

  private readonly handlePageHide = (event: PageTransitionEvent): void => {
    // A page hidden into the back/forward cache keeps this heap alive. Disposing
    // here would leave a dead scene when the browser restores it; the camera
    // stream still stops through CameraManager's own pagehide listener.
    if (event.persisted) return;
    this.dispose();
  };

  private readonly handleVisibilityChange = (): void => {
    this.audio.setPageVisible(document.visibilityState === 'visible');
  };

  /**
   * Mirrors the open world into the address bar so the current scene can be
   * shared. Only the `gift` parameter and gift-shaped hashes are touched, so
   * `?debug` and any other query state survive.
   */
  private syncUrl(): void {
    try {
      const url = new URL(window.location.href);

      if (this.selected === null) url.searchParams.delete('gift');
      else url.searchParams.set('gift', this.selected);

      const hash = url.hash.replace(/^#/, '');
      if (hash.startsWith('gift=') || isAtelierTarget(hash)) url.hash = '';

      const next = `${url.pathname}${url.search}${url.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (next !== current) {
        window.history.replaceState(window.history.state, '', next);
      }
    } catch {
      // History can be unavailable in sandboxed frames; sharing is optional.
    }
  }

  private sampleGesture(nowMs: number): GestureControl {
    return this.inputRouter.sample(nowMs);
  }
}

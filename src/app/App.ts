import type {
  AppEventMap,
  CameraSnapshot,
  Capabilities,
  DebugSnapshot,
  EnvironmentId,
  Locale,
  MotionPreference,
  ParticleStateId,
  PerfSample,
  QualityMode,
  QualitySnapshot,
  QualityTier,
  Settings,
} from '@/contracts';
import { ENVIRONMENT_IDS, IDLE_CAMERA_SNAPSHOT, PARTICLE_STATE_IDS } from '@/contracts';
import { getQualityTier, QUALITY_LABELS, resolveQuality } from '@/config/quality';
import { detectCapabilities } from '@/core/capabilities';
import { createBrowserStorage, SettingsStore } from '@/core/settings-store';
import { CameraManager } from '@/features/camera/CameraManager';
import { AssetValidator } from '@/features/vision/AssetValidator';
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
  private camera: CameraManager | null = null;
  private readonly mediaQuery: MediaQueryList | null;
  private runtime: Runtime | null = null;
  private quality: QualitySnapshot;
  private perf: PerfSample | null = null;
  private ready = false;
  private lastLocale: Locale;
  private lastMotion: MotionPreference;
  private lastQualityTier: QualityTier;
  private lastEnvironment: EnvironmentId;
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

    this.ui = new UI(root, this.uiState(), {
      onEnter: () => this.dismissIntro(),
      onLocaleChange: (locale) => this.setLocale(locale),
      onMotionChange: (motion) => this.setMotion(motion),
      onParticleStateChange: (state) => this.setParticleState(state),
      onEnvironmentChange: (environment) => this.setEnvironment(environment),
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

    this.camera = new CameraManager({
      video: this.ui.cameraSource,
      validator: this.assetValidator,
      onChange: () => {
        this.ui.update(this.uiState());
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
    };
  }

  dispose(): void {
    this.mediaQuery?.removeEventListener('change', this.handleSystemMotionChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    this.runtime?.dispose();
    this.runtime = null;
    this.camera?.dispose();
    this.camera = null;
    this.ui.dispose();
    this.bus.clear();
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
    this.runtime?.setReducedMotion(this.store.resolvedMotion() === 'reduce');
    this.runtime?.setEnvironment(settings.environment);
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
      camera: this.getCameraSnapshot(),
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
}

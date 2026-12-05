import type {
  CameraErrorCode,
  CameraSnapshot,
  CameraStatus,
  Capabilities,
  EnvironmentId,
  GestureSnapshot,
  Locale,
  MotionPreference,
  ParticleStateId,
  PerfSample,
  QualityMode,
  QualitySnapshot,
  Settings,
} from '@/contracts';
import {
  ENVIRONMENT_IDS,
  MOTION_PREFERENCES,
  PARTICLE_STATE_IDS,
  QUALITY_TIERS,
} from '@/contracts';
import { APP_VERSION } from '@/config/app';
import { ENVIRONMENT_PRESETS, nextEnvironmentId } from '@/config/environments';
import {
  isTierSupported,
  QUALITY_LABELS,
  QUALITY_TIERS as QUALITY_TIER_SPECS,
  recommendTier,
} from '@/config/quality';
import {
  formatNumber,
  getLocaleActionLabel,
  t,
  translationKeys,
  type TranslationKey,
} from '@/i18n';
import { arrowIcon, closeIcon, settingsIcon, starMark } from './icons';

export interface UIState {
  readonly locale: Locale;
  readonly settings: Settings;
  readonly quality: QualitySnapshot;
  readonly capabilities: Capabilities;
  readonly resolvedMotion: 'reduce' | 'full';
  readonly particleState: ParticleStateId;
  readonly environment: EnvironmentId;
  readonly journeyMode: boolean;
  readonly journeyProgress: number;
  readonly camera: CameraSnapshot;
  readonly gesture: GestureSnapshot;
}

export interface UIActions {
  onEnter(): void;
  onLocaleChange(locale: Locale): void;
  onMotionChange(motion: MotionPreference): void;
  onParticleStateChange(state: ParticleStateId): void;
  onEnvironmentChange(environment: EnvironmentId): void;
  onJourneyModeToggle(): void;
  onQualityChange(quality: QualityMode): void;
  onPerfToggle(showPerf: boolean): void;
  onSettingsOpen(): void;
  onSettingsClose(): void;
  onCameraToggle(): void;
  onCameraCancel(): void;
  onCameraStop(): void;
}

interface PerfFields {
  readonly fps: HTMLElement;
  readonly frame: HTMLElement;
  readonly p95: HTMLElement;
  readonly drawCalls: HTMLElement;
  readonly particles: HTMLElement;
  readonly state: HTMLElement;
  readonly tier: HTMLElement;
  readonly budget: HTMLElement;
  readonly dpr: HTMLElement;
  readonly environment: HTMLElement;
}

const STATE_TRANSLATION_KEYS: Record<ParticleStateId, TranslationKey> = {
  tree: 'state.tree',
  explosion: 'state.explosion',
  galaxy: 'state.galaxy',
  snowfall: 'state.snowfall',
  aurora: 'state.aurora',
  star: 'state.star',
  gift: 'state.gift',
};

const STATE_TITLE_KEYS: Record<ParticleStateId, TranslationKey> = {
  tree: 'state.title.tree',
  explosion: 'state.title.explosion',
  galaxy: 'state.title.galaxy',
  snowfall: 'state.title.snowfall',
  aurora: 'state.title.aurora',
  star: 'state.title.star',
  gift: 'state.title.gift',
};

const ENVIRONMENT_LABEL_KEYS: Record<EnvironmentId, TranslationKey> = {
  golden: 'environment.golden',
  frozen: 'environment.frozen',
  classic: 'environment.classic',
  cyber: 'environment.cyber',
};

const ENVIRONMENT_DESCRIPTION_KEYS: Record<EnvironmentId, TranslationKey> = {
  golden: 'environment.description.golden',
  frozen: 'environment.description.frozen',
  classic: 'environment.description.classic',
  cyber: 'environment.description.cyber',
};

const CAMERA_STATUS_KEYS: Record<CameraStatus, TranslationKey> = {
  idle: 'camera.status.idle',
  consent: 'camera.status.consent',
  requesting: 'camera.status.requesting',
  active: 'camera.status.active',
  denied: 'camera.status.denied',
  error: 'camera.status.error',
  stopped: 'camera.status.stopped',
};

const CAMERA_ERROR_KEYS: Record<CameraErrorCode, TranslationKey> = {
  unsupported: 'camera.error.unsupported',
  'insecure-context': 'camera.error.insecureContext',
  'assets-missing': 'camera.error.assetsMissing',
  denied: 'camera.error.denied',
  'not-found': 'camera.error.notFound',
  'not-readable': 'camera.error.notReadable',
  overconstrained: 'camera.error.overconstrained',
  aborted: 'camera.error.aborted',
  unknown: 'camera.error.unknown',
};

const requireElement = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`UI element not found: ${selector}`);
  return element;
};

const isLocale = (value: string | undefined): value is Locale => value === 'vi' || value === 'en';

const isMotion = (value: string | undefined): value is MotionPreference =>
  value !== undefined && (MOTION_PREFERENCES as readonly string[]).includes(value);

const isQualityMode = (value: string): value is QualityMode =>
  value === 'auto' || (QUALITY_TIERS as readonly string[]).includes(value);

const isParticleState = (value: string | undefined): value is ParticleStateId =>
  value !== undefined && (PARTICLE_STATE_IDS as readonly string[]).includes(value);

const isEnvironment = (value: string | undefined): value is EnvironmentId =>
  value !== undefined && (ENVIRONMENT_IDS as readonly string[]).includes(value);

const isTranslationKey = (value: string | undefined): value is TranslationKey =>
  value !== undefined && translationKeys.includes(value as TranslationKey);

const focusableSelector =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export class UI {
  private readonly root: HTMLElement;
  private readonly actions: UIActions;
  private readonly shell: HTMLElement;
  private readonly topbar: HTMLElement;
  private readonly topbarLanguage: HTMLButtonElement;
  private readonly topbarLanguageText: HTMLElement;
  private readonly settingsButton: HTMLButtonElement;
  private readonly stage: HTMLElement;
  private readonly stagePhase: HTMLElement;
  private readonly stageTitle: HTMLElement;
  private readonly stageSubtitle: HTMLElement;
  private readonly stateRail: HTMLElement;
  private readonly stateGroup: HTMLElement;
  private readonly stateButtons: HTMLButtonElement[];
  private readonly environmentRail: HTMLElement;
  private readonly environmentGroup: HTMLElement;
  private readonly environmentButtons: HTMLButtonElement[];
  private readonly journeyModeButton: HTMLButtonElement;
  private readonly journeyProgressLabel: HTMLElement;
  private readonly statusText: HTMLElement;
  private readonly statusDot: HTMLElement;
  private readonly intro: HTMLElement;
  private readonly introLanguageGroup: HTMLElement;
  private readonly enterButton: HTMLButtonElement;
  private readonly localeButtons: HTMLButtonElement[];
  private readonly motionButtons: HTMLButtonElement[];
  private readonly settingsDialog: HTMLDialogElement;
  private readonly settingsClose: HTMLButtonElement;
  private readonly settingsLanguageGroup: HTMLElement;
  private readonly settingsMotionGroup: HTMLElement;
  private readonly qualitySelect: HTMLSelectElement;
  private readonly qualityBudget: HTMLElement;
  private readonly cinematicWarning: HTMLElement;
  private readonly tierBadge: HTMLElement;
  private readonly perfToggle: HTMLInputElement;
  private readonly perfHud: HTMLElement;
  private readonly perfFields: PerfFields;
  private readonly versionLabel: HTMLElement;
  private readonly toastElement: HTMLElement;
  private readonly fallback: HTMLElement;
  private readonly fallbackTitle: HTMLElement;
  private readonly fallbackSettings: HTMLButtonElement;
  private readonly cameraState: HTMLElement;
  private readonly cameraToggle: HTMLButtonElement;
  private readonly stageCameraToggle: HTMLButtonElement;
  private readonly cameraDialog: HTMLDialogElement;
  private readonly cameraDialogError: HTMLElement;
  private readonly cameraAllow: HTMLButtonElement;
  private readonly cameraCancelButtons: HTMLButtonElement[];
  private readonly cameraIndicator: HTMLElement;
  private readonly cameraTracking: HTMLElement;
  private readonly cameraStopButton: HTMLButtonElement;
  private readonly cameraVideoElement: HTMLVideoElement;
  private readonly themeColorMeta: HTMLMetaElement | null;

  private state: UIState;
  private introVisible = false;
  private introLeaving = false;
  private introTimer: number | null = null;
  private introFocusTimer: number | null = null;
  private toastTimer: number | null = null;
  private lastSettingsTrigger: HTMLElement | null = null;
  private lastCameraStatus: CameraStatus;

  constructor(root: HTMLElement, state: UIState, actions: UIActions) {
    this.root = root;
    this.state = state;
    this.actions = actions;
    this.lastCameraStatus = state.camera.status;

    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar" data-ui="topbar" hidden>
          <a class="skip-link" href="#main-stage" data-i18n="topbar.skip"></a>
          <div class="brand-lockup">
            <span class="brand-mark">${starMark}</span>
            <span class="brand-name">NOËL</span>
            <span class="brand-tagline" data-i18n="brand.tagline"></span>
          </div>
          <div class="topbar-actions">
            <button class="pill-button" type="button" data-action="language" aria-label="">
              <span data-locale-action>EN</span>
            </button>
            <button class="icon-button" type="button" data-action="settings" data-i18n-aria-label="topbar.settings" aria-label="">
              ${settingsIcon}
            </button>
          </div>
        </header>

        <main class="stage" id="main-stage" data-ui="stage" hidden>
          <div class="stage-caption">
            <p class="stage-phase" data-stage-phase></p>
            <h1 class="stage-title" data-state-title tabindex="-1"></h1>
            <p class="stage-subtitle" data-stage-subtitle></p>
            <p class="stage-hint" data-i18n="stage.pointerHint"></p>
          </div>

          <nav class="environment-rail" data-ui="environment-rail" aria-label="">
            <div class="environment-group" data-environment-group role="group" aria-label="">
              ${ENVIRONMENT_IDS.map(
                (environment) => `
                <button class="environment-button" type="button" data-world="${environment}" aria-pressed="false">
                  <span class="environment-swatch" style="--swatch: ${ENVIRONMENT_PRESETS[environment].ui.accent}" aria-hidden="true"></span>
                  <span class="environment-name" data-i18n="environment.${environment}"></span>
                </button>
              `,
              ).join('')}
            </div>
            <p class="environment-hint" data-i18n="environment.hint"></p>
          </nav>

          <nav class="state-rail" data-ui="state-rail" aria-label="">
            <div class="state-rail-track" data-state-group role="group" aria-label="">
              ${PARTICLE_STATE_IDS.map(
                (state, index) => `
                <button class="state-button" type="button" data-state="${state}" aria-pressed="false">
                  <span class="state-index" aria-hidden="true">${index + 1}</span>
                  <span class="state-name" data-i18n="state.${state}"></span>
                </button>
              `,
              ).join('')}
            </div>
            <p class="state-hint" data-i18n="state.hint"></p>
          </nav>

          <footer class="stage-footer">
            <div class="status-pill">
              <span class="status-dot" data-status-dot aria-hidden="true"></span>
              <span data-status-text></span>
            </div>
            <div class="stage-meta">
              <span class="journey-progress-label" data-stage-journey-progress hidden></span>
              <button class="journey-mode-button" type="button" data-action="journey-mode" aria-pressed="false"></button>
              <button class="stage-camera-button" type="button" data-action="stage-camera-toggle" aria-pressed="false"></button>
            </div>
          </footer>
        </main>

        <section class="intro" data-ui="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
          <div class="intro-halo" aria-hidden="true"></div>
          <div class="intro-content">
            <header class="intro-header">
              <p class="intro-eyebrow" data-i18n="intro.eyebrow"></p>
              <div class="locale-switch" data-intro-language role="group">
                <button type="button" data-locale="vi" data-i18n-aria-label="settings.languageVi" aria-label="">VI</button>
                <button type="button" data-locale="en" data-i18n-aria-label="settings.languageEn" aria-label="">EN</button>
              </div>
            </header>

            <div class="intro-main">
              <p class="intro-kicker" data-i18n="intro.phase"></p>
              <h1 class="intro-title" id="intro-title" data-i18n="intro.title"></h1>
              <p class="intro-subtitle" data-i18n="intro.subtitle"></p>
              <div class="intro-actions">
                <button class="primary-button" type="button" data-action="enter">
                  <span data-i18n="intro.enter"></span>
                  <span class="button-icon">${arrowIcon}</span>
                </button>
              </div>
              <p class="intro-hint" data-i18n="intro.hint"></p>
            </div>

            <footer class="intro-footer">
              <p class="intro-privacy">
                <span class="privacy-dot" aria-hidden="true"></span>
                <span data-i18n="intro.privacy"></span>
              </p>
              <p class="intro-version">P2 · v${APP_VERSION}</p>
            </footer>
          </div>
        </section>

        <dialog class="settings-dialog" data-ui="settings" aria-labelledby="settings-title">
          <div class="settings-panel">
            <header class="settings-header">
              <div>
                <p class="settings-eyebrow">NOËL</p>
                <h2 id="settings-title" data-i18n="settings.title"></h2>
              </div>
              <button class="icon-button" type="button" data-action="close-settings" data-i18n-aria-label="settings.close" aria-label="">
                ${closeIcon}
              </button>
            </header>

            <div class="settings-body">
              <section class="setting-group">
                <h3 data-i18n="settings.language"></h3>
                <div class="segmented" data-group="language" role="group" aria-label="">
                  <button type="button" data-locale="vi" data-i18n="settings.languageVi"></button>
                  <button type="button" data-locale="en" data-i18n="settings.languageEn"></button>
                </div>
              </section>

              <section class="setting-group">
                <h3 data-i18n="settings.motion"></h3>
                <div class="segmented" data-group="motion" role="group" aria-label="">
                  <button type="button" data-motion="system" data-i18n="settings.motionSystem"></button>
                  <button type="button" data-motion="reduce" data-i18n="settings.motionReduce"></button>
                  <button type="button" data-motion="full" data-i18n="settings.motionFull"></button>
                </div>
                <p class="setting-hint" data-i18n="settings.motionHint"></p>
              </section>

              <section class="setting-group">
                <div class="setting-label-row">
                  <h3 data-i18n="settings.quality"></h3>
                  <span class="tier-badge" data-tier-badge></span>
                </div>
                <select class="select-control" data-control="quality" aria-label=""></select>
                <p class="setting-hint" data-i18n="settings.qualityHint"></p>
                <p class="setting-budget" data-quality-budget></p>
                <p class="setting-warning" data-cinematic-warning data-i18n="settings.cinematicWarning" hidden></p>
              </section>

              <section class="setting-group setting-row">
                <div>
                  <h3 data-i18n="settings.perf"></h3>
                  <p class="setting-hint" id="perf-hint" data-i18n="settings.perfHint"></p>
                </div>
                <label class="switch">
                  <input type="checkbox" data-control="perf" aria-describedby="perf-hint" />
                  <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
                </label>
              </section>

              <section class="setting-group camera-setting">
                <div class="setting-label-row">
                  <h3 data-i18n="camera.title"></h3>
                  <span class="camera-state" data-camera-state></span>
                </div>
                <p class="setting-hint" data-i18n="camera.hint"></p>
                <button class="secondary-button" type="button" data-action="camera-toggle" data-i18n="camera.enable"></button>
              </section>

              <section class="privacy-card">
                <h3 data-i18n="settings.privacyTitle"></h3>
                <p data-i18n="settings.privacyBody"></p>
              </section>
            </div>

            <footer class="settings-footer">
              <span data-version></span>
              <span class="settings-phase">P2 · v${APP_VERSION}</span>
            </footer>
          </div>
        </dialog>

        <dialog class="settings-dialog camera-dialog" data-ui="camera-consent" aria-labelledby="camera-consent-title">
          <div class="settings-panel">
            <header class="settings-header">
              <div>
                <p class="settings-eyebrow" data-i18n="camera.eyebrow"></p>
                <h2 id="camera-consent-title" data-i18n="camera.consentTitle"></h2>
              </div>
              <button class="icon-button" type="button" data-action="camera-cancel" data-i18n-aria-label="camera.close" aria-label="">
                ${closeIcon}
              </button>
            </header>

            <div class="settings-body">
              <p class="camera-lede" data-i18n="camera.consentBody"></p>
              <ul class="camera-points">
                <li data-i18n="camera.pointLocal"></li>
                <li data-i18n="camera.pointNoRecord"></li>
                <li data-i18n="camera.pointStop"></li>
              </ul>
              <p class="camera-error" data-camera-error role="alert" hidden></p>
            </div>

            <footer class="settings-footer camera-actions">
              <button class="secondary-button" type="button" data-action="camera-cancel" data-i18n="camera.cancel"></button>
              <button class="primary-button camera-allow" type="button" data-action="camera-allow" data-i18n="camera.allow"></button>
            </footer>
          </div>
        </dialog>

        <aside class="perf-hud" data-ui="perf" hidden aria-hidden="true">
          <p class="perf-title" data-i18n="perf.title"></p>
          <dl class="perf-grid">
            <div><dt data-i18n="perf.fps"></dt><dd data-perf="fps">—</dd></div>
            <div><dt data-i18n="perf.frame"></dt><dd data-perf="frame">—</dd></div>
            <div><dt data-i18n="perf.p95"></dt><dd data-perf="p95">—</dd></div>
            <div><dt data-i18n="perf.drawCalls"></dt><dd data-perf="drawCalls">—</dd></div>
            <div><dt data-i18n="perf.particles"></dt><dd data-perf="particles">—</dd></div>
            <div><dt data-i18n="perf.state"></dt><dd data-perf="state">—</dd></div>
            <div><dt data-i18n="perf.environment"></dt><dd data-perf="environment">—</dd></div>
            <div><dt data-i18n="perf.tier"></dt><dd data-perf="tier">—</dd></div>
            <div><dt data-i18n="perf.budget"></dt><dd data-perf="budget">—</dd></div>
            <div><dt data-i18n="perf.dpr"></dt><dd data-perf="dpr">—</dd></div>
          </dl>
        </aside>

        <aside class="camera-indicator" data-ui="camera-indicator" data-i18n-aria-label="camera.panelLabel" aria-label="" hidden>
          <div class="camera-preview-frame">
            <video class="camera-preview-video" data-ui="camera-source" data-i18n-aria-label="camera.previewLabel" playsinline muted aria-label=""></video>
            <span class="camera-preview-live" aria-hidden="true"><span class="camera-dot"></span></span>
          </div>
          <div class="camera-preview-details">
            <div class="camera-copy">
              <span class="camera-preview-title" data-i18n="camera.previewTitle"></span>
              <span class="camera-preview-status" data-i18n="camera.active" role="status" aria-live="polite"></span>
              <span class="camera-tracking" data-camera-tracking role="status" aria-live="polite" hidden></span>
            </div>
            <button class="camera-stop" type="button" data-action="camera-stop" data-i18n="camera.stop"></button>
          </div>
        </aside>

        <div class="toast" data-ui="toast" role="status" aria-live="polite" hidden></div>

        <section class="fallback" data-ui="fallback" hidden aria-labelledby="fallback-title">
          <div class="fallback-card">
            <span class="fallback-mark">${starMark}</span>
            <p class="fallback-eyebrow">NOËL</p>
            <h1 id="fallback-title" data-i18n="fallback.title" tabindex="-1"></h1>
            <p data-i18n="fallback.body"></p>
            <button class="primary-button" type="button" data-action="fallback-settings" data-i18n="fallback.settings"></button>
          </div>
        </section>
      </div>
    `;

    this.shell = requireElement<HTMLElement>(this.root, '.app-shell');
    this.topbar = requireElement<HTMLElement>(this.root, '[data-ui="topbar"]');
    this.topbarLanguage = requireElement<HTMLButtonElement>(this.root, '[data-action="language"]');
    this.topbarLanguageText = requireElement<HTMLElement>(
      this.topbarLanguage,
      '[data-locale-action]',
    );
    this.settingsButton = requireElement<HTMLButtonElement>(this.root, '[data-action="settings"]');
    this.stage = requireElement<HTMLElement>(this.root, '[data-ui="stage"]');
    this.stagePhase = requireElement<HTMLElement>(this.stage, '[data-stage-phase]');
    this.stageTitle = requireElement<HTMLElement>(this.stage, '[data-state-title]');
    this.stageSubtitle = requireElement<HTMLElement>(this.stage, '[data-stage-subtitle]');
    this.stateRail = requireElement<HTMLElement>(this.root, '[data-ui="state-rail"]');
    this.stateGroup = requireElement<HTMLElement>(this.root, '[data-state-group]');
    this.stateButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-state]'));
    this.environmentRail = requireElement<HTMLElement>(this.root, '[data-ui="environment-rail"]');
    this.environmentGroup = requireElement<HTMLElement>(this.root, '[data-environment-group]');
    this.environmentButtons = Array.from(
      this.root.querySelectorAll<HTMLButtonElement>('[data-world]'),
    );
    this.journeyModeButton = requireElement<HTMLButtonElement>(
      this.root,
      '[data-action="journey-mode"]',
    );
    this.journeyProgressLabel = requireElement<HTMLElement>(
      this.root,
      '[data-stage-journey-progress]',
    );
    this.statusText = requireElement<HTMLElement>(this.root, '[data-status-text]');
    this.statusDot = requireElement<HTMLElement>(this.root, '[data-status-dot]');
    this.intro = requireElement<HTMLElement>(this.root, '[data-ui="intro"]');
    this.introLanguageGroup = requireElement<HTMLElement>(this.intro, '[data-intro-language]');
    this.enterButton = requireElement<HTMLButtonElement>(this.root, '[data-action="enter"]');
    this.localeButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-locale]'));
    this.motionButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-motion]'));
    this.settingsDialog = requireElement<HTMLDialogElement>(this.root, '[data-ui="settings"]');
    this.settingsClose = requireElement<HTMLButtonElement>(
      this.settingsDialog,
      '[data-action="close-settings"]',
    );
    this.settingsLanguageGroup = requireElement<HTMLElement>(
      this.settingsDialog,
      '[data-group="language"]',
    );
    this.settingsMotionGroup = requireElement<HTMLElement>(
      this.settingsDialog,
      '[data-group="motion"]',
    );
    this.qualitySelect = requireElement<HTMLSelectElement>(
      this.settingsDialog,
      '[data-control="quality"]',
    );
    this.qualityBudget = requireElement<HTMLElement>(this.settingsDialog, '[data-quality-budget]');
    this.cinematicWarning = requireElement<HTMLElement>(
      this.settingsDialog,
      '[data-cinematic-warning]',
    );
    this.tierBadge = requireElement<HTMLElement>(this.settingsDialog, '[data-tier-badge]');
    this.perfToggle = requireElement<HTMLInputElement>(
      this.settingsDialog,
      '[data-control="perf"]',
    );
    this.perfHud = requireElement<HTMLElement>(this.root, '[data-ui="perf"]');
    this.perfFields = {
      fps: requireElement<HTMLElement>(this.perfHud, '[data-perf="fps"]'),
      frame: requireElement<HTMLElement>(this.perfHud, '[data-perf="frame"]'),
      p95: requireElement<HTMLElement>(this.perfHud, '[data-perf="p95"]'),
      drawCalls: requireElement<HTMLElement>(this.perfHud, '[data-perf="drawCalls"]'),
      particles: requireElement<HTMLElement>(this.perfHud, '[data-perf="particles"]'),
      state: requireElement<HTMLElement>(this.perfHud, '[data-perf="state"]'),
      tier: requireElement<HTMLElement>(this.perfHud, '[data-perf="tier"]'),
      budget: requireElement<HTMLElement>(this.perfHud, '[data-perf="budget"]'),
      dpr: requireElement<HTMLElement>(this.perfHud, '[data-perf="dpr"]'),
      environment: requireElement<HTMLElement>(this.perfHud, '[data-perf="environment"]'),
    };
    this.versionLabel = requireElement<HTMLElement>(this.settingsDialog, '[data-version]');
    this.toastElement = requireElement<HTMLElement>(this.root, '[data-ui="toast"]');
    this.fallback = requireElement<HTMLElement>(this.root, '[data-ui="fallback"]');
    this.fallbackTitle = requireElement<HTMLElement>(this.fallback, '#fallback-title');
    this.fallbackSettings = requireElement<HTMLButtonElement>(
      this.fallback,
      '[data-action="fallback-settings"]',
    );
    this.cameraState = requireElement<HTMLElement>(this.root, '[data-camera-state]');
    this.cameraToggle = requireElement<HTMLButtonElement>(
      this.root,
      '[data-action="camera-toggle"]',
    );
    this.stageCameraToggle = requireElement<HTMLButtonElement>(
      this.root,
      '[data-action="stage-camera-toggle"]',
    );
    this.cameraDialog = requireElement<HTMLDialogElement>(this.root, '[data-ui="camera-consent"]');
    this.cameraDialogError = requireElement<HTMLElement>(this.cameraDialog, '[data-camera-error]');
    this.cameraAllow = requireElement<HTMLButtonElement>(
      this.cameraDialog,
      '[data-action="camera-allow"]',
    );
    this.cameraCancelButtons = Array.from(
      this.cameraDialog.querySelectorAll<HTMLButtonElement>('[data-action="camera-cancel"]'),
    );
    this.cameraIndicator = requireElement<HTMLElement>(this.root, '[data-ui="camera-indicator"]');
    this.cameraTracking = requireElement<HTMLElement>(this.root, '[data-camera-tracking]');
    this.cameraStopButton = requireElement<HTMLButtonElement>(
      this.root,
      '[data-action="camera-stop"]',
    );
    this.cameraVideoElement = requireElement<HTMLVideoElement>(
      this.root,
      '[data-ui="camera-source"]',
    );
    this.themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

    this.bindEvents();
    this.bindMagneticMotion(this.journeyModeButton);
    this.applyTranslations();
    this.renderQualityOptions();
    this.syncControls();
    this.syncState();
    this.syncEnvironment();
    this.syncJourneyMode();
    this.syncCamera();
    this.setPerfVisible(this.state.settings.showPerf);
    this.showIntro();
  }

  update(next: UIState): void {
    const localeChanged = next.locale !== this.state.locale;
    this.state = next;

    if (localeChanged) {
      this.applyTranslations();
    }

    this.renderQualityOptions();
    this.syncControls();
    this.syncState();
    this.syncEnvironment();
    this.syncJourneyMode();
    this.syncCamera();
    this.setPerfVisible(next.settings.showPerf);
  }

  showIntro(): void {
    this.clearIntroTimer();
    this.introVisible = true;
    this.introLeaving = false;
    this.intro.hidden = false;
    this.intro.classList.remove('is-leaving');
    this.stage.hidden = true;
    this.stage.inert = true;
    this.topbar.hidden = true;
    this.topbar.inert = true;
    this.fallback.hidden = true;

    requestAnimationFrame(() => {
      if (this.introVisible) this.intro.classList.add('is-visible');
    });

    this.introFocusTimer = window.setTimeout(() => {
      this.introFocusTimer = null;
      if (this.introVisible) this.enterButton.focus({ preventScroll: true });
    }, 80);
  }

  hideIntro(): void {
    if (!this.introVisible || this.introLeaving) return;

    this.introLeaving = true;
    this.introVisible = false;
    this.clearIntroFocusTimer();
    this.intro.classList.remove('is-visible');
    this.intro.classList.add('is-leaving');

    const delay = this.state.resolvedMotion === 'reduce' ? 0 : 680;
    this.introTimer = window.setTimeout(() => {
      this.introTimer = null;
      this.intro.hidden = true;
      this.intro.classList.remove('is-leaving');
      this.introLeaving = false;

      if (!this.fallback.hidden) return;

      this.stage.hidden = false;
      this.topbar.hidden = false;
      this.stage.inert = false;
      this.topbar.inert = false;
      this.topbar.classList.add('is-visible');
      this.setPerfVisible(this.state.settings.showPerf);

      requestAnimationFrame(() => {
        this.stage.classList.add('is-visible');
        this.stageTitle.focus({ preventScroll: true });
      });
    }, delay);
  }

  showFallback(): void {
    this.clearIntroTimer();
    this.clearIntroFocusTimer();
    this.introVisible = false;
    this.introLeaving = false;
    this.intro.hidden = true;
    this.intro.classList.remove('is-visible', 'is-leaving');

    this.stage.hidden = true;
    this.stage.inert = true;
    this.topbar.hidden = false;
    this.topbar.inert = false;
    this.topbar.classList.add('is-visible');
    this.perfHud.hidden = true;
    this.fallback.hidden = false;

    requestAnimationFrame(() => {
      this.fallback.classList.add('is-visible');
      this.fallbackTitle.focus({ preventScroll: true });
    });
  }

  openSettings(trigger?: HTMLElement): void {
    if (this.settingsDialog.open) return;

    this.lastSettingsTrigger =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    this.settingsDialog.showModal();
    this.actions.onSettingsOpen();
  }

  closeSettings(): void {
    if (this.settingsDialog.open) {
      this.settingsDialog.close();
    }
  }

  setPerfVisible(visible: boolean): void {
    this.perfHud.hidden =
      !visible || !this.state.capabilities.webgl2 || this.introVisible || this.state.journeyMode;
  }

  setPerf(sample: PerfSample, quality: QualitySnapshot, dpr: number): void {
    const { locale } = this.state;

    this.perfFields.fps.textContent = sample.fps > 0 ? sample.fps.toFixed(0) : '—';
    this.perfFields.frame.textContent =
      sample.frameMs > 0 ? `${sample.frameMs.toFixed(1)} ms` : '—';
    this.perfFields.p95.textContent =
      sample.p95FrameMs > 0 ? `${sample.p95FrameMs.toFixed(1)} ms` : '—';
    this.perfFields.drawCalls.textContent = String(sample.drawCalls);
    this.perfFields.particles.textContent = formatNumber(locale, sample.points);
    this.perfFields.state.textContent = t(locale, STATE_TRANSLATION_KEYS[sample.particleState]);
    this.perfFields.environment.textContent = t(
      locale,
      ENVIRONMENT_LABEL_KEYS[this.state.environment],
    );
    this.perfFields.tier.textContent = QUALITY_LABELS[sample.tier];
    this.perfFields.budget.textContent = formatNumber(locale, quality.maxParticles);
    this.perfFields.dpr.textContent = dpr.toFixed(2);
  }

  toast(message: string, tone: 'neutral' | 'success' | 'warning' = 'neutral'): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    this.toastElement.textContent = message;
    this.toastElement.dataset.tone = tone;
    this.toastElement.hidden = false;

    requestAnimationFrame(() => {
      this.toastElement.classList.add('is-visible');
    });

    this.toastTimer = window.setTimeout(() => {
      this.toastElement.classList.remove('is-visible');
      const hideDelay = this.state.resolvedMotion === 'reduce' ? 0 : 240;

      this.toastTimer = window.setTimeout(() => {
        this.toastElement.hidden = true;
        this.toastTimer = null;
      }, hideDelay);
    }, 4200);
  }

  get isIntroVisible(): boolean {
    return this.introVisible;
  }

  get isSettingsOpen(): boolean {
    return this.settingsDialog.open;
  }

  get cameraSource(): HTMLVideoElement {
    return this.cameraVideoElement;
  }

  dispose(): void {
    this.clearIntroTimer();
    this.clearIntroFocusTimer();
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    document.removeEventListener('keydown', this.handleDocumentKeydown);
    this.settingsDialog.removeEventListener('close', this.handleSettingsClose);
    this.settingsDialog.removeEventListener('click', this.handleSettingsBackdropClick);
    this.cameraDialog.removeEventListener('close', this.handleCameraDialogClose);
    this.cameraDialog.removeEventListener('click', this.handleCameraBackdropClick);

    if (this.settingsDialog.open) {
      this.settingsDialog.close();
    }

    if (this.cameraDialog.open) {
      this.cameraDialog.close();
    }

    this.root.replaceChildren();
  }

  private clearIntroTimer(): void {
    if (this.introTimer !== null) {
      window.clearTimeout(this.introTimer);
      this.introTimer = null;
    }
  }

  private clearIntroFocusTimer(): void {
    if (this.introFocusTimer !== null) {
      window.clearTimeout(this.introFocusTimer);
      this.introFocusTimer = null;
    }
  }

  private bindEvents(): void {
    this.enterButton.addEventListener('click', () => this.requestEnter());
    this.topbarLanguage.addEventListener('click', () => {
      this.actions.onLocaleChange(this.state.locale === 'vi' ? 'en' : 'vi');
    });
    this.settingsButton.addEventListener('click', () => this.openSettings(this.settingsButton));
    this.journeyModeButton.addEventListener('click', () => this.actions.onJourneyModeToggle());
    this.stageCameraToggle.addEventListener('click', () => this.actions.onCameraToggle());
    this.settingsClose.addEventListener('click', () => this.closeSettings());
    this.fallbackSettings.addEventListener('click', () => this.openSettings(this.fallbackSettings));
    this.cameraToggle.addEventListener('click', () => this.actions.onCameraToggle());
    this.cameraAllow.addEventListener('click', () => this.actions.onCameraToggle());
    this.cameraStopButton.addEventListener('click', () => this.actions.onCameraStop());

    for (const button of this.cameraCancelButtons) {
      button.addEventListener('click', () => this.cameraDialog.close());
    }

    for (const button of this.localeButtons) {
      button.addEventListener('click', () => {
        if (isLocale(button.dataset.locale)) {
          this.actions.onLocaleChange(button.dataset.locale);
        }
      });
    }

    for (const button of this.motionButtons) {
      button.addEventListener('click', () => {
        if (isMotion(button.dataset.motion)) {
          this.actions.onMotionChange(button.dataset.motion);
        }
      });
    }

    for (const button of this.stateButtons) {
      button.addEventListener('click', () => {
        if (isParticleState(button.dataset.state)) {
          this.actions.onParticleStateChange(button.dataset.state);
        }
      });
    }

    for (const button of this.environmentButtons) {
      button.addEventListener('click', () => {
        if (isEnvironment(button.dataset.world)) {
          this.actions.onEnvironmentChange(button.dataset.world);
        }
      });
    }

    this.qualitySelect.addEventListener('change', () => {
      if (isQualityMode(this.qualitySelect.value)) {
        this.actions.onQualityChange(this.qualitySelect.value);
      }
    });

    this.perfToggle.addEventListener('change', () => {
      this.actions.onPerfToggle(this.perfToggle.checked);
    });

    this.settingsDialog.addEventListener('close', this.handleSettingsClose);
    this.settingsDialog.addEventListener('click', this.handleSettingsBackdropClick);
    this.cameraDialog.addEventListener('close', this.handleCameraDialogClose);
    this.cameraDialog.addEventListener('click', this.handleCameraBackdropClick);
    document.addEventListener('keydown', this.handleDocumentKeydown);
  }

  private bindMagneticMotion(button: HTMLButtonElement): void {
    button.addEventListener('pointermove', (event) => {
      if (
        event.pointerType === 'touch' ||
        document.documentElement.classList.contains('is-reduced-motion')
      ) {
        return;
      }
      const bounds = button.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      button.style.setProperty('--magnet-x', `${Math.max(-1, Math.min(1, x)) * 6}px`);
      button.style.setProperty('--magnet-y', `${Math.max(-1, Math.min(1, y)) * 4}px`);
    });
    button.addEventListener('pointerleave', () => {
      button.style.removeProperty('--magnet-x');
      button.style.removeProperty('--magnet-y');
    });
  }

  private readonly handleSettingsClose = (): void => {
    this.actions.onSettingsClose();
    const trigger = this.lastSettingsTrigger;
    this.lastSettingsTrigger = null;
    trigger?.focus({ preventScroll: true });
  };

  private readonly handleSettingsBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.settingsDialog) {
      this.closeSettings();
    }
  };

  private readonly handleCameraDialogClose = (): void => {
    this.actions.onCameraCancel();
  };

  private readonly handleCameraBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.cameraDialog) {
      this.cameraDialog.close();
    }
  };

  private readonly handleDocumentKeydown = (event: KeyboardEvent): void => {
    if (!this.introVisible) {
      this.handleStageShortcut(event);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.requestEnter();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = Array.from(
      this.intro.querySelectorAll<HTMLElement>(focusableSelector),
    ).filter((element) => element.getClientRects().length > 0);

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (!this.intro.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  private handleStageShortcut(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (this.settingsDialog.open || this.cameraDialog.open || this.stage.hidden) return;
    if (this.state.journeyMode) return;

    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    if (event.key.toLowerCase() === 'e') {
      event.preventDefault();
      this.actions.onEnvironmentChange(nextEnvironmentId(this.state.environment));
      return;
    }

    const index = Number.parseInt(event.key, 10) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= PARTICLE_STATE_IDS.length) return;

    const state = PARTICLE_STATE_IDS[index];
    if (!state) return;

    event.preventDefault();
    this.actions.onParticleStateChange(state);
  }

  private requestEnter(): void {
    if (!this.introVisible || this.introLeaving) return;
    this.actions.onEnter();
  }

  private syncState(): void {
    const { locale, particleState } = this.state;
    const titleKey = STATE_TITLE_KEYS[particleState];

    this.stageTitle.textContent = t(locale, titleKey);
    this.stateRail.setAttribute('aria-label', t(locale, 'state.rail'));
    this.stateGroup.setAttribute('aria-label', t(locale, 'state.rail'));

    for (const button of this.stateButtons) {
      const active = button.dataset.state === particleState;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    }
  }

  private syncCamera(): void {
    const { camera, locale } = this.state;
    const busy = camera.status === 'requesting';
    const retry = camera.status === 'denied' || camera.status === 'error';
    const toggleKey: TranslationKey =
      camera.status === 'active'
        ? 'camera.disable'
        : retry
          ? 'camera.retry'
          : busy
            ? 'camera.requesting'
            : 'camera.enable';

    this.cameraState.textContent = t(locale, CAMERA_STATUS_KEYS[camera.status]);
    this.cameraState.dataset.status = camera.status;
    this.cameraToggle.textContent = t(locale, toggleKey);
    this.cameraToggle.disabled = busy;
    this.cameraToggle.dataset.status = camera.status;
    this.stageCameraToggle.textContent = t(locale, toggleKey);
    this.stageCameraToggle.disabled = busy;
    this.stageCameraToggle.dataset.status = camera.status;
    this.stageCameraToggle.setAttribute('aria-pressed', String(camera.status === 'active'));

    this.cameraIndicator.hidden = camera.status !== 'active';
    this.shell.dataset.cameraActive = String(camera.status === 'active');
    this.cameraIndicator.dataset.tracking = this.state.gesture.hands > 0 ? 'true' : 'false';
    this.cameraIndicator.dataset.hands = String(this.state.gesture.hands);

    const trackingKey: TranslationKey | null =
      camera.status !== 'active'
        ? null
        : this.state.gesture.tracker === 'loading'
          ? 'camera.trackerLoading'
          : this.state.gesture.tracker === 'error'
            ? 'camera.trackerError'
            : this.state.gesture.hands > 0
              ? 'camera.tracking'
              : this.state.gesture.tracker === 'ready'
                ? 'camera.waiting'
                : null;
    this.cameraTracking.hidden = trackingKey === null;
    this.cameraTracking.textContent = trackingKey
      ? t(locale, trackingKey, { count: this.state.gesture.hands })
      : '';

    this.cameraAllow.disabled = busy;
    this.cameraAllow.textContent = t(
      locale,
      busy ? 'camera.requesting' : retry ? 'camera.retry' : 'camera.allow',
    );

    this.cameraDialogError.hidden = camera.error === null;
    this.cameraDialogError.textContent = camera.error
      ? t(locale, CAMERA_ERROR_KEYS[camera.error])
      : '';

    if (camera.status === 'consent' && !this.cameraDialog.open) {
      this.cameraDialog.showModal();
    } else if (
      this.cameraDialog.open &&
      (camera.status === 'active' || camera.status === 'idle' || camera.status === 'stopped')
    ) {
      this.cameraDialog.close();
    }

    // The stage indicator and stop control live behind the settings modal.
    // Close settings once when the camera becomes active so the user can see
    // that the camera is on and stop it immediately. Reopening settings while
    // active is allowed and no longer auto-closes.
    if (
      camera.status === 'active' &&
      this.lastCameraStatus !== 'active' &&
      this.settingsDialog.open
    ) {
      this.closeSettings();
    }
    this.lastCameraStatus = camera.status;
  }

  private syncEnvironment(): void {
    const { locale, environment } = this.state;
    const preset = ENVIRONMENT_PRESETS[environment];
    const label = t(locale, ENVIRONMENT_LABEL_KEYS[environment]);

    this.stagePhase.textContent = t(locale, 'stage.phase', { environment: label });
    this.stageSubtitle.textContent = t(locale, ENVIRONMENT_DESCRIPTION_KEYS[environment]);
    this.environmentRail.setAttribute('aria-label', t(locale, 'environment.rail'));
    this.environmentGroup.setAttribute('aria-label', t(locale, 'environment.rail'));

    for (const button of this.environmentButtons) {
      const active = button.dataset.world === environment;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    }

    this.applyEnvironmentTokens(preset);
  }

  private syncJourneyMode(): void {
    const { locale, journeyMode, journeyProgress } = this.state;
    this.shell.dataset.journey = String(journeyMode);
    this.stage.dataset.journey = String(journeyMode);
    this.journeyModeButton.textContent = t(
      locale,
      journeyMode ? 'journey.modeSandbox' : 'journey.modeStart',
    );
    this.journeyModeButton.setAttribute(
      'aria-label',
      t(locale, journeyMode ? 'journey.modeSandbox' : 'journey.modeStart'),
    );
    this.journeyModeButton.setAttribute('aria-pressed', String(journeyMode));
    this.journeyProgressLabel.hidden = !journeyMode;
    this.journeyProgressLabel.textContent = t(locale, 'journey.progress', {
      count: formatNumber(locale, journeyProgress),
    });
    this.journeyProgressLabel.setAttribute(
      'aria-label',
      t(locale, 'journey.progressLabel', { count: journeyProgress }),
    );
    this.stateRail.hidden = journeyMode;
    this.environmentRail.hidden = journeyMode;

    for (const button of this.stateButtons) {
      button.disabled = journeyMode;
    }
    for (const button of this.environmentButtons) {
      button.disabled = journeyMode;
    }
  }

  private applyEnvironmentTokens(preset: (typeof ENVIRONMENT_PRESETS)[EnvironmentId]): void {
    const style = document.documentElement.style;

    document.documentElement.dataset.environment = preset.id;
    document.documentElement.classList.toggle(
      'is-reduced-motion',
      this.state.resolvedMotion === 'reduce',
    );
    style.setProperty('--gold', preset.ui.accent);
    style.setProperty('--gold-bright', preset.ui.accentBright);
    style.setProperty('--teal', preset.ui.secondary);
    style.setProperty('--bg', preset.ui.background);
    style.setProperty('--bg-soft', preset.ui.backgroundSoft);
    this.themeColorMeta?.setAttribute('content', preset.ui.background);
  }

  private applyTranslations(): void {
    const { locale } = this.state;

    document.documentElement.lang = locale;
    document.title = `${t(locale, 'brand.name')} — ${t(locale, 'brand.tagline')}`;

    for (const element of this.root.querySelectorAll<HTMLElement>('[data-i18n]')) {
      const key = element.dataset.i18n;
      if (isTranslationKey(key)) {
        element.textContent = t(locale, key);
      }
    }

    for (const element of this.root.querySelectorAll<HTMLElement>('[data-i18n-aria-label]')) {
      const key = element.dataset.i18nAriaLabel;
      if (isTranslationKey(key)) {
        element.setAttribute('aria-label', t(locale, key));
      }
    }

    this.topbarLanguage.setAttribute('aria-label', t(locale, 'topbar.language'));
    this.topbarLanguageText.textContent = getLocaleActionLabel(locale);
    this.introLanguageGroup.setAttribute('aria-label', t(locale, 'intro.language'));
    this.settingsLanguageGroup.setAttribute('aria-label', t(locale, 'settings.language'));
    this.settingsMotionGroup.setAttribute('aria-label', t(locale, 'settings.motion'));
    this.qualitySelect.setAttribute('aria-label', t(locale, 'settings.quality'));
    this.perfToggle.setAttribute('aria-label', t(locale, 'settings.perf'));
    this.versionLabel.textContent = t(locale, 'settings.version', { version: APP_VERSION });

    document.getElementById('scene')?.setAttribute('aria-label', t(locale, 'a11y.canvas'));
  }

  private renderQualityOptions(): void {
    const { locale, settings, quality, capabilities } = this.state;
    const recommended = recommendTier(capabilities);
    const options: HTMLOptionElement[] = [
      new Option(
        t(locale, 'settings.qualityAutoOption', { tier: QUALITY_LABELS[recommended] }),
        'auto',
      ),
    ];

    for (const spec of QUALITY_TIER_SPECS) {
      const supported = isTierSupported(spec.id, capabilities);
      const label = t(locale, 'settings.qualityOption', {
        tier: QUALITY_LABELS[spec.id],
        count: formatNumber(locale, spec.maxParticles),
      });
      const option = new Option(
        supported ? label : `${label} — ${t(locale, 'settings.qualityUnsupported')}`,
        spec.id,
      );
      option.disabled = !supported;
      options.push(option);
    }

    this.qualitySelect.replaceChildren(...options);
    this.qualitySelect.value = settings.quality;

    if (this.qualitySelect.value !== settings.quality) {
      this.qualitySelect.value = quality.mode === 'auto' ? 'auto' : quality.tier;
    }

    this.qualityBudget.textContent = t(locale, 'settings.qualityBudget', {
      count: formatNumber(locale, quality.maxParticles),
    });
    this.cinematicWarning.hidden = settings.quality !== 'cinematic';
    this.tierBadge.textContent = QUALITY_LABELS[quality.tier];
  }

  private syncControls(): void {
    const { locale, settings, quality, capabilities, resolvedMotion } = this.state;

    for (const button of this.localeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.locale === locale));
    }

    for (const button of this.motionButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.motion === settings.motion));
    }

    this.perfToggle.checked = settings.showPerf;
    this.perfToggle.disabled = !capabilities.webgl2;
    this.statusText.textContent = t(locale, 'stage.status', {
      tier: QUALITY_LABELS[quality.tier],
    });
    this.statusDot.dataset.state = capabilities.webgl2 ? 'ready' : 'off';
    this.shell.classList.toggle('is-reduced-motion', resolvedMotion === 'reduce');
    this.shell.dataset.motion = resolvedMotion;
  }
}

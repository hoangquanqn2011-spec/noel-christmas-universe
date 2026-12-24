import type {
  AtelierAnchor,
  AtelierTargetId,
  CameraErrorCode,
  CameraSnapshot,
  Capabilities,
  GestureSnapshot,
  HandTrack,
  Locale,
  MotionPreference,
  PassageSnapshot,
  PerfSample,
  GovernorSnapshot,
  PwaSnapshot,
  QualityMode,
  QualitySnapshot,
  Settings,
} from '@/contracts';
import { ATELIER_TARGET_IDS, GIFT_IDS, QUALITY_TIERS } from '@/contracts';
import { availableTiers, QUALITY_LABELS } from '@/config/quality';
import { getAtelierDetail } from '@/features/atelier/detail';
import { getMessage } from '@/features/atelier/messages';
import { GIFT_PASSAGES } from '@/features/atelier/passages';
import { APP_VERSION } from '@/config/app';
import { isWorldComplete, visitedWorlds, type VisitState } from '@/core/visit-store';
import { formatNumber, getLocaleActionLabel, t } from '@/i18n';
import { clamp } from '@/shared/math';

const TAU = Math.PI * 2;
const HAND_JOINTS = 21;
const HAND_WRIST = 0;
const HAND_PALM = [0, 5, 9, 13, 17] as const;
const HAND_TIPS = new Set([4, 8, 12, 16, 20]);

/**
 * Fine gold threads rather than a neon debug rig: the constellation should
 * read as the same material language as the tree lights.
 */
const HAND_CHAINS: ReadonlyArray<{
  readonly ink: string;
  readonly points: readonly number[];
}> = [
  { ink: 'rgba(232, 199, 143, 0.46)', points: [0, 1, 2, 3, 4] },
  { ink: 'rgba(247, 227, 187, 0.5)', points: [0, 5, 6, 7, 8] },
  { ink: 'rgba(226, 197, 146, 0.44)', points: [0, 9, 10, 11, 12] },
  { ink: 'rgba(218, 188, 174, 0.4)', points: [0, 13, 14, 15, 16] },
  { ink: 'rgba(191, 211, 219, 0.38)', points: [0, 17, 18, 19, 20] },
];

export interface UIState {
  readonly locale: Locale;
  readonly settings: Settings;
  readonly quality: QualitySnapshot;
  readonly capabilities: Capabilities;
  readonly resolvedMotion: 'full' | 'reduce';
  readonly selected: AtelierTargetId | null;
  readonly hovered: AtelierTargetId | null;
  readonly passage: PassageSnapshot;
  readonly camera: CameraSnapshot;
  readonly gesture: GestureSnapshot;
  readonly visits: VisitState;
  readonly pwa: PwaSnapshot;
}

export interface UIActions {
  readonly onEnter: () => void;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onMotionChange: (motion: MotionPreference) => void;
  readonly onQualityChange: (quality: QualityMode) => void;
  readonly onPerfToggle: (showPerf: boolean) => void;
  readonly onSoundToggle: (sound: boolean) => void;
  readonly onVolumeChange: (volume: number) => void;
  readonly onSettingsOpen: () => void;
  readonly onSettingsClose: () => void;
  readonly onCameraToggle: () => void;
  readonly onCameraCancel: () => void;
  readonly onCameraStop: () => void;
  readonly onInstallApp: () => void;
  readonly onApplyUpdate: () => void;
  readonly onGiftSelect: (target: AtelierTargetId) => void;
  readonly onAtlasSelect: (target: AtelierTargetId) => void;
  readonly onPassageSkip: () => void;
  readonly onMessageClose: () => void;
}

const MOTION_OPTIONS: readonly { id: MotionPreference; key: Parameters<typeof t>[1] }[] = [
  { id: 'system', key: 'settings.motionSystem' },
  { id: 'reduce', key: 'settings.motionReduce' },
  { id: 'full', key: 'settings.motionFull' },
];

/**
 * Attribution rows for the settings sheet. Names stay untranslated (they are
 * proper nouns); the licence identifiers are the canonical SPDX-style short
 * forms. The body and the project note are translated.
 */
const CREDITS: readonly { readonly name: string; readonly licence: string }[] = [
  { name: 'three.js', licence: 'MIT' },
  { name: 'MediaPipe Tasks Vision', licence: 'Apache-2.0' },
  { name: 'Poly Haven · scenery & textures', licence: 'CC0 1.0' },
  { name: 'Playfair Display & Be Vietnam Pro', licence: 'OFL 1.1' },
  { name: 'NOËL source & procedural artwork', licence: 'MIT' },
];

const CAMERA_ERROR_KEYS: Record<CameraErrorCode, Parameters<typeof t>[1]> = {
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

const cameraErrorKey = (code: CameraErrorCode): Parameters<typeof t>[1] => CAMERA_ERROR_KEYS[code];

const requireElement = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing UI element: ${selector}`);
  return element;
};

const template = `
  <a class="skip-link" href="#atelier-main" data-skip>Bỏ qua đến nội dung chính</a>

  <div class="atelier" data-atelier data-intro="true" data-card="closed">
    <header class="topbar" data-topbar>
      <a class="brand" href="./" aria-label="NOËL — về đầu trang">
        <span class="brand-mark" aria-hidden="true">N</span>
        <span class="brand-word">NOËL</span>
      </a>
      <div class="topbar-actions">
        <button class="ghost-button" type="button" data-action="language" aria-label="Đổi ngôn ngữ"></button>
        <button class="ghost-button" type="button" data-action="settings" aria-label="Cài đặt">
          <span class="ghost-icon" aria-hidden="true"></span>
          <span data-settings-label>Cài đặt</span>
        </button>
      </div>
    </header>

    <main class="scene" id="atelier-main" data-ui="stage">
      <div class="scene-caption">
        <p class="scene-eyebrow" data-scene-eyebrow></p>
        <h1 class="scene-title" data-scene-title></h1>
        <p class="scene-subtitle" data-scene-subtitle></p>
        <p class="scene-progress" data-scene-progress hidden></p>
      </div>

      <div class="target-layer" data-target-layer role="group" aria-label="">
        <p class="target-hint" data-hint></p>
      </div>

      <div class="hand-layer" data-hand-layer data-ui="hands" aria-hidden="true">
        <canvas class="hand-skeleton" data-hand-skeleton aria-hidden="true"></canvas>
        <div class="hand-frame" data-hand-frame hidden>
          <span class="hand-frame-inner"></span>
          <span class="hand-frame-label"
            ><span data-hand-name></span><span class="hand-frame-pinch" data-hand-pinch></span
          ></span>
        </div>
        <div class="hand-frame" data-hand-frame hidden>
          <span class="hand-frame-inner"></span>
          <span class="hand-frame-label"
            ><span data-hand-name></span><span class="hand-frame-pinch" data-hand-pinch></span
          ></span>
        </div>
      </div>

      <section class="passage" data-passage data-phase="idle" hidden aria-label="">
        <div class="passage-veil" aria-hidden="true"></div>
        <div class="passage-panel">
          <p class="passage-eyebrow" data-passage-eyebrow></p>
          <h2 class="passage-world" data-passage-world></h2>
          <p class="passage-line" data-passage-line></p>
          <div class="passage-rail" data-passage-rail aria-hidden="true"></div>
          <button class="text-button passage-skip" type="button" data-passage-skip></button>
        </div>
        <p class="sr-only" data-passage-status aria-live="polite"></p>
      </section>

      <aside class="message-card" data-message-card hidden aria-label="">
        <button class="card-close" type="button" data-message-close aria-label="">
          <span aria-hidden="true">×</span>
        </button>
        <p class="card-kicker" data-message-kicker></p>
        <h2 class="card-title" data-message-title></h2>
        <p class="card-body" data-message-body></p>
        <p class="card-signature" data-message-signature></p>
        <div class="card-rule" aria-hidden="true"></div>
        <p class="card-hint" data-message-hint></p>
      </aside>
    </main>

    <div class="perf" data-perf-panel hidden aria-label="Performance">
      <div class="perf-head"><span data-perf-tier>—</span><span data-perf-dpr>—</span></div>
      <dl>
        <div><dt>FPS</dt><dd data-perf="fps">—</dd></div>
        <div><dt>p95</dt><dd data-perf="p95">—</dd></div>
        <div>
          <dt data-perf-governor-label>Governor</dt>
          <dd data-perf="governor">—</dd>
        </div>
        <div><dt>Draw</dt><dd data-perf="draws">—</dd></div>
        <div><dt data-perf-focus-label>Focus</dt><dd data-perf="focus">—</dd></div>
        <div><dt>Tri</dt><dd data-perf="triangles">—</dd></div>
      </dl>
    </div>

    <div class="toasts" data-toasts aria-live="polite" aria-atomic="false"></div>

    <div class="intro" data-intro data-ui="intro">
      <div class="intro-glow" aria-hidden="true"></div>
      <div class="intro-aurora" aria-hidden="true"></div>
      <div class="intro-inner">
        <div class="intro-stars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <p class="intro-eyebrow" data-intro-eyebrow></p>
        <p class="intro-title" data-intro-title></p>
        <p class="intro-subtitle" data-intro-subtitle></p>
        <div class="intro-actions">
          <button class="primary-button" type="button" data-enter data-action="enter">
            <span data-enter-label></span>
            <span class="button-arrow" aria-hidden="true">→</span>
          </button>
          <button class="text-button" type="button" data-intro-language></button>
        </div>
        <div class="intro-notes">
          <p data-intro-hint></p>
          <p data-intro-privacy></p>
        </div>
      </div>
      <p class="intro-signature" aria-hidden="true">NOËL · 2026</p>
    </div>

    <dialog class="sheet" data-settings data-ui="settings" aria-labelledby="settings-title">
      <div class="sheet-panel">
        <header class="sheet-head">
          <p class="sheet-eyebrow">NOËL</p>
          <h2 id="settings-title" data-settings-title></h2>
          <button class="card-close" type="button" data-settings-close aria-label="">
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <div class="sheet-body">
          <fieldset class="field">
            <legend data-settings-language></legend>
            <div class="segmented" data-locale-group>
              <button type="button" data-locale="vi">Tiếng Việt</button>
              <button type="button" data-locale="en">English</button>
            </div>
          </fieldset>

          <fieldset class="field">
            <legend data-settings-motion></legend>
            <div class="segmented" data-motion-group></div>
            <p class="field-hint" data-motion-hint></p>
          </fieldset>

          <fieldset class="field">
            <legend id="settings-quality-title" data-settings-quality></legend>
            <div class="select-wrap">
              <select data-quality aria-labelledby="settings-quality-title"></select>
            </div>
            <p class="field-hint" data-quality-hint></p>
            <p class="field-warning" data-quality-warning hidden></p>
          </fieldset>

          <label class="switch-row">
            <span>
              <span data-settings-perf></span>
              <span class="field-hint" data-settings-perf-hint></span>
            </span>
            <input type="checkbox" data-perf-toggle />
          </label>

          <label class="switch-row">
            <span>
              <span data-settings-sound></span>
              <span class="field-hint" data-settings-sound-hint></span>
            </span>
            <input type="checkbox" data-sound-toggle />
          </label>

          <div class="volume-row" data-volume-row hidden>
            <label for="settings-volume" data-settings-volume></label>
            <input id="settings-volume" type="range" min="0" max="100" step="1" data-volume />
            <output class="volume-value" for="settings-volume" data-volume-value></output>
          </div>

          <section class="camera-section" aria-labelledby="camera-title">
            <h3 id="camera-title" data-camera-title></h3>
            <p class="field-hint" data-camera-hint></p>
            <p class="camera-status" data-camera-status aria-live="polite"></p>
            <div class="camera-actions">
              <button class="secondary-button" type="button" data-camera-toggle data-action="camera-toggle"></button>
              <button class="text-button" type="button" data-camera-stop hidden></button>
            </div>
          </section>

          <section class="pwa-section" aria-labelledby="pwa-title">
            <h3 id="pwa-title" data-pwa-title></h3>
            <p class="field-hint" data-pwa-hint></p>
            <p class="pwa-status" data-pwa-status aria-live="polite"></p>
            <p class="field-warning" data-pwa-update aria-live="polite" hidden></p>
            <div class="pwa-actions">
              <button class="secondary-button" type="button" data-pwa-install data-action="pwa-install" hidden></button>
              <button class="secondary-button" type="button" data-pwa-reload data-action="pwa-reload" hidden></button>
            </div>
          </section>

          <section class="privacy-section">
            <h3 data-privacy-title></h3>
            <p data-privacy-body></p>
          </section>

          <section class="atlas-section" aria-labelledby="atlas-title">
            <h3 id="atlas-title" data-atlas-title></h3>
            <p class="atlas-progress" data-atlas-progress></p>
            <ol class="atlas-list" data-atlas-list></ol>
            <p class="field-hint" data-atlas-hint></p>
          </section>

          <section class="credits-section" aria-labelledby="credits-title">
            <h3 id="credits-title" data-credits-title></h3>
            <p class="field-hint" data-credits-body></p>
            <ul class="credits-list" data-credits-list></ul>
            <p class="field-hint" data-credits-note></p>
          </section>

          <p class="version" data-version></p>
        </div>
      </div>
    </dialog>

    <dialog class="consent" data-consent data-ui="camera-consent" aria-labelledby="consent-title">
      <div class="consent-panel">
        <p class="sheet-eyebrow" data-consent-eyebrow></p>
        <h2 id="consent-title" data-consent-title></h2>
        <p class="consent-body" data-consent-body></p>
        <ul class="consent-points">
          <li data-consent-point-local></li>
          <li data-consent-point-record></li>
          <li data-consent-point-stop></li>
        </ul>
        <p class="field-warning" data-camera-error role="alert" hidden></p>
        <div class="consent-actions">
          <button class="primary-button" type="button" data-consent-allow></button>
          <button class="text-button" type="button" data-consent-cancel></button>
        </div>
      </div>
    </dialog>

    <div class="camera-dock" data-camera-dock data-ui="camera-indicator" hidden>
      <video class="camera-source" data-camera-source data-ui="camera-source" playsinline muted aria-label=""></video>
      <div class="camera-dock-meta">
        <span class="live-dot" aria-hidden="true"></span>
        <span data-camera-dock-label aria-live="polite"></span>
        <button class="text-button" type="button" data-camera-dock-stop data-action="camera-stop"></button>
      </div>
    </div>

    <div class="fallback" data-fallback hidden>
      <div class="fallback-panel">
        <p class="sheet-eyebrow">NOËL</p>
        <h2 data-fallback-title></h2>
        <p data-fallback-body></p>
        <button class="primary-button" type="button" data-fallback-settings></button>
      </div>
    </div>
  </div>
`;

/**
 * The visible Atelier shell: intro, accessible gift targets, message cards,
 * settings, the optional consent-gated camera and the performance read-out.
 */
export class UI {
  private readonly root: HTMLElement;
  private readonly actions: UIActions;
  private readonly container: HTMLElement;
  private readonly targetLayer: HTMLElement;
  private readonly targetButtons = new Map<AtelierTargetId, HTMLButtonElement>();
  private readonly handSkeleton: HTMLCanvasElement;
  private readonly handSkeletonContext: CanvasRenderingContext2D | null;
  private readonly handFrames: HTMLElement[];
  private readonly handNames: HTMLElement[];
  private readonly handPinches: HTMLElement[];
  private readonly messageCard: HTMLElement;
  private readonly messageKicker: HTMLElement;
  private readonly messageTitle: HTMLElement;
  private readonly messageBody: HTMLElement;
  private readonly messageHint: HTMLElement;
  private readonly passageOverlay: HTMLElement;
  private readonly passageEyebrow: HTMLElement;
  private readonly passageWorld: HTMLElement;
  private readonly passageLine: HTMLElement;
  private readonly passageRail: HTMLElement;
  private readonly passageSkip: HTMLButtonElement;
  private readonly passageStatus: HTMLElement;
  private readonly sceneProgress: HTMLElement;
  private readonly atlasProgress: HTMLElement;
  private readonly atlasList: HTMLElement;
  private readonly atlasButtons = new Map<AtelierTargetId, HTMLButtonElement>();
  private readonly creditsList: HTMLElement;
  private readonly intro: HTMLElement;
  private readonly settingsDialog: HTMLDialogElement;
  private readonly consentDialog: HTMLDialogElement;
  private readonly cameraDock: HTMLElement;
  private readonly cameraSourceElement: HTMLVideoElement;
  private readonly perfPanel: HTMLElement;
  private readonly toastLayer: HTMLElement;
  private readonly fallback: HTMLElement;
  private readonly qualitySelect: HTMLSelectElement;
  private readonly qualityWarning: HTMLElement;
  private readonly perfToggle: HTMLInputElement;
  private readonly soundToggle: HTMLInputElement;
  private readonly volumeInput: HTMLInputElement;
  private readonly volumeRow: HTMLElement;
  private readonly cameraToggle: HTMLButtonElement;
  private readonly cameraStop: HTMLButtonElement;
  private readonly pwaStatus: HTMLElement;
  private readonly pwaUpdate: HTMLElement;
  private readonly pwaInstall: HTMLButtonElement;
  private readonly pwaReload: HTMLButtonElement;
  private readonly motionGroup: HTMLElement;
  private readonly localeButtons: HTMLButtonElement[];
  private state: UIState;
  private introVisible = true;
  private messageTarget: AtelierTargetId | null = null;
  private handsVisible = false;
  private toastId = 0;
  private disposed = false;

  constructor(root: HTMLElement, state: UIState, actions: UIActions) {
    this.root = root;
    this.actions = actions;
    this.state = state;

    root.innerHTML = template;
    this.container = requireElement<HTMLElement>(root, '[data-atelier]');
    this.targetLayer = requireElement<HTMLElement>(root, '[data-target-layer]');
    this.handSkeleton = requireElement<HTMLCanvasElement>(root, '[data-hand-skeleton]');
    this.handSkeletonContext = this.handSkeleton.getContext('2d');
    this.handFrames = Array.from(root.querySelectorAll<HTMLElement>('[data-hand-frame]'));
    this.handNames = Array.from(root.querySelectorAll<HTMLElement>('[data-hand-name]'));
    this.handPinches = Array.from(root.querySelectorAll<HTMLElement>('[data-hand-pinch]'));
    this.messageCard = requireElement<HTMLElement>(root, '[data-message-card]');
    this.messageKicker = requireElement<HTMLElement>(root, '[data-message-kicker]');
    this.messageTitle = requireElement<HTMLElement>(root, '[data-message-title]');
    this.messageBody = requireElement<HTMLElement>(root, '[data-message-body]');
    this.messageHint = requireElement<HTMLElement>(root, '[data-message-hint]');
    this.passageOverlay = requireElement<HTMLElement>(root, '[data-passage]');
    this.passageEyebrow = requireElement<HTMLElement>(root, '[data-passage-eyebrow]');
    this.passageWorld = requireElement<HTMLElement>(root, '[data-passage-world]');
    this.passageLine = requireElement<HTMLElement>(root, '[data-passage-line]');
    this.passageRail = requireElement<HTMLElement>(root, '[data-passage-rail]');
    this.passageSkip = requireElement<HTMLButtonElement>(root, '[data-passage-skip]');
    this.passageStatus = requireElement<HTMLElement>(root, '[data-passage-status]');
    this.sceneProgress = requireElement<HTMLElement>(root, '[data-scene-progress]');
    this.atlasProgress = requireElement<HTMLElement>(root, '[data-atlas-progress]');
    this.atlasList = requireElement<HTMLElement>(root, '[data-atlas-list]');
    this.creditsList = requireElement<HTMLElement>(root, '[data-credits-list]');
    this.intro = requireElement<HTMLElement>(root, '.intro');
    this.settingsDialog = requireElement<HTMLDialogElement>(root, '[data-settings]');
    this.consentDialog = requireElement<HTMLDialogElement>(root, '[data-consent]');
    this.cameraDock = requireElement<HTMLElement>(root, '[data-camera-dock]');
    this.cameraSourceElement = requireElement<HTMLVideoElement>(root, '[data-camera-source]');
    this.perfPanel = requireElement<HTMLElement>(root, '[data-perf-panel]');
    this.toastLayer = requireElement<HTMLElement>(root, '[data-toasts]');
    this.fallback = requireElement<HTMLElement>(root, '[data-fallback]');
    this.qualitySelect = requireElement<HTMLSelectElement>(root, '[data-quality]');
    this.qualityWarning = requireElement<HTMLElement>(root, '[data-quality-warning]');
    this.perfToggle = requireElement<HTMLInputElement>(root, '[data-perf-toggle]');
    this.soundToggle = requireElement<HTMLInputElement>(root, '[data-sound-toggle]');
    this.volumeInput = requireElement<HTMLInputElement>(root, '[data-volume]');
    this.volumeRow = requireElement<HTMLElement>(root, '[data-volume-row]');
    this.cameraToggle = requireElement<HTMLButtonElement>(root, '[data-camera-toggle]');
    this.cameraStop = requireElement<HTMLButtonElement>(root, '[data-camera-stop]');
    this.pwaStatus = requireElement<HTMLElement>(root, '[data-pwa-status]');
    this.pwaUpdate = requireElement<HTMLElement>(root, '[data-pwa-update]');
    this.pwaInstall = requireElement<HTMLButtonElement>(root, '[data-pwa-install]');
    this.pwaReload = requireElement<HTMLButtonElement>(root, '[data-pwa-reload]');
    this.motionGroup = requireElement<HTMLElement>(root, '[data-motion-group]');
    this.localeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-locale]'));

    this.buildTargets();
    this.buildPassageRail();
    this.buildAtlas();
    this.buildCredits();
    this.bind();
    this.update(state);
  }

  get isIntroVisible(): boolean {
    return this.introVisible;
  }

  get cameraSource(): HTMLVideoElement {
    return this.cameraSourceElement;
  }

  hideIntro(): void {
    if (!this.introVisible) return;
    this.introVisible = false;
    this.container.dataset.intro = 'false';
    this.intro.classList.add('is-leaving');
    window.setTimeout(() => {
      if (!this.disposed) this.intro.hidden = true;
    }, 900);
  }

  showIntro(): void {
    this.introVisible = true;
    this.intro.hidden = false;
    this.intro.classList.remove('is-leaving');
    this.container.dataset.intro = 'true';
  }

  update(state: UIState): void {
    this.state = state;
    const locale = state.locale;
    document.documentElement.lang = locale;

    this.setText('[data-intro-eyebrow]', t(locale, 'atelier.intro.eyebrow'));
    this.setText('[data-intro-title]', t(locale, 'atelier.intro.title'));
    this.setText('[data-intro-subtitle]', t(locale, 'atelier.intro.subtitle'));
    this.setText('[data-enter-label]', t(locale, 'atelier.intro.enter'));
    this.setText('[data-intro-hint]', t(locale, 'atelier.intro.hint'));
    this.setText('[data-intro-privacy]', t(locale, 'atelier.intro.privacy'));
    this.setText(
      '[data-intro-language]',
      `${t(locale, 'atelier.intro.language')} · ${getLocaleActionLabel(locale)}`,
    );
    this.setText('[data-scene-eyebrow]', t(locale, 'atelier.scene.eyebrow'));
    this.setText('[data-scene-title]', t(locale, 'atelier.scene.title'));
    this.setText('[data-scene-subtitle]', t(locale, 'atelier.scene.subtitle'));
    this.setText('[data-hint]', t(locale, 'atelier.hint'));
    this.setText('[data-settings-label]', t(locale, 'topbar.settings'));
    this.setAttribute('[data-action="language"]', 'aria-label', t(locale, 'topbar.language'));
    this.setAttribute('[data-action="settings"]', 'aria-label', t(locale, 'topbar.settings'));
    this.setText('[data-action="language"]', getLocaleActionLabel(locale));
    this.setText('[data-skip]', t(locale, 'topbar.skip'));
    this.setText('[data-settings-title]', t(locale, 'settings.title'));
    this.setAttribute('[data-settings-close]', 'aria-label', t(locale, 'settings.close'));
    this.setText('[data-settings-language]', t(locale, 'settings.language'));
    this.setText('[data-settings-motion]', t(locale, 'settings.motion'));
    this.setText('[data-motion-hint]', t(locale, 'settings.motionHint'));
    this.setText('[data-settings-quality]', t(locale, 'settings.quality'));
    this.setText('[data-quality-hint]', t(locale, 'atelier.qualityHint'));
    this.setText('[data-settings-perf]', t(locale, 'settings.perf'));
    this.setText('[data-settings-perf-hint]', t(locale, 'settings.perfHint'));
    this.setText('[data-settings-sound]', t(locale, 'settings.sound'));
    this.setText('[data-settings-sound-hint]', t(locale, 'settings.soundHint'));
    this.setText('[data-settings-volume]', t(locale, 'settings.volume'));
    this.setText('[data-camera-title]', t(locale, 'camera.title'));
    this.setText('[data-camera-hint]', t(locale, 'atelier.settings.cameraHint'));
    this.setText('[data-privacy-title]', t(locale, 'settings.privacyTitle'));
    this.setText('[data-privacy-body]', t(locale, 'settings.privacyBody'));
    this.setText('[data-atlas-title]', t(locale, 'settings.atlasTitle'));
    this.setText('[data-atlas-hint]', t(locale, 'settings.atlasHint'));
    this.setText('[data-credits-title]', t(locale, 'settings.creditsTitle'));
    this.setText('[data-credits-body]', t(locale, 'settings.creditsBody'));
    this.setText('[data-credits-note]', t(locale, 'settings.creditsNote'));
    this.setText('[data-version]', t(locale, 'settings.version', { version: APP_VERSION }));
    this.setText('[data-camera-stop]', t(locale, 'camera.stop'));
    this.setText('[data-camera-dock-stop]', t(locale, 'camera.stop'));
    this.setText('[data-pwa-title]', t(locale, 'settings.pwaTitle'));
    this.setText('[data-pwa-hint]', t(locale, 'settings.pwaHint'));
    this.pwaInstall.textContent = t(locale, 'settings.pwaInstall');
    this.pwaReload.textContent = t(locale, 'settings.pwaReload');
    this.setText('[data-fallback-title]', t(locale, 'fallback.title'));
    this.setText('[data-fallback-body]', t(locale, 'fallback.body'));
    this.setText('[data-fallback-settings]', t(locale, 'fallback.settings'));
    this.setText('[data-consent-eyebrow]', t(locale, 'camera.eyebrow'));
    this.setText('[data-consent-title]', t(locale, 'camera.consentTitle'));
    this.setText('[data-consent-body]', t(locale, 'camera.consentBody'));
    this.setText('[data-consent-point-local]', t(locale, 'camera.pointLocal'));
    this.setText('[data-consent-point-record]', t(locale, 'camera.pointNoRecord'));
    this.setText('[data-consent-point-stop]', t(locale, 'camera.pointStop'));
    this.setText('[data-consent-allow]', t(locale, 'camera.allow'));
    this.setText('[data-consent-cancel]', t(locale, 'camera.cancel'));
    this.setAttribute('[data-camera-source]', 'aria-label', t(locale, 'atelier.camera.preview'));
    this.setAttribute('[data-target-layer]', 'aria-label', t(locale, 'atelier.targets.label'));
    this.setAttribute('[data-perf-panel]', 'aria-label', t(locale, 'perf.title'));
    this.setText('[data-perf-governor-label]', t(locale, 'perf.governor'));
    this.setText('[data-perf-focus-label]', t(locale, 'atelier.perf.focus'));
    this.setAttribute('[data-passage]', 'aria-label', t(locale, 'atelier.passage.label'));
    this.passageSkip.textContent = t(locale, 'atelier.passage.skip');

    this.renderLocaleButtons(locale);
    this.renderMotionOptions(locale);
    this.renderQualityOptions(locale);
    this.renderTargets(locale);
    this.renderHandLabels(locale);
    this.renderAtlas(locale);
    this.renderSceneProgress(locale);
    this.perfToggle.checked = state.settings.showPerf;
    this.soundToggle.checked = state.settings.sound;
    this.volumeRow.hidden = !state.settings.sound;
    const volumePercent = Math.round(state.settings.volume * 100);
    this.volumeInput.value = String(volumePercent);
    this.volumeInput.setAttribute('aria-valuetext', `${volumePercent}%`);
    this.setText('[data-volume-value]', `${volumePercent}%`);
    this.renderCamera(locale);
    this.renderPwa(locale);

    // Mirror the in-app motion setting onto the document so CSS-only motion
    // honours it exactly like the OS `prefers-reduced-motion` query.
    const reducedMotion =
      state.settings.motion === 'reduce' ||
      (state.settings.motion === 'system' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    document.documentElement.dataset.motion = reducedMotion ? 'reduce' : 'full';

    this.renderPassage(locale);

    const cardReady =
      state.selected !== null && (state.selected === 'star' || state.passage.phase === 'arrived');
    if (cardReady && state.selected) {
      this.renderMessage(state.selected, locale);
      this.openMessageCard();
    } else {
      this.closeMessageCard();
    }
  }

  setAnchors(anchors: readonly AtelierAnchor[]): void {
    for (const anchor of anchors) {
      const button = this.targetButtons.get(anchor.id);
      if (!button) continue;
      button.hidden = !anchor.visible;
      if (!anchor.visible) continue;
      button.style.transform = `translate3d(${Math.round(anchor.x)}px, ${Math.round(anchor.y)}px, 0) translate(-50%, -100%)`;
    }
  }

  /**
   * Positions the two tracking frames. Called at tracker rate, so it only
   * writes transforms and cached labels; unused frames are removed from layout.
   */
  setHands(hands: readonly HandTrack[]): void {
    if (this.disposed) return;

    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const compact = width < 700;
    const visible = hands.length > 0;

    if (this.handsVisible !== visible) {
      this.handsVisible = visible;
      this.setText(
        '[data-camera-dock-label]',
        t(this.state.locale, visible ? 'camera.tracking' : 'camera.waiting'),
      );
    }

    this.drawHandSkeletons(hands, width, height);

    for (let index = 0; index < this.handFrames.length; index += 1) {
      const frame = this.handFrames[index];
      if (!frame) continue;
      const hand = hands[index];

      if (!hand) {
        frame.hidden = true;
        frame.dataset.visible = 'false';
        continue;
      }

      // The reticle marks the palm anchor; the constellation is allowed to
      // extend past it toward the fingertips, like a star chart.
      const size = clamp(
        hand.span * (compact ? 860 : 1080),
        compact ? 48 : 56,
        compact ? 118 : 152,
      );
      const margin = size / 2 + 8;
      const x = clamp(hand.x * width, margin, width - margin);
      const y = clamp(hand.y * height, margin, height - margin);

      frame.hidden = false;
      frame.dataset.visible = 'true';
      frame.dataset.pinching = hand.isPinching ? 'true' : 'false';
      frame.style.width = `${size.toFixed(1)}px`;
      frame.style.height = `${size.toFixed(1)}px`;
      frame.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;

      const name = this.handNames[index];
      const nameText = t(
        this.state.locale,
        index === 0 ? 'atelier.hands.one' : 'atelier.hands.two',
      );
      if (name && name.textContent !== nameText) name.textContent = nameText;

      const pinch = this.handPinches[index];
      const pinchText = hand.isPinching ? t(this.state.locale, 'atelier.hands.pinch') : '';
      if (pinch && pinch.textContent !== pinchText) pinch.textContent = pinchText;
    }
  }

  /**
   * Draws the decorative constellation at tracker rate. It stays in CSS pixels
   * and is capped at DPR 2 so a high-density phone does not quadruple the
   * canvas fill for a 21-point overlay. The last frame remains on the canvas
   * while the layer fades out when the hands leave.
   */
  private drawHandSkeletons(hands: readonly HandTrack[], width: number, height: number): void {
    const canvas = this.handSkeleton;
    const ctx = this.handSkeletonContext;
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.dataset.visible = hands.length > 0 ? 'true' : 'false';
    if (hands.length === 0) return;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const hand of hands) {
      const points = hand.landmarks;
      if (points.length < HAND_JOINTS) continue;

      ctx.globalAlpha = (0.35 + clamp(hand.confidence, 0, 1) * 0.3) * clamp(hand.presence, 0, 1);

      // A barely-there palm veil gives the threads a body without filling the
      // scene with a solid shape.
      ctx.beginPath();
      for (const [step, index] of HAND_PALM.entries()) {
        const point = points[index];
        if (!point) continue;
        if (step === 0) ctx.moveTo(point.x * width, point.y * height);
        else ctx.lineTo(point.x * width, point.y * height);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(236, 213, 170, 0.02)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(236, 213, 170, 0.1)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      for (const chain of HAND_CHAINS) {
        ctx.beginPath();
        for (let step = 1; step < chain.points.length; step += 1) {
          const from = points[chain.points[step - 1] ?? -1];
          const to = points[chain.points[step] ?? -1];
          if (!from || !to) continue;
          ctx.moveTo(from.x * width, from.y * height);
          ctx.lineTo(to.x * width, to.y * height);
        }
        ctx.strokeStyle = chain.ink;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      for (let index = 0; index < HAND_JOINTS; index += 1) {
        const point = points[index];
        if (!point) continue;

        const tip = HAND_TIPS.has(index);
        const depth = clamp(1 - point.z * 1.8, 0.78, 1.35);
        const radius = (tip ? 2.4 : index === HAND_WRIST ? 2.1 : 1.5) * depth;
        const x = point.x * width;
        const y = point.y * height;

        if (tip) {
          ctx.beginPath();
          ctx.arc(x, y, radius + 3.6, 0, TAU);
          ctx.fillStyle = 'rgba(246, 226, 184, 0.07)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fillStyle = tip ? 'rgba(252, 238, 207, 0.88)' : 'rgba(240, 222, 186, 0.68)';
        ctx.fill();
      }

      const thumb = points[4];
      const indexTip = points[8];
      if (thumb && indexTip && (hand.isPinching || hand.pinch < 0.36)) {
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(255, 223, 160, 0.9)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(thumb.x * width, thumb.y * height);
        ctx.lineTo(indexTip.x * width, indexTip.y * height);
        ctx.stroke();
        ctx.restore();

        const midX = ((thumb.x + indexTip.x) / 2) * width;
        const midY = ((thumb.y + indexTip.y) / 2) * height;
        ctx.beginPath();
        ctx.arc(midX, midY, 1.8, 0, TAU);
        ctx.fillStyle = 'rgba(255, 231, 181, 0.88)';
        ctx.fill();
      }

      // The index fingertip is the focus aim. A faint dashed orbit marks it
      // without turning the constellation into a targeting reticle.
      if (indexTip) {
        const aimDepth = clamp(1 - indexTip.z * 1.8, 0.78, 1.35);
        ctx.save();
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = 'rgba(248, 228, 186, 0.34)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(indexTip.x * width, indexTip.y * height, 7.4 * aimDepth, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  setPerf(
    sample: PerfSample,
    quality: QualitySnapshot,
    pixelRatio: number,
    governor: GovernorSnapshot,
  ): void {
    const locale = this.state.locale;
    this.setText(
      '[data-perf="fps"]',
      formatNumber(locale, sample.fps, { maximumFractionDigits: 0 }),
    );
    this.setText(
      '[data-perf="p95"]',
      `${formatNumber(locale, sample.p95FrameMs, { maximumFractionDigits: 1 })} ms`,
    );
    this.setText(
      '[data-perf="governor"]',
      `${t(locale, governor.mode === 'auto' ? 'perf.modeAuto' : 'perf.modeManual')} · ${formatNumber(locale, governor.scale, { maximumFractionDigits: 2 })}×`,
    );
    this.setText('[data-perf="draws"]', formatNumber(locale, sample.drawCalls));
    this.setText(
      '[data-perf="focus"]',
      `${formatNumber(locale, sample.focusDistance, { maximumFractionDigits: 1 })} m`,
    );
    this.setText('[data-perf="triangles"]', formatNumber(locale, sample.triangles));
    this.setText('[data-perf-tier]', QUALITY_LABELS[quality.tier]);
    this.setText(
      '[data-perf-dpr]',
      `DPR ${formatNumber(locale, pixelRatio, { maximumFractionDigits: 2 })}`,
    );
  }

  setPerfVisible(visible: boolean): void {
    this.perfPanel.hidden = !visible;
  }

  toast(
    message: string,
    tone: 'neutral' | 'success' | 'warning' = 'neutral',
    duration = 4200,
  ): void {
    const element = document.createElement('div');
    element.className = `toast toast--${tone}`;
    element.dataset.toast = String(++this.toastId);
    element.dataset.ui = 'toast';
    element.textContent = message;
    this.toastLayer.append(element);
    window.setTimeout(() => element.classList.add('is-visible'), 20);
    window.setTimeout(() => {
      element.classList.remove('is-visible');
      window.setTimeout(() => element.remove(), 320);
    }, duration);
  }

  showFallback(): void {
    this.fallback.hidden = false;
    this.fallback.classList.add('is-visible');
  }

  openSettings(): void {
    if (!this.settingsDialog.open) this.settingsDialog.showModal();
    this.actions.onSettingsOpen();
  }

  closeSettings(): void {
    if (this.settingsDialog.open) this.settingsDialog.close();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.innerHTML = '';
  }

  private buildPassageRail(): void {
    for (const id of GIFT_IDS) {
      const step = document.createElement('span');
      step.className = 'passage-step';
      step.dataset.passageStep = id;
      this.passageRail.append(step);
    }
  }

  private buildAtlas(): void {
    for (const id of ATELIER_TARGET_IDS) {
      const message = getMessage(id);
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'atlas-row';
      button.dataset.atlas = id;
      button.innerHTML = `
        <span class="atlas-index" aria-hidden="true">${message.index}</span>
        <span class="atlas-copy">
          <span class="atlas-name"></span>
          <span class="atlas-world"></span>
        </span>
        <span class="atlas-status" data-atlas-status></span>
      `;
      button.addEventListener('click', () => {
        this.closeSettings();
        this.actions.onAtlasSelect(id);
      });
      item.append(button);
      this.atlasList.append(item);
      this.atlasButtons.set(id, button);
    }
  }

  private buildCredits(): void {
    for (const credit of CREDITS) {
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = credit.name;
      const licence = document.createElement('span');
      licence.className = 'credits-licence';
      licence.textContent = credit.licence;
      item.append(name, licence);
      this.creditsList.append(item);
    }
  }

  private renderAtlas(locale: Locale): void {
    const visits = this.state.visits;
    const count = visitedWorlds(visits);
    const complete = isWorldComplete(visits);

    this.atlasProgress.textContent = complete
      ? t(locale, 'settings.atlasComplete')
      : t(locale, 'settings.atlasProgress', { count });
    this.atlasProgress.dataset.complete = String(complete);

    for (const [id, button] of this.atlasButtons) {
      const message = getMessage(id);
      const name = t(locale, message.nameKey);
      const world =
        id === 'star'
          ? t(locale, 'atelier.star.title')
          : t(locale, `atelier.${id}.world` as Parameters<typeof t>[1]);
      const visited = id === 'star' ? visits.star : visits.worlds.includes(id);
      const status = visited
        ? t(locale, 'settings.atlasVisited')
        : t(locale, 'settings.atlasUnvisited');

      const nameElement = button.querySelector<HTMLElement>('.atlas-name');
      if (nameElement) nameElement.textContent = name;
      const worldElement = button.querySelector<HTMLElement>('.atlas-world');
      if (worldElement) worldElement.textContent = world;
      const statusElement = button.querySelector<HTMLElement>('[data-atlas-status]');
      if (statusElement) statusElement.textContent = status;

      button.dataset.visited = String(visited);
      button.setAttribute(
        'aria-label',
        id === 'star'
          ? `${t(locale, 'atelier.target.star')} · ${status}`
          : `${t(locale, 'atelier.target.gift', { index: message.index, name })} · ${status}`,
      );
    }
  }

  private renderSceneProgress(locale: Locale): void {
    const visits = this.state.visits;
    const count = visitedWorlds(visits);
    const complete = isWorldComplete(visits);

    this.sceneProgress.hidden = count === 0;
    this.sceneProgress.textContent = complete
      ? t(locale, 'atelier.scene.progressComplete')
      : t(locale, 'atelier.scene.progress', { count });
    this.sceneProgress.dataset.complete = String(complete);
  }

  private buildTargets(): void {
    for (const id of ATELIER_TARGET_IDS) {
      const message = getMessage(id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `target${id === 'star' ? ' target--star' : ''}`;
      button.dataset.target = id;
      button.hidden = true;
      button.innerHTML = `
        <span class="target-ring" aria-hidden="true"><span class="target-index">${message.index}</span></span>
        <span class="target-name"></span>
      `;
      button.addEventListener('click', () => {
        this.actions.onGiftSelect(id);
      });
      this.targetLayer.append(button);
      this.targetButtons.set(id, button);
    }
  }

  private bind(): void {
    requireElement<HTMLButtonElement>(this.root, '[data-enter]').addEventListener('click', () => {
      this.actions.onEnter();
    });
    requireElement<HTMLButtonElement>(this.root, '[data-intro-language]').addEventListener(
      'click',
      () => this.actions.onLocaleChange(this.nextLocale()),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-action="language"]').addEventListener(
      'click',
      () => this.actions.onLocaleChange(this.nextLocale()),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-action="settings"]').addEventListener(
      'click',
      () => this.openSettings(),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-settings-close]').addEventListener(
      'click',
      () => this.closeSettings(),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-message-close]').addEventListener(
      'click',
      () => this.actions.onMessageClose(),
    );
    this.passageSkip.addEventListener('click', () => this.actions.onPassageSkip());
    requireElement<HTMLButtonElement>(this.root, '[data-consent-allow]').addEventListener(
      'click',
      () => this.actions.onCameraToggle(),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-consent-cancel]').addEventListener(
      'click',
      () => this.actions.onCameraCancel(),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-camera-dock-stop]').addEventListener(
      'click',
      () => this.actions.onCameraStop(),
    );
    requireElement<HTMLButtonElement>(this.root, '[data-fallback-settings]').addEventListener(
      'click',
      () => this.openSettings(),
    );
    this.cameraToggle.addEventListener('click', () => this.actions.onCameraToggle());
    this.cameraStop.addEventListener('click', () => this.actions.onCameraStop());
    this.pwaInstall.addEventListener('click', () => this.actions.onInstallApp());
    this.pwaReload.addEventListener('click', () => this.actions.onApplyUpdate());
    this.qualitySelect.addEventListener('change', () => {
      this.actions.onQualityChange(this.qualitySelect.value as QualityMode);
    });
    this.perfToggle.addEventListener('change', () => {
      this.actions.onPerfToggle(this.perfToggle.checked);
    });
    this.soundToggle.addEventListener('change', () => {
      this.actions.onSoundToggle(this.soundToggle.checked);
    });
    this.volumeInput.addEventListener('input', () => {
      this.actions.onVolumeChange(Number(this.volumeInput.value) / 100);
    });
    for (const button of this.localeButtons) {
      button.addEventListener('click', () => {
        const locale = button.dataset.locale;
        if (locale === 'vi' || locale === 'en') this.actions.onLocaleChange(locale);
      });
    }
    this.motionGroup.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const button = target.closest<HTMLButtonElement>('[data-motion]');
      const motion = button?.dataset.motion;
      if (motion === 'system' || motion === 'reduce' || motion === 'full') {
        this.actions.onMotionChange(motion);
      }
    });
    this.settingsDialog.addEventListener('close', () => this.actions.onSettingsClose());
    this.consentDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.actions.onCameraCancel();
    });
    document.addEventListener('keydown', this.handleKeyDown);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.matches('input, select, textarea') || target.isContentEditable)
    ) {
      return;
    }

    if (this.introVisible) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.actions.onEnter();
      } else if (event.key === 'Tab') {
        this.trapIntroFocus(event);
      }
      return;
    }

    if (event.key === 'Escape') {
      const journey =
        this.state.passage.gift !== null &&
        this.state.passage.phase !== 'idle' &&
        this.state.passage.phase !== 'arrived';
      if (journey) {
        event.preventDefault();
        this.actions.onPassageSkip();
      } else if (this.messageTarget) {
        event.preventDefault();
        this.actions.onMessageClose();
      } else if (this.settingsDialog.open) {
        this.closeSettings();
      }
      return;
    }

    if (event.key >= '1' && event.key <= '7') {
      const id = ATELIER_TARGET_IDS[Number(event.key) - 1];
      if (id) {
        event.preventDefault();
        this.actions.onGiftSelect(id);
      }
    } else if (event.key === '0') {
      event.preventDefault();
      this.actions.onGiftSelect('star');
    }
  };

  private trapIntroFocus(event: KeyboardEvent): void {
    const focusable = Array.from(
      this.intro.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => !element.hidden && element.tabIndex >= 0);
    if (focusable.length === 0) return;

    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = document.activeElement;

    if (!this.intro.contains(active)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private renderTargets(locale: Locale): void {
    for (const [id, button] of this.targetButtons) {
      const message = getMessage(id);
      const name = t(locale, message.nameKey);
      const label = button.querySelector<HTMLElement>('.target-name');
      if (label) label.textContent = name;
      button.setAttribute(
        'aria-label',
        id === 'star'
          ? t(locale, 'atelier.target.star')
          : t(locale, 'atelier.target.gift', { index: message.index, name }),
      );
      button.classList.toggle('is-selected', this.state.selected === id);
      button.classList.toggle('is-hovered', this.state.hovered === id);
      button.setAttribute('aria-pressed', String(this.state.selected === id));
    }
  }

  private renderHandLabels(locale: Locale): void {
    this.handFrames.forEach((frame, index) => {
      if (frame.hidden) return;
      const name = this.handNames[index];
      if (name) {
        name.textContent = t(locale, index === 0 ? 'atelier.hands.one' : 'atelier.hands.two');
      }
      const pinch = this.handPinches[index];
      if (pinch) {
        pinch.textContent =
          frame.dataset.pinching === 'true' ? t(locale, 'atelier.hands.pinch') : '';
      }
    });
  }

  private renderPassage(locale: Locale): void {
    const passage = this.state.passage;
    const active = passage.gift !== null && passage.phase !== 'idle' && passage.phase !== 'arrived';

    this.container.dataset.journey = active ? passage.phase : 'idle';
    this.passageOverlay.hidden = !active;
    this.passageOverlay.dataset.phase = passage.phase;

    if (!active || passage.gift === null) {
      this.passageStatus.textContent = '';
      return;
    }

    const gift = passage.gift;
    const message = getMessage(gift);
    const world = t(locale, `atelier.${gift}.world` as Parameters<typeof t>[1]);
    const line = t(locale, `atelier.${gift}.line` as Parameters<typeof t>[1]);

    this.passageOverlay.style.setProperty('--passage-accent', GIFT_PASSAGES[gift].accent);
    this.passageEyebrow.textContent = t(locale, 'atelier.passage.eyebrow', {
      index: message.index,
      world,
    });
    this.passageWorld.textContent = world;
    this.passageLine.textContent = line;
    this.passageStatus.textContent = t(
      locale,
      passage.phase === 'opening' ? 'atelier.passage.status' : 'atelier.passage.travelling',
      { index: message.index, world },
    );

    for (const step of this.passageRail.children) {
      if (step instanceof HTMLElement) {
        step.dataset.current = String(step.dataset.passageStep === gift);
      }
    }
  }

  private renderMessage(id: AtelierTargetId, locale: Locale): void {
    const message = getMessage(id);
    const finale = id === 'star' && isWorldComplete(this.state.visits);
    this.messageTarget = id;
    this.messageCard.dataset.finale = String(finale);
    this.messageKicker.textContent = t(
      locale,
      finale ? 'atelier.star.finaleKicker' : message.kickerKey,
    );
    this.messageTitle.textContent = t(
      locale,
      finale ? 'atelier.star.finaleTitle' : message.titleKey,
    );
    this.messageBody.textContent = t(locale, finale ? 'atelier.star.finaleBody' : message.bodyKey);
    this.messageHint.textContent = t(
      locale,
      finale
        ? 'atelier.card.finaleHint'
        : id === 'star'
          ? 'atelier.card.starHint'
          : 'atelier.card.hint',
    );
    this.setText('[data-message-signature]', t(locale, 'atelier.card.signature'));
    this.setAttribute('[data-message-card]', 'aria-label', t(locale, 'atelier.card.label'));
    this.setAttribute('[data-message-close]', 'aria-label', t(locale, 'atelier.card.close'));
  }

  private openMessageCard(): void {
    this.messageCard.hidden = false;
    this.container.dataset.card = 'open';
    window.requestAnimationFrame(() => {
      if (!this.disposed) this.messageCard.classList.add('is-open');
    });
  }

  private closeMessageCard(): void {
    if (this.messageTarget === null && this.messageCard.hidden) return;
    this.messageTarget = null;
    this.messageCard.classList.remove('is-open');
    this.container.dataset.card = 'closed';
    window.setTimeout(() => {
      if (!this.disposed && this.messageTarget === null) this.messageCard.hidden = true;
    }, 360);
  }

  private renderLocaleButtons(locale: Locale): void {
    for (const button of this.localeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.locale === locale));
    }
  }

  private renderMotionOptions(locale: Locale): void {
    this.motionGroup.innerHTML = '';
    for (const option of MOTION_OPTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.motion = option.id;
      button.textContent = t(locale, option.key);
      button.setAttribute('aria-pressed', String(this.state.settings.motion === option.id));
      this.motionGroup.append(button);
    }
  }

  private renderQualityOptions(locale: Locale): void {
    const supported = new Set(availableTiers(this.state.capabilities));
    this.qualitySelect.innerHTML = '';

    const autoOption = document.createElement('option');
    autoOption.value = 'auto';
    autoOption.textContent = t(locale, 'settings.qualityAutoOption', {
      tier: QUALITY_LABELS[this.state.quality.tier],
    });
    this.qualitySelect.append(autoOption);

    for (const tier of QUALITY_TIERS) {
      const option = document.createElement('option');
      option.value = tier;
      const detail = getAtelierDetail(tier);
      option.textContent = t(locale, 'atelier.qualityOption', {
        tier: QUALITY_LABELS[tier],
        count: formatNumber(locale, detail.needleTufts),
      });
      option.disabled = !supported.has(tier);
      this.qualitySelect.append(option);
    }

    this.qualitySelect.value = this.state.settings.quality;
    const cinematic = this.state.quality.tier === 'cinematic';
    this.qualityWarning.hidden = !cinematic;
    this.qualityWarning.textContent = cinematic ? t(locale, 'settings.cinematicWarning') : '';
  }

  private renderPwa(locale: Locale): void {
    const pwa = this.state.pwa;
    const network = t(locale, pwa.online ? 'settings.pwaOnline' : 'settings.pwaOffline');
    const readiness = pwa.installed
      ? t(locale, 'settings.pwaInstalled')
      : pwa.offlineReady
        ? t(locale, 'settings.pwaOfflineReady')
        : pwa.offlineSupported
          ? t(locale, 'settings.pwaOfflinePending')
          : t(locale, 'settings.pwaOfflineUnavailable');

    this.pwaStatus.textContent = `${network} · ${readiness}`;
    this.pwaStatus.dataset.online = String(pwa.online);
    this.pwaStatus.dataset.installed = String(pwa.installed);
    this.pwaStatus.dataset.offlineReady = String(pwa.offlineReady);
    this.pwaStatus.dataset.updateReady = String(pwa.updateReady);
    this.pwaInstall.hidden = !pwa.installable || pwa.installed;
    this.pwaReload.hidden = !pwa.updateReady;
    this.pwaUpdate.hidden = !pwa.updateReady;
    this.pwaUpdate.textContent = pwa.updateReady ? t(locale, 'settings.pwaUpdateReady') : '';
  }

  private renderCamera(locale: Locale): void {
    const camera = this.state.camera;
    const status = camera.status;
    const label = t(locale, `camera.status.${status}` as Parameters<typeof t>[1]);
    this.setText('[data-camera-status]', label);

    const active = status === 'active';
    this.cameraToggle.hidden = active || status === 'requesting';
    this.cameraToggle.disabled = status === 'requesting';
    this.cameraToggle.textContent =
      status === 'denied' || status === 'error'
        ? t(locale, 'camera.retry')
        : t(locale, 'camera.enable');
    this.cameraStop.hidden = !active;
    this.cameraDock.hidden = !active;
    this.cameraSourceElement.controls = false;
    this.setText(
      '[data-camera-dock-label]',
      t(locale, this.handsVisible ? 'camera.tracking' : 'camera.waiting'),
    );

    const errorElement = this.root.querySelector<HTMLElement>('[data-camera-error]');
    if (errorElement) {
      const message = camera.error ? t(locale, cameraErrorKey(camera.error)) : '';
      errorElement.textContent = message;
      errorElement.hidden = message.length === 0;
    }

    const wantsConsent =
      status === 'consent' ||
      status === 'requesting' ||
      ((status === 'denied' || status === 'error') && camera.error !== null);

    if (wantsConsent) {
      if (this.settingsDialog.open) this.closeSettings();
      if (!this.consentDialog.open) this.consentDialog.showModal();
    } else if (this.consentDialog.open) {
      this.consentDialog.close();
    }

    if (active && this.settingsDialog.open) this.closeSettings();
  }

  private nextLocale(): Locale {
    return this.state.locale === 'vi' ? 'en' : 'vi';
  }

  private setText(selector: string, value: string): void {
    const element = this.root.querySelector<HTMLElement>(selector);
    if (element) element.textContent = value;
  }

  private setAttribute(selector: string, name: string, value: string): void {
    const element = this.root.querySelector<HTMLElement>(selector);
    if (element) element.setAttribute(name, value);
  }
}

import type { Capabilities, QualitySnapshot } from './capabilities';
import type { CameraSnapshot } from './camera';
import type { AudioSnapshot } from './audio';
import type { GestureSnapshot } from './gestures';
import type {
  AtelierTargetId,
  GiftId,
  GrabSnapshot,
  PassageSnapshot,
  RealisSnapshot,
  RendererMemorySnapshot,
  WorldSnapshot,
} from './atelier';
import type { EnvironmentId, Locale, MotionPreference, ParticleStateId, QualityTier } from './ids';
import type { PerfSample } from './perf';
import type { GovernorSnapshot } from './governor';
import type { PwaSnapshot } from './pwa';
import type { ToastMessage } from './settings';

export interface EnvironmentSnapshot {
  readonly id: EnvironmentId;
  readonly fromId: EnvironmentId | null;
  /** Raw wall-clock crossfade progress in [0, 1]; 1 when settled. */
  readonly progress: number;
}

/** The visitor's local completion record, mirrored for debug and QA. */
export interface VisitSnapshot {
  readonly worlds: readonly GiftId[];
  readonly star: boolean;
}

export interface AppEventMap {
  'app:ready': void;
  'capabilities:detected': Capabilities;
  'context:lost': void;
  'context:restored': void;
  'gift:selected': AtelierTargetId | null;
  'passage:changed': PassageSnapshot;
  'intro:dismissed': void;
  'locale:changed': Locale;
  'motion:changed': MotionPreference;
  /** Legacy P1/P2 channels, kept for the archived particle and world modules. */
  'particle:state-changed': ParticleStateId;
  'environment:changed': EnvironmentId;
  'perf:sample': PerfSample;
  'quality:changed': QualitySnapshot;
  'governor:changed': GovernorSnapshot;
  'settings:open': boolean;
  'pwa:changed': PwaSnapshot;
  toast: ToastMessage;
}

export type Unsubscribe = () => void;

export interface DebugSnapshot {
  readonly ready: boolean;
  readonly webglAvailable: boolean;
  readonly locale: Locale;
  readonly motion: MotionPreference;
  readonly quality: QualitySnapshot;
  readonly governor: GovernorSnapshot;
  readonly perf: PerfSample | null;
  readonly introVisible: boolean;
  readonly capabilities: Capabilities;
  readonly selected: AtelierTargetId | null;
  readonly hovered: GiftId | null;
  readonly passage: PassageSnapshot;
  readonly grab: GrabSnapshot;
  readonly world: WorldSnapshot;
  readonly realis: RealisSnapshot;
  readonly memory: RendererMemorySnapshot;
  readonly frames: number;
  readonly camera: CameraSnapshot;
  readonly gesture: GestureSnapshot;
  readonly audio: AudioSnapshot;
  readonly visits: VisitSnapshot;
  readonly pwa: PwaSnapshot;
}

export type { QualityTier };

import type { Capabilities, QualitySnapshot } from './capabilities';
import type { CameraSnapshot } from './camera';
import type { GestureSnapshot } from './gestures';
import type { EnvironmentId, Locale, MotionPreference, ParticleStateId, QualityTier } from './ids';
import type { ParticleEngineSnapshot } from './particles';
import type { PerfSample } from './perf';
import type { ToastMessage } from './settings';
import type { WorldSnapshot } from './world';

export interface EnvironmentSnapshot {
  readonly id: EnvironmentId;
  readonly fromId: EnvironmentId | null;
  /** Raw wall-clock crossfade progress in [0, 1]; 1 when settled. */
  readonly progress: number;
}

export interface AppEventMap {
  'app:ready': void;
  'capabilities:detected': Capabilities;
  'context:lost': void;
  'context:restored': void;
  'environment:changed': EnvironmentId;
  'intro:dismissed': void;
  'locale:changed': Locale;
  'motion:changed': MotionPreference;
  'particle:state-changed': ParticleStateId;
  'perf:sample': PerfSample;
  'quality:changed': QualitySnapshot;
  'settings:open': boolean;
  toast: ToastMessage;
}

export type Unsubscribe = () => void;

export interface DebugSnapshot {
  readonly ready: boolean;
  readonly webglAvailable: boolean;
  readonly locale: Locale;
  readonly motion: MotionPreference;
  readonly quality: QualitySnapshot;
  readonly perf: PerfSample | null;
  readonly introVisible: boolean;
  readonly capabilities: Capabilities;
  readonly environment: EnvironmentSnapshot;
  readonly particles: ParticleEngineSnapshot | null;
  readonly world: WorldSnapshot | null;
  readonly camera: CameraSnapshot;
  readonly gesture: GestureSnapshot;
}

export type { QualityTier };

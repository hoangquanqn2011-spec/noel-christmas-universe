import type { Capabilities, QualitySnapshot } from './capabilities';
import type { Locale, MotionPreference, ParticleStateId, QualityTier } from './ids';
import type { ParticleEngineSnapshot } from './particles';
import type { PerfSample } from './perf';
import type { ToastMessage } from './settings';

export interface AppEventMap {
  'app:ready': void;
  'capabilities:detected': Capabilities;
  'context:lost': void;
  'context:restored': void;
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
  readonly particles: ParticleEngineSnapshot | null;
}

export type { QualityTier };

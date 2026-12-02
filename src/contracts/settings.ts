import type { EnvironmentId, Locale, MotionPreference, QualityMode } from './ids';

export interface Settings {
  readonly version: 1;
  readonly locale: Locale;
  readonly quality: QualityMode;
  readonly motion: MotionPreference;
  /** Persisted environment choice; added in P2 without a schema version bump. */
  readonly environment: EnvironmentId;
  readonly showPerf: boolean;
  readonly sound: boolean;
  readonly volume: number;
}

export interface ToastMessage {
  readonly id: number;
  readonly message: string;
  readonly tone: 'neutral' | 'success' | 'warning';
}

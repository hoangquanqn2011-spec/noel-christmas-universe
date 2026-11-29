import type { Locale, MotionPreference, QualityMode } from './ids';

export interface Settings {
  readonly version: 1;
  readonly locale: Locale;
  readonly quality: QualityMode;
  readonly motion: MotionPreference;
  readonly showPerf: boolean;
  readonly sound: boolean;
  readonly volume: number;
}

export interface ToastMessage {
  readonly id: number;
  readonly message: string;
  readonly tone: 'neutral' | 'success' | 'warning';
}

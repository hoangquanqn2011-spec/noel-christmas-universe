/** Context lifecycle reported by the procedural audio engine. */
export type AudioContextState = 'unavailable' | 'suspended' | 'running' | 'closed';

/**
 * Debug view of the procedural audio engine. It describes output only: NOËL
 * never captures audio, so there is no input stream to report.
 */
export interface AudioSnapshot {
  readonly enabled: boolean;
  readonly context: AudioContextState;
  readonly volume: number;
  /** Current harmonic scene, or null for the neutral clearing pad. */
  readonly scene: string | null;
}

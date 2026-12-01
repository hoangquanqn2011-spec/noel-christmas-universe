import type { ParticleStateId } from './ids';

export type ParticleTargetType = 'float' | 'half-float' | 'none';

export interface ParticleEngineSnapshot {
  readonly ready: boolean;
  readonly supported: boolean;
  readonly state: ParticleStateId;
  readonly fromState: ParticleStateId | null;
  readonly morph: number;
  readonly targetPending: boolean;
  readonly count: number;
  readonly simulationWidth: number;
  readonly simulationHeight: number;
  readonly targetType: ParticleTargetType;
  readonly textures: number;
  readonly programs: number;
  readonly geometries: number;
}

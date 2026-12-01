import type { ParticleStateId, QualityTier } from './ids';

export interface PerfSample {
  readonly fps: number;
  readonly frameMs: number;
  readonly p95FrameMs: number;
  readonly drawCalls: number;
  readonly points: number;
  readonly triangles: number;
  readonly tier: QualityTier;
  readonly particleState: ParticleStateId;
}

export interface FrameStats {
  readonly fps: number;
  readonly frameMs: number;
  readonly p95FrameMs: number;
}

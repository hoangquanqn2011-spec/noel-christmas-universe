import type { QualityMode, QualityTier } from './ids';

/** Actions a governor decision can request on the active scene. */
export const GOVERNOR_ACTIONS = [
  'none',
  'reset',
  'scale-down',
  'scale-up',
  'tier-down',
  'tier-up',
] as const;

export type GovernorAction = (typeof GOVERNOR_ACTIONS)[number];

/** Why the governor classified the latest performance sample the way it did. */
export type GovernorReason = 'warmup' | 'steady' | 'slow' | 'headroom';

export interface GovernorSample {
  readonly fps: number;
  readonly p95FrameMs: number;
}

export interface GovernorSnapshot {
  readonly mode: QualityMode;
  /** Effective tier the scene renders at; in auto mode may sit below the ceiling. */
  readonly tier: QualityTier;
  /** Highest tier the governor may use: the starting tier, capped at AUTO (ULTRA). */
  readonly ceilingTier: QualityTier;
  /** Current resolution multiplier in [0.5, 1]. */
  readonly scale: number;
  readonly tierDowngrades: number;
  readonly tierUpgrades: number;
  readonly scaleDowns: number;
  readonly scaleUps: number;
  readonly lastAction: GovernorAction;
  readonly reason: GovernorReason;
  /** Valid samples observed since the last reset, including warm-up samples. */
  readonly samples: number;
}

export interface GovernorDecision {
  readonly action: GovernorAction;
  readonly reason: GovernorReason;
  readonly changed: boolean;
  readonly snapshot: GovernorSnapshot;
}

import type { QualityTier } from './ids';

export interface WorldCameraSnapshot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Observable state of the procedural 3D clearing. Counts describe the budget
 * that was built for the active tier, not a measured frame rate.
 */
export interface WorldSnapshot {
  readonly ready: boolean;
  readonly tier: QualityTier;
  readonly triangles: number;
  readonly pines: number;
  readonly snow: number;
  readonly sparkle: number;
  readonly aurora: number;
  readonly gifts: number;
  readonly drawables: number;
  readonly camera: WorldCameraSnapshot;
}

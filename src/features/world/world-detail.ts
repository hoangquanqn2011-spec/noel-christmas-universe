import type { QualityTier } from '@/contracts';
import { clamp } from '@/shared/math';

/**
 * The 3D clearing is budgeted per quality tier. Counts are deliberately
 * conservative: the particle instrument is still the hero and the world must
 * leave headroom for it on integrated GPUs.
 */
export interface WorldDetail {
  /** Segments per side of the snow ground plane. */
  readonly groundSegments: number;
  readonly pines: number;
  readonly snow: number;
  readonly sparkle: number;
  readonly aurora: number;
  readonly gifts: number;
}

/** Quality tiers in ascending detail order; the UI uses the same order. */
export const WORLD_TIERS = [
  'low',
  'balanced',
  'high',
  'ultra',
  'cinematic',
] as const satisfies readonly QualityTier[];

const DETAIL: Record<QualityTier, WorldDetail> = {
  low: { groundSegments: 40, pines: 20, snow: 600, sparkle: 200, aurora: 2, gifts: 3 },
  balanced: { groundSegments: 56, pines: 28, snow: 1_000, sparkle: 320, aurora: 2, gifts: 3 },
  high: { groundSegments: 72, pines: 36, snow: 1_600, sparkle: 520, aurora: 3, gifts: 4 },
  ultra: { groundSegments: 88, pines: 44, snow: 2_400, sparkle: 760, aurora: 3, gifts: 4 },
  cinematic: {
    groundSegments: 104,
    pines: 52,
    snow: 3_200,
    sparkle: 1_000,
    aurora: 4,
    gifts: 5,
  },
};

export const getWorldDetail = (tier: QualityTier): WorldDetail => DETAIL[tier];

/**
 * Deterministic, texture-free snow height. The clearing around the origin is
 * flat so the particle tree and the gifts have a stable base; the drifts only
 * grow once the camera is past the central stage.
 */
export const terrainHeight = (x: number, z: number): number => {
  const radius = Math.hypot(x, z);
  const clearing = clamp((radius - 2.6) / 5.5, 0, 1);
  const broad = Math.sin(x * 0.22 + 1.7) * Math.cos(z * 0.18 - 0.6) * 0.38;
  const drift = Math.sin(x * 0.7 + z * 0.45) * 0.09 + Math.cos(z * 1.1 - x * 0.35) * 0.06;
  const rim = Math.max(0, radius - 14) * 0.018;

  return (broad + drift) * clearing + rim;
};

/** Soft blue snow that keeps its shape in the darkest environments. */
export const snowVertexColor = (
  height: number,
  radius: number,
): readonly [number, number, number] => {
  const lift = clamp(height * 0.35 + 0.5, 0, 1);
  const rim = clamp((radius - 10) / 24, 0, 1);

  return [0.2 + lift * 0.13, 0.27 + lift * 0.12, 0.39 + lift * 0.1 - rim * 0.05];
};

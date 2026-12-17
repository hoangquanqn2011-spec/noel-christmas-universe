import type { QualityTier } from '@/contracts';

/**
 * Geometry budgets for the Atelier scene. These are authored detail counts,
 * not frame-rate guarantees. Each tier must be measured on the target machine
 * before it is described as a performance target.
 */
export interface AtelierDetail {
  readonly tier: QualityTier;
  readonly needleTufts: number;
  readonly branchSegments: number;
  readonly baubles: number;
  readonly fairyLights: number;
  readonly snow: number;
  /** Ambient particles reserved for the active gift passage. */
  readonly passageMotes: number;
  readonly groundSegments: number;
  readonly giftSegments: number;
  readonly bowSegments: number;
  readonly distantPines: number;
  readonly skipDepthEffects: boolean;
  readonly dof: boolean;
  readonly bloomStrength: number;
  readonly maxBlur: number;
  readonly aperture: number;
  /** Image-based lighting and the optional CC0 surface maps. */
  readonly ibl: boolean;
  /** Real cast shadows from the moon light; the ground keeps its shader. */
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly snowDetail: boolean;
  readonly barkDetail: boolean;
  /** Authored world props for the Ember Hearth passage. */
  readonly hearthStones: number;
  readonly hearthCoals: number;
  /** Instanced detail budget for the six authored worlds outside the hearth. */
  readonly worldProps: number;
}

const DETAILS: Readonly<Record<QualityTier, AtelierDetail>> = {
  low: {
    tier: 'low',
    needleTufts: 20_000,
    branchSegments: 320,
    baubles: 40,
    fairyLights: 220,
    snow: 420,
    passageMotes: 60,
    groundSegments: 48,
    giftSegments: 2,
    bowSegments: 4,
    distantPines: 7,
    skipDepthEffects: true,
    dof: false,
    bloomStrength: 0.34,
    maxBlur: 0,
    aperture: 0,
    ibl: false,
    shadows: false,
    shadowMapSize: 0,
    snowDetail: false,
    barkDetail: false,
    hearthStones: 18,
    hearthCoals: 10,
    worldProps: 8,
  },
  balanced: {
    tier: 'balanced',
    needleTufts: 38_000,
    branchSegments: 460,
    baubles: 58,
    fairyLights: 320,
    snow: 760,
    passageMotes: 80,
    groundSegments: 64,
    giftSegments: 3,
    bowSegments: 5,
    distantPines: 10,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.4,
    maxBlur: 0.0038,
    aperture: 0.0045,
    ibl: true,
    shadows: true,
    shadowMapSize: 1024,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 26,
    hearthCoals: 14,
    worldProps: 10,
  },
  high: {
    tier: 'high',
    needleTufts: 56_000,
    branchSegments: 620,
    baubles: 72,
    fairyLights: 440,
    snow: 1_500,
    passageMotes: 110,
    groundSegments: 80,
    giftSegments: 4,
    bowSegments: 6,
    distantPines: 13,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.46,
    maxBlur: 0.0046,
    aperture: 0.0055,
    ibl: true,
    shadows: true,
    shadowMapSize: 1024,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 32,
    hearthCoals: 18,
    worldProps: 12,
  },
  ultra: {
    tier: 'ultra',
    needleTufts: 78_000,
    branchSegments: 760,
    baubles: 92,
    fairyLights: 620,
    snow: 2_400,
    passageMotes: 140,
    groundSegments: 96,
    giftSegments: 5,
    bowSegments: 7,
    distantPines: 17,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.5,
    maxBlur: 0.0052,
    aperture: 0.006,
    ibl: true,
    shadows: true,
    shadowMapSize: 2048,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 40,
    hearthCoals: 22,
    worldProps: 14,
  },
  cinematic: {
    tier: 'cinematic',
    needleTufts: 100_000,
    branchSegments: 900,
    baubles: 110,
    fairyLights: 780,
    snow: 3_400,
    passageMotes: 170,
    groundSegments: 112,
    giftSegments: 6,
    bowSegments: 8,
    distantPines: 21,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.54,
    maxBlur: 0.0058,
    aperture: 0.0065,
    ibl: true,
    shadows: true,
    shadowMapSize: 2048,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 48,
    hearthCoals: 26,
    worldProps: 16,
  },
};

export const getAtelierDetail = (tier: QualityTier): AtelierDetail => DETAILS[tier];

export const ATELIER_TIERS = Object.values(DETAILS);

export const TREE_HEIGHT = 4.72;
export const TREE_BASE_RADIUS = 1.94;
export const TREE_BASE_Y = 0.18;

/** Radius of the tree silhouette at a given height, used by lights and baubles. */
export const treeRadiusAt = (y: number): number => {
  const t = Math.max(0, Math.min(1, (y - TREE_BASE_Y) / (TREE_HEIGHT - TREE_BASE_Y)));
  return TREE_BASE_RADIUS * (1 - Math.pow(t, 0.92)) + 0.08;
};

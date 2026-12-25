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
  /** Snow clumps resting on the fir branches (v7.2.0). */
  readonly snowClumps: number;
  /** Garland strand around the fir: 0 or 1 (v7.2.0). */
  readonly garland: number;
  /** Drifting mist band behind the clearing (v7.2.0). */
  readonly groundMist: boolean;
  /** Shader-embedded frozen pond on the clearing snow (v7.2.0). */
  readonly icePond: boolean;
  /** Procedural printed wrap maps for the seven gifts (v7.2.0). */
  readonly wrapPatterns: boolean;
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
    snowClumps: 0,
    garland: 0,
    groundMist: false,
    icePond: false,
    wrapPatterns: false,
  },
  balanced: {
    tier: 'balanced',
    needleTufts: 38_000,
    branchSegments: 460,
    baubles: 58,
    fairyLights: 340,
    snow: 820,
    passageMotes: 90,
    groundSegments: 64,
    giftSegments: 3,
    bowSegments: 5,
    distantPines: 10,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.42,
    maxBlur: 0.004,
    aperture: 0.0048,
    ibl: true,
    shadows: true,
    shadowMapSize: 1024,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 26,
    hearthCoals: 14,
    worldProps: 10,
    snowClumps: 44,
    garland: 1,
    groundMist: true,
    icePond: true,
    wrapPatterns: true,
  },
  high: {
    tier: 'high',
    needleTufts: 64_000,
    branchSegments: 660,
    baubles: 78,
    fairyLights: 520,
    snow: 1_800,
    passageMotes: 130,
    groundSegments: 88,
    giftSegments: 4,
    bowSegments: 6,
    distantPines: 14,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.5,
    maxBlur: 0.005,
    aperture: 0.0058,
    ibl: true,
    shadows: true,
    shadowMapSize: 1536,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 34,
    hearthCoals: 20,
    worldProps: 13,
    snowClumps: 76,
    garland: 1,
    groundMist: true,
    icePond: true,
    wrapPatterns: true,
  },
  ultra: {
    tier: 'ultra',
    needleTufts: 92_000,
    branchSegments: 820,
    baubles: 100,
    fairyLights: 720,
    snow: 2_900,
    passageMotes: 170,
    groundSegments: 104,
    giftSegments: 5,
    bowSegments: 7,
    distantPines: 18,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.56,
    maxBlur: 0.0058,
    aperture: 0.0065,
    ibl: true,
    shadows: true,
    shadowMapSize: 2048,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 44,
    hearthCoals: 24,
    worldProps: 15,
    snowClumps: 112,
    garland: 1,
    groundMist: true,
    icePond: true,
    wrapPatterns: true,
  },
  cinematic: {
    tier: 'cinematic',
    needleTufts: 130_000,
    branchSegments: 980,
    baubles: 128,
    fairyLights: 960,
    snow: 4_200,
    passageMotes: 220,
    groundSegments: 128,
    giftSegments: 6,
    bowSegments: 9,
    distantPines: 24,
    skipDepthEffects: true,
    dof: true,
    bloomStrength: 0.62,
    maxBlur: 0.0068,
    aperture: 0.0072,
    ibl: true,
    shadows: true,
    shadowMapSize: 2048,
    snowDetail: true,
    barkDetail: true,
    hearthStones: 54,
    hearthCoals: 30,
    worldProps: 18,
    snowClumps: 148,
    garland: 1,
    groundMist: true,
    icePond: true,
    wrapPatterns: true,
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

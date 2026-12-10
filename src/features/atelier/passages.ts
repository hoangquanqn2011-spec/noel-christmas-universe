import type { GiftId, PassagePhase } from '@/contracts';
import { clamp } from '@/shared/math';

/**
 * The seven Gift Passages.
 *
 * Each gift opens into a small, authored world: a palette for the sky, snow,
 * tree lights and film grade, plus one ambient particle signature and a camera
 * move. The data is deliberately free of Three.js and DOM so the unit tests and
 * the integrity checks can validate it without a browser.
 */

export const PASSAGE_OPENING_MS = 620;
export const PASSAGE_TRAVEL_MS = 1580;
export const PASSAGE_ARRIVAL_MS = PASSAGE_OPENING_MS + PASSAGE_TRAVEL_MS;

export type { PassagePhase };

export interface AtmospherePalette {
  readonly zenith: number;
  readonly horizon: number;
  readonly warm: number;
  readonly cool: number;
  readonly moon: number;
  readonly snow: number;
  readonly shade: number;
  readonly fog: number;
}

export interface PassageTreePalette {
  readonly warm: readonly [number, number, number];
  readonly cool: readonly [number, number, number];
  readonly key: readonly [number, number, number];
}

export interface PassageGrade {
  readonly warmth: number;
  readonly saturation: number;
  readonly vignette: number;
  readonly grain: number;
  readonly aberration: number;
}

export interface PassageCamera {
  /** Distance offset in world units; negative moves toward the gift. */
  readonly dolly: number;
  readonly height: number;
  readonly azimuth: number;
  /** Extra look-target height, so the world opens above the gift. */
  readonly targetLift: number;
  readonly roll: number;
}

export interface PassageMotes {
  readonly colorA: number;
  readonly colorB: number;
  readonly size: number;
  readonly speed: number;
  /** Positive rises, negative falls. */
  readonly rise: number;
  readonly swirl: number;
  readonly spread: number;
  readonly height: number;
  readonly drift: number;
}

export interface GiftPassageSpec {
  readonly id: GiftId;
  /** Accent used by the DOM passage overlay. */
  readonly accent: string;
  readonly atmosphere: AtmospherePalette;
  readonly tree: PassageTreePalette;
  readonly lights: {
    readonly moon: number;
    readonly fill: number;
    readonly hemisphere: number;
  };
  readonly grade: PassageGrade;
  /** Multiplier applied to the tier's authored bloom strength. */
  readonly bloom: number;
  readonly motes: PassageMotes;
  readonly camera: PassageCamera;
}

const PASSAGES: Readonly<Record<GiftId, GiftPassageSpec>> = {
  ember: {
    id: 'ember',
    accent: '#f0a35e',
    atmosphere: {
      zenith: 0x050203,
      horizon: 0x2a0d08,
      warm: 0xff8a3d,
      cool: 0xc8553a,
      moon: 0xffd9b0,
      snow: 0xb98a70,
      shade: 0x3a1a14,
      fog: 0x1a0806,
    },
    tree: {
      warm: [1, 0.58, 0.26],
      cool: [0.95, 0.36, 0.22],
      key: [1, 0.52, 0.18],
    },
    lights: { moon: 0xffb27a, fill: 0xff9a58, hemisphere: 0x5a2014 },
    grade: { warmth: 1.45, saturation: 1.12, vignette: 0.4, grain: 0.018, aberration: 0.0006 },
    bloom: 1.16,
    motes: {
      colorA: 0xffd39a,
      colorB: 0xff6a2a,
      size: 8,
      speed: 0.9,
      rise: 1,
      swirl: 0.22,
      spread: 1.5,
      height: 3.2,
      drift: 0.35,
    },
    camera: { dolly: -1.8, height: -0.18, azimuth: 0.12, targetLift: 0.38, roll: 0.004 },
  },
  pine: {
    id: 'pine',
    accent: '#a9c98b',
    atmosphere: {
      zenith: 0x010604,
      horizon: 0x06211a,
      warm: 0x9fd08a,
      cool: 0x3f8a6e,
      moon: 0xe6ffe8,
      snow: 0x89a898,
      shade: 0x16332b,
      fog: 0x061912,
    },
    tree: {
      warm: [0.68, 0.95, 0.62],
      cool: [0.32, 0.72, 0.56],
      key: [0.56, 0.88, 0.5],
    },
    lights: { moon: 0xc8f0cc, fill: 0xa8d98a, hemisphere: 0x173a2e },
    grade: { warmth: 1.08, saturation: 1.04, vignette: 0.36, grain: 0.012, aberration: 0.00045 },
    bloom: 1.05,
    motes: {
      colorA: 0xd8e8b8,
      colorB: 0x4f8a5e,
      size: 6,
      speed: 0.5,
      rise: 0.15,
      swirl: 0.55,
      spread: 2.1,
      height: 2.6,
      drift: 0.8,
    },
    camera: { dolly: -1.5, height: 0.24, azimuth: -0.16, targetLift: 0.34, roll: 0 },
  },
  ivory: {
    id: 'ivory',
    accent: '#eadbc7',
    atmosphere: {
      zenith: 0x0b0a0c,
      horizon: 0x3a3330,
      warm: 0xffe9cf,
      cool: 0xd8c8b8,
      moon: 0xfff8ee,
      snow: 0xf1e8dc,
      shade: 0x6a5a52,
      fog: 0x2a2422,
    },
    tree: {
      warm: [1, 0.92, 0.8],
      cool: [0.82, 0.74, 0.66],
      key: [1, 0.88, 0.72],
    },
    lights: { moon: 0xfff4e6, fill: 0xffe9cf, hemisphere: 0x4a403a },
    grade: { warmth: 1.18, saturation: 0.92, vignette: 0.28, grain: 0.008, aberration: 0.0004 },
    bloom: 1.24,
    motes: {
      colorA: 0xfff7ea,
      colorB: 0xd8c4ae,
      size: 5,
      speed: 0.25,
      rise: 0.3,
      swirl: 0.35,
      spread: 1.8,
      height: 3.4,
      drift: 0.22,
    },
    camera: { dolly: -2.1, height: 0.1, azimuth: 0.08, targetLift: 0.55, roll: 0 },
  },
  midnight: {
    id: 'midnight',
    accent: '#9db7ff',
    atmosphere: {
      zenith: 0x00030c,
      horizon: 0x061a3a,
      warm: 0x6f8cff,
      cool: 0x3556c8,
      moon: 0xdce8ff,
      snow: 0x7d90c0,
      shade: 0x101c44,
      fog: 0x030a1e,
    },
    tree: {
      warm: [0.55, 0.68, 1],
      cool: [0.28, 0.42, 0.92],
      key: [0.48, 0.62, 1],
    },
    lights: { moon: 0xc8d8ff, fill: 0x7f9cff, hemisphere: 0x101e48 },
    grade: { warmth: 0.78, saturation: 1.05, vignette: 0.46, grain: 0.01, aberration: 0.0007 },
    bloom: 1.3,
    motes: {
      colorA: 0xffffff,
      colorB: 0x8fb0ff,
      size: 7,
      speed: 0.15,
      rise: 0.1,
      swirl: 0.15,
      spread: 2.6,
      height: 4.2,
      drift: 0.1,
    },
    camera: { dolly: -1.2, height: 0.55, azimuth: 0.2, targetLift: 1.2, roll: -0.004 },
  },
  gilded: {
    id: 'gilded',
    accent: '#f2cf82',
    atmosphere: {
      zenith: 0x0d0803,
      horizon: 0x3a220c,
      warm: 0xffc766,
      cool: 0xc8903e,
      moon: 0xfff0c0,
      snow: 0xd9b782,
      shade: 0x4a3218,
      fog: 0x24160a,
    },
    tree: {
      warm: [1, 0.82, 0.42],
      cool: [0.82, 0.6, 0.26],
      key: [1, 0.76, 0.34],
    },
    lights: { moon: 0xffe6a8, fill: 0xffd282, hemisphere: 0x4a3212 },
    grade: { warmth: 1.5, saturation: 1.12, vignette: 0.4, grain: 0.014, aberration: 0.00055 },
    bloom: 1.2,
    motes: {
      colorA: 0xffe7a8,
      colorB: 0xc98a32,
      size: 6,
      speed: 0.55,
      rise: 0.35,
      swirl: 0.8,
      spread: 1.8,
      height: 3,
      drift: 0.5,
    },
    camera: { dolly: -1.7, height: 0.34, azimuth: -0.1, targetLift: 0.44, roll: 0 },
  },
  plum: {
    id: 'plum',
    accent: '#d795b7',
    atmosphere: {
      zenith: 0x080208,
      horizon: 0x2a0e24,
      warm: 0xd586b4,
      cool: 0x8f4a78,
      moon: 0xffe0f0,
      snow: 0xb48aa8,
      shade: 0x3a1a32,
      fog: 0x1a0818,
    },
    tree: {
      warm: [0.95, 0.58, 0.78],
      cool: [0.66, 0.34, 0.58],
      key: [0.9, 0.5, 0.72],
    },
    lights: { moon: 0xffd0e8, fill: 0xe39cc4, hemisphere: 0x3a142e },
    grade: { warmth: 1.25, saturation: 1.06, vignette: 0.42, grain: 0.016, aberration: 0.0005 },
    bloom: 1.1,
    motes: {
      colorA: 0xf2b8d4,
      colorB: 0x9a4a72,
      size: 8,
      speed: 0.4,
      rise: 0.12,
      swirl: 0.65,
      spread: 2.2,
      height: 2.8,
      drift: 0.7,
    },
    camera: { dolly: -1.4, height: 0.2, azimuth: 0.14, targetLift: 0.3, roll: 0 },
  },
  frost: {
    id: 'frost',
    accent: '#a9e2f2',
    atmosphere: {
      zenith: 0x00050a,
      horizon: 0x0a2230,
      warm: 0xa8e6ff,
      cool: 0x5aa6c8,
      moon: 0xe8fbff,
      snow: 0xc8e2ef,
      shade: 0x2a4a5c,
      fog: 0x071820,
    },
    tree: {
      warm: [0.72, 0.9, 1],
      cool: [0.4, 0.72, 0.9],
      key: [0.62, 0.86, 1],
    },
    lights: { moon: 0xd8f6ff, fill: 0xb8ecff, hemisphere: 0x12303e },
    grade: { warmth: 0.85, saturation: 0.96, vignette: 0.44, grain: 0.01, aberration: 0.0006 },
    bloom: 1.18,
    motes: {
      colorA: 0xe8fbff,
      colorB: 0x86c8e0,
      size: 6,
      speed: 0.7,
      rise: -0.4,
      swirl: 0.2,
      spread: 2.2,
      height: 3.6,
      drift: 0.2,
    },
    camera: { dolly: -1.9, height: 0.3, azimuth: -0.18, targetLift: 0.4, roll: 0.003 },
  },
};

export const GIFT_PASSAGES: Readonly<Record<GiftId, GiftPassageSpec>> = PASSAGES;

export const isPassageGift = (value: string | null): value is GiftId =>
  value !== null && Object.hasOwn(PASSAGES, value);

/** Total journey progress for a wall-clock age. */
export const passageProgressAt = (elapsedMs: number): number =>
  clamp(elapsedMs / PASSAGE_ARRIVAL_MS, 0, 1);

export const passagePhaseAt = (elapsedMs: number): PassagePhase => {
  if (elapsedMs <= 0) return 'opening';
  if (elapsedMs < PASSAGE_OPENING_MS) return 'opening';
  if (elapsedMs < PASSAGE_ARRIVAL_MS) return 'travelling';
  return 'arrived';
};

/** The lid lifts quickly, then the camera carries the rest of the journey. */
export const passageOpenAt = (elapsedMs: number): number => {
  const t = clamp(elapsedMs / PASSAGE_OPENING_MS, 0, 1);
  return 1 - Math.pow(1 - t, 3);
};

/** How much of the passage world (palette, motes, grade) is present. */
export const passageWorldAt = (progress: number): number => {
  const t = clamp((progress - 0.14) / 0.72, 0, 1);
  return t * t * (3 - 2 * t);
};

/** How much of the authored camera move is applied. */
export const passageCameraAt = (progress: number): number => {
  const t = clamp((progress - 0.08) / 0.58, 0, 1);
  return t * t * (3 - 2 * t);
};

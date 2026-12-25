import type { GiftId, PassagePhase } from '@/contracts';
import { clamp } from '@/shared/math';

/**
 * The seven Gift Passages.
 *
 * Each gift opens into its own authored world: a palette for the sky, snow,
 * tree lights and film grade, an ambient particle signature, a camera move and
 * a separate stage placed away from the clearing. The data is deliberately free
 * of Three.js and DOM so the unit tests and the integrity checks can validate
 * it without a browser.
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

export interface PassageMotes {
  readonly colorA: number;
  readonly colorB: number;
  readonly size: number;
  readonly speed: number;
  readonly rise: number;
  readonly swirl: number;
  readonly spread: number;
  readonly height: number;
  readonly drift: number;
}

export interface PassageCamera {
  readonly dolly: number;
  readonly height: number;
  readonly azimuth: number;
  readonly targetLift: number;
  readonly roll: number;
}

/**
 * A slow breath after the camera lands. The beat peaks once, mid-window, and
 * returns to rest, so the arrival feels inhabited instead of frozen. Values are
 * multipliers or scene units, never time-critical, and reduced motion skips it.
 */
export interface PassageBeat {
  /** Metres the camera drifts toward the stage at the peak. */
  readonly push: number;
  /** Metres the camera rises at the peak. */
  readonly rise: number;
  /** Bloom multiplier at the peak. */
  readonly bloom: number;
  /** Passage-mote intensity multiplier at the peak. */
  readonly motes: number;
  /** Seconds from arrival to the end of the beat. */
  readonly seconds: number;
}

/**
 * A separate world stage, placed on a ring away from the clearing. The camera
 * flies from the gift row into this stage and looks at its centrepiece, so the
 * tree and the other gifts are no longer part of the view.
 */
export interface PassageStage {
  /** Stage centre on the X axis, in scene units. */
  readonly x: number;
  /** Stage centre on the Z axis, in scene units. */
  readonly z: number;
  /** Uniform scale of the authored set. */
  readonly scale: number;
  /** Camera distance from the stage centre on arrival. */
  readonly distance: number;
  /** Camera height above the stage floor on arrival. */
  readonly height: number;
  /** Height of the look target above the stage floor. */
  readonly lookHeight: number;
}

export interface GiftPassageSpec {
  readonly id: GiftId;
  readonly accent: string;
  readonly atmosphere: AtmospherePalette;
  readonly tree: PassageTreePalette;
  readonly lights: { readonly moon: number; readonly fill: number; readonly hemisphere: number };
  readonly grade: PassageGrade;
  readonly bloom: number;
  readonly motes: PassageMotes;
  /** Snowfall tint while this world is active. */
  readonly snowfall: number;
  /** The separate stage this gift opens into. */
  readonly stage: PassageStage;
  readonly camera: PassageCamera;
  /** The slow breath after arrival. */
  readonly beat: PassageBeat;
}

export const GIFT_PASSAGES: Readonly<Record<GiftId, GiftPassageSpec>> = {
  ember: {
    id: 'ember',
    accent: '#f0a86c',
    atmosphere: {
      zenith: 0x090403,
      horizon: 0x30120a,
      warm: 0xff8a3d,
      cool: 0xa64a2b,
      moon: 0xffd2a4,
      snow: 0xa17c63,
      shade: 0x2c130e,
      fog: 0x140706,
    },
    tree: {
      warm: [1, 0.56, 0.24],
      cool: [0.95, 0.34, 0.2],
      key: [1, 0.5, 0.16],
    },
    lights: { moon: 0xf5a872, fill: 0xe0844c, hemisphere: 0x3e1a11 },
    grade: { warmth: 1.3, saturation: 1.12, vignette: 0.5, grain: 0.018, aberration: 0.0007 },
    bloom: 1.06,
    motes: {
      colorA: 0xffd39a,
      colorB: 0xff5a1f,
      size: 9,
      speed: 1.05,
      rise: 1.25,
      swirl: 0.28,
      spread: 1.7,
      height: 3.8,
      drift: 0.38,
    },
    snowfall: 0xffc89a,
    stage: { x: -7.2, z: -19.7, scale: 1, distance: 8.4, height: 2.35, lookHeight: 1.15 },
    camera: { dolly: -2.35, height: -0.22, azimuth: 0.18, targetLift: 0.42, roll: 0.006 },
    beat: { push: 0.42, rise: 0.05, bloom: 1.16, motes: 1.2, seconds: 4.6 },
  },
  pine: {
    id: 'pine',
    accent: '#a9c98b',
    atmosphere: {
      zenith: 0x010704,
      horizon: 0x0a3227,
      warm: 0xa8d88a,
      cool: 0x4a8f74,
      moon: 0xe6ffe8,
      snow: 0x90b0a0,
      shade: 0x16382d,
      fog: 0x081e15,
    },
    tree: {
      warm: [0.66, 0.96, 0.6],
      cool: [0.3, 0.74, 0.56],
      key: [0.54, 0.9, 0.48],
    },
    lights: { moon: 0xc8f0cc, fill: 0x9ecb8e, hemisphere: 0x1a3c2f },
    grade: { warmth: 0.98, saturation: 1.08, vignette: 0.42, grain: 0.014, aberration: 0.00045 },
    bloom: 1.06,
    motes: {
      colorA: 0xd8f0b8,
      colorB: 0x5fa06a,
      size: 6,
      speed: 0.45,
      rise: 0.18,
      swirl: 0.62,
      spread: 2.4,
      height: 3.2,
      drift: 0.9,
    },
    snowfall: 0xd8f2e6,
    stage: { x: 7.2, z: -19.7, scale: 0.95, distance: 8.2, height: 2.2, lookHeight: 1.35 },
    camera: { dolly: -2.1, height: 0.28, azimuth: -0.2, targetLift: 0.4, roll: -0.002 },
    beat: { push: 0.34, rise: 0.07, bloom: 1.1, motes: 1.12, seconds: 5.2 },
  },
  ivory: {
    id: 'ivory',
    accent: '#eadbc7',
    atmosphere: {
      zenith: 0x080b14,
      horizon: 0x303b4b,
      warm: 0xffdcae,
      cool: 0x94b0cc,
      moon: 0xf0f5ff,
      snow: 0xb6c3d2,
      shade: 0x3c4859,
      fog: 0x161d2a,
    },
    tree: {
      warm: [1, 0.91, 0.76],
      cool: [0.66, 0.78, 0.9],
      key: [1, 0.86, 0.66],
    },
    lights: { moon: 0xe6efff, fill: 0xd6dfec, hemisphere: 0x2f3b4d },
    grade: { warmth: 0.94, saturation: 1.02, vignette: 0.42, grain: 0.008, aberration: 0.00035 },
    bloom: 1.08,
    motes: {
      colorA: 0xfffbf2,
      colorB: 0xe4ccb0,
      size: 5,
      speed: 0.22,
      rise: 0.34,
      swirl: 0.28,
      spread: 2.0,
      height: 3.8,
      drift: 0.2,
    },
    snowfall: 0xfff6ea,
    stage: { x: -17.2, z: -12.0, scale: 0.86, distance: 8.4, height: 2.3, lookHeight: 1.5 },
    camera: { dolly: -2.45, height: 0.08, azimuth: 0.12, targetLift: 0.62, roll: 0 },
    beat: { push: 0.3, rise: 0.04, bloom: 1.12, motes: 1.1, seconds: 4.2 },
  },
  midnight: {
    id: 'midnight',
    accent: '#9db7ff',
    atmosphere: {
      zenith: 0x00020a,
      horizon: 0x092450,
      warm: 0x86a2ff,
      cool: 0x3d66e0,
      moon: 0xd8e6ff,
      snow: 0x7d96c6,
      shade: 0x11204f,
      fog: 0x040c22,
    },
    tree: {
      warm: [0.54, 0.68, 1],
      cool: [0.26, 0.42, 0.94],
      key: [0.46, 0.62, 1],
    },
    lights: { moon: 0xc2d6ff, fill: 0x7e9dff, hemisphere: 0x132256 },
    grade: { warmth: 0.76, saturation: 1.08, vignette: 0.5, grain: 0.012, aberration: 0.0008 },
    bloom: 1.16,
    motes: {
      colorA: 0xffffff,
      colorB: 0x96b8ff,
      size: 7,
      speed: 0.12,
      rise: 0.08,
      swirl: 0.12,
      spread: 3.0,
      height: 4.8,
      drift: 0.08,
    },
    snowfall: 0xd8e8ff,
    stage: { x: -21.0, z: 0, scale: 1, distance: 8.6, height: 2.6, lookHeight: 1.2 },
    camera: { dolly: -1.8, height: 0.62, azimuth: 0.24, targetLift: 1.35, roll: -0.006 },
    beat: { push: 0.5, rise: 0.12, bloom: 1.18, motes: 1.25, seconds: 5.8 },
  },
  gilded: {
    id: 'gilded',
    accent: '#f2cf82',
    atmosphere: {
      zenith: 0x0c0703,
      horizon: 0x2a1c0b,
      warm: 0xffcf7a,
      cool: 0x93703c,
      moon: 0xffe2a8,
      snow: 0xb89d6c,
      shade: 0x33230f,
      fog: 0x120c07,
    },
    tree: {
      warm: [1, 0.84, 0.4],
      cool: [0.84, 0.62, 0.24],
      key: [1, 0.78, 0.32],
    },
    lights: { moon: 0xdbb87f, fill: 0xe4b870, hemisphere: 0x2e2010 },
    grade: { warmth: 1.18, saturation: 1.1, vignette: 0.48, grain: 0.015, aberration: 0.00055 },
    bloom: 1.04,
    motes: {
      colorA: 0xfff0b0,
      colorB: 0xd89a38,
      size: 6,
      speed: 0.52,
      rise: 0.42,
      swirl: 0.9,
      spread: 2.0,
      height: 3.4,
      drift: 0.55,
    },
    snowfall: 0xffe8be,
    stage: { x: -17.2, z: 12.0, scale: 1.05, distance: 8.3, height: 2.25, lookHeight: 1.4 },
    camera: { dolly: -2.2, height: 0.36, azimuth: -0.14, targetLift: 0.52, roll: 0.002 },
    beat: { push: 0.36, rise: 0.05, bloom: 1.14, motes: 1.15, seconds: 4.8 },
  },
  plum: {
    id: 'plum',
    accent: '#d795b7',
    atmosphere: {
      zenith: 0x0c030c,
      horizon: 0x32122d,
      warm: 0xe090c0,
      cool: 0x925888,
      moon: 0xf5e0ff,
      snow: 0xa988a6,
      shade: 0x331731,
      fog: 0x160715,
    },
    tree: {
      warm: [0.96, 0.58, 0.8],
      cool: [0.68, 0.34, 0.6],
      key: [0.92, 0.5, 0.74],
    },
    lights: { moon: 0xf2cbe2, fill: 0xdc94bc, hemisphere: 0x3b1731 },
    grade: { warmth: 1.04, saturation: 1.06, vignette: 0.46, grain: 0.016, aberration: 0.0005 },
    bloom: 1.04,
    motes: {
      colorA: 0xf5bfd8,
      colorB: 0xb85a88,
      size: 8,
      speed: 0.36,
      rise: 0.14,
      swirl: 0.72,
      spread: 2.6,
      height: 3.2,
      drift: 0.8,
    },
    snowfall: 0xf4d0e4,
    stage: { x: 17.2, z: -12.0, scale: 1, distance: 8.2, height: 2.2, lookHeight: 1.3 },
    camera: { dolly: -2.0, height: 0.24, azimuth: 0.16, targetLift: 0.38, roll: -0.002 },
    beat: { push: 0.4, rise: 0.06, bloom: 1.12, motes: 1.18, seconds: 5.0 },
  },
  frost: {
    id: 'frost',
    accent: '#a9e2f2',
    atmosphere: {
      zenith: 0x00060c,
      horizon: 0x0d2c3e,
      warm: 0xa8e6fb,
      cool: 0x5aa8cc,
      moon: 0xecfcff,
      snow: 0xb2d0de,
      shade: 0x223f52,
      fog: 0x061620,
    },
    tree: {
      warm: [0.72, 0.92, 1],
      cool: [0.4, 0.74, 0.92],
      key: [0.62, 0.88, 1],
    },
    lights: { moon: 0xd6f4ff, fill: 0xa5dfef, hemisphere: 0x153544 },
    grade: { warmth: 0.9, saturation: 0.98, vignette: 0.5, grain: 0.011, aberration: 0.0007 },
    bloom: 1.06,
    motes: {
      colorA: 0xeafcff,
      colorB: 0x8fd0ea,
      size: 7,
      speed: 0.18,
      rise: 0.08,
      swirl: 0.18,
      spread: 2.8,
      height: 4.4,
      drift: 0.14,
    },
    snowfall: 0xe6f8ff,
    stage: { x: 21.0, z: 0, scale: 0.82, distance: 8.4, height: 2.4, lookHeight: 1.5 },
    camera: { dolly: -2.25, height: 0.18, azimuth: -0.18, targetLift: 0.58, roll: 0.003 },
    beat: { push: 0.32, rise: 0.05, bloom: 1.12, motes: 1.12, seconds: 5.4 },
  },
};

export const isPassageGift = (id: string | null | undefined): id is GiftId =>
  typeof id === 'string' && Object.hasOwn(GIFT_PASSAGES, id);

/**
 * Yaw that turns a stage group's local back (-Z) toward the outside of the ring
 * and its open front (+Z) toward the clearing. The arrival camera sits on that
 * open side, so the stage centrepiece is framed against the back wall.
 */
export const passageStageYaw = (stage: PassageStage): number => Math.atan2(-stage.x, -stage.z);

export interface PassageArrivalPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Camera aim point. Wide frames shift it along the set's right so the
   *  centrepiece sits left of the message card. */
  readonly aimX: number;
  readonly aimY: number;
  readonly aimZ: number;
  /** Stage centrepiece used as the depth-of-field focus point. */
  readonly focusX: number;
  readonly focusY: number;
  readonly focusZ: number;
  /** Camera yaw around the stage centre in radians. */
  readonly yaw: number;
}

/**
 * Where the camera lands for a world stage. The arrival camera sits on the
 * stage's open side (between the clearing and the stage) and looks toward the
 * centrepiece, so the tree and the gift row are behind the camera. Narrow
 * frames pull the camera back so the authored set stays in the horizontal
 * field of view and lift it slightly so a portrait screen still reads the set
 * above the stacked message card; wide frames aim past the set toward the
 * right so the card does not cover it.
 */
export const passageArrivalPose = (
  stage: PassageStage,
  camera: PassageCamera,
  aspect: number,
): PassageArrivalPose => {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const aspectScale = clamp(1.08 / Math.min(safeAspect, 1.08), 1, 1.4);
  const distance = Math.max(3, (stage.distance + camera.dolly) * aspectScale);
  const yaw = passageStageYaw(stage) + camera.azimuth;
  const wide = clamp((safeAspect - 1.1) / 0.35, 0, 1);
  const portrait = clamp((0.92 - safeAspect) / 0.42, 0, 1);
  const aimShift = 1.15 * wide;
  const lookY = stage.lookHeight + camera.targetLift * 0.25;
  return {
    x: stage.x + Math.sin(yaw) * distance,
    y: stage.height + camera.height + portrait * 0.32,
    z: stage.z + Math.cos(yaw) * distance,
    aimX: stage.x + Math.cos(yaw) * aimShift,
    aimY: lookY + portrait * 0.1,
    aimZ: stage.z - Math.sin(yaw) * aimShift,
    focusX: stage.x,
    focusY: lookY,
    focusZ: stage.z,
    yaw,
  };
};

export const passageProgressAt = (elapsedMs: number): number =>
  clamp(elapsedMs / PASSAGE_ARRIVAL_MS, 0, 1);

/**
 * The lid opens on a deliberate ease-out curve, then stays open for the rest of
 * the passage. The curve is shared by the scene and the unit tests.
 */
export const passageOpenAt = (elapsedMs: number): number => {
  const t = clamp(elapsedMs / PASSAGE_OPENING_MS, 0, 1);
  return 1 - (1 - t) ** 3;
};

/** The world reveal lags slightly behind the lid and settles on arrival. */
export const passageWorldAt = (progress: number): number => {
  const t = clamp((progress - 0.05) / 0.75, 0, 1);
  return t * t * (3 - 2 * t);
};

/** The camera travel eases in and out so the arrival feels like a landing. */
export const passageCameraAt = (progress: number): number => {
  const t = clamp(progress, 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * The arrival beat: zero until the camera lands, a single smooth peak in the
 * middle of the window, then rest. `sin²` keeps both ends gentle, and a
 * non-positive window degrades to no beat instead of NaN.
 */
export const passageBeatAt = (elapsedMs: number, seconds: number): number => {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;

  const t = clamp((elapsedMs - PASSAGE_ARRIVAL_MS) / (seconds * 1000), 0, 1);
  return Math.sin(Math.PI * t) ** 2;
};

export const passagePhaseAt = (elapsedMs: number): PassagePhase => {
  if (elapsedMs >= PASSAGE_ARRIVAL_MS) return 'arrived';
  if (elapsedMs >= PASSAGE_OPENING_MS) return 'travelling';
  return 'opening';
};

import type { HandFeatures, HandFrame, Handedness, Point3D } from '@/contracts';

export interface SyntheticHandOptions {
  readonly id?: string;
  readonly handedness?: Handedness;
  readonly confidence?: number;
  readonly x?: number;
  readonly y?: number;
  /** 0 = open thumb, 1 = thumb tip touching the index tip. */
  readonly pinch?: number;
  /** 0 = closed fist, 1 = open palm. */
  readonly openness?: number;
  readonly timestampMs?: number;
}

/**
 * A canonical open right hand in normalized screen units, wrist at y = 0.2.
 * The proportions are realistic enough that `handSpan`, pinch and openness
 * exercise the same calibration ranges as a real hand.
 */
const OPEN_LANDMARKS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.2], // 0 wrist
  [-0.03, 0.17], // 1 thumb CMC
  [-0.055, 0.145], // 2 thumb MCP
  [-0.075, 0.12], // 3 thumb IP
  [-0.09, 0.1], // 4 thumb tip
  [-0.035, 0.12], // 5 index MCP
  [-0.04, 0.07], // 6 index PIP
  [-0.045, 0.02], // 7 index DIP
  [-0.05, -0.03], // 8 index tip
  [0, 0.115], // 9 middle MCP
  [0, 0.06], // 10 middle PIP
  [0, 0.005], // 11 middle DIP
  [0, -0.05], // 12 middle tip
  [0.035, 0.12], // 13 ring MCP
  [0.04, 0.07], // 14 ring PIP
  [0.045, 0.02], // 15 ring DIP
  [0.05, -0.03], // 16 ring tip
  [0.065, 0.135], // 17 pinky MCP
  [0.075, 0.095], // 18 pinky PIP
  [0.085, 0.055], // 19 pinky DIP
  [0.09, 0.02], // 20 pinky tip
];

const PALM_INDICES = [0, 5, 17] as const;
const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;
const INDEX_TIP = 8;

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

const palmCenter = (points: readonly Point3D[]): Point3D => {
  let x = 0;
  let y = 0;
  for (const index of PALM_INDICES) {
    const point = points[index];
    if (!point) continue;
    x += point.x;
    y += point.y;
  }
  return { x: x / PALM_INDICES.length, y: y / PALM_INDICES.length, z: 0 };
};

const buildNormalized = (pinch: number, openness: number): Point3D[] => {
  const base = OPEN_LANDMARKS.map(([x, y]) => ({ x, y, z: 0 }));
  const palm = palmCenter(base);

  for (const index of FINGERTIP_INDICES) {
    const point = base[index];
    if (!point) continue;
    base[index] = {
      x: lerp(palm.x, point.x, 0.25 + 0.75 * openness),
      y: lerp(palm.y, point.y, 0.25 + 0.75 * openness),
      z: 0,
    };
  }

  const thumb = base[4];
  const indexTip = base[INDEX_TIP];
  if (thumb && indexTip) {
    base[4] = {
      x: lerp(thumb.x, indexTip.x, pinch),
      y: lerp(thumb.y, indexTip.y, pinch),
      z: 0,
    };
  }

  return base;
};

export const makeHandFrame = (options: SyntheticHandOptions = {}): HandFrame => {
  const x = options.x ?? 0.5;
  const y = options.y ?? 0.5;
  const pinch = options.pinch ?? 0;
  const openness = options.openness ?? 1;
  const normalized = buildNormalized(pinch, openness);
  const palm = palmCenter(normalized);
  const landmarks = normalized.map((point) => ({
    x: point.x + x,
    y: point.y + y,
    z: point.z,
  }));

  // World landmarks are metric and centred on the palm. The extractor only
  // uses distances, so the absolute origin does not affect the features.
  const worldLandmarks = normalized.map((point) => ({
    x: point.x - palm.x,
    y: point.y - palm.y,
    z: point.z,
  }));

  return {
    id: options.id ?? 'hand-1',
    handedness: options.handedness ?? 'right',
    confidence: options.confidence ?? 0.95,
    landmarks,
    worldLandmarks,
    timestampMs: options.timestampMs ?? 0,
  };
};

export const makeFeatures = (overrides: Partial<HandFeatures> = {}): HandFeatures => {
  const palmCenter = overrides.palmCenter ?? { x: 0.5, y: 0.5, z: 0 };

  return {
    id: 'hand-1',
    handedness: 'right',
    present: true,
    confidence: 0.95,
    palmCenter,
    palmCenterWorld: { x: 0, y: 0, z: 0 },
    landmarks: OPEN_LANDMARKS.map(([x, y]) => ({
      x: palmCenter.x + x,
      y: palmCenter.y + y,
      z: 0,
    })),
    handSpan: 0.09,
    pinch: 1,
    isPinching: false,
    openness: 0.6,
    velocity: { x: 0, y: 0, z: 0 },
    ...overrides,
  };
};

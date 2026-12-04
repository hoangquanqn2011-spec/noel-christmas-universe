/**
 * Gesture contracts shared by the tracker, the feature pipeline, the input
 * router and the renderer. The renderer only ever sees `GestureControl`.
 */

export interface Point3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type Handedness = 'left' | 'right' | 'unknown';

/** One detected hand for one video frame. */
export interface HandFrame {
  /** Stable while the hand is tracked; changes when the hand is re-acquired. */
  readonly id: string;
  readonly handedness: Handedness;
  /** [0, 1] handedness score from the landmarker. */
  readonly confidence: number;
  /** 21 normalized landmarks in [0, 1] screen space. */
  readonly landmarks: readonly Point3D[];
  /** 21 world landmarks in metres, origin at the hand's approximate centre. */
  readonly worldLandmarks: readonly Point3D[];
  readonly timestampMs: number;
}

/** Derived, filtered features for one hand. */
export interface HandFeatures {
  readonly present: boolean;
  readonly confidence: number;
  readonly palmCenter: Point3D;
  readonly palmCenterWorld: Point3D;
  /** Wrist to middle MCP, in metres. */
  readonly handSpan: number;
  /** [0, 1], hysteretic. */
  readonly pinch: number;
  readonly isPinching: boolean;
  /** [0, 1]. */
  readonly openness: number;
  /** Normalized units per second. */
  readonly velocity: Point3D;
}

export type GestureSource = 'gesture' | 'pointer' | 'keyboard' | 'touch';

/** The single control state consumed by the runtime each frame. */
export interface GestureControl {
  readonly present: boolean;
  readonly pointer: { readonly x: number; readonly y: number };
  /** [0, 1] attract/repel strength. */
  readonly strength: number;
  /** [0, 1] pulse that decays back to zero. */
  readonly burst: number;
  /** 1 is neutral. */
  readonly scale: number;
  /** Radians. */
  readonly rotation: number;
  readonly confidence: number;
  readonly source: GestureSource;
}

export const NEUTRAL_GESTURE_CONTROL: GestureControl = {
  present: false,
  pointer: { x: 0.5, y: 0.5 },
  strength: 0,
  burst: 0,
  scale: 1,
  rotation: 0,
  confidence: 0,
  source: 'pointer',
};

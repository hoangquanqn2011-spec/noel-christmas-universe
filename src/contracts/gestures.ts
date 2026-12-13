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

/** One filtered landmark in mirrored normalized screen space. */
export interface HandPoint {
  /** Mirrored x. May extend slightly past [0, 1] at the frame edge. */
  readonly x: number;
  readonly y: number;
  /** Normalized depth relative to the palm; negative is closer to the camera. */
  readonly z: number;
}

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
  /** Stable while the hand is tracked; matches `HandFrame.id`. */
  readonly id: string;
  readonly handedness: Handedness;
  readonly present: boolean;
  readonly confidence: number;
  readonly palmCenter: Point3D;
  readonly palmCenterWorld: Point3D;
  /** 21 filtered landmarks in unmirrored normalized screen space. */
  readonly landmarks: readonly Point3D[];
  /** Wrist to middle MCP, in metres. */
  readonly handSpan: number;
  /** [0, 1] filtered thumb-index ratio; lower is a tighter pinch. */
  readonly pinch: number;
  readonly isPinching: boolean;
  /** [0, 1]. */
  readonly openness: number;
  /** Normalized units per second. */
  readonly velocity: Point3D;
}

/**
 * One tracked hand, reduced to what the camera and the on-screen frame need.
 * Screen space is mirrored so "move right" moves the frame right.
 */
export interface HandTrack {
  readonly id: string;
  readonly handedness: Handedness;
  /** Mirrored normalized screen space in [0, 1], origin at the top-left. */
  readonly x: number;
  readonly y: number;
  /** [0, 1] filtered thumb-index ratio; lower is a tighter pinch. */
  readonly pinch: number;
  readonly isPinching: boolean;
  /** Wrist to middle MCP, in metres. Used to scale the frame. */
  readonly span: number;
  /**
   * [0, 1] presentation presence. `1` while the landmarker sees the hand; it
   * fades over `handHoldMs` during a short dropout, then the hand is dropped.
   */
  readonly presence: number;
  readonly confidence: number;
  /**
   * 21 filtered landmarks in mirrored normalized screen space. They drive the
   * decorative constellation overlay and the fingertip focus ray. They are
   * never persisted, logged, uploaded or exposed by the debug API.
   */
  readonly landmarks: readonly HandPoint[];
}

export type GestureSource = 'gesture' | 'pointer' | 'keyboard' | 'touch';

export interface GestureEffector {
  readonly pointer: { readonly x: number; readonly y: number };
  readonly strength: number;
  readonly mode: 'attract' | 'repel';
}

/** The single control state consumed by the runtime each frame. */
export interface GestureControl {
  readonly present: boolean;
  /** Normalized screen space in [0, 1], origin at the top-left. */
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
  readonly effectors?: readonly GestureEffector[];
  /** Up to two tracked hands; empty for pointer, keyboard and touch. */
  readonly hands?: readonly HandTrack[];
}

export type TrackerStatus = 'idle' | 'loading' | 'ready' | 'error';
export type TrackerDelegate = 'GPU' | 'CPU';

/** Observable state of the local hand tracker, surfaced in Settings and `__NOEL__`. */
export interface GestureSnapshot {
  readonly tracker: TrackerStatus;
  readonly delegate: TrackerDelegate | null;
  readonly hands: number;
  readonly confidence: number;
  readonly inferenceMs: number;
  readonly p95InferenceMs: number;
  readonly fps: number;
  readonly source: GestureSource;
  readonly error: string | null;
}

export const IDLE_GESTURE_SNAPSHOT: GestureSnapshot = {
  tracker: 'idle',
  delegate: null,
  hands: 0,
  confidence: 0,
  inferenceMs: 0,
  p95InferenceMs: 0,
  fps: 0,
  source: 'pointer',
  error: null,
};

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

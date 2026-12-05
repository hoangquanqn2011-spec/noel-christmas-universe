import type { QualityTier } from '@/contracts';

/** Gesture thresholds. Provisional until the real-camera calibration in P3. */
export const VISION_LIMITS = {
  maxHands: 2,
  /** A hand must be missing this long before it counts as lost. */
  graceMs: 150,
  /** Keep predicted pointer motion alive this long after the last detected hand. */
  coastMs: 150,
  /** Dampen the extrapolated pointer velocity while the hand is temporarily missing. */
  coastDamping: 10,
  /** Gesture values decay to neutral over this window when frames stop. */
  decayMs: 200,
  /** Explicit input locks gesture output for this long. */
  explicitLockMs: 800,
  pinchEnter: 0.28,
  pinchExit: 0.36,
  pinchCooldownMs: 250,
  pushEnter: 0.75,
  pushExit: 0.55,
  pushCooldownMs: 400,
  scaleEnterDelta: 0.03,
  rotateEnterDelta: 4,
  /**
   * Position filter. The palm is already filtered here, so the state machine
   * must not add a second heavy low-pass: the cascade is what makes a tracked
   * hand feel late. `beta` opens the cutoff while the hand moves, which keeps
   * fast swipes attached without letting resting jitter through.
   */
  positionMinCutoff: 2.2,
  positionBeta: 0.7,
  /** Faster landmark response keeps pinch transitions inside the gesture window. */
  landmarkTipMinCutoff: 3.2,
  /**
   * Short velocity feed-forward, in seconds. It offsets the residual filter
   * lag during a swipe; the displacement is clamped so a tracking glitch can
   * never throw the pointer across the stage.
   */
  pointerLeadSeconds: 0.016,
  pointerLeadLimit: 0.03,
  /** Scalar filters for openness. */
  scalarMinCutoff: 1.2,
  scalarBeta: 0.02,
  /** Pinch is a discrete trigger, so it is filtered less than openness. */
  pinchMinCutoff: 3.2,
  pinchBeta: 0.02,
  /** Landmarker confidence below which a hand is treated as noise. */
  minConfidence: 0.45,
  /** Maximum normalized palm jump used to keep a hand id across frames. */
  identityMaxJump: 0.22,
  /** Openness calibration: raw fingertip-to-palm ratio mapped to [0, 1]. */
  opennessMin: 0.55,
  opennessMax: 1.5,
  /** Upper clamp for the thumb-tip to index-tip ratio. */
  pinchMaxRatio: 1,
  /** Speed dead zone and the speed that maps to full push strength. */
  velocityDeadZone: 0.08,
  velocityFull: 0.7,
  /** A moving pointer owns the stage for this long before a hand takes over. */
  pointerTakeoverMs: 350,
  /** Two-hand shaping bounds. */
  scaleMin: 0.65,
  scaleMax: 1.5,
  rotationMax: 0.6,
  /** Drop the two-hand reference after this long without a second hand. */
  twoHandGapMs: 400,
} as const;

/** Inference rate per quality tier. */
export const VISION_FPS: Record<QualityTier, number> = {
  low: 15,
  balanced: 24,
  high: 30,
  ultra: 30,
  cinematic: 30,
};

export interface VisionAssetPaths {
  readonly wasmRoot: string;
  readonly wasmLoader: string;
  readonly wasmBinary: string;
  readonly model: string;
}

const withTrailingSlash = (value: string): string => (value.endsWith('/') ? value : `${value}/`);

/**
 * Same-origin asset paths. `baseUrl` is Vite's `BASE_URL` (`./` in the build),
 * so GitHub Pages subpaths work without hard-coding the repository name.
 */
export const visionAssetPaths = (baseUrl: string = import.meta.env.BASE_URL): VisionAssetPaths => {
  const root = withTrailingSlash(baseUrl);
  const wasmRoot = `${root}mediapipe/wasm/`;

  return {
    wasmRoot,
    wasmLoader: `${wasmRoot}vision_wasm_module_internal.js`,
    wasmBinary: `${wasmRoot}vision_wasm_module_internal.wasm`,
    model: `${root}mediapipe/models/hand_landmarker.task`,
  };
};

/** MediaPipe needs absolute URLs; `fetch` also accepts these. */
export const absoluteVisionUrl = (path: string): string => {
  if (typeof document === 'undefined') return path;
  return new URL(path, document.baseURI).href;
};

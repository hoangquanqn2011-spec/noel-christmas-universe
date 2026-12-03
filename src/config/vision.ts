import type { QualityTier } from '@/contracts';

/** Fixed gesture thresholds. Calibrated values land with the P3 gate evidence. */
export const VISION_LIMITS = {
  maxHands: 2,
  captureWidth: 640,
  captureHeight: 480,
  captureFps: 30,
  /** A hand must be missing this long before it counts as lost. */
  graceMs: 150,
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
  scaleExitDelta: 0.01,
  rotateEnterDelta: 4,
  rotateExitDelta: 1.5,
  /** Position filter. */
  positionMinCutoff: 1.5,
  positionBeta: 0.02,
  /** Scalar filters for pinch and openness. */
  scalarMinCutoff: 0.8,
  scalarBeta: 0.005,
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
    wasmLoader: `${wasmRoot}vision_wasm_internal.js`,
    wasmBinary: `${wasmRoot}vision_wasm_internal.wasm`,
    model: `${root}mediapipe/models/hand_landmarker.task`,
  };
};

/** MediaPipe needs absolute URLs; `fetch` also accepts these. */
export const absoluteVisionUrl = (path: string): string => {
  if (typeof document === 'undefined') return path;
  return new URL(path, document.baseURI).href;
};

import type {
  GestureSnapshot,
  HandFrame,
  Handedness,
  Point3D,
  TrackerDelegate,
  TrackerStatus,
} from '@/contracts';
import { VISION_LIMITS, visionAssetPaths, absoluteVisionUrl } from '@/config/vision';
import { percentile } from '@/shared/math';
import { HandIdentityTracker, type HandObservation } from '@/features/gestures/HandIdentity';

export interface HandTrackerLandmarker {
  detectForVideo(
    video: HTMLVideoElement,
    timestampMs: number,
  ): {
    landmarks: Array<Array<{ x: number; y: number; z: number }>>;
    worldLandmarks: Array<Array<{ x: number; y: number; z: number }>>;
    handedness?: Array<Array<{ categoryName: string; score: number }>>;
    handednesses?: Array<Array<{ categoryName: string; score: number }>>;
  };
  close(): void;
}

export interface HandTrackerOptions {
  readonly video: HTMLVideoElement;
  readonly onFrames: (frames: HandFrame[], timestampMs: number) => void;
  readonly onSnapshot?: (snapshot: GestureSnapshot) => void;
  readonly fps?: number;
  readonly now?: () => number;
  readonly performanceNow?: () => number;
  readonly loadLandmarker?: (delegate: TrackerDelegate) => Promise<HandTrackerLandmarker>;
  readonly requestFrame?: (callback: (nowMs: number) => void) => number;
  readonly cancelFrame?: (handle: number) => void;
}

const PALM_INDICES = [0, 5, 17] as const;
const INFERENCE_WINDOW = 90;
const FPS_WINDOW = 24;
const VISION_FPS_FALLBACK = 24;

const toPoint = (landmark: { x: number; y: number; z: number }): Point3D => ({
  x: landmark.x,
  y: landmark.y,
  z: landmark.z,
});

const palmOf = (landmarks: readonly { x: number; y: number; z: number }[]): Point3D => {
  let x = 0;
  let y = 0;
  let z = 0;
  let count = 0;

  for (const index of PALM_INDICES) {
    const point = landmarks[index];
    if (!point) continue;
    x += point.x;
    y += point.y;
    z += point.z;
    count += 1;
  }

  return count === 0 ? { x: 0, y: 0, z: 0 } : { x: x / count, y: y / count, z: z / count };
};

const handednessOf = (
  categories: readonly { categoryName: string; score: number }[] | undefined,
): { handedness: Handedness; confidence: number } => {
  const category = categories?.[0];
  // A missing category means the classifier did not label the hand, not that
  // the hand is absent: the landmarks were already returned. Keep it above the
  // presence gate so an unlabelled hand still moves the light.
  if (!category) return { handedness: 'unknown', confidence: 0.5 };

  const name = category.categoryName.toLowerCase();
  return {
    handedness: name === 'left' || name === 'right' ? name : 'unknown',
    confidence: category.score,
  };
};

const loadDefaultLandmarker = async (delegate: TrackerDelegate): Promise<HandTrackerLandmarker> => {
  const vision = await import('@mediapipe/tasks-vision');
  const paths = visionAssetPaths();
  const fileset = await vision.FilesetResolver.forVisionTasks(absoluteVisionUrl(paths.wasmRoot));

  return vision.HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: absoluteVisionUrl(paths.model),
      delegate,
    },
    runningMode: 'VIDEO',
    numHands: VISION_LIMITS.maxHands,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
};

/**
 * MediaPipe HandLandmarker wrapper.
 *
 * The model is loaded lazily from same-origin assets only after the camera is
 * active. GPU is tried first, CPU is the fallback. Inference is throttled to
 * the quality tier and timestamps are strictly increasing, as required by
 * `detectForVideo`. `stop()` closes the landmarker and cancels the frame loop.
 */
export class HandTracker {
  private readonly video: HTMLVideoElement;
  private readonly onFrames: HandTrackerOptions['onFrames'];
  private readonly onSnapshot: ((snapshot: GestureSnapshot) => void) | undefined;
  private readonly now: () => number;
  private readonly performanceNow: () => number;
  private readonly loadLandmarker: (delegate: TrackerDelegate) => Promise<HandTrackerLandmarker>;
  private readonly requestFrame: (callback: (nowMs: number) => void) => number;
  private readonly cancelFrame: (handle: number) => void;
  private readonly identity = new HandIdentityTracker({
    maxJump: VISION_LIMITS.identityMaxJump,
    maxSpeed: VISION_LIMITS.identityMaxSpeed,
    graceMs: VISION_LIMITS.graceMs,
  });

  private status: TrackerStatus = 'idle';
  private delegate: TrackerDelegate | null = null;
  private error: string | null = null;
  private fps: number;
  private landmarker: HandTrackerLandmarker | null = null;
  private frameHandle: number | null = null;
  private frameKind: 'video' | 'raf' | 'injected' = 'injected';
  private stopped = true;
  private enabled = true;
  private disposed = false;
  private startToken = 0;
  private lastTimestamp = 0;
  private lastTickAt = Number.NEGATIVE_INFINITY;
  private lastInferenceMs = 0;
  private hands = 0;
  private readonly inferenceSamples: number[] = [];
  private readonly tickTimes: number[] = [];

  constructor(options: HandTrackerOptions) {
    this.video = options.video;
    this.onFrames = options.onFrames;
    this.onSnapshot = options.onSnapshot;
    this.fps = options.fps ?? VISION_FPS_FALLBACK;
    this.now = options.now ?? (() => performance.now());
    this.performanceNow = options.performanceNow ?? (() => performance.now());
    this.loadLandmarker = options.loadLandmarker ?? loadDefaultLandmarker;
    this.requestFrame = options.requestFrame ?? ((callback) => this.defaultRequestFrame(callback));
    this.cancelFrame = options.cancelFrame ?? ((handle) => this.defaultCancelFrame(handle));
  }

  get snapshot(): GestureSnapshot {
    return this.currentSnapshot();
  }

  async start(): Promise<void> {
    if (this.disposed || this.status === 'loading' || this.status === 'ready') return;

    const token = (this.startToken += 1);
    this.stopped = false;
    this.enabled = true;
    this.error = null;
    this.hands = 0;
    this.delegate = null;
    this.setStatus('loading');

    let landmarker: HandTrackerLandmarker;
    let delegate: TrackerDelegate = 'GPU';

    try {
      landmarker = await this.loadLandmarker('GPU');
    } catch {
      if (this.stopped || token !== this.startToken) return;

      delegate = 'CPU';
      try {
        landmarker = await this.loadLandmarker('CPU');
      } catch (error) {
        if (token !== this.startToken) return;
        this.error = error instanceof Error ? error.message : String(error);
        this.setStatus('error');
        return;
      }
    }

    // A stop or a quick restart while the model was loading makes this result
    // stale. Close it without touching the new session.
    if (this.disposed || this.stopped || token !== this.startToken) {
      landmarker.close();
      return;
    }

    this.landmarker = landmarker;
    this.delegate = delegate;
    this.status = 'ready';
    this.lastTickAt = Number.NEGATIVE_INFINITY;
    this.emitSnapshot();
    this.schedule();
  }

  stop(): void {
    if (this.disposed && this.status === 'idle') return;

    this.stopped = true;
    this.startToken += 1;
    this.enabled = false;
    this.cancelScheduled();

    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // The landmarker may already be closed after a GPU reset.
      }
      this.landmarker = null;
    }

    this.identity.reset();
    this.inferenceSamples.length = 0;
    this.tickTimes.length = 0;
    this.lastTimestamp = 0;
    this.hands = 0;
    this.delegate = null;
    this.error = null;
    this.setStatus('idle');
  }

  /** Pauses inference without closing the model, for reduced motion. */
  setEnabled(enabled: boolean): void {
    if (this.disposed || this.enabled === enabled) return;

    this.enabled = enabled;
    if (!enabled) {
      this.cancelScheduled();
      this.hands = 0;
      // Tell the pipeline the hands are gone now, so the constellation and the
      // camera do not freeze on the last pose while inference is paused.
      this.onFrames([], this.now());
      this.emitSnapshot();
    } else if (this.status === 'ready') {
      this.schedule();
    }
  }

  setFps(fps: number): void {
    this.fps = Math.max(1, fps);
  }

  dispose(): void {
    if (this.disposed) return;
    this.stop();
    this.disposed = true;
    this.status = 'idle';
  }

  private schedule(): void {
    if (this.stopped || !this.enabled || !this.landmarker || this.frameHandle !== null) return;
    this.frameHandle = this.requestFrame((nowMs) => {
      this.frameHandle = null;
      this.tick(nowMs);
    });
  }

  private tick(nowMs: number): void {
    if (this.stopped || !this.enabled || !this.landmarker) return;

    const timestamp = Number.isFinite(nowMs) ? nowMs : this.now();
    const interval = 1000 / this.fps;

    if (timestamp - this.lastTickAt < interval * 0.9) {
      this.schedule();
      return;
    }

    if (this.video.readyState < 2 || this.video.videoWidth === 0) {
      this.schedule();
      return;
    }

    this.lastTickAt = timestamp;
    const inferenceTimestamp = Math.max(Math.round(timestamp), this.lastTimestamp + 1);

    let result: ReturnType<HandTrackerLandmarker['detectForVideo']>;
    const startedAt = this.performanceNow();

    try {
      result = this.landmarker.detectForVideo(this.video, inferenceTimestamp);
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
      this.stopped = true;
      this.enabled = false;
      try {
        this.landmarker.close();
      } catch {
        // The landmarker may already be closed after a GPU reset.
      }
      this.landmarker = null;
      this.hands = 0;
      this.setStatus('error');
      return;
    }

    const inferenceMs = Math.max(0, this.performanceNow() - startedAt);
    this.lastInferenceMs = inferenceMs;
    this.inferenceSamples.push(inferenceMs);
    if (this.inferenceSamples.length > INFERENCE_WINDOW) this.inferenceSamples.shift();

    this.tickTimes.push(timestamp);
    if (this.tickTimes.length > FPS_WINDOW) this.tickTimes.shift();

    this.lastTimestamp = inferenceTimestamp;
    const frames = this.toFrames(result, inferenceTimestamp);
    this.hands = frames.length;
    this.onFrames(frames, inferenceTimestamp);
    this.emitSnapshot();
    this.schedule();
  }

  private toFrames(
    result: ReturnType<HandTrackerLandmarker['detectForVideo']>,
    timestampMs: number,
  ): HandFrame[] {
    const count = Math.min(result.landmarks.length, result.worldLandmarks.length);
    const observations: HandObservation[] = [];
    const pending: Array<{
      handedness: Handedness;
      confidence: number;
      landmarks: Point3D[];
      worldLandmarks: Point3D[];
    }> = [];

    for (let index = 0; index < count; index += 1) {
      const landmarks = result.landmarks[index];
      const worldLandmarks = result.worldLandmarks[index];
      if (!landmarks || !worldLandmarks) continue;
      if (landmarks.length < 21 || worldLandmarks.length < 21) continue;

      const { handedness, confidence } = handednessOf(
        result.handedness?.[index] ?? result.handednesses?.[index],
      );
      const normalized = landmarks.map(toPoint);
      const world = worldLandmarks.map(toPoint);
      const palm = palmOf(normalized);

      observations.push({ handedness, confidence, palm });
      pending.push({ handedness, confidence, landmarks: normalized, worldLandmarks: world });
    }

    const ids = this.identity.update(observations, timestampMs);

    return pending.map((hand, index) => ({
      id: ids[index] ?? `hand-${index + 1}`,
      handedness: hand.handedness,
      confidence: hand.confidence,
      landmarks: hand.landmarks,
      worldLandmarks: hand.worldLandmarks,
      timestampMs,
    }));
  }

  private currentSnapshot(): GestureSnapshot {
    return {
      tracker: this.status,
      delegate: this.delegate,
      hands: this.hands,
      confidence: 0,
      inferenceMs: this.lastInferenceMs,
      p95InferenceMs: percentile(this.inferenceSamples, 0.95),
      fps: this.measuredFps(),
      source: 'gesture',
      error: this.error,
    };
  }

  private measuredFps(): number {
    if (this.tickTimes.length < 2) return 0;
    const first = this.tickTimes[0];
    const last = this.tickTimes[this.tickTimes.length - 1];
    if (first === undefined || last === undefined || last <= first) return 0;
    return ((this.tickTimes.length - 1) * 1000) / (last - first);
  }

  private emitSnapshot(): void {
    this.onSnapshot?.(this.currentSnapshot());
  }

  private setStatus(status: TrackerStatus): void {
    this.status = status;
    this.emitSnapshot();
  }

  private cancelScheduled(): void {
    if (this.frameHandle === null) return;
    this.cancelFrame(this.frameHandle);
    this.frameHandle = null;
  }

  private defaultRequestFrame(callback: (nowMs: number) => void): number {
    const video = this.video as HTMLVideoElement & {
      requestVideoFrameCallback?: (callback: (now: number) => void) => number;
    };

    if (typeof video.requestVideoFrameCallback === 'function') {
      this.frameKind = 'video';
      return video.requestVideoFrameCallback((now) => callback(now));
    }

    this.frameKind = 'raf';
    return requestAnimationFrame(callback);
  }

  private defaultCancelFrame(handle: number): void {
    const video = this.video as HTMLVideoElement & {
      cancelVideoFrameCallback?: (handle: number) => void;
    };

    if (this.frameKind === 'video' && typeof video.cancelVideoFrameCallback === 'function') {
      video.cancelVideoFrameCallback(handle);
      return;
    }

    if (this.frameKind === 'raf') cancelAnimationFrame(handle);
  }
}

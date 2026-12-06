import type {
  GestureSnapshot,
  HandFrame,
  Handedness,
  TrackerDelegate,
  TrackerStatus,
} from '@/contracts';
import { VISION_LIMITS, visionAssetPaths, absoluteVisionUrl } from '@/config/vision';
import { HandIdentityTracker, type HandObservation } from '@/features/gestures/HandIdentity';
import type {
  HandTrackerWorkerRequest,
  HandTrackerWorkerResponse,
  TrackerBuffers,
} from './HandTrackerProtocol';

export interface HandTrackerWorkerPort {
  onmessage: ((event: MessageEvent<HandTrackerWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: HandTrackerWorkerRequest, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface HandTrackerOptions {
  readonly video: HTMLVideoElement;
  readonly onFrames: (frames: HandFrame[], timestampMs: number) => void;
  readonly onSnapshot?: (snapshot: GestureSnapshot) => void;
  readonly fps?: number;
  readonly workerFactory?: () => HandTrackerWorkerPort;
  readonly createBitmap?: (video: HTMLVideoElement) => Promise<ImageBitmap>;
  readonly now?: () => number;
  readonly requestFrame?: (callback: (nowMs: number) => void) => number;
  readonly cancelFrame?: (handle: number) => void;
}

const INFERENCE_WINDOW = 90;
const FPS_WINDOW = 24;
const VISION_FPS_FALLBACK = 24;
const LANDMARK_COUNT = 21;
const LANDMARK_VALUES = LANDMARK_COUNT * 3;
const MAX_HANDS = VISION_LIMITS.maxHands;

interface MutablePoint {
  x: number;
  y: number;
  z: number;
}

interface MutableObservation {
  handedness: Handedness;
  confidence: number;
  palm: MutablePoint;
}

interface MutableHandFrame {
  id: string;
  handedness: Handedness;
  confidence: number;
  landmarks: MutablePoint[];
  worldLandmarks: MutablePoint[];
  timestampMs: number;
}

const createPoint = (): MutablePoint => ({ x: 0, y: 0, z: 0 });

const createPooledHandFrame = (): MutableHandFrame => ({
  id: 'hand-1',
  handedness: 'unknown',
  confidence: 0,
  landmarks: Array.from({ length: LANDMARK_COUNT }, createPoint),
  worldLandmarks: Array.from({ length: LANDMARK_COUNT }, createPoint),
  timestampMs: 0,
});

const toHandedness = (value: number): Handedness =>
  value === 1 ? 'left' : value === 2 ? 'right' : 'unknown';

const createWorker = (): HandTrackerWorkerPort =>
  new Worker(new URL('./hand-tracker.worker.ts', import.meta.url), {
    type: 'module',
  });

/**
 * Runs MediaPipe in a dedicated worker. Only one ImageBitmap is in flight at
 * a time; transferred result buffers are returned to the worker for reuse.
 * Frames and point objects are borrowed and reused after each onFrames call.
 */
export class HandTracker {
  private readonly video: HTMLVideoElement;
  private readonly onFrames: HandTrackerOptions['onFrames'];
  private readonly onSnapshot: ((snapshot: GestureSnapshot) => void) | undefined;
  private readonly workerFactory: () => HandTrackerWorkerPort;
  private readonly createBitmap: (video: HTMLVideoElement) => Promise<ImageBitmap>;
  private readonly now: () => number;
  private readonly requestFrame: (callback: (nowMs: number) => void) => number;
  private readonly cancelFrame: (handle: number) => void;
  private readonly identity = new HandIdentityTracker({
    maxJump: VISION_LIMITS.identityMaxJump,
    graceMs: VISION_LIMITS.graceMs,
  });
  private readonly framePool = Array.from({ length: MAX_HANDS }, createPooledHandFrame);
  private readonly observationPool: MutableObservation[] = Array.from(
    { length: MAX_HANDS },
    () => ({ handedness: 'unknown', confidence: 0, palm: createPoint() }),
  );
  private readonly observations: HandObservation[] = [];
  private readonly frames: HandFrame[] = [];
  private readonly identityIds: string[] = [];

  private status: TrackerStatus = 'idle';
  private delegate: TrackerDelegate | null = null;
  private error: string | null = null;
  private fps: number;
  private worker: HandTrackerWorkerPort | null = null;
  private frameHandle: number | null = null;
  private frameKind: 'video' | 'raf' = 'raf';
  private stopped = true;
  private enabled = true;
  private disposed = false;
  private startToken = 0;
  private lastTimestamp = 0;
  private lastTickAt = Number.NEGATIVE_INFINITY;
  private lastInferenceMs = 0;
  private hands = 0;
  private bitmapPending = false;
  private frameInFlight = false;
  private pendingStartResolve: (() => void) | null = null;
  private readonly inferenceSamples = new Float32Array(INFERENCE_WINDOW);
  private readonly inferenceScratch = new Float32Array(INFERENCE_WINDOW);
  private inferenceSampleCount = 0;
  private inferenceSampleCursor = 0;
  private readonly tickTimes = new Float64Array(FPS_WINDOW);
  private tickTimeCount = 0;
  private tickTimeCursor = 0;

  constructor(options: HandTrackerOptions) {
    this.video = options.video;
    this.onFrames = options.onFrames;
    this.onSnapshot = options.onSnapshot;
    this.fps = options.fps ?? VISION_FPS_FALLBACK;
    this.workerFactory = options.workerFactory ?? createWorker;
    this.createBitmap = options.createBitmap ?? ((video) => createImageBitmap(video));
    this.now = options.now ?? (() => performance.now());
    this.requestFrame = options.requestFrame ?? ((callback) => this.defaultRequestFrame(callback));
    this.cancelFrame = options.cancelFrame ?? ((handle) => this.defaultCancelFrame(handle));
  }

  get snapshot(): GestureSnapshot {
    return this.currentSnapshot();
  }

  start(): Promise<void> {
    if (this.disposed || this.status === 'loading' || this.status === 'ready') {
      return Promise.resolve();
    }

    this.stopped = false;
    this.enabled = true;
    this.error = null;
    this.hands = 0;
    this.delegate = null;
    this.lastTimestamp = 0;
    this.lastTickAt = Number.NEGATIVE_INFINITY;
    this.inferenceSampleCount = 0;
    this.inferenceSampleCursor = 0;
    this.tickTimeCount = 0;
    this.tickTimeCursor = 0;
    this.setStatus('loading');

    let worker: HandTrackerWorkerPort;
    try {
      worker = this.workerFactory();
    } catch (error) {
      this.fail(error);
      return Promise.resolve();
    }

    this.worker = worker;
    const token = (this.startToken += 1);
    worker.onmessage = (event) => this.handleWorkerMessage(worker, token, event.data);
    worker.onerror = (event) =>
      this.fail(new Error(event.message || 'Hand tracker worker failed.'));

    return new Promise((resolve) => {
      this.pendingStartResolve = resolve;
      const paths = visionAssetPaths();
      try {
        worker.postMessage({
          type: 'init',
          wasmRoot: absoluteVisionUrl(paths.wasmRoot),
          modelPath: absoluteVisionUrl(paths.model),
          maxHands: MAX_HANDS,
        });
      } catch (error) {
        this.fail(error);
      }
    });
  }

  stop(): void {
    if (this.disposed && this.status === 'idle') return;

    this.stopped = true;
    this.startToken += 1;
    this.enabled = false;
    this.cancelScheduled();
    this.terminateWorker();
    this.resolvePendingStart();
    this.identity.reset();
    this.inferenceSampleCount = 0;
    this.inferenceSampleCursor = 0;
    this.tickTimeCount = 0;
    this.tickTimeCursor = 0;
    this.lastTimestamp = 0;
    this.lastTickAt = Number.NEGATIVE_INFINITY;
    this.lastInferenceMs = 0;
    this.hands = 0;
    this.delegate = null;
    this.error = null;
    this.bitmapPending = false;
    this.frameInFlight = false;
    this.setStatus('idle');
  }

  /** Pauses inference without closing the worker model, for reduced motion. */
  setEnabled(enabled: boolean): void {
    if (this.disposed || this.enabled === enabled) return;

    this.enabled = enabled;
    if (!enabled) {
      this.cancelScheduled();
      this.hands = 0;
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
    if (
      this.stopped ||
      !this.enabled ||
      !this.worker ||
      this.frameHandle !== null ||
      this.bitmapPending ||
      this.frameInFlight
    ) {
      return;
    }

    this.frameHandle = this.requestFrame((nowMs) => {
      this.frameHandle = null;
      this.tick(nowMs);
    });
  }

  private tick(nowMs: number): void {
    const worker = this.worker;
    if (this.stopped || !this.enabled || !worker) return;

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
    this.bitmapPending = true;
    void this.captureFrame(worker, inferenceTimestamp, this.startToken);
  }

  private async captureFrame(
    worker: HandTrackerWorkerPort,
    timestampMs: number,
    token: number,
  ): Promise<void> {
    let bitmap: ImageBitmap;
    try {
      bitmap = await this.createBitmap(this.video);
    } catch (error) {
      if (worker === this.worker && token === this.startToken) {
        this.bitmapPending = false;
        this.fail(error);
      }
      return;
    }

    if (worker === this.worker && token === this.startToken) this.bitmapPending = false;
    if (this.stopped || !this.enabled || worker !== this.worker || token !== this.startToken) {
      bitmap.close();
      return;
    }

    this.frameInFlight = true;
    try {
      worker.postMessage({ type: 'frame', bitmap, timestampMs }, [bitmap]);
    } catch (error) {
      bitmap.close();
      this.frameInFlight = false;
      this.fail(error);
    }
  }

  private handleWorkerMessage(
    worker: HandTrackerWorkerPort,
    token: number,
    message: HandTrackerWorkerResponse,
  ): void {
    if (worker !== this.worker || token !== this.startToken || this.stopped) {
      if (message.type === 'result') this.recycleBuffers(worker, message.buffers);
      return;
    }

    if (message.type === 'ready') {
      this.delegate = message.delegate;
      this.status = 'ready';
      this.lastTickAt = Number.NEGATIVE_INFINITY;
      this.emitSnapshot();
      this.resolvePendingStart();
      this.schedule();
      return;
    }

    if (message.type === 'error') {
      this.fail(new Error(message.message));
      return;
    }
    if (message.type === 'closed') {
      this.fail(new Error('Hand tracker worker closed unexpectedly.'));
      return;
    }

    this.frameInFlight = false;
    this.lastTimestamp = Math.max(this.lastTimestamp, message.timestampMs);
    this.lastInferenceMs = message.inferenceMs;
    this.inferenceSamples[this.inferenceSampleCursor] = message.inferenceMs;
    this.inferenceSampleCursor = (this.inferenceSampleCursor + 1) % INFERENCE_WINDOW;
    this.inferenceSampleCount = Math.min(this.inferenceSampleCount + 1, INFERENCE_WINDOW);
    this.tickTimes[this.tickTimeCursor] = message.timestampMs;
    this.tickTimeCursor = (this.tickTimeCursor + 1) % FPS_WINDOW;
    this.tickTimeCount = Math.min(this.tickTimeCount + 1, FPS_WINDOW);

    try {
      if (this.enabled) {
        const frames = this.toFrames(message.buffers, message.count, message.timestampMs);
        this.hands = frames.length;
        this.onFrames(frames, message.timestampMs);
        this.emitSnapshot();
      }
    } finally {
      this.recycleBuffers(worker, message.buffers);
      this.schedule();
    }
  }

  private toFrames(buffers: TrackerBuffers, resultCount: number, timestampMs: number): HandFrame[] {
    const count = Math.min(resultCount, MAX_HANDS);
    this.frames.length = count;
    this.observations.length = 0;

    for (let index = 0; index < count; index += 1) {
      const frame = this.framePool[index];
      const observation = this.observationPool[index];
      if (!frame || !observation) continue;

      const offset = index * LANDMARK_VALUES;
      for (let pointIndex = 0; pointIndex < LANDMARK_COUNT; pointIndex += 1) {
        const point = frame.landmarks[pointIndex];
        const worldPoint = frame.worldLandmarks[pointIndex];
        if (!point || !worldPoint) continue;

        const pointOffset = offset + pointIndex * 3;
        point.x = buffers.landmarks[pointOffset] ?? 0;
        point.y = buffers.landmarks[pointOffset + 1] ?? 0;
        point.z = buffers.landmarks[pointOffset + 2] ?? 0;
        worldPoint.x = buffers.worldLandmarks[pointOffset] ?? 0;
        worldPoint.y = buffers.worldLandmarks[pointOffset + 1] ?? 0;
        worldPoint.z = buffers.worldLandmarks[pointOffset + 2] ?? 0;
      }

      observation.handedness = toHandedness(buffers.handedness[index] ?? 0);
      observation.confidence = buffers.confidence[index] ?? 0.5;
      const wrist = frame.landmarks[0];
      const indexMcp = frame.landmarks[5];
      const pinkyMcp = frame.landmarks[17];
      if (wrist && indexMcp && pinkyMcp) {
        observation.palm.x = (wrist.x + indexMcp.x + pinkyMcp.x) / 3;
        observation.palm.y = (wrist.y + indexMcp.y + pinkyMcp.y) / 3;
        observation.palm.z = (wrist.z + indexMcp.z + pinkyMcp.z) / 3;
      }
      this.observations.push(observation);
      this.frames[index] = frame;
    }

    this.identity.updateInto(this.observations, timestampMs, this.identityIds);
    for (let index = 0; index < this.observations.length; index += 1) {
      const frame = this.framePool[index];
      const observation = this.observations[index];
      if (!frame || !observation) continue;
      frame.id = this.identityIds[index] ?? `hand-${index + 1}`;
      frame.handedness = observation.handedness;
      frame.confidence = observation.confidence;
      frame.timestampMs = timestampMs;
    }

    return this.frames;
  }

  private recycleBuffers(worker: HandTrackerWorkerPort, buffers: TrackerBuffers): void {
    if (worker !== this.worker || this.stopped) return;
    worker.postMessage({ type: 'recycle', buffers }, [
      buffers.landmarks.buffer,
      buffers.worldLandmarks.buffer,
      buffers.handedness.buffer,
      buffers.confidence.buffer,
    ]);
  }

  private fail(error: unknown): void {
    this.error = error instanceof Error ? error.message : String(error);
    this.stopped = true;
    this.enabled = false;
    this.cancelScheduled();
    this.terminateWorker();
    this.hands = 0;
    this.delegate = null;
    this.frameInFlight = false;
    this.bitmapPending = false;
    this.setStatus('error');
    this.resolvePendingStart();
  }

  private currentSnapshot(): GestureSnapshot {
    return {
      tracker: this.status,
      delegate: this.delegate,
      hands: this.hands,
      confidence: 0,
      inferenceMs: this.lastInferenceMs,
      p95InferenceMs: this.p95InferenceMs(),
      fps: this.measuredFps(),
      source: 'gesture',
      error: this.error,
    };
  }

  private measuredFps(): number {
    if (this.tickTimeCount < 2) return 0;
    const firstIndex = (this.tickTimeCursor - this.tickTimeCount + FPS_WINDOW) % FPS_WINDOW;
    const lastIndex = (this.tickTimeCursor - 1 + FPS_WINDOW) % FPS_WINDOW;
    const first = this.tickTimes[firstIndex];
    const last = this.tickTimes[lastIndex];
    if (first === undefined || last === undefined || last <= first) return 0;
    return ((this.tickTimeCount - 1) * 1000) / (last - first);
  }

  private p95InferenceMs(): number {
    if (this.inferenceSampleCount === 0) return 0;

    const firstIndex =
      (this.inferenceSampleCursor - this.inferenceSampleCount + INFERENCE_WINDOW) %
      INFERENCE_WINDOW;
    for (let index = 0; index < INFERENCE_WINDOW; index += 1) {
      this.inferenceScratch[index] =
        index < this.inferenceSampleCount
          ? (this.inferenceSamples[(firstIndex + index) % INFERENCE_WINDOW] ?? 0)
          : Number.POSITIVE_INFINITY;
    }

    this.inferenceScratch.sort();
    const percentileIndex = Math.max(0, Math.ceil(this.inferenceSampleCount * 0.95) - 1);
    return this.inferenceScratch[percentileIndex] ?? 0;
  }

  private emitSnapshot(): void {
    this.onSnapshot?.(this.currentSnapshot());
  }

  private setStatus(status: TrackerStatus): void {
    this.status = status;
    this.emitSnapshot();
  }

  private resolvePendingStart(): void {
    this.pendingStartResolve?.();
    this.pendingStartResolve = null;
  }

  private terminateWorker(): void {
    const worker = this.worker;
    this.worker = null;
    if (!worker) return;

    const timeout = setTimeout(() => worker.terminate(), 500);
    worker.onmessage = (event) => {
      if (event.data.type !== 'closed') return;
      clearTimeout(timeout);
      worker.terminate();
    };
    worker.onerror = () => {
      clearTimeout(timeout);
      worker.terminate();
    };

    try {
      worker.postMessage({ type: 'close' });
    } catch (error) {
      clearTimeout(timeout);
      worker.terminate();
      console.error('Unable to request hand tracker worker shutdown.', error);
    }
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

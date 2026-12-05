import { describe, expect, it, vi } from 'vitest';
import type { GestureSnapshot, HandFrame } from '@/contracts';
import { HandTracker, type HandTrackerWorkerPort } from '@/features/vision/HandTracker';
import type {
  HandTrackerWorkerRequest,
  HandTrackerWorkerResponse,
  TrackerBuffers,
} from '@/features/vision/HandTrackerProtocol';
import { makeHandFrame } from '../fixtures/hands';

const sourceFrame = makeHandFrame({ x: 0.5, y: 0.5 });

const createBuffers = (frame = sourceFrame, handedness = 2, confidence = 0.95): TrackerBuffers => {
  const landmarks = new Float32Array(126);
  const worldLandmarks = new Float32Array(126);

  for (let index = 0; index < 21; index += 1) {
    const landmark = frame.landmarks[index];
    const worldLandmark = frame.worldLandmarks[index];
    if (!landmark || !worldLandmark) continue;

    const offset = index * 3;
    landmarks[offset] = landmark.x;
    landmarks[offset + 1] = landmark.y;
    landmarks[offset + 2] = landmark.z;
    worldLandmarks[offset] = worldLandmark.x;
    worldLandmarks[offset + 1] = worldLandmark.y;
    worldLandmarks[offset + 2] = worldLandmark.z;
  }

  return {
    landmarks,
    worldLandmarks,
    handedness: new Uint8Array([handedness, 0]),
    confidence: new Float32Array([confidence, 0]),
  };
};

class FakeWorker implements HandTrackerWorkerPort {
  onmessage: HandTrackerWorkerPort['onmessage'] = null;
  onerror: HandTrackerWorkerPort['onerror'] = null;
  readonly requests: HandTrackerWorkerRequest[] = [];
  readonly transferLists: Transferable[][] = [];
  terminated = false;
  autoReady = true;
  delegate: 'GPU' | 'CPU' = 'GPU';
  frameBitmap: ImageBitmap | null = null;
  recycled: TrackerBuffers | null = null;

  postMessage(message: HandTrackerWorkerRequest, transfer: Transferable[] = []): void {
    this.requests.push(message);
    this.transferLists.push(transfer);

    if (message.type === 'init' && this.autoReady) {
      this.send({ type: 'ready', delegate: this.delegate });
    } else if (message.type === 'frame') {
      this.frameBitmap = message.bitmap;
      message.bitmap.close();
    } else if (message.type === 'recycle') {
      this.recycled = message.buffers;
    } else if (message.type === 'close') {
      this.send({ type: 'closed' });
    }
  }

  terminate(): void {
    this.terminated = true;
    this.onmessage = null;
  }

  send(message: HandTrackerWorkerResponse): void {
    this.onmessage?.({ data: message } as MessageEvent<HandTrackerWorkerResponse>);
  }
}

interface Harness {
  readonly tracker: HandTracker;
  readonly worker: FakeWorker;
  readonly snapshots: GestureSnapshot[];
  readonly frames: ReturnType<typeof vi.fn<(frames: HandFrame[], timestampMs: number) => void>>;
  readonly requestFrame: ReturnType<typeof vi.fn>;
  readonly cancelFrame: ReturnType<typeof vi.fn>;
  readonly bitmapClose: ReturnType<typeof vi.fn>;
  readonly started: Promise<void>;
  runFrame(nowMs: number): Promise<void>;
  respond(timestampMs: number, buffers?: TrackerBuffers): void;
  pending(): boolean;
}

const createHarness = async (
  options: {
    readonly autoReady?: boolean;
    readonly delegate?: 'GPU' | 'CPU';
    readonly createBitmap?: () => Promise<ImageBitmap>;
  } = {},
): Promise<Harness> => {
  const worker = new FakeWorker();
  worker.autoReady = options.autoReady ?? true;
  worker.delegate = options.delegate ?? 'GPU';
  const snapshots: GestureSnapshot[] = [];
  const frames = vi.fn<(frames: HandFrame[], timestampMs: number) => void>();
  const bitmapClose = vi.fn();
  const bitmap = {
    width: 640,
    height: 480,
    close: bitmapClose,
  } as ImageBitmap;
  let pendingCallback: ((nowMs: number) => void) | null = null;

  const requestFrame = vi.fn((callback: (nowMs: number) => void) => {
    pendingCallback = callback;
    return 1;
  });
  const cancelFrame = vi.fn(() => {
    pendingCallback = null;
  });

  const tracker = new HandTracker({
    video: { readyState: 2, videoWidth: 640 } as HTMLVideoElement,
    onFrames: frames,
    onSnapshot: (snapshot) => snapshots.push(snapshot),
    workerFactory: () => worker,
    createBitmap: options.createBitmap ?? (() => Promise.resolve(bitmap)),
    now: () => 0,
    requestFrame,
    cancelFrame,
  });

  const started = tracker.start();
  if (worker.autoReady) await started;

  return {
    tracker,
    worker,
    snapshots,
    frames,
    requestFrame,
    cancelFrame,
    bitmapClose,
    started,
    runFrame: async (nowMs) => {
      const callback = pendingCallback;
      pendingCallback = null;
      callback?.(nowMs);
      await Promise.resolve();
      await Promise.resolve();
    },
    respond: (timestampMs, buffers = createBuffers()) => {
      worker.send({
        type: 'result',
        timestampMs,
        inferenceMs: 2,
        count: 1,
        buffers,
      });
    },
    pending: () => pendingCallback !== null,
  };
};

describe('HandTracker worker bridge', () => {
  it('initializes the worker, transfers one bitmap, and recycles typed result buffers', async () => {
    const harness = await createHarness();
    expect(harness.tracker.snapshot.tracker).toBe('ready');
    expect(harness.tracker.snapshot.delegate).toBe('GPU');

    await harness.runFrame(0);

    const frameRequest = harness.worker.requests.find((request) => request.type === 'frame');
    expect(frameRequest?.type).toBe('frame');
    expect(harness.worker.transferLists.at(-1)).toEqual([harness.worker.frameBitmap]);
    expect(harness.bitmapClose).toHaveBeenCalledTimes(1);

    harness.respond(1);

    expect(harness.frames).toHaveBeenCalledTimes(1);
    const [hands, timestamp] = harness.frames.mock.calls[0] ?? [];
    if (!hands) throw new Error('Hand tracking did not emit a frame.');
    expect(timestamp).toBe(1);
    expect(hands).toHaveLength(1);
    expect(hands[0]?.id).toBe('hand-1');
    expect(hands[0]?.handedness).toBe('right');
    expect(hands[0]?.landmarks).toHaveLength(21);
    expect(hands[0]?.landmarks[0]?.x).toBeCloseTo(sourceFrame.landmarks[0]?.x ?? -1);
    expect(harness.worker.recycled?.landmarks).toHaveLength(126);
    expect(harness.worker.transferLists.at(-1)).toHaveLength(4);
    expect(harness.tracker.snapshot.inferenceMs).toBe(2);
    expect(harness.pending()).toBe(true);

    harness.tracker.dispose();
    expect(harness.worker.terminated).toBe(true);
  });

  it('supports the CPU delegate and treats an unclassified landmark as unknown', async () => {
    const harness = await createHarness({ delegate: 'CPU' });
    await harness.runFrame(0);
    harness.respond(1, createBuffers(sourceFrame, 0, 0.5));

    const [hands] = harness.frames.mock.calls[0] ?? [];
    expect(harness.tracker.snapshot.delegate).toBe('CPU');
    expect(hands?.[0]?.handedness).toBe('unknown');
    expect(hands?.[0]?.confidence).toBe(0.5);

    harness.tracker.dispose();
  });

  it('throttles frames to the requested FPS and keeps timestamps increasing', async () => {
    const harness = await createHarness();
    await harness.runFrame(0);
    harness.respond(1);

    await harness.runFrame(10);
    expect(harness.worker.requests.filter((request) => request.type === 'frame')).toHaveLength(1);

    await harness.runFrame(40);
    harness.respond(40);
    await harness.runFrame(80);
    harness.respond(80);

    const timestamps = harness.worker.requests
      .filter((request) => request.type === 'frame')
      .map((request) => (request.type === 'frame' ? request.timestampMs : 0));
    expect(timestamps).toEqual([1, 40, 80]);
    expect(harness.tracker.snapshot.fps).toBeGreaterThan(0);

    harness.tracker.dispose();
  });

  it('terminates the worker and cancels pending frame callbacks on stop', async () => {
    const harness = await createHarness();

    harness.tracker.stop();

    expect(harness.worker.terminated).toBe(true);
    expect(harness.cancelFrame).toHaveBeenCalled();
    expect(harness.tracker.snapshot.tracker).toBe('idle');
    expect(harness.tracker.snapshot.hands).toBe(0);
    expect(harness.pending()).toBe(false);
  });

  it('pauses and resumes frame capture without reinitializing the worker', async () => {
    const harness = await createHarness();
    harness.tracker.setEnabled(false);
    expect(harness.pending()).toBe(false);

    harness.tracker.setEnabled(true);
    expect(harness.pending()).toBe(true);
    await harness.runFrame(0);
    expect(harness.worker.requests.filter((request) => request.type === 'init')).toHaveLength(1);
    expect(harness.worker.requests.filter((request) => request.type === 'frame')).toHaveLength(1);

    harness.tracker.dispose();
  });

  it('waits for worker initialization and ignores duplicate starts', async () => {
    const harness = await createHarness({ autoReady: false });
    expect(harness.tracker.snapshot.tracker).toBe('loading');
    expect(harness.worker.requests.filter((request) => request.type === 'init')).toHaveLength(1);

    await harness.tracker.start();
    harness.worker.send({ type: 'ready', delegate: 'GPU' });
    await harness.started;
    expect(harness.tracker.snapshot.tracker).toBe('ready');

    harness.tracker.dispose();
  });

  it('reports worker initialization failures without scheduling frames', async () => {
    const harness = await createHarness({ autoReady: false });
    harness.worker.send({ type: 'error', message: 'model missing' });
    await harness.started;

    expect(harness.tracker.snapshot.tracker).toBe('error');
    expect(harness.tracker.snapshot.error).toContain('model missing');
    expect(harness.pending()).toBe(false);
    expect(harness.worker.terminated).toBe(true);

    harness.tracker.dispose();
  });

  it('surfaces ImageBitmap capture failures explicitly', async () => {
    const harness = await createHarness({
      createBitmap: () => Promise.reject(new Error('bitmap capture failed')),
    });
    await harness.runFrame(0);

    expect(harness.tracker.snapshot.tracker).toBe('error');
    expect(harness.tracker.snapshot.error).toContain('bitmap capture failed');
    expect(harness.worker.terminated).toBe(true);
  });
});

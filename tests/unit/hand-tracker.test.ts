import { describe, expect, it, vi, type Mock } from 'vitest';
import type { GestureSnapshot } from '@/contracts';
import { HandTracker, type HandTrackerLandmarker } from '@/features/vision/HandTracker';
import { makeHandFrame } from '../fixtures/hands';

const frame = makeHandFrame({ x: 0.5, y: 0.5 });

const result = (handedness = 'Right', score = 0.95) => ({
  landmarks: [frame.landmarks.map((point) => ({ ...point }))],
  worldLandmarks: [frame.worldLandmarks.map((point) => ({ ...point }))],
  handedness: [[{ categoryName: handedness, score }]],
});

const createLandmarker = (
  detect: HandTrackerLandmarker['detectForVideo'] = () => result(),
): HandTrackerLandmarker & {
  detectForVideo: Mock<HandTrackerLandmarker['detectForVideo']>;
  close: Mock<() => void>;
} => ({
  detectForVideo: vi.fn(detect),
  close: vi.fn(),
});

const createVideo = (): HTMLVideoElement =>
  ({
    readyState: 2,
    videoWidth: 640,
    videoHeight: 480,
  }) as unknown as HTMLVideoElement;

interface Harness {
  readonly tracker: HandTracker;
  readonly landmarker: ReturnType<typeof createLandmarker>;
  readonly snapshots: GestureSnapshot[];
  readonly frames: ReturnType<typeof vi.fn>;
  readonly requestFrame: ReturnType<typeof vi.fn>;
  readonly cancelFrame: ReturnType<typeof vi.fn>;
  runFrame(nowMs: number): void;
  pending(): boolean;
}

const createHarness = async (
  options: {
    readonly loadLandmarker?: (delegate: 'GPU' | 'CPU') => Promise<HandTrackerLandmarker>;
    readonly fps?: number;
  } = {},
): Promise<Harness> => {
  const landmarker = createLandmarker();
  const snapshots: GestureSnapshot[] = [];
  const frames = vi.fn();
  let pendingCallback: ((nowMs: number) => void) | null = null;
  let clock = 0;

  const requestFrame = vi.fn((callback: (nowMs: number) => void) => {
    pendingCallback = callback;
    return 1;
  });
  const cancelFrame = vi.fn(() => {
    pendingCallback = null;
  });

  const tracker = new HandTracker({
    video: createVideo(),
    onFrames: frames,
    onSnapshot: (snapshot) => snapshots.push(snapshot),
    fps: options.fps ?? 30,
    now: () => 0,
    performanceNow: () => {
      clock += 2;
      return clock;
    },
    loadLandmarker: options.loadLandmarker ?? (() => Promise.resolve(landmarker)),
    requestFrame,
    cancelFrame,
  });

  await tracker.start();

  return {
    tracker,
    landmarker,
    snapshots,
    frames,
    requestFrame,
    cancelFrame,
    runFrame: (nowMs) => {
      const callback = pendingCallback;
      pendingCallback = null;
      callback?.(nowMs);
    },
    pending: () => pendingCallback !== null,
  };
};

describe('HandTracker', () => {
  it('loads on the GPU, emits frames and reports a ready snapshot', async () => {
    const harness = await createHarness();
    expect(harness.tracker.snapshot.tracker).toBe('ready');
    expect(harness.tracker.snapshot.delegate).toBe('GPU');

    harness.runFrame(0);

    expect(harness.landmarker.detectForVideo.mock.calls).toHaveLength(1);
    expect(harness.frames).toHaveBeenCalledTimes(1);

    const [hands, timestamp] = harness.frames.mock.calls[0] as [
      ReturnType<typeof makeHandFrame>[],
      number,
    ];
    expect(timestamp).toBe(1);
    expect(hands).toHaveLength(1);
    expect(hands[0]?.id).toBe('hand-1');
    expect(hands[0]?.handedness).toBe('right');
    expect(hands[0]?.landmarks).toHaveLength(21);
    expect(harness.tracker.snapshot.hands).toBe(1);
    expect(harness.tracker.snapshot.inferenceMs).toBeGreaterThan(0);

    harness.tracker.dispose();
  });

  it('keeps an unlabelled but detected hand above the presence gate', async () => {
    const unlabelled = {
      landmarks: [frame.landmarks.map((point) => ({ ...point }))],
      worldLandmarks: [frame.worldLandmarks.map((point) => ({ ...point }))],
    };
    const harness = await createHarness({
      loadLandmarker: () => Promise.resolve(createLandmarker(() => unlabelled)),
    });

    harness.runFrame(0);

    const [hands] = harness.frames.mock.calls[0] as [ReturnType<typeof makeHandFrame>[], number];
    expect(hands[0]?.handedness).toBe('unknown');
    expect(hands[0]?.confidence).toBeGreaterThanOrEqual(0.45);

    harness.tracker.dispose();
  });

  it('falls back to the CPU delegate once when GPU creation fails', async () => {
    const harness = await createHarness({
      loadLandmarker: (delegate) => {
        if (delegate === 'GPU') return Promise.reject(new Error('GPU unavailable'));
        return Promise.resolve(createLandmarker());
      },
    });

    expect(harness.tracker.snapshot.tracker).toBe('ready');
    expect(harness.tracker.snapshot.delegate).toBe('CPU');

    harness.tracker.dispose();
  });

  it('reports a load error without scheduling frames', async () => {
    const harness = await createHarness({
      loadLandmarker: () => Promise.reject(new Error('model missing')),
    });

    expect(harness.tracker.snapshot.tracker).toBe('error');
    expect(harness.tracker.snapshot.error).toContain('model missing');
    expect(harness.pending()).toBe(false);

    harness.tracker.dispose();
  });

  it('throttles inference to the requested FPS and keeps timestamps increasing', async () => {
    const harness = await createHarness({ fps: 30 });

    harness.runFrame(0);
    harness.runFrame(10);
    harness.runFrame(40);
    harness.runFrame(80);

    const timestamps = harness.landmarker.detectForVideo.mock.calls.map((call) => call[1]);
    expect(timestamps).toEqual([1, 40, 80]);
    expect(harness.frames.mock.calls).toHaveLength(3);
    expect(harness.tracker.snapshot.fps).toBeGreaterThan(0);

    harness.tracker.dispose();
  });

  it('closes the landmarker and cancels the loop on stop', async () => {
    const harness = await createHarness();
    harness.runFrame(0);

    harness.tracker.stop();

    expect(harness.landmarker.close.mock.calls).toHaveLength(1);
    expect(harness.tracker.snapshot.tracker).toBe('idle');
    expect(harness.tracker.snapshot.hands).toBe(0);
    expect(harness.cancelFrame).toHaveBeenCalled();
    expect(harness.pending()).toBe(false);

    harness.runFrame(100);
    expect(harness.landmarker.detectForVideo.mock.calls).toHaveLength(1);

    harness.tracker.dispose();
  });

  it('pauses and resumes without closing the model', async () => {
    const harness = await createHarness();

    harness.tracker.setEnabled(false);
    expect(harness.pending()).toBe(false);
    expect(harness.landmarker.close.mock.calls).toHaveLength(0);

    harness.tracker.setEnabled(true);
    expect(harness.pending()).toBe(true);

    harness.runFrame(0);
    expect(harness.landmarker.detectForVideo.mock.calls).toHaveLength(1);

    harness.tracker.dispose();
  });

  it('emits empty frames when inference is paused', async () => {
    const harness = await createHarness();
    harness.runFrame(0);
    expect(harness.frames).toHaveBeenCalledTimes(1);

    harness.frames.mockClear();
    harness.tracker.setEnabled(false);

    expect(harness.frames).toHaveBeenCalledTimes(1);
    expect(harness.frames.mock.calls[0]?.[0]).toEqual([]);

    harness.tracker.dispose();
  });

  it('stops the loop and closes the landmarker when inference throws', async () => {
    const harness = await createHarness();
    harness.landmarker.detectForVideo.mockImplementation(() => {
      throw new Error('inference failed');
    });

    harness.runFrame(0);

    expect(harness.tracker.snapshot.tracker).toBe('error');
    expect(harness.tracker.snapshot.error).toContain('inference failed');
    expect(harness.landmarker.close.mock.calls).toHaveLength(1);
    expect(harness.pending()).toBe(false);

    harness.tracker.dispose();
  });

  it('emits loading, ready and idle snapshots in order', async () => {
    const harness = await createHarness();
    harness.tracker.stop();

    const statuses = harness.snapshots.map((snapshot) => snapshot.tracker);
    expect(statuses[0]).toBe('loading');
    expect(statuses).toContain('ready');
    expect(statuses.at(-1)).toBe('idle');

    harness.tracker.dispose();
  });

  it('does not start twice while loading', async () => {
    const landmarker = createLandmarker();
    let resolveLoader: (value: HandTrackerLandmarker) => void = () => undefined;
    const loading = new Promise<HandTrackerLandmarker>((resolve) => {
      resolveLoader = resolve;
    });
    const tracker = new HandTracker({
      video: createVideo(),
      onFrames: () => undefined,
      loadLandmarker: () => loading,
      requestFrame: () => 1,
      cancelFrame: () => undefined,
    });

    const first = tracker.start();
    const second = tracker.start();
    resolveLoader(landmarker);
    await Promise.all([first, second]);

    expect(tracker.snapshot.tracker).toBe('ready');
    tracker.dispose();
  });

  it('closes a stale model when stop and start overlap', async () => {
    const first = createLandmarker();
    const second = createLandmarker();
    let resolveFirst: (value: HandTrackerLandmarker) => void = () => undefined;
    let resolveSecond: (value: HandTrackerLandmarker) => void = () => undefined;
    const firstLoad = new Promise<HandTrackerLandmarker>((resolve) => {
      resolveFirst = resolve;
    });
    const secondLoad = new Promise<HandTrackerLandmarker>((resolve) => {
      resolveSecond = resolve;
    });
    let loads = 0;

    const tracker = new HandTracker({
      video: createVideo(),
      onFrames: () => undefined,
      loadLandmarker: () => {
        loads += 1;
        return loads === 1 ? firstLoad : secondLoad;
      },
      requestFrame: () => 1,
      cancelFrame: () => undefined,
    });

    const stale = tracker.start();
    tracker.stop();
    const current = tracker.start();

    resolveFirst(first);
    await stale;
    expect(first.close.mock.calls).toHaveLength(1);
    expect(tracker.snapshot.tracker).toBe('loading');

    resolveSecond(second);
    await current;
    expect(tracker.snapshot.tracker).toBe('ready');
    expect(second.close.mock.calls).toHaveLength(0);

    tracker.dispose();
  });
});

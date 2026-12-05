import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AssetValidation } from '@/contracts';
import {
  CameraManager,
  type CameraLifecycleTarget,
  type CameraManagerOptions,
} from '@/features/camera/CameraManager';

const createTrack = () => {
  const listeners = new Set<() => void>();
  const track = {
    readyState: 'live' as MediaStreamTrackState,
    stop: vi.fn(() => {
      track.readyState = 'ended';
    }),
    getSettings: () => ({ width: 640, height: 480, frameRate: 30 }),
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
    end: () => {
      track.readyState = 'ended';
      for (const listener of listeners) listener();
    },
  };

  return track;
};

const createStream = (track: ReturnType<typeof createTrack>): MediaStream =>
  ({
    getTracks: () => [track],
    getVideoTracks: () => [track],
  }) as unknown as MediaStream;

const createVideo = (): HTMLVideoElement =>
  ({
    srcObject: null,
    play: vi.fn().mockResolvedValue(undefined),
  }) as unknown as HTMLVideoElement;

interface FakeDevices {
  readonly getUserMedia: ReturnType<typeof vi.fn>;
}

const createDevices = (
  getUserMedia: (constraints?: MediaStreamConstraints) => Promise<MediaStream>,
): FakeDevices => ({
  getUserMedia: vi.fn(getUserMedia),
});

const asMediaDevices = (devices: FakeDevices): MediaDevices => devices as unknown as MediaDevices;

interface FakeValidator {
  readonly validate: Mock<() => Promise<AssetValidation>>;
}

const okValidator = (): FakeValidator => ({
  validate: vi.fn<() => Promise<AssetValidation>>().mockResolvedValue({ ok: true, missing: [] }),
});

const missingValidator = (): FakeValidator => ({
  validate: vi
    .fn<() => Promise<AssetValidation>>()
    .mockResolvedValue({ ok: false, missing: ['model'] }),
});

class FakeLifecycle implements CameraLifecycleTarget {
  hidden = false;
  private readonly listeners = new Map<string, Set<() => void>>();

  addEventListener(type: 'visibilitychange' | 'pagehide', listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: 'visibilitychange' | 'pagehide', listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: 'visibilitychange' | 'pagehide'): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }

  listenerCount(): number {
    let count = 0;
    for (const set of this.listeners.values()) count += set.size;
    return count;
  }
}

interface Harness {
  readonly manager: CameraManager;
  readonly video: HTMLVideoElement;
  readonly devices: FakeDevices;
  readonly lifecycle: FakeLifecycle;
  readonly onChange: ReturnType<typeof vi.fn>;
}

const createHarness = (
  overrides: Partial<CameraManagerOptions> = {},
  options: { validator?: FakeValidator; stream?: MediaStream } = {},
): Harness => {
  const track = createTrack();
  const stream = options.stream ?? createStream(track);
  const video = createVideo();
  const devices = createDevices(() => Promise.resolve(stream));
  const lifecycle = new FakeLifecycle();
  const onChange = vi.fn();

  const manager = new CameraManager({
    video,
    validator: options.validator ?? okValidator(),
    mediaDevices: asMediaDevices(devices),
    secureContext: true,
    lifecycle,
    onChange,
    ...overrides,
  });

  return { manager, video, devices, lifecycle, onChange };
};

const domError = (name: string): Error => {
  const error = new Error(name);
  error.name = name;
  return error;
};

describe('CameraManager', () => {
  it('does not request the camera before consent', () => {
    const { manager, devices } = createHarness();

    expect(manager.snapshot.status).toBe('idle');
    expect(devices.getUserMedia).not.toHaveBeenCalled();
  });

  it('rejects start from idle without a consent step', async () => {
    const { manager, devices } = createHarness();

    await manager.start();

    expect(devices.getUserMedia).not.toHaveBeenCalled();
    expect(manager.snapshot.status).toBe('idle');
  });

  it('starts only after consent and reports the active stream', async () => {
    const { manager, devices, video } = createHarness();

    manager.requestConsent();
    expect(manager.snapshot.status).toBe('consent');

    await manager.start({ assetsChecked: true });

    expect(devices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(manager.snapshot).toMatchObject({
      status: 'active',
      error: null,
      width: 640,
      height: 480,
      frameRate: 30,
    });
    expect(video.srcObject).not.toBeNull();
  });

  it('validates local assets before touching the camera', async () => {
    const validator = missingValidator();
    const { manager, devices } = createHarness({}, { validator });

    manager.requestConsent();
    await manager.start();

    expect(validator.validate).toHaveBeenCalledTimes(1);
    expect(devices.getUserMedia).not.toHaveBeenCalled();
    expect(manager.snapshot).toMatchObject({ status: 'error', error: 'assets-missing' });
  });

  it('maps a denied permission to the denied state', async () => {
    const { manager } = createHarness({
      mediaDevices: asMediaDevices(
        createDevices(() => Promise.reject(domError('NotAllowedError'))),
      ),
    });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });

    expect(manager.snapshot).toMatchObject({ status: 'denied', error: 'denied' });
  });

  it('maps a missing device to a recoverable error', async () => {
    const { manager } = createHarness({
      mediaDevices: asMediaDevices(createDevices(() => Promise.reject(domError('NotFoundError')))),
    });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });

    expect(manager.snapshot).toMatchObject({ status: 'error', error: 'not-found' });
  });

  it('refuses an insecure context before requesting', async () => {
    const { manager, devices } = createHarness({ secureContext: false });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });

    expect(devices.getUserMedia).not.toHaveBeenCalled();
    expect(manager.snapshot).toMatchObject({ status: 'error', error: 'insecure-context' });
  });

  it('retries once without constraints when the camera rejects them', async () => {
    const track = createTrack();
    const stream = createStream(track);
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(domError('OverconstrainedError'))
      .mockResolvedValueOnce(stream);
    const { manager } = createHarness({
      mediaDevices: { getUserMedia } as unknown as MediaDevices,
    });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });

    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: false, video: true });
    expect(manager.snapshot.status).toBe('active');
  });

  it('stop releases every track, clears the video and is idempotent', async () => {
    const track = createTrack();
    const stream = createStream(track);
    const { manager, video } = createHarness({}, { stream });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });
    manager.stop('user');
    manager.stop('user');

    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(track.readyState).toBe('ended');
    expect(video.srcObject).toBeNull();
    expect(manager.snapshot).toMatchObject({ status: 'stopped', reason: 'user' });
  });

  it('stops when the page becomes hidden', async () => {
    const { manager, lifecycle } = createHarness();

    manager.requestConsent();
    await manager.start({ assetsChecked: true });

    lifecycle.hidden = true;
    lifecycle.emit('visibilitychange');

    expect(manager.snapshot).toMatchObject({ status: 'stopped', reason: 'hidden' });
  });

  it('stops on pagehide', async () => {
    const { manager, lifecycle } = createHarness();

    manager.requestConsent();
    await manager.start({ assetsChecked: true });

    lifecycle.emit('pagehide');

    expect(manager.snapshot).toMatchObject({ status: 'stopped', reason: 'pagehide' });
  });

  it('declining consent returns to idle without a request', () => {
    const { manager, devices } = createHarness();

    manager.requestConsent();
    manager.declineConsent();

    expect(manager.snapshot.status).toBe('idle');
    expect(devices.getUserMedia).not.toHaveBeenCalled();
  });

  it('moves to error when the track ends on its own', async () => {
    const track = createTrack();
    const { manager } = createHarness({}, { stream: createStream(track) });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });
    track.end();

    expect(manager.snapshot).toMatchObject({ status: 'error', error: 'not-readable' });
  });

  it('discards a stream that resolves after the user stopped', async () => {
    let resolveStream!: (stream: MediaStream) => void;
    const pending = new Promise<MediaStream>((resolve) => {
      resolveStream = resolve;
    });
    const track = createTrack();
    const stream = createStream(track);
    const { manager } = createHarness({
      mediaDevices: asMediaDevices(createDevices(() => pending)),
    });

    manager.requestConsent();
    const startPromise = manager.start({ assetsChecked: true });
    expect(manager.snapshot.status).toBe('requesting');

    manager.stop('user');
    resolveStream(stream);
    await startPromise;

    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(manager.snapshot.status).toBe('stopped');
  });

  it('dispose stops the stream and removes lifecycle listeners', async () => {
    const track = createTrack();
    const { manager, lifecycle } = createHarness({}, { stream: createStream(track) });

    manager.requestConsent();
    await manager.start({ assetsChecked: true });
    manager.dispose();

    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(lifecycle.listenerCount()).toBe(0);
  });

  it('notifies subscribers on every status change', async () => {
    const { manager, onChange } = createHarness();

    manager.requestConsent();
    await manager.start({ assetsChecked: true });
    manager.stop('user');

    expect(onChange).toHaveBeenCalledTimes(4);
  });
});

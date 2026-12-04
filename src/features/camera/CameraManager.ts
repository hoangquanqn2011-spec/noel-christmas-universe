import type {
  AssetValidatorLike,
  CameraErrorCode,
  CameraSnapshot,
  CameraStatus,
  CameraStopReason,
} from '@/contracts/camera';

export interface CameraLifecycleTarget {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange' | 'pagehide', listener: () => void): void;
  removeEventListener(type: 'visibilitychange' | 'pagehide', listener: () => void): void;
}

export interface CameraManagerOptions {
  readonly video: HTMLVideoElement;
  readonly validator: AssetValidatorLike;
  readonly onChange?: (snapshot: CameraSnapshot) => void;
  readonly mediaDevices?: MediaDevices | null;
  readonly secureContext?: boolean;
  readonly lifecycle?: CameraLifecycleTarget | null;
  readonly constraints?: MediaStreamConstraints;
}

const createBrowserLifecycle = (): CameraLifecycleTarget => ({
  get hidden() {
    return document.hidden;
  },
  addEventListener(type, listener) {
    if (type === 'visibilitychange') {
      document.addEventListener(type, listener);
    } else {
      window.addEventListener(type, listener);
    }
  },
  removeEventListener(type, listener) {
    if (type === 'visibilitychange') {
      document.removeEventListener(type, listener);
    } else {
      window.removeEventListener(type, listener);
    }
  },
});

const DEFAULT_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: 'user',
    width: { ideal: 640 },
    height: { ideal: 480 },
    frameRate: { ideal: 30, max: 30 },
  },
};

const mapErrorCode = (error: unknown): CameraErrorCode => {
  const name = error instanceof Error ? error.name : '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'not-found';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'not-readable';
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return 'overconstrained';
    case 'AbortError':
      return 'aborted';
    default:
      return 'unknown';
  }
};

/**
 * Consent-gated camera lifecycle.
 *
 * `getUserMedia` is only reachable from `start()` while the status is
 * `consent`, which only `requestConsent()` can set. Nothing here starts a
 * camera on construction, on visibility or on a timer.
 */
export class CameraManager {
  private readonly video: HTMLVideoElement;
  private readonly validator: AssetValidatorLike;
  private readonly onChange: ((snapshot: CameraSnapshot) => void) | undefined;
  private readonly mediaDevices: MediaDevices | null;
  private readonly secureContext: boolean;
  private readonly lifecycle: CameraLifecycleTarget | null;
  private readonly constraints: MediaStreamConstraints;

  private status: CameraStatus = 'idle';
  private error: CameraErrorCode | null = null;
  private reason: CameraStopReason | null = null;
  private stream: MediaStream | null = null;
  private track: MediaStreamTrack | null = null;
  private width = 0;
  private height = 0;
  private frameRate = 0;
  private disposed = false;

  constructor(options: CameraManagerOptions) {
    this.video = options.video;
    this.validator = options.validator;
    this.onChange = options.onChange;
    this.mediaDevices =
      options.mediaDevices ??
      (typeof navigator === 'undefined' ? null : (navigator.mediaDevices ?? null));
    this.secureContext =
      options.secureContext ??
      (typeof window === 'undefined' ? false : window.isSecureContext === true);
    this.lifecycle =
      options.lifecycle === undefined
        ? typeof document === 'undefined'
          ? null
          : createBrowserLifecycle()
        : options.lifecycle;
    this.constraints = options.constraints ?? DEFAULT_CONSTRAINTS;

    this.lifecycle?.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.lifecycle?.addEventListener('pagehide', this.handlePageHide);
  }

  get snapshot(): CameraSnapshot {
    return this.currentSnapshot();
  }

  private get requesting(): boolean {
    return this.status === 'requesting';
  }

  /** Moves to the consent screen without touching the camera. */
  requestConsent(): void {
    if (this.disposed || this.status === 'active' || this.status === 'requesting') return;
    this.setStatus('consent', null, null);
  }

  /** Dismisses the consent screen without requesting anything. */
  declineConsent(): void {
    if (this.status !== 'consent' && this.status !== 'denied' && this.status !== 'error') return;
    this.setStatus('idle', null, null);
  }

  /**
   * Requests the camera. Only valid from the `consent` status, which requires
   * an explicit user action. `assetsChecked` is set when the caller already
   * validated the local MediaPipe assets for the same click.
   */
  async start(options: { assetsChecked?: boolean } = {}): Promise<CameraSnapshot> {
    if (this.disposed || this.status !== 'consent') return this.currentSnapshot();

    if (!this.secureContext) {
      this.fail('insecure-context');
      return this.currentSnapshot();
    }

    const devices = this.mediaDevices;
    if (!devices || typeof devices.getUserMedia !== 'function') {
      this.fail('unsupported');
      return this.currentSnapshot();
    }

    if (!options.assetsChecked) {
      const assets = await this.validator.validate();
      if (!assets.ok) {
        this.fail('assets-missing');
        return this.currentSnapshot();
      }
    }

    if (this.disposed || this.status !== 'consent') return this.currentSnapshot();

    this.setStatus('requesting', null, null);

    let stream: MediaStream;
    try {
      stream = await this.requestStream(devices);
    } catch (error) {
      this.fail(mapErrorCode(error));
      return this.currentSnapshot();
    }

    if (this.disposed || !this.requesting) {
      stopTracks(stream);
      return this.currentSnapshot();
    }

    try {
      this.attachStream(stream);
      await this.video.play();
      this.readSettings();
      this.setStatus('active', null, null);
    } catch (error) {
      this.detachStream();
      this.fail(mapErrorCode(error));
    }

    return this.currentSnapshot();
  }

  /** Stops every track and returns control to pointer, keyboard and touch. */
  stop(reason: CameraStopReason = 'user'): void {
    if (this.disposed) return;

    const hadSession =
      this.stream !== null || this.status === 'requesting' || this.status === 'active';
    if (!hadSession) return;

    this.detachStream();
    this.setStatus('stopped', null, reason);
  }

  dispose(): void {
    if (this.disposed) return;

    this.lifecycle?.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.lifecycle?.removeEventListener('pagehide', this.handlePageHide);
    this.detachStream();
    this.disposed = true;
    this.status = 'idle';
    this.error = null;
    this.reason = null;
  }

  private async requestStream(devices: MediaDevices): Promise<MediaStream> {
    try {
      return await devices.getUserMedia(this.constraints);
    } catch (error) {
      if (error instanceof Error && error.name === 'OverconstrainedError') {
        return devices.getUserMedia({ audio: false, video: true });
      }
      throw error;
    }
  }

  private attachStream(stream: MediaStream): void {
    this.stream = stream;
    const [track] = stream.getVideoTracks();

    if (track) {
      this.track = track;
      track.addEventListener('ended', this.handleTrackEnded);
    }

    this.video.srcObject = stream;
  }

  private detachStream(): void {
    const stream = this.stream;
    this.stream = null;

    if (this.track) {
      this.track.removeEventListener('ended', this.handleTrackEnded);
      this.track = null;
    }

    if (stream) {
      stopTracks(stream);
    }

    this.video.srcObject = null;
    this.width = 0;
    this.height = 0;
    this.frameRate = 0;
  }

  private readSettings(): void {
    if (!this.track || typeof this.track.getSettings !== 'function') return;

    const settings = this.track.getSettings();
    this.width = settings.width ?? 0;
    this.height = settings.height ?? 0;
    this.frameRate = settings.frameRate ?? 0;
  }

  private fail(code: CameraErrorCode): void {
    this.detachStream();
    this.setStatus(code === 'denied' ? 'denied' : 'error', code, null);
  }

  private setStatus(
    status: CameraStatus,
    error: CameraErrorCode | null,
    reason: CameraStopReason | null,
  ): void {
    this.status = status;
    this.error = error;
    this.reason = reason;

    if (!this.disposed) {
      this.onChange?.(this.currentSnapshot());
    }
  }

  private currentSnapshot(): CameraSnapshot {
    const trackStates = this.stream
      ? this.stream.getVideoTracks().map((track) => track.readyState)
      : [];

    return {
      status: this.status,
      error: this.error,
      reason: this.reason,
      trackStates,
      width: this.width,
      height: this.height,
      frameRate: this.frameRate,
    };
  }

  private readonly handleVisibilityChange = (): void => {
    if (this.lifecycle?.hidden) {
      this.stop('hidden');
    }
  };

  private readonly handlePageHide = (): void => {
    this.stop('pagehide');
  };

  private readonly handleTrackEnded = (): void => {
    if (this.status !== 'active') return;

    this.detachStream();
    this.setStatus('error', 'not-readable', null);
  };
}

const stopTracks = (stream: MediaStream): void => {
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // The track may already be ended by the browser.
    }
  }
};

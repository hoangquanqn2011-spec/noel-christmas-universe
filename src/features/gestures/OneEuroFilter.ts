import type { Point3D } from '@/contracts';

/**
 * One-euro filter (Casiez, Roussel & Vogel, CHI 2012).
 *
 * Low speeds are smoothed hard, fast movement opens the cutoff so the hand
 * never feels laggy. The filter is time-based: the same settings behave the
 * same at 15, 24 or 30 Hz and survive a dropped frame.
 */
export interface OneEuroFilterOptions {
  /** Cutoff at rest, in Hz. Lower is smoother and slower. */
  readonly minCutoff?: number;
  /** How quickly the cutoff opens with speed. */
  readonly beta?: number;
  /** Cutoff for the derivative estimate, in Hz. */
  readonly derivativeCutoff?: number;
  /** Fallback rate when the first timestamp arrives without history. */
  readonly frequency?: number;
  /** A gap longer than this resets the filter instead of smoothing a jump. */
  readonly resetGapMs?: number;
}

const DEFAULT_FREQUENCY = 30;
const DEFAULT_RESET_GAP_MS = 500;
const MIN_DELTA_SECONDS = 1 / 240;

const smoothingFactor = (cutoff: number, deltaSeconds: number): number => {
  const tau = 1 / (2 * Math.PI * Math.max(cutoff, 0.0001));
  return 1 / (1 + tau / deltaSeconds);
};

class LowPassFilter {
  private state: number | null = null;

  filter(value: number, alpha: number): number {
    this.state = this.state === null ? value : alpha * value + (1 - alpha) * this.state;
    return this.state;
  }

  get last(): number | null {
    return this.state;
  }

  reset(value?: number): void {
    this.state = value ?? null;
  }
}

export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly derivativeCutoff: number;
  private readonly fallbackDelta: number;
  private readonly resetGapSeconds: number;
  private readonly position = new LowPassFilter();
  private readonly derivative = new LowPassFilter();
  private lastRaw: number | null = null;
  private lastTimeMs: number | null = null;

  constructor(options: OneEuroFilterOptions = {}) {
    this.minCutoff = options.minCutoff ?? 1;
    this.beta = options.beta ?? 0;
    this.derivativeCutoff = options.derivativeCutoff ?? 1;
    this.fallbackDelta = 1 / Math.max(options.frequency ?? DEFAULT_FREQUENCY, 1);
    this.resetGapSeconds = (options.resetGapMs ?? DEFAULT_RESET_GAP_MS) / 1000;
  }

  get value(): number | null {
    return this.position.last;
  }

  filter(value: number, timestampMs: number): number {
    const { delta, reset } = this.advance(timestampMs);

    if (reset || this.lastRaw === null) {
      this.lastRaw = value;
      return this.position.filter(value, 1);
    }

    const rawDerivative = (value - this.lastRaw) / delta;
    const filteredDerivative = this.derivative.filter(
      rawDerivative,
      smoothingFactor(this.derivativeCutoff, delta),
    );
    const cutoff = this.minCutoff + this.beta * Math.abs(filteredDerivative);
    const filtered = this.position.filter(value, smoothingFactor(cutoff, delta));

    this.lastRaw = value;
    return filtered;
  }

  reset(value?: number): void {
    this.position.reset(value);
    this.derivative.reset();
    this.lastRaw = value ?? null;
    this.lastTimeMs = null;
  }

  private advance(timestampMs: number): { delta: number; reset: boolean } {
    if (!Number.isFinite(timestampMs)) {
      return { delta: this.fallbackDelta, reset: false };
    }

    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      return { delta: this.fallbackDelta, reset: this.lastRaw === null };
    }

    const rawDelta = (timestampMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timestampMs;

    if (rawDelta <= 0 || rawDelta > this.resetGapSeconds) {
      this.position.reset();
      this.derivative.reset();
      this.lastRaw = null;
      return { delta: this.fallbackDelta, reset: true };
    }

    return { delta: Math.max(rawDelta, MIN_DELTA_SECONDS), reset: false };
  }
}

/**
 * Three-axis one-euro filter with a shared speed estimate.
 *
 * Per-axis derivatives would open the cutoff at different rates and bend the
 * trajectory. A shared speed keeps the filter isotropic, which matters when a
 * palm crosses the frame diagonally.
 */
export class OneEuroVec3Filter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly derivativeCutoff: number;
  private readonly fallbackDelta: number;
  private readonly resetGapSeconds: number;
  private readonly x = new LowPassFilter();
  private readonly y = new LowPassFilter();
  private readonly z = new LowPassFilter();
  private readonly speed = new LowPassFilter();
  private lastRaw: Point3D | null = null;
  private lastTimeMs: number | null = null;

  constructor(options: OneEuroFilterOptions = {}) {
    this.minCutoff = options.minCutoff ?? 1;
    this.beta = options.beta ?? 0;
    this.derivativeCutoff = options.derivativeCutoff ?? 1;
    this.fallbackDelta = 1 / Math.max(options.frequency ?? DEFAULT_FREQUENCY, 1);
    this.resetGapSeconds = (options.resetGapMs ?? DEFAULT_RESET_GAP_MS) / 1000;
  }

  get value(): Point3D | null {
    const x = this.x.last;
    const y = this.y.last;
    const z = this.z.last;
    return x === null || y === null || z === null ? null : { x, y, z };
  }

  filter(point: Point3D, timestampMs: number): Point3D {
    const { delta, reset } = this.advance(timestampMs);

    if (reset || this.lastRaw === null) {
      this.lastRaw = point;
      return {
        x: this.x.filter(point.x, 1),
        y: this.y.filter(point.y, 1),
        z: this.z.filter(point.z, 1),
      };
    }

    const dx = (point.x - this.lastRaw.x) / delta;
    const dy = (point.y - this.lastRaw.y) / delta;
    const dz = (point.z - this.lastRaw.z) / delta;
    const rawSpeed = Math.hypot(dx, dy, dz);
    const filteredSpeed = this.speed.filter(
      rawSpeed,
      smoothingFactor(this.derivativeCutoff, delta),
    );
    const cutoff = this.minCutoff + this.beta * filteredSpeed;
    const alpha = smoothingFactor(cutoff, delta);
    const filtered = {
      x: this.x.filter(point.x, alpha),
      y: this.y.filter(point.y, alpha),
      z: this.z.filter(point.z, alpha),
    };

    this.lastRaw = point;
    return filtered;
  }

  reset(value?: Point3D): void {
    this.x.reset(value?.x);
    this.y.reset(value?.y);
    this.z.reset(value?.z);
    this.speed.reset();
    this.lastRaw = value ?? null;
    this.lastTimeMs = null;
  }

  private advance(timestampMs: number): { delta: number; reset: boolean } {
    if (!Number.isFinite(timestampMs)) {
      return { delta: this.fallbackDelta, reset: false };
    }

    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      return { delta: this.fallbackDelta, reset: this.lastRaw === null };
    }

    const rawDelta = (timestampMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timestampMs;

    if (rawDelta <= 0 || rawDelta > this.resetGapSeconds) {
      this.x.reset();
      this.y.reset();
      this.z.reset();
      this.speed.reset();
      this.lastRaw = null;
      return { delta: this.fallbackDelta, reset: true };
    }

    return { delta: Math.max(rawDelta, MIN_DELTA_SECONDS), reset: false };
  }
}

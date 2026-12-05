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

export interface MutablePoint3D {
  x: number;
  y: number;
  z: number;
}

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
  private resetSample = false;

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
    const delta = this.advance(timestampMs);

    if (this.resetSample || this.lastRaw === null) {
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

  private advance(timestampMs: number): number {
    this.resetSample = false;
    if (!Number.isFinite(timestampMs)) {
      return this.fallbackDelta;
    }

    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      this.resetSample = this.lastRaw === null;
      return this.fallbackDelta;
    }

    const rawDelta = (timestampMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timestampMs;

    if (rawDelta <= 0 || rawDelta > this.resetGapSeconds) {
      this.position.reset();
      this.derivative.reset();
      this.lastRaw = null;
      this.resetSample = true;
      return this.fallbackDelta;
    }

    return Math.max(rawDelta, MIN_DELTA_SECONDS);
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
  private lastRawX: number | null = null;
  private lastRawY: number | null = null;
  private lastRawZ: number | null = null;
  private lastTimeMs: number | null = null;
  private resetSample = false;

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
    const output = { x: 0, y: 0, z: 0 };
    this.filterInto(point, timestampMs, output);
    return output;
  }

  filterInto(point: Point3D, timestampMs: number, output: MutablePoint3D): void {
    const delta = this.advance(timestampMs);

    if (
      this.resetSample ||
      this.lastRawX === null ||
      this.lastRawY === null ||
      this.lastRawZ === null
    ) {
      this.lastRawX = point.x;
      this.lastRawY = point.y;
      this.lastRawZ = point.z;
      output.x = this.x.filter(point.x, 1);
      output.y = this.y.filter(point.y, 1);
      output.z = this.z.filter(point.z, 1);
      return;
    }

    const dx = (point.x - this.lastRawX) / delta;
    const dy = (point.y - this.lastRawY) / delta;
    const dz = (point.z - this.lastRawZ) / delta;
    const rawSpeed = Math.hypot(dx, dy, dz);
    const filteredSpeed = this.speed.filter(
      rawSpeed,
      smoothingFactor(this.derivativeCutoff, delta),
    );
    const cutoff = this.minCutoff + this.beta * filteredSpeed;
    const alpha = smoothingFactor(cutoff, delta);
    output.x = this.x.filter(point.x, alpha);
    output.y = this.y.filter(point.y, alpha);
    output.z = this.z.filter(point.z, alpha);
    this.lastRawX = point.x;
    this.lastRawY = point.y;
    this.lastRawZ = point.z;
  }

  reset(value?: Point3D): void {
    this.x.reset(value?.x);
    this.y.reset(value?.y);
    this.z.reset(value?.z);
    this.speed.reset();
    this.lastRawX = value?.x ?? null;
    this.lastRawY = value?.y ?? null;
    this.lastRawZ = value?.z ?? null;
    this.lastTimeMs = null;
  }

  private advance(timestampMs: number): number {
    this.resetSample = false;
    if (!Number.isFinite(timestampMs)) {
      return this.fallbackDelta;
    }

    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      this.resetSample = this.lastRawX === null || this.lastRawY === null || this.lastRawZ === null;
      return this.fallbackDelta;
    }

    const rawDelta = (timestampMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timestampMs;

    if (rawDelta <= 0 || rawDelta > this.resetGapSeconds) {
      this.x.reset();
      this.y.reset();
      this.z.reset();
      this.speed.reset();
      this.lastRawX = null;
      this.lastRawY = null;
      this.lastRawZ = null;
      this.resetSample = true;
      return this.fallbackDelta;
    }

    return Math.max(rawDelta, MIN_DELTA_SECONDS);
  }
}

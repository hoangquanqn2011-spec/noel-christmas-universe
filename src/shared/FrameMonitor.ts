import { percentile } from './math';

export interface FrameMonitorSnapshot {
  readonly fps: number;
  readonly frameMs: number;
  readonly p95FrameMs: number;
}

const DEFAULT_CAPACITY = 120;

export class FrameMonitor {
  private readonly samples: Float32Array;
  private cursor = 0;
  private filled = 0;

  constructor(private readonly capacity = DEFAULT_CAPACITY) {
    if (capacity < 1) {
      throw new Error('FrameMonitor capacity must be at least 1.');
    }

    this.samples = new Float32Array(capacity);
  }

  add(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return;

    this.samples[this.cursor] = frameMs;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.filled = Math.min(this.filled + 1, this.capacity);
  }

  snapshot(): FrameMonitorSnapshot {
    if (this.filled === 0) {
      return { fps: 0, frameMs: 0, p95FrameMs: 0 };
    }

    const active = Array.from(this.samples.subarray(0, this.filled));
    const total = active.reduce((sum, value) => sum + value, 0);
    const frameMs = total / active.length;

    return {
      fps: frameMs > 0 ? 1000 / frameMs : 0,
      frameMs,
      p95FrameMs: percentile(active, 0.95),
    };
  }

  reset(): void {
    this.samples.fill(0);
    this.cursor = 0;
    this.filled = 0;
  }
}

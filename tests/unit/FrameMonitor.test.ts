import { describe, expect, it } from 'vitest';
import { FrameMonitor } from '@/shared/FrameMonitor';

describe('FrameMonitor', () => {
  it('starts empty', () => {
    const monitor = new FrameMonitor();
    expect(monitor.snapshot()).toEqual({ fps: 0, frameMs: 0, p95FrameMs: 0 });
  });

  it('averages frame times and computes p95', () => {
    const monitor = new FrameMonitor(3);

    monitor.add(10);
    monitor.add(20);
    monitor.add(30);

    const snapshot = monitor.snapshot();
    expect(snapshot.frameMs).toBe(20);
    expect(snapshot.fps).toBe(50);
    expect(snapshot.p95FrameMs).toBe(30);
  });

  it('ignores invalid frame samples', () => {
    const monitor = new FrameMonitor(3);

    monitor.add(Number.NaN);
    monitor.add(0);
    monitor.add(-5);
    monitor.add(Number.POSITIVE_INFINITY);

    expect(monitor.snapshot()).toEqual({ fps: 0, frameMs: 0, p95FrameMs: 0 });
  });

  it('keeps a rolling window', () => {
    const monitor = new FrameMonitor(2);

    monitor.add(10);
    monitor.add(20);
    monitor.add(30);

    expect(monitor.snapshot().frameMs).toBe(25);
  });

  it('resets its samples', () => {
    const monitor = new FrameMonitor(2);

    monitor.add(10);
    monitor.reset();

    expect(monitor.snapshot()).toEqual({ fps: 0, frameMs: 0, p95FrameMs: 0 });
  });

  it('rejects an invalid capacity', () => {
    expect(() => new FrameMonitor(0)).toThrow('FrameMonitor capacity must be at least 1.');
  });
});

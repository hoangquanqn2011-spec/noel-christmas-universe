import { describe, expect, it } from 'vitest';
import { OneEuroFilter, OneEuroVec3Filter } from '@/features/gestures/OneEuroFilter';

describe('OneEuroFilter', () => {
  it('passes the first sample through unchanged', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0 });
    expect(filter.filter(0.4, 0)).toBe(0.4);
    expect(filter.value).toBe(0.4);
  });

  it('smooths a step without adding a fixed frame delay', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0 });
    filter.filter(0, 0);

    const first = filter.filter(1, 33);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);

    const later = filter.filter(1, 1000);
    expect(later).toBeGreaterThan(0.95);
    expect(later).toBeLessThanOrEqual(1);
  });

  it('opens the cutoff when the signal moves fast', () => {
    const slow = new OneEuroFilter({ minCutoff: 1, beta: 0.02 });
    const fast = new OneEuroFilter({ minCutoff: 1, beta: 0.02 });

    for (let frame = 0; frame < 30; frame += 1) {
      slow.filter(0, frame * 33);
      fast.filter(0, frame * 33);
    }

    // Normalize by the step size: the fast step should be followed more
    // closely than the slow one in the same frame.
    const slowResponse = slow.filter(0.01, 30 * 33) / 0.01;
    const fastResponse = fast.filter(0.5, 30 * 33) / 0.5;
    expect(fastResponse).toBeGreaterThan(slowResponse);
  });

  it('resets after a gap longer than the reset window', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, resetGapMs: 500 });
    filter.filter(0, 0);
    expect(filter.filter(1, 600)).toBe(1);
  });

  it('treats a non-positive delta as a reset', () => {
    const filter = new OneEuroFilter({ minCutoff: 1 });
    filter.filter(0, 100);
    expect(filter.filter(1, 100)).toBe(1);
  });
});

describe('OneEuroVec3Filter', () => {
  it('filters all three axes with a shared speed estimate', () => {
    const filter = new OneEuroVec3Filter({ minCutoff: 1.5, beta: 0.02 });
    filter.filter({ x: 0, y: 0, z: 0 }, 0);

    const moved = filter.filter({ x: 0.2, y: 0.1, z: -0.05 }, 33);
    expect(moved.x).toBeGreaterThan(0);
    expect(moved.x).toBeLessThan(0.2);
    expect(moved.y).toBeGreaterThan(0);
    expect(moved.y).toBeLessThan(0.1);
    expect(moved.z).toBeLessThan(0);
    expect(moved.z).toBeGreaterThan(-0.05);
  });

  it('keeps the filtered point finite when timestamps are equal', () => {
    const filter = new OneEuroVec3Filter({ minCutoff: 1 });
    filter.filter({ x: 0, y: 0, z: 0 }, 0);
    const value = filter.filter({ x: 1, y: 1, z: 1 }, 0);
    expect(Number.isFinite(value.x)).toBe(true);
    expect(value.x).toBe(1);
  });

  it('resets every axis after a long gap', () => {
    const filter = new OneEuroVec3Filter({ minCutoff: 1, resetGapMs: 500 });
    filter.filter({ x: 0, y: 0, z: 0 }, 0);
    expect(filter.filter({ x: 1, y: 2, z: 3 }, 800)).toEqual({ x: 1, y: 2, z: 3 });
  });

  it('forgets its state on reset()', () => {
    const filter = new OneEuroVec3Filter({ minCutoff: 1 });
    filter.filter({ x: 0, y: 0, z: 0 }, 0);
    filter.reset();
    expect(filter.value).toBeNull();
    expect(filter.filter({ x: 0.3, y: 0.4, z: 0.5 }, 33)).toEqual({
      x: 0.3,
      y: 0.4,
      z: 0.5,
    });
  });
});

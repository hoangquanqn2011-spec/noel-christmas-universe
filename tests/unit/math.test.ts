import { describe, expect, it } from 'vitest';
import {
  approximately,
  clamp,
  damp,
  degToRad,
  inverseLerp,
  lerp,
  percentile,
  radToDeg,
  round,
  smoothstep,
} from '@/shared/math';

describe('math helpers', () => {
  it('clamps values to a closed range', () => {
    expect(clamp(-1, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
    expect(clamp(2, 0, 1)).toBe(1);
  });

  it('interpolates and inverts interpolation', () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(inverseLerp(10, 20, 15)).toBe(0.5);
    expect(inverseLerp(10, 10, 10)).toBe(0);
    expect(inverseLerp(0, 10, 20)).toBe(1);
  });

  it('produces a smoothstep curve', () => {
    expect(smoothstep(0, 1, 0)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 1)).toBe(1);
  });

  it('damps toward a target', () => {
    const value = damp(0, 10, 1, 1);
    expect(value).toBeCloseTo(6.3212, 3);
    expect(damp(10, 10, 1, 1)).toBe(10);
  });

  it('converts between degrees and radians', () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI, 10);
    expect(radToDeg(Math.PI / 2)).toBeCloseTo(90, 10);
  });

  it('compares numbers with an epsilon', () => {
    expect(approximately(1, 1.00005)).toBe(true);
    expect(approximately(1, 1.01)).toBe(false);
    expect(approximately(1, 1.01, 0.02)).toBe(true);
  });

  it('computes percentiles from unsorted samples', () => {
    const values = [5, 1, 4, 2, 3];
    expect(percentile(values, 0)).toBe(1);
    expect(percentile(values, 0.5)).toBe(3);
    expect(percentile(values, 0.95)).toBe(5);
    expect(percentile([], 0.5)).toBe(0);
  });

  it('rounds to a fixed number of decimals', () => {
    expect(round(1.2345, 2)).toBe(1.23);
    expect(round(1.2355, 2)).toBe(1.24);
    expect(round(42)).toBe(42);
  });
});

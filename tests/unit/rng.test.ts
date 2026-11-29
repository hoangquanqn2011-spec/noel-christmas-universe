import { describe, expect, it } from 'vitest';
import { createRng, hashString, mulberry32 } from '@/shared/rng';

describe('seeded random helpers', () => {
  it('produces deterministic sequences for the same seed', () => {
    const first = createRng('noel');
    const second = createRng('noel');

    const firstValues = Array.from({ length: 8 }, () => first.next());
    const secondValues = Array.from({ length: 8 }, () => second.next());

    expect(firstValues).toEqual(secondValues);
  });

  it('produces different sequences for different seeds', () => {
    const first = createRng(1);
    const second = createRng(2);

    expect(first.next()).not.toBe(second.next());
  });

  it('keeps range values inside the requested bounds', () => {
    const rng = createRng('range');

    for (let index = 0; index < 100; index += 1) {
      const value = rng.range(-4, 9);
      expect(value).toBeGreaterThanOrEqual(-4);
      expect(value).toBeLessThan(9);
    }
  });

  it('keeps integer values inside the requested half-open bounds', () => {
    const rng = createRng('int');

    for (let index = 0; index < 100; index += 1) {
      const value = rng.int(2, 6);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThan(6);
    }
  });

  it('picks an item from a non-empty collection', () => {
    const rng = createRng('pick');
    const values = ['tree', 'galaxy', 'snow'] as const;

    for (let index = 0; index < 20; index += 1) {
      expect(values).toContain(rng.pick(values));
    }
  });

  it('throws when picking from an empty collection', () => {
    const rng = createRng('empty');
    expect(() => rng.pick([])).toThrow('Cannot pick from an empty array.');
  });

  it('hashes strings stably', () => {
    expect(hashString('noel')).toBe(hashString('noel'));
    expect(hashString('noel')).not.toBe(hashString('christmas'));
    expect(hashString('')).toBe(2166136261);
  });

  it('exposes the raw mulberry32 generator', () => {
    const next = mulberry32(42);
    const value = next();

    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(1);
  });
});

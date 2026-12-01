import { describe, expect, it } from 'vitest';
import { PARTICLE_STATE_IDS } from '@/contracts';
import { PARTICLE_STATE_SPECS } from '@/features/particles/states';
import { generateTarget, particleSeed } from '@/features/particles/targets';

const STRIDE = 4;

describe('particle target generators', () => {
  it('covers every declared particle state', () => {
    expect(Object.keys(PARTICLE_STATE_SPECS)).toEqual([...PARTICLE_STATE_IDS]);
  });

  it.each(PARTICLE_STATE_IDS)('generates finite, seeded positions for %s', (state) => {
    const count = 512;
    const data = generateTarget(state, count);

    expect(data).toHaveLength(count * STRIDE);

    for (let index = 0; index < count; index += 1) {
      const offset = index * STRIDE;
      const x = data[offset] ?? 0;
      const y = data[offset + 1] ?? 0;
      const z = data[offset + 2] ?? 0;
      const seed = data[offset + 3] ?? 0;

      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      expect(Number.isFinite(z)).toBe(true);
      expect(Number.isFinite(seed)).toBe(true);
      expect(Math.abs(x)).toBeLessThan(6.1);
      expect(Math.abs(y)).toBeLessThan(6.1);
      expect(Math.abs(z)).toBeLessThan(6.1);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThan(1);
    }
  });

  it('is deterministic for a seed and changes when the seed changes', () => {
    const first = generateTarget('galaxy', 256);
    const second = generateTarget('galaxy', 256);
    const different = generateTarget('galaxy', 256, 'another-seed');

    expect(Array.from(first)).toEqual(Array.from(second));
    expect(Array.from(first)).not.toEqual(Array.from(different));
  });

  it('keeps particle identity stable across states', () => {
    const tree = generateTarget('tree', 128);
    const snow = generateTarget('snowfall', 128);

    for (let index = 0; index < 128; index += 1) {
      expect(tree[index * STRIDE + 3]).toBe(snow[index * STRIDE + 3]);
    }
  });

  it('produces a stable seed in [0, 1)', () => {
    expect(particleSeed(0)).toBe(particleSeed(0));
    expect(particleSeed(1)).not.toBe(particleSeed(0));

    for (let index = 0; index < 256; index += 1) {
      const value = particleSeed(index);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('parks particles beyond the visible budget outside the frustum', () => {
    const count = 200_000;
    const data = generateTarget('tree', count);
    const visible = PARTICLE_STATE_SPECS.tree.visibleParticles;

    expect(visible).toBeLessThan(count);

    let visibleParked = 0;
    for (let index = 0; index < visible; index += 1) {
      if (data[index * STRIDE + 2] === 4) visibleParked += 1;
    }
    expect(visibleParked).toBe(0);

    let hiddenParked = 0;
    for (let index = visible; index < count; index += 1) {
      if (data[index * STRIDE + 2] === 4) hiddenParked += 1;
    }
    expect(hiddenParked).toBe(count - visible);
  });

  it('spreads snowfall through the wrap volume', () => {
    const count = 1_024;
    const data = generateTarget('snowfall', count);
    const [minX, minY, minZ] = PARTICLE_STATE_SPECS.snowfall.wrapMin;
    const [sizeX, sizeY, sizeZ] = PARTICLE_STATE_SPECS.snowfall.wrapSize;

    for (let index = 0; index < count; index += 1) {
      const x = data[index * STRIDE] ?? 0;
      const y = data[index * STRIDE + 1] ?? 0;
      const z = data[index * STRIDE + 2] ?? 0;

      expect(x).toBeGreaterThanOrEqual(minX);
      expect(x).toBeLessThanOrEqual(minX + sizeX);
      expect(y).toBeGreaterThanOrEqual(minY);
      expect(y).toBeLessThanOrEqual(minY + sizeY);
      expect(z).toBeGreaterThanOrEqual(minZ);
      expect(z).toBeLessThanOrEqual(minZ + sizeZ);
    }
  });

  it('parks snowfall particles beyond its visible budget', () => {
    const visible = PARTICLE_STATE_SPECS.snowfall.visibleParticles;
    const count = visible + 64;
    const data = generateTarget('snowfall', count);

    for (let index = visible; index < count; index += 1) {
      expect(data[index * STRIDE + 2]).toBe(4);
    }
  });

  it('rejects invalid particle counts', () => {
    expect(() => generateTarget('tree', 0)).toThrow('positive integer');
    expect(() => generateTarget('tree', 1.5)).toThrow('positive integer');
  });
});

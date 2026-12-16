import { describe, expect, it } from 'vitest';
import { getAtelierDetail } from '@/features/atelier/detail';
import {
  HEARTH_POSITION,
  hearthCoalLayout,
  hearthFlicker,
  hearthPosition,
  hearthReveal,
  hearthStoneLayout,
} from '@/features/atelier/hearth';
import { QUALITY_TIERS } from '@/contracts';

describe('hearth layout', () => {
  it('builds the piers, the mantel and the chimney first', () => {
    const stones = hearthStoneLayout(18);
    expect(stones).toHaveLength(18);
    expect(stones.filter((stone) => stone.height === 0.32)).toHaveLength(6);
    expect(stones.filter((stone) => stone.width === 2.2)).toHaveLength(1);
    expect(stones.slice(0, 18).every((stone) => stone.z > -0.02 && stone.z < 0.02)).toBe(true);
  });

  it('keeps extra stones behind the gift and out of its approach', () => {
    const stones = hearthStoneLayout(48);
    expect(stones).toHaveLength(48);
    for (const stone of stones.slice(18)) {
      expect(Math.hypot(stone.x, stone.z / 0.78)).toBeGreaterThan(1);
      expect(stone.z).toBeLessThan(0.15);
      expect(stone.height).toBeLessThan(0.24);
    }
  });

  it('is deterministic and identical for the same tier', () => {
    expect(hearthStoneLayout(32)).toEqual(hearthStoneLayout(32));
    expect(hearthCoalLayout(18)).toEqual(hearthCoalLayout(18));
  });

  it('builds exactly the budget of every quality tier', () => {
    for (const tier of QUALITY_TIERS) {
      const detail = getAtelierDetail(tier);
      expect(hearthStoneLayout(detail.hearthStones)).toHaveLength(detail.hearthStones);
      expect(hearthCoalLayout(detail.hearthCoals)).toHaveLength(detail.hearthCoals);
    }
  });

  it('spreads the coals inside the firebox', () => {
    const coals = hearthCoalLayout(26);
    expect(coals).toHaveLength(26);
    for (const coal of coals) {
      expect(Math.hypot(coal.x, coal.z)).toBeLessThan(0.4);
      expect(coal.size).toBeGreaterThan(0.05);
      expect(coal.size).toBeLessThan(0.11);
    }
  });

  it('tucks the fireplace in on a narrow frame', () => {
    const wide = hearthPosition(-2.35, 2.05, 1.78);
    expect(wide[0]).toBeCloseTo(HEARTH_POSITION[0]);
    expect(wide[2]).toBeCloseTo(HEARTH_POSITION[2]);

    const narrow = hearthPosition(-2.35, 2.05, 0.46);
    expect(narrow[0]).toBeCloseTo(-2.7);
    expect(narrow[0]).toBeGreaterThan(wide[0]);

    for (const aspect of [0.4, 0.6, 0.9, 1.2, 1.6, 2.2]) {
      const [x, , z] = hearthPosition(-2.35, 2.05, aspect);
      expect(x).toBeLessThan(-2.65);
      expect(x).toBeGreaterThanOrEqual(-3.45);
      expect(z).toBeCloseTo(1.05);
    }
  });
});

describe('hearth motion', () => {
  it('stays inside its brightness band and is time-deterministic', () => {
    for (let elapsed = 0; elapsed < 12; elapsed += 0.1) {
      const flicker = hearthFlicker(elapsed);
      expect(flicker).toBeGreaterThanOrEqual(0.42);
      expect(flicker).toBeLessThanOrEqual(1);
    }
    expect(hearthFlicker(4.2)).toBe(hearthFlicker(4.2));
  });

  it('holds a steady value under reduced motion', () => {
    expect(hearthFlicker(0, true)).toBe(0.82);
    expect(hearthFlicker(9.3, true)).toBe(0.82);
  });

  it('reveals monotonically and clamps outside the mix range', () => {
    expect(hearthReveal(0)).toBe(0);
    expect(hearthReveal(1)).toBe(1);
    expect(hearthReveal(-2)).toBe(0);
    expect(hearthReveal(4)).toBe(1);

    let previous = 0;
    for (let mix = 0; mix <= 1; mix += 0.05) {
      const reveal = hearthReveal(mix);
      expect(reveal).toBeGreaterThanOrEqual(previous);
      previous = reveal;
    }
  });
});

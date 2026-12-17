import { describe, expect, it } from 'vitest';
import { GIFT_IDS, QUALITY_TIERS } from '@/contracts';
import { getAtelierDetail } from '@/features/atelier/detail';
import { GIFT_BY_ID } from '@/features/atelier/gifts';
import {
  frostIcicleLayout,
  midnightStoneLayout,
  PINE_TREES,
  plumBlossomLayout,
  worldPosition,
} from '@/features/atelier/worlds';

describe('authored worlds', () => {
  it('keeps every set behind its gift and inside the frame as it narrows', () => {
    for (const id of GIFT_IDS) {
      const gift = GIFT_BY_ID[id];
      const wide = worldPosition(id, gift.position[0], gift.position[2], 1.6);
      const narrow = worldPosition(id, gift.position[0], gift.position[2], 0.55);
      expect(wide[2]).toBeLessThan(gift.position[2]);
      expect(narrow[2]).toBeCloseTo(wide[2], 5);
      expect(Math.abs(narrow[0] - gift.position[0])).toBeLessThanOrEqual(
        Math.abs(wide[0] - gift.position[0]) + 1e-9,
      );
      expect(Number.isFinite(wide[0])).toBe(true);
    }
  });

  it('flanks the tree so the journey panel never covers the whole set', () => {
    const wide = (id: (typeof GIFT_IDS)[number]) => {
      const gift = GIFT_BY_ID[id];
      return worldPosition(id, gift.position[0], gift.position[2], 1.6);
    };

    for (const id of ['ember', 'ivory', 'midnight', 'plum'] as const) {
      expect(wide(id)[0]).toBeLessThan(-1.4);
    }
    for (const id of ['pine', 'gilded', 'frost'] as const) {
      expect(wide(id)[0]).toBeGreaterThan(2);
    }
  });

  it('builds the pine stand tall enough to read behind the gift', () => {
    expect(PINE_TREES).toHaveLength(3);
    expect(PINE_TREES[0]!.height).toBeGreaterThan(PINE_TREES[1]!.height);
    expect(PINE_TREES[1]!.height).toBeGreaterThan(PINE_TREES[2]!.height);
    for (const tree of PINE_TREES) expect(tree.radius).toBeGreaterThan(0.2);
  });

  it('spreads plum blossoms around every branch, deterministically', () => {
    const blossoms = plumBlossomLayout(36);
    expect(blossoms).toHaveLength(36);
    expect(blossoms).toEqual(plumBlossomLayout(36));
    expect(new Set(blossoms.map((item) => item.x.toFixed(3))).size).toBeGreaterThan(24);
    for (const blossom of blossoms) {
      expect(blossom.size).toBeGreaterThan(0);
      expect(blossom.y).toBeGreaterThan(0.9);
      expect(Number.isFinite(blossom.z)).toBe(true);
    }
  });

  it('clamps the instanced budgets to a safe range', () => {
    expect(plumBlossomLayout(0)).toHaveLength(6);
    expect(plumBlossomLayout(10_000)).toHaveLength(72);
    expect(frostIcicleLayout(0)).toHaveLength(4);
    expect(frostIcicleLayout(10_000)).toHaveLength(24);
    expect(midnightStoneLayout(0)).toHaveLength(4);
    expect(midnightStoneLayout(10_000)).toHaveLength(14);
  });

  it('hangs every icicle under the frost lintel', () => {
    const icicles = frostIcicleLayout(16);
    expect(icicles).toHaveLength(16);
    for (const icicle of icicles) {
      expect(icicle.x).toBeGreaterThan(-0.9);
      expect(icicle.x).toBeLessThan(0.9);
      expect(icicle.y).toBeCloseTo(1.86, 5);
      expect(icicle.length).toBeGreaterThan(0.1);
      expect(icicle.length).toBeLessThan(0.5);
    }
  });

  it('rings the midnight tripod with a tight, low stone dais', () => {
    for (const tier of QUALITY_TIERS) {
      const stones = midnightStoneLayout(getAtelierDetail(tier).worldProps);
      for (const stone of stones) {
        expect(Math.hypot(stone.x, stone.z / 0.82)).toBeGreaterThan(0.5);
        expect(Math.hypot(stone.x, stone.z / 0.82)).toBeLessThan(0.72);
        expect(stone.height).toBeGreaterThan(0);
        expect(stone.height).toBeLessThan(0.6);
      }
    }
  });

  it('gives every quality tier a positive world detail budget', () => {
    for (const tier of QUALITY_TIERS) {
      expect(getAtelierDetail(tier).worldProps).toBeGreaterThan(0);
    }
  });
});

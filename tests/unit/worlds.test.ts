import { describe, expect, it } from 'vitest';
import { GIFT_IDS, QUALITY_TIERS } from '@/contracts';
import { getAtelierDetail } from '@/features/atelier/detail';
import { GIFT_PASSAGES } from '@/features/atelier/passages';
import {
  frostIcicleLayout,
  midnightStoneLayout,
  PINE_TREES,
  plumBlossomLayout,
  worldPosition,
} from '@/features/atelier/worlds';

describe('authored worlds', () => {
  it('places every set on its own stage away from the clearing', () => {
    const placed = GIFT_IDS.map((id) => {
      const [x, y, z] = worldPosition(id);
      expect(y).toBe(0);
      expect(x).toBe(GIFT_PASSAGES[id].stage.x);
      expect(z).toBe(GIFT_PASSAGES[id].stage.z);
      expect(Math.hypot(x, z)).toBeGreaterThan(14);
      return [x, z] as const;
    });
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const [ax, az] = placed[i]!;
        const [bx, bz] = placed[j]!;
        expect(Math.hypot(ax - bx, az - bz)).toBeGreaterThan(10);
      }
    }
  });

  it('keeps the authored sets off the clearing so the tree never sits behind them', () => {
    for (const id of GIFT_IDS) {
      const [x, , z] = worldPosition(id);
      expect(Math.hypot(x, z)).toBeGreaterThan(14);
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

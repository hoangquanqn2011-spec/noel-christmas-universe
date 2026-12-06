import { describe, expect, it } from 'vitest';
import type { QualitySnapshot, QualityTier } from '@/contracts';
import {
  getWorldDetail,
  snowVertexColor,
  terrainHeight,
  WORLD_TIERS,
  type WorldDetail,
} from '@/features/world/world-detail';
import { WinterWorld } from '@/features/world/WinterWorld';

const TIERS: readonly QualityTier[] = ['low', 'balanced', 'high', 'ultra', 'cinematic'];

const quality = (tier: QualityTier): QualitySnapshot => ({
  mode: 'auto',
  tier,
  maxParticles: 65_536,
});

describe('world detail budgets', () => {
  it('covers every tier in contract order', () => {
    expect(WORLD_TIERS).toEqual([...TIERS]);
  });

  it('publishes whole, non-negative counts for every tier', () => {
    for (const tier of TIERS) {
      const detail = getWorldDetail(tier);

      for (const [key, value] of Object.entries(detail)) {
        expect(Number.isInteger(value), `${tier}.${key}`).toBe(true);
        expect(value, `${tier}.${key}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('never spends less on a higher tier', () => {
    const budgets = TIERS.map((tier) => getWorldDetail(tier));
    const keys: readonly (keyof WorldDetail)[] = [
      'groundSegments',
      'pines',
      'snow',
      'sparkle',
      'aurora',
      'gifts',
    ];

    for (const key of keys) {
      for (let index = 1; index < budgets.length; index += 1) {
        expect(budgets[index]?.[key], `${key} at ${TIERS[index]}`).toBeGreaterThanOrEqual(
          budgets[index - 1]?.[key] ?? 0,
        );
      }
    }
  });

  it('keeps the snow field the dominant point budget', () => {
    for (const tier of TIERS) {
      const detail = getWorldDetail(tier);
      expect(detail.snow).toBeGreaterThan(detail.sparkle);
    }
  });
});

describe('terrain height', () => {
  it('is flat inside the particle clearing', () => {
    const points = [
      [0, 0],
      [1.2, -0.8],
      [-2.1, 1.4],
      [0, 2.59],
      [-2.59, 0],
    ] as const;

    for (const [x, z] of points) {
      expect(terrainHeight(x, z), `(${x}, ${z})`).toBe(0);
    }
  });

  it('is deterministic for the same input', () => {
    for (let x = -20; x <= 20; x += 3.5) {
      for (let z = -20; z <= 20; z += 4.25) {
        expect(terrainHeight(x, z)).toBe(terrainHeight(x, z));
      }
    }
  });

  it('stays inside the authored drift range', () => {
    for (let x = -45; x <= 45; x += 1.5) {
      for (let z = -45; z <= 45; z += 1.5) {
        const height = terrainHeight(x, z);
        expect(Number.isFinite(height)).toBe(true);
        expect(Math.abs(height)).toBeLessThan(1.6);
      }
    }
    expect(Math.abs(terrainHeight(140, 0))).toBeLessThan(3.2);
  });
});

describe('snow vertex colour', () => {
  it('stays in the normalised range', () => {
    for (let height = -1; height <= 1; height += 0.1) {
      for (let radius = 0; radius <= 45; radius += 2.5) {
        for (const channel of snowVertexColor(height, radius)) {
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('brightens with height and cools the far rim', () => {
    const low = snowVertexColor(-0.4, 0);
    const high = snowVertexColor(0.8, 0);
    const rim = snowVertexColor(0.8, 34);

    expect(high[0]).toBeGreaterThan(low[0]);
    expect(high[1]).toBeGreaterThan(low[1]);
    expect(rim[2]).toBeLessThan(high[2]);
  });
});

describe('WinterWorld', () => {
  it('builds the tier budget and reports it without a frame', () => {
    const world = new WinterWorld({ quality: quality('low'), reducedMotion: false });

    try {
      const snapshot = world.snapshot();
      const detail = getWorldDetail('low');

      expect(snapshot.ready).toBe(true);
      expect(snapshot.tier).toBe('low');
      expect(snapshot.pines).toBe(detail.pines);
      expect(snapshot.snow).toBe(detail.snow);
      expect(snapshot.sparkle).toBe(detail.sparkle);
      expect(snapshot.aurora).toBe(detail.aurora);
      expect(snapshot.gifts).toBe(detail.gifts);
      expect(snapshot.triangles).toBeGreaterThan(0);
      expect(snapshot.drawables).toBeGreaterThan(0);
    } finally {
      world.dispose();
    }
  });

  it('rebuilds when the tier changes and stays disposable once', () => {
    const world = new WinterWorld({ quality: quality('low'), reducedMotion: false });

    try {
      const low = world.snapshot();
      world.setQuality(quality('high'));
      const high = world.snapshot();

      expect(high.tier).toBe('high');
      expect(high.pines).toBeGreaterThan(low.pines);
      expect(high.triangles).toBeGreaterThan(low.triangles);

      world.dispose();
      world.dispose();
      expect(world.snapshot().ready).toBe(false);
    } finally {
      world.dispose();
    }
  });

  it('freezes the camera when reduced motion is enabled', () => {
    const world = new WinterWorld({ quality: quality('low'), reducedMotion: true });

    try {
      world.setViewport(0.75, 1);
      world.update(0.016, 4, {
        present: true,
        pointer: { x: 1, y: 0 },
        strength: 1,
        scale: 1.4,
        rotation: 1,
        burst: 0.8,
        confidence: 1,
        source: 'pointer',
      });
      const snapshot = world.snapshot();

      expect(snapshot.camera.x).toBe(0);
      expect(snapshot.camera.y).toBeGreaterThan(0);
    } finally {
      world.dispose();
    }
  });
});

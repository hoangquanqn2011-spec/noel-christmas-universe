import { describe, expect, it } from 'vitest';
import type { QualityTier } from '@/contracts';
import {
  AUTO_TIER_CAP,
  availableTiers,
  getQualityTier,
  isTierSupported,
  QUALITY_TIERS,
  recommendTier,
  resolveQuality,
  supportsFloatTargets,
} from '@/config/quality';
import { makeCapabilities } from '../fixtures/capabilities';

describe('quality tiers', () => {
  it('defines the five expected particle budgets', () => {
    expect(QUALITY_TIERS.map((tier) => tier.maxParticles)).toEqual([
      16_384, 65_536, 262_144, 1_048_576, 2_097_152,
    ]);
    expect(getQualityTier('cinematic').maxParticles).toBe(2_097_152);
    expect(getQualityTier('cinematic').simulationWidth).toBe(2048);
    expect(getQualityTier('cinematic').simulationHeight).toBe(1024);
  });

  it('caps automatic quality at ULTRA, never CINEMATIC', () => {
    expect(AUTO_TIER_CAP).toBe('ultra');
    expect(recommendTier(makeCapabilities())).not.toBe('cinematic');
    expect(recommendTier(makeCapabilities({ hardwareConcurrency: 64 }))).not.toBe('cinematic');
  });

  it('recommends conservative tiers for weak and missing WebGL2 devices', () => {
    expect(recommendTier(makeCapabilities({ webgl2: false }))).toBe('low');
    expect(
      recommendTier(
        makeCapabilities({
          hardwareConcurrency: 4,
          deviceMemoryGb: 4,
          maxTextureSize: 2048,
        }),
      ),
    ).toBe('low');
    expect(
      recommendTier(
        makeCapabilities({
          hardwareConcurrency: 8,
          deviceMemoryGb: 8,
          maxTextureSize: 4096,
        }),
      ),
    ).toBe('balanced');
  });

  it('supports float targets when either float extension exists', () => {
    expect(supportsFloatTargets(makeCapabilities())).toBe(true);
    expect(
      supportsFloatTargets(
        makeCapabilities({ floatRenderTargets: false, halfFloatRenderTargets: true }),
      ),
    ).toBe(true);
    expect(
      supportsFloatTargets(
        makeCapabilities({ floatRenderTargets: false, halfFloatRenderTargets: false }),
      ),
    ).toBe(false);
  });

  it('requires WebGL2 and adequate texture limits', () => {
    expect(isTierSupported('low', makeCapabilities({ webgl2: false }))).toBe(false);
    expect(isTierSupported('low', makeCapabilities({ maxTextureSize: 64 }))).toBe(false);
    expect(isTierSupported('high', makeCapabilities({ maxTextureSize: 512 }))).toBe(true);
    expect(
      isTierSupported(
        'ultra',
        makeCapabilities({ floatRenderTargets: false, halfFloatRenderTargets: false }),
      ),
    ).toBe(false);
    expect(isTierSupported('cinematic', makeCapabilities({ maxTextureSize: 1024 }))).toBe(false);
    expect(isTierSupported('cinematic', makeCapabilities())).toBe(true);
  });

  it('lists available tiers for a device', () => {
    expect(availableTiers(makeCapabilities())).toEqual([
      'low',
      'balanced',
      'high',
      'ultra',
      'cinematic',
    ]);
    expect(availableTiers(makeCapabilities({ webgl2: false }))).toEqual([]);
    expect(availableTiers(makeCapabilities({ maxTextureSize: 512 }))).toEqual([
      'low',
      'balanced',
      'high',
    ]);
  });

  it('caps software rasterisers at LOW', () => {
    const swiftShader = makeCapabilities({
      gpuVendor: 'Google',
      gpuRenderer:
        'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader Driver)',
    });

    expect(recommendTier(swiftShader)).toBe('low');
    expect(availableTiers(swiftShader)).toEqual(['low']);
    expect(isTierSupported('balanced', swiftShader)).toBe(false);
    expect(resolveQuality('cinematic', swiftShader)).toMatchObject({
      mode: 'cinematic',
      tier: 'low',
      maxParticles: 16_384,
    });
  });

  it('resolves automatic quality', () => {
    const snapshot = resolveQuality('auto', makeCapabilities());

    expect(snapshot.mode).toBe('auto');
    expect(snapshot.tier).toBe('high');
    expect(snapshot.maxParticles).toBe(262_144);
  });

  it('resolves manual quality and falls back safely', () => {
    expect(resolveQuality('cinematic', makeCapabilities())).toMatchObject({
      mode: 'cinematic',
      tier: 'cinematic',
      maxParticles: 2_097_152,
    });

    expect(
      resolveQuality(
        'cinematic',
        makeCapabilities({ floatRenderTargets: false, halfFloatRenderTargets: false }),
      ),
    ).toMatchObject({
      mode: 'cinematic',
      tier: 'high',
      maxParticles: 262_144,
    });

    expect(resolveQuality('ultra', makeCapabilities({ maxTextureSize: 512 }))).toMatchObject({
      mode: 'ultra',
      tier: 'high',
      maxParticles: 262_144,
    });

    expect(resolveQuality('low', makeCapabilities({ webgl2: false }))).toMatchObject({
      mode: 'low',
      tier: 'low',
      maxParticles: 16_384,
    });
  });

  it('throws for an unknown tier', () => {
    expect(() => getQualityTier('unknown' as QualityTier)).toThrow('Unknown quality tier: unknown');
  });
});

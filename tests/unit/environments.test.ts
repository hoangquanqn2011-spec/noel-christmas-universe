import { describe, expect, it } from 'vitest';
import { ENVIRONMENT_IDS } from '@/contracts';
import {
  colorToRgb,
  ENVIRONMENT_PRESETS,
  environmentPresetSchema,
  nextEnvironmentId,
} from '@/config/environments';
import { EnvironmentMixer } from '@/features/environments/EnvironmentMixer';

const relativeLuminance = (hex: string): number => {
  const [r, g, b] = colorToRgb(hex).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );

  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

const contrastRatio = (foreground: string, background: string): number => {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
};

describe('environment presets', () => {
  it('covers all four environments in contract order', () => {
    expect(Object.keys(ENVIRONMENT_PRESETS)).toEqual([...ENVIRONMENT_IDS]);
  });

  it('passes the runtime schema', () => {
    for (const id of ENVIRONMENT_IDS) {
      expect(environmentPresetSchema.safeParse(ENVIRONMENT_PRESETS[id]).success).toBe(true);
      expect(ENVIRONMENT_PRESETS[id].id).toBe(id);
    }
  });

  it('rejects invalid art direction data', () => {
    const preset = ENVIRONMENT_PRESETS.golden;

    expect(
      environmentPresetSchema.safeParse({
        ...preset,
        backdrop: { ...preset.backdrop, horizonStrength: 2 },
      }).success,
    ).toBe(false);

    expect(
      environmentPresetSchema.safeParse({
        ...preset,
        backdrop: { ...preset.backdrop, skyTop: 'gold' },
      }).success,
    ).toBe(false);

    expect(environmentPresetSchema.safeParse({ ...preset, transitionSeconds: 4 }).success).toBe(
      false,
    );

    expect(
      environmentPresetSchema.safeParse({
        ...preset,
        particles: { ...preset.particles, mix: 0.9 },
      }).success,
    ).toBe(false);
  });

  it('keeps the crossfade near the authored 1.2 seconds', () => {
    for (const id of ENVIRONMENT_IDS) {
      expect(ENVIRONMENT_PRESETS[id].transitionSeconds).toBe(1.2);
    }
  });

  it('keeps every accent readable on its own background', () => {
    for (const id of ENVIRONMENT_IDS) {
      const { ui } = ENVIRONMENT_PRESETS[id];
      expect(contrastRatio(ui.accent, ui.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ui.accent, ui.backgroundSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ui.accentBright, ui.background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the particle grade bounded so state identity survives', () => {
    for (const id of ENVIRONMENT_IDS) {
      const { particles } = ENVIRONMENT_PRESETS[id];
      expect(particles.mix).toBeGreaterThan(0);
      expect(particles.mix).toBeLessThanOrEqual(0.35);
      expect(particles.glow).toBeGreaterThanOrEqual(0.9);
      expect(particles.glow).toBeLessThanOrEqual(1.2);
      expect(particles.size).toBeGreaterThanOrEqual(0.9);
      expect(particles.size).toBeLessThanOrEqual(1.2);
    }
  });

  it('converts hex colours to linear channel floats', () => {
    expect(colorToRgb('#ffffff')).toEqual([1, 1, 1]);
    expect(colorToRgb('#000000')).toEqual([0, 0, 0]);
  });

  it('cycles through every environment and wraps', () => {
    expect(ENVIRONMENT_IDS.map((id) => nextEnvironmentId(id))).toEqual([
      'frozen',
      'classic',
      'cyber',
      'golden',
    ]);
  });
});

describe('environment mixer', () => {
  it('starts settled on the initial environment', () => {
    const mixer = new EnvironmentMixer('golden', () => 0);

    expect(mixer.snapshot()).toEqual({ id: 'golden', fromId: null, progress: 1 });
  });

  it('crossfades on wall time and settles exactly on the target', () => {
    let now = 1_000;
    const mixer = new EnvironmentMixer('golden', () => now);
    const goldenHorizon = colorToRgb(ENVIRONMENT_PRESETS.golden.backdrop.horizonColor)[0];
    const frozenHorizon = colorToRgb(ENVIRONMENT_PRESETS.frozen.backdrop.horizonColor)[0];

    mixer.setEnvironment('frozen');
    expect(mixer.snapshot()).toEqual({ id: 'frozen', fromId: 'golden', progress: 0 });

    now += 600;
    mixer.update();
    const middle = mixer.frame.backdrop.horizonColor[0] ?? 0;
    expect(middle).toBeLessThan(goldenHorizon - 0.02);
    expect(middle).toBeGreaterThan(frozenHorizon + 0.02);
    expect(mixer.snapshot().progress).toBeCloseTo(0.5, 5);

    now += 600;
    mixer.update();
    expect(mixer.snapshot()).toEqual({ id: 'frozen', fromId: null, progress: 1 });
    const expected = colorToRgb(ENVIRONMENT_PRESETS.frozen.backdrop.horizonColor);
    for (const [index, channel] of Array.from(mixer.frame.backdrop.horizonColor).entries()) {
      expect(channel).toBeCloseTo(expected[index] ?? 0, 6);
    }
    expect(mixer.frame.particles.mix).toBe(ENVIRONMENT_PRESETS.frozen.particles.mix);
  });

  it('does not snap when a crossfade is interrupted', () => {
    let now = 0;
    const mixer = new EnvironmentMixer('golden', () => now);

    mixer.setEnvironment('frozen');
    now += 600;
    mixer.update();
    const interrupted = mixer.frame.backdrop.horizonColor[0] ?? 0;

    mixer.setEnvironment('classic');
    mixer.update();
    expect(mixer.frame.backdrop.horizonColor[0]).toBeCloseTo(interrupted, 6);
    expect(mixer.snapshot()).toEqual({ id: 'classic', fromId: 'frozen', progress: 0 });

    now += 1_200;
    mixer.update();
    expect(mixer.snapshot()).toEqual({ id: 'classic', fromId: null, progress: 1 });
  });

  it('finishes instantly under reduced motion and on snap()', () => {
    const now = 0;
    const mixer = new EnvironmentMixer('golden', () => now);

    mixer.setEnvironment('cyber', true);
    expect(mixer.snapshot()).toEqual({ id: 'cyber', fromId: null, progress: 1 });

    mixer.setEnvironment('frozen');
    expect(mixer.snapshot().fromId).toBe('cyber');
    mixer.snap();
    expect(mixer.snapshot()).toEqual({ id: 'frozen', fromId: null, progress: 1 });
  });
});

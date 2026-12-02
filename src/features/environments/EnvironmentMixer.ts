import type { EnvironmentId, EnvironmentSnapshot } from '@/contracts';
import { ENVIRONMENT_PRESETS, colorToRgb } from '@/config/environments';
import { clamp } from '@/shared/math';

const COLOR_KEYS = [
  'skyTop',
  'skyBottom',
  'horizonColor',
  'fogColor',
  'auroraColor',
  'starCool',
  'starWarm',
  'dustColor',
  'bokehColor',
  'shaftColor',
  'gridColor',
  'centerColor',
] as const;

const NUMBER_KEYS = [
  'horizonStrength',
  'fogStrength',
  'auroraStrength',
  'auroraSpeed',
  'starWarmth',
  'starDensity',
  'dustStrength',
  'bokehStrength',
  'shaftStrength',
  'shaftTilt',
  'gridStrength',
  'centerStrength',
  'vignette',
  'grain',
] as const;

const PARTICLE_COLOR_KEYS = ['tint', 'accentA', 'accentB'] as const;
const PARTICLE_NUMBER_KEYS = ['mix', 'glow', 'size'] as const;

type ColorKey = (typeof COLOR_KEYS)[number];
type NumberKey = (typeof NUMBER_KEYS)[number];
type ParticleColorKey = (typeof PARTICLE_COLOR_KEYS)[number];
type ParticleNumberKey = (typeof PARTICLE_NUMBER_KEYS)[number];

export type EnvironmentFrame = {
  readonly backdrop: { [K in ColorKey]: Float32Array } & { [K in NumberKey]: number };
  readonly particles: { [K in ParticleColorKey]: Float32Array } & {
    [K in ParticleNumberKey]: number;
  };
};

const makeColor = (hex: string): Float32Array => Float32Array.from(colorToRgb(hex));

const compile = (id: EnvironmentId): EnvironmentFrame => {
  const preset = ENVIRONMENT_PRESETS[id];
  const { backdrop, particles } = preset;

  return {
    backdrop: {
      skyTop: makeColor(backdrop.skyTop),
      skyBottom: makeColor(backdrop.skyBottom),
      horizonColor: makeColor(backdrop.horizonColor),
      fogColor: makeColor(backdrop.fogColor),
      auroraColor: makeColor(backdrop.auroraColor),
      starCool: makeColor(backdrop.starCool),
      starWarm: makeColor(backdrop.starWarm),
      dustColor: makeColor(backdrop.dustColor),
      bokehColor: makeColor(backdrop.bokehColor),
      shaftColor: makeColor(backdrop.shaftColor),
      gridColor: makeColor(backdrop.gridColor),
      centerColor: makeColor(backdrop.centerColor),
      horizonStrength: backdrop.horizonStrength,
      fogStrength: backdrop.fogStrength,
      auroraStrength: backdrop.auroraStrength,
      auroraSpeed: backdrop.auroraSpeed,
      starWarmth: backdrop.starWarmth,
      starDensity: backdrop.starDensity,
      dustStrength: backdrop.dustStrength,
      bokehStrength: backdrop.bokehStrength,
      shaftStrength: backdrop.shaftStrength,
      shaftTilt: backdrop.shaftTilt,
      gridStrength: backdrop.gridStrength,
      centerStrength: backdrop.centerStrength,
      vignette: backdrop.vignette,
      grain: backdrop.grain,
    },
    particles: {
      tint: makeColor(particles.tint),
      accentA: makeColor(particles.accentA),
      accentB: makeColor(particles.accentB),
      mix: particles.mix,
      glow: particles.glow,
      size: particles.size,
    },
  };
};

const copyInto = (target: EnvironmentFrame, source: EnvironmentFrame): void => {
  for (const key of COLOR_KEYS) {
    target.backdrop[key].set(source.backdrop[key]);
  }
  for (const key of NUMBER_KEYS) {
    target.backdrop[key] = source.backdrop[key];
  }
  for (const key of PARTICLE_COLOR_KEYS) {
    target.particles[key].set(source.particles[key]);
  }
  for (const key of PARTICLE_NUMBER_KEYS) {
    target.particles[key] = source.particles[key];
  }
};

const clone = (source: EnvironmentFrame): EnvironmentFrame => {
  const target = {
    backdrop: Object.fromEntries(COLOR_KEYS.map((key) => [key, new Float32Array(3)])),
    particles: Object.fromEntries(PARTICLE_COLOR_KEYS.map((key) => [key, new Float32Array(3)])),
  } as unknown as EnvironmentFrame;

  copyInto(target, source);
  return target;
};

const lerpInto = (
  target: EnvironmentFrame,
  from: EnvironmentFrame,
  to: EnvironmentFrame,
  t: number,
): void => {
  for (const key of COLOR_KEYS) {
    const a = from.backdrop[key];
    const b = to.backdrop[key];
    const out = target.backdrop[key];
    for (let index = 0; index < 3; index += 1) {
      out[index] = (a[index] ?? 0) + ((b[index] ?? 0) - (a[index] ?? 0)) * t;
    }
  }
  for (const key of NUMBER_KEYS) {
    target.backdrop[key] = from.backdrop[key] + (to.backdrop[key] - from.backdrop[key]) * t;
  }
  for (const key of PARTICLE_COLOR_KEYS) {
    const a = from.particles[key];
    const b = to.particles[key];
    const out = target.particles[key];
    for (let index = 0; index < 3; index += 1) {
      out[index] = (a[index] ?? 0) + ((b[index] ?? 0) - (a[index] ?? 0)) * t;
    }
  }
  for (const key of PARTICLE_NUMBER_KEYS) {
    target.particles[key] = from.particles[key] + (to.particles[key] - from.particles[key]) * t;
  }
};

const easeInOutCubic = (value: number): number =>
  value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;

/**
 * Crossfades environment presets by interpolating the display values every
 * frame. The scene, the particle simulation and its render targets are never
 * rebuilt; only the environment uniforms change. Progress is wall-clock based
 * so a slow frame cannot stretch the 1.2 s transition.
 */
export class EnvironmentMixer {
  readonly frame: EnvironmentFrame;

  private from: EnvironmentFrame;
  private to: EnvironmentFrame;
  private currentId: EnvironmentId;
  private fromId: EnvironmentId | null = null;
  private startedAt = 0;
  private durationMs = 0;

  constructor(
    initial: EnvironmentId,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.currentId = initial;
    this.to = compile(initial);
    this.from = clone(this.to);
    this.frame = clone(this.to);
    this.startedAt = this.now();
  }

  setEnvironment(next: EnvironmentId, reducedMotion = false): void {
    if (next === this.currentId) return;

    const previousId = this.currentId;
    this.from = clone(this.frame);
    this.to = compile(next);
    this.currentId = next;
    this.fromId = previousId;
    this.startedAt = this.now();
    this.durationMs = reducedMotion ? 0 : ENVIRONMENT_PRESETS[next].transitionSeconds * 1000;

    if (this.durationMs <= 0) {
      this.finish();
    }
  }

  update(): void {
    if (this.fromId === null) return;

    const raw =
      this.durationMs > 0 ? clamp((this.now() - this.startedAt) / this.durationMs, 0, 1) : 1;

    if (raw >= 1) {
      this.finish();
      return;
    }

    lerpInto(this.frame, this.from, this.to, easeInOutCubic(raw));
  }

  /** Completes an in-flight crossfade immediately. */
  snap(): void {
    if (this.fromId !== null) this.finish();
  }

  snapshot(): EnvironmentSnapshot {
    const progress =
      this.fromId === null
        ? 1
        : this.durationMs <= 0
          ? 1
          : clamp((this.now() - this.startedAt) / this.durationMs, 0, 1);

    return { id: this.currentId, fromId: this.fromId, progress };
  }

  private finish(): void {
    copyInto(this.frame, this.to);
    this.from = clone(this.to);
    this.fromId = null;
    this.startedAt = this.now();
    this.durationMs = 0;
  }
}

import { z } from 'zod';
import { ENVIRONMENT_IDS, type EnvironmentId } from '@/contracts';

const hexColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, 'Expected a six-digit hex colour such as #d8b36a.');

const unit = z.number().min(0).max(1);

const backdropSchema = z.object({
  /** Upper sky, sampled at the top of the frame. */
  skyTop: hexColor,
  /** Lower sky, sampled at the bottom of the frame. */
  skyBottom: hexColor,
  horizonColor: hexColor,
  horizonStrength: unit,
  fogColor: hexColor,
  fogStrength: unit,
  auroraColor: hexColor,
  auroraStrength: unit,
  auroraSpeed: z.number().min(0.1).max(3),
  starCool: hexColor,
  starWarm: hexColor,
  starWarmth: unit,
  starDensity: z.number().min(0).max(2),
  dustColor: hexColor,
  dustStrength: unit,
  bokehColor: hexColor,
  bokehStrength: unit,
  shaftColor: hexColor,
  shaftStrength: unit,
  /** Horizontal drift of the light shafts; negative tilts them left. */
  shaftTilt: z.number().min(-4).max(4),
  gridColor: hexColor,
  gridStrength: unit,
  centerColor: hexColor,
  centerStrength: unit,
  vignette: unit,
  grain: z.number().min(0).max(0.1),
});

const particleGradeSchema = z.object({
  /** White balance applied to the state palette. */
  tint: hexColor,
  accentA: hexColor,
  accentB: hexColor,
  /** How strongly the state palette is pulled toward the environment accents. */
  mix: z.number().min(0).max(0.5),
  glow: z.number().min(0.5).max(1.5),
  size: z.number().min(0.5).max(1.5),
});

const uiTokensSchema = z.object({
  accent: hexColor,
  accentBright: hexColor,
  secondary: hexColor,
  background: hexColor,
  backgroundSoft: hexColor,
});

export const environmentPresetSchema = z.object({
  id: z.enum(ENVIRONMENT_IDS),
  /** Crossfade duration; the brief asks for approximately 1.2 seconds. */
  transitionSeconds: z.number().min(0.6).max(2),
  backdrop: backdropSchema,
  particles: particleGradeSchema,
  ui: uiTokensSchema,
});

export type BackdropPreset = z.infer<typeof backdropSchema>;
export type ParticleGradePreset = z.infer<typeof particleGradeSchema>;
export type EnvironmentUiTokens = z.infer<typeof uiTokensSchema>;
export type EnvironmentPreset = z.infer<typeof environmentPresetSchema>;

/**
 * The four Christmases live in one data table. The backdrop shader, the
 * particle grade, the UI accent and the transition duration all read from
 * here, so a new environment is a data change rather than an engine change.
 */
const PRESETS = {
  golden: {
    id: 'golden',
    transitionSeconds: 1.2,
    backdrop: {
      skyTop: '#070504',
      skyBottom: '#020204',
      horizonColor: '#4a2a0c',
      horizonStrength: 0.46,
      fogColor: '#3a2a14',
      fogStrength: 0.32,
      auroraColor: '#5a3a12',
      auroraStrength: 0.18,
      auroraSpeed: 0.7,
      starCool: '#a8c4e0',
      starWarm: '#ffe0a8',
      starWarmth: 0.72,
      starDensity: 1,
      dustColor: '#6b5636',
      dustStrength: 0.5,
      bokehColor: '#ffd9a0',
      bokehStrength: 0.35,
      shaftColor: '#a8792f',
      shaftStrength: 0.32,
      shaftTilt: -1.2,
      gridColor: '#000000',
      gridStrength: 0,
      centerColor: '#5a3a14',
      centerStrength: 0.45,
      vignette: 0.9,
      grain: 0.018,
    },
    particles: {
      tint: '#fff2da',
      accentA: '#ffcf8a',
      accentB: '#ffe9bd',
      mix: 0.16,
      glow: 1.06,
      size: 1.06,
    },
    ui: {
      accent: '#e2bd7a',
      accentBright: '#f6e3b6',
      secondary: '#6fc7b5',
      background: '#040305',
      backgroundSoft: '#0a0907',
    },
  },
  frozen: {
    id: 'frozen',
    transitionSeconds: 1.2,
    backdrop: {
      skyTop: '#06131e',
      skyBottom: '#01050c',
      horizonColor: '#1b4a63',
      horizonStrength: 0.24,
      fogColor: '#1a3d52',
      fogStrength: 0.4,
      auroraColor: '#2f86a8',
      auroraStrength: 0.26,
      auroraSpeed: 0.9,
      starCool: '#e6f7ff',
      starWarm: '#cfe4ff',
      starWarmth: 0.06,
      starDensity: 1.15,
      dustColor: '#6b93ad',
      dustStrength: 0.4,
      bokehColor: '#dff4ff',
      bokehStrength: 0.18,
      shaftColor: '#5f9fc4',
      shaftStrength: 0.22,
      shaftTilt: 0.8,
      gridColor: '#000000',
      gridStrength: 0,
      centerColor: '#17384d',
      centerStrength: 0.3,
      vignette: 0.95,
      grain: 0.02,
    },
    particles: {
      tint: '#eaf7ff',
      accentA: '#9fd4f2',
      accentB: '#f4fcff',
      mix: 0.3,
      glow: 1.02,
      size: 0.98,
    },
    ui: {
      accent: '#9fd4f2',
      accentBright: '#e2f4ff',
      secondary: '#7fe0e6',
      background: '#02060b',
      backgroundSoft: '#071019',
    },
  },
  classic: {
    id: 'classic',
    transitionSeconds: 1.2,
    backdrop: {
      skyTop: '#071008',
      skyBottom: '#010604',
      horizonColor: '#5a1d12',
      horizonStrength: 0.3,
      fogColor: '#2a1a10',
      fogStrength: 0.3,
      auroraColor: '#1e5a3a',
      auroraStrength: 0.24,
      auroraSpeed: 0.6,
      starCool: '#cfe0cf',
      starWarm: '#ffd9a0',
      starWarmth: 0.6,
      starDensity: 0.95,
      dustColor: '#6b5a3a',
      dustStrength: 0.42,
      bokehColor: '#ffcf9a',
      bokehStrength: 0.22,
      shaftColor: '#7a4a1c',
      shaftStrength: 0.24,
      shaftTilt: -0.6,
      gridColor: '#000000',
      gridStrength: 0,
      centerColor: '#3a1d10',
      centerStrength: 0.36,
      vignette: 0.92,
      grain: 0.017,
    },
    particles: {
      tint: '#fff4e2',
      accentA: '#d9a06a',
      accentB: '#ffd9a0',
      mix: 0.1,
      glow: 1.04,
      size: 1,
    },
    ui: {
      accent: '#d9a06a',
      accentBright: '#ffe1b8',
      secondary: '#7fbf8a',
      background: '#030504',
      backgroundSoft: '#08100a',
    },
  },
  cyber: {
    id: 'cyber',
    transitionSeconds: 1.2,
    backdrop: {
      skyTop: '#0a0416',
      skyBottom: '#03020a',
      horizonColor: '#3a0b4a',
      horizonStrength: 0.32,
      fogColor: '#1e0a33',
      fogStrength: 0.32,
      auroraColor: '#5a2f8f',
      auroraStrength: 0.3,
      auroraSpeed: 2.2,
      starCool: '#9fe8ff',
      starWarm: '#ff8ae0',
      starWarmth: 0.18,
      starDensity: 0.9,
      dustColor: '#4a2a6b',
      dustStrength: 0.36,
      bokehColor: '#ff4fd8',
      bokehStrength: 0.14,
      shaftColor: '#2a7a9a',
      shaftStrength: 0.16,
      shaftTilt: 2,
      gridColor: '#2ce6ff',
      gridStrength: 0.22,
      centerColor: '#2a0b3a',
      centerStrength: 0.34,
      vignette: 1,
      grain: 0.024,
    },
    particles: {
      tint: '#e8fbff',
      accentA: '#62e7ff',
      accentB: '#ff6ad5',
      mix: 0.34,
      glow: 1.08,
      size: 0.96,
    },
    ui: {
      accent: '#62e7ff',
      accentBright: '#c6f8ff',
      secondary: '#ff6ad5',
      background: '#030208',
      backgroundSoft: '#080412',
    },
  },
} satisfies Record<EnvironmentId, EnvironmentPreset>;

const validatedPresets = Object.fromEntries(
  ENVIRONMENT_IDS.map((id) => [id, environmentPresetSchema.parse(PRESETS[id])]),
) as Record<EnvironmentId, EnvironmentPreset>;

export const ENVIRONMENT_PRESETS: Readonly<Record<EnvironmentId, EnvironmentPreset>> =
  Object.freeze(validatedPresets);

export const getEnvironmentPreset = (id: EnvironmentId): EnvironmentPreset =>
  ENVIRONMENT_PRESETS[id];

export const nextEnvironmentId = (id: EnvironmentId): EnvironmentId => {
  const index = ENVIRONMENT_IDS.indexOf(id);
  return ENVIRONMENT_IDS[(index + 1) % ENVIRONMENT_IDS.length] ?? 'golden';
};

export const colorToRgb = (hex: string): [number, number, number] => {
  const value = hex.replace('#', '');
  return [
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  ];
};

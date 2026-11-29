export const PARTICLE_STATE_IDS = [
  'tree',
  'explosion',
  'galaxy',
  'snowfall',
  'aurora',
  'star',
  'gift',
] as const;

export type ParticleStateId = (typeof PARTICLE_STATE_IDS)[number];

export const ENVIRONMENT_IDS = ['golden', 'frozen', 'classic', 'cyber'] as const;

export type EnvironmentId = (typeof ENVIRONMENT_IDS)[number];

export const QUALITY_TIERS = ['low', 'balanced', 'high', 'ultra', 'cinematic'] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];

export type QualityMode = 'auto' | QualityTier;

export const LOCALES = ['vi', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const MOTION_PREFERENCES = ['system', 'reduce', 'full'] as const;

export type MotionPreference = (typeof MOTION_PREFERENCES)[number];

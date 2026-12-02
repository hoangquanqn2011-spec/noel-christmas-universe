import { z } from 'zod';
import type { Settings } from '@/contracts';
import { ENVIRONMENT_IDS, LOCALES, MOTION_PREFERENCES, QUALITY_TIERS } from '@/contracts';
import { DEFAULT_LOCALE } from './app';

export const settingsSchema = z.object({
  version: z.literal(1),
  locale: z.enum(LOCALES),
  quality: z.enum(['auto', ...QUALITY_TIERS]),
  motion: z.enum(MOTION_PREFERENCES),
  environment: z.enum(ENVIRONMENT_IDS),
  showPerf: z.boolean(),
  sound: z.boolean(),
  volume: z.number().min(0).max(1),
});

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  locale: DEFAULT_LOCALE,
  quality: 'auto',
  motion: 'system',
  environment: 'golden',
  showPerf: false,
  sound: false,
  volume: 0.65,
};

export const parseSettings = (input: unknown): Settings => {
  const partial = settingsSchema.partial().safeParse(input);

  if (!partial.success) {
    return DEFAULT_SETTINGS;
  }

  const data = partial.data;

  return {
    version: 1,
    locale: data.locale ?? DEFAULT_SETTINGS.locale,
    quality: data.quality ?? DEFAULT_SETTINGS.quality,
    motion: data.motion ?? DEFAULT_SETTINGS.motion,
    environment: data.environment ?? DEFAULT_SETTINGS.environment,
    showPerf: data.showPerf ?? DEFAULT_SETTINGS.showPerf,
    sound: data.sound ?? DEFAULT_SETTINGS.sound,
    volume: data.volume ?? DEFAULT_SETTINGS.volume,
  };
};

export const serializeSettings = (settings: Settings): string => JSON.stringify(settings);

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  parseSettings,
  serializeSettings,
  settingsSchema,
} from '@/config/settings';

describe('settings schema', () => {
  it('ships Vietnamese as the default locale', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      version: 1,
      locale: 'vi',
      quality: 'auto',
      motion: 'system',
      showPerf: false,
      sound: false,
    });
    expect(settingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
  });

  it('returns defaults for empty or invalid input', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('not an object')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ locale: 'fr' })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ volume: 2 })).toEqual(DEFAULT_SETTINGS);
  });

  it('merges valid partial settings over defaults', () => {
    const parsed = parseSettings({
      locale: 'en',
      quality: 'ultra',
      motion: 'reduce',
      showPerf: true,
      volume: 0.4,
    });

    expect(parsed).toEqual({
      ...DEFAULT_SETTINGS,
      locale: 'en',
      quality: 'ultra',
      motion: 'reduce',
      showPerf: true,
      volume: 0.4,
    });
  });

  it('strips unknown keys and normalizes the version', () => {
    const parsed = parseSettings({ locale: 'en', futureKey: true });

    expect(parsed.locale).toBe('en');
    expect(parsed.version).toBe(1);
    expect('futureKey' in parsed).toBe(false);
  });

  it('serializes and parses a round trip', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      locale: 'en' as const,
      quality: 'cinematic' as const,
      motion: 'full' as const,
      showPerf: true,
      sound: true,
      volume: 0.2,
    };

    expect(parseSettings(JSON.parse(serializeSettings(settings)))).toEqual(settings);
  });
});

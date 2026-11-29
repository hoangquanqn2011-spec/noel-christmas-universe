import { describe, expect, it } from 'vitest';
import { formatNumber, getLocaleActionLabel, t, translationKeys } from '@/i18n';
import { en } from '@/i18n/en';
import { vi } from '@/i18n/vi';

describe('internationalization', () => {
  it('keeps Vietnamese and English dictionaries in sync', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
    expect(translationKeys.sort()).toEqual(Object.keys(vi).sort());
  });

  it('has no empty translations', () => {
    for (const value of Object.values(vi)) {
      expect(value.trim().length).toBeGreaterThan(0);
    }
    for (const value of Object.values(en)) {
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('translates both locales', () => {
    expect(t('vi', 'intro.title')).toBe('Một vũ trụ Giáng sinh');
    expect(t('en', 'intro.title')).toBe('A Christmas universe');
  });

  it('interpolates named values', () => {
    expect(t('vi', 'settings.version', { version: '0.1.0' })).toBe('Phiên bản 0.1.0');
    expect(t('en', 'settings.version', { version: '0.1.0' })).toBe('Version 0.1.0');
    expect(t('vi', 'settings.version', {})).toBe('Phiên bản {version}');
  });

  it('formats particle budgets with locale separators', () => {
    expect(formatNumber('vi', 2_097_152)).toBe('2.097.152');
    expect(formatNumber('en', 2_097_152)).toBe('2,097,152');
  });

  it('returns the opposite locale action label', () => {
    expect(getLocaleActionLabel('vi')).toBe('EN');
    expect(getLocaleActionLabel('en')).toBe('VI');
  });
});

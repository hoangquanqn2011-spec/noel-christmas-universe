import type { Locale } from '@/contracts';
import { en } from './en';
import { vi, type TranslationKey } from './vi';

export type { TranslationKey };

const dictionaries: Record<Locale, Record<TranslationKey, string>> = {
  vi,
  en,
};

export const translationKeys = Object.keys(vi) as TranslationKey[];

export const t = (
  locale: Locale,
  key: TranslationKey,
  values?: Readonly<Record<string, string | number>>,
): string => {
  const template = dictionaries[locale][key] ?? dictionaries.vi[key] ?? key;

  if (!values) return template;

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined ? match : String(value);
  });
};

export const formatNumber = (
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
): string => new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', options).format(value);

export const getLocaleActionLabel = (locale: Locale): string => (locale === 'vi' ? 'EN' : 'VI');

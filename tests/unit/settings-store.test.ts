import { describe, expect, it, vi } from 'vitest';
import { SETTINGS_STORAGE_KEY } from '@/config/app';
import { DEFAULT_SETTINGS } from '@/config/settings';
import { SettingsStore, type SettingsStorage } from '@/core/settings-store';

type MemoryStorage = SettingsStorage & { readonly data: Map<string, string> };

const createMemoryStorage = (): MemoryStorage => {
  const data = new Map<string, string>();

  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
};

describe('SettingsStore', () => {
  it('loads defaults when storage is empty', () => {
    const store = new SettingsStore(createMemoryStorage(), false);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists updates', () => {
    const storage = createMemoryStorage();
    const store = new SettingsStore(storage, false);

    store.update({ locale: 'en', quality: 'ultra', volume: 0.3 });

    const stored = storage.data.get(SETTINGS_STORAGE_KEY);
    expect(stored).toBeDefined();
    expect(JSON.parse(stored ?? '{}')).toMatchObject({
      locale: 'en',
      quality: 'ultra',
      volume: 0.3,
      version: 1,
    });
  });

  it('loads valid stored settings and recovers from invalid JSON', () => {
    const storage = createMemoryStorage();
    storage.data.set(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_SETTINGS, locale: 'en', showPerf: true }),
    );

    const loaded = new SettingsStore(storage, false);
    expect(loaded.get().locale).toBe('en');
    expect(loaded.get().showPerf).toBe(true);

    storage.data.set(SETTINGS_STORAGE_KEY, '{not-json');
    const recovered = new SettingsStore(storage, false);
    expect(recovered.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('resolves system, reduced and full motion preferences', () => {
    const store = new SettingsStore(createMemoryStorage(), true);

    expect(store.resolvedMotion()).toBe('reduce');
    store.setMotion('full');
    expect(store.resolvedMotion()).toBe('full');
    store.setMotion('reduce');
    expect(store.resolvedMotion()).toBe('reduce');
    store.setMotion('system');
    expect(store.resolvedMotion()).toBe('reduce');
  });

  it('notifies subscribers and supports unsubscribe', () => {
    const store = new SettingsStore(createMemoryStorage(), false);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.setLocale('en');
    expect(listener).toHaveBeenCalledOnce();

    unsubscribe();
    store.setLocale('vi');
    expect(listener).toHaveBeenCalledOnce();
  });

  it('notifies only when the system motion preference changes', () => {
    const store = new SettingsStore(createMemoryStorage(), false);
    const listener = vi.fn();
    store.subscribe(listener);

    store.setSystemPrefersReducedMotion(true);
    store.setSystemPrefersReducedMotion(true);

    expect(listener).toHaveBeenCalledOnce();
  });

  it('keeps working when storage throws', () => {
    const storage: SettingsStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };

    const store = new SettingsStore(storage, false);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    expect(() => store.update({ locale: 'en' })).not.toThrow();
    expect(store.get().locale).toBe('en');
  });
});

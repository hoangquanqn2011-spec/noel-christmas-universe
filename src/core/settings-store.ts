import type {
  EnvironmentId,
  Locale,
  MotionPreference,
  QualityMode,
  Settings,
  Unsubscribe,
} from '@/contracts';
import { SETTINGS_STORAGE_KEY } from '@/config/app';
import { DEFAULT_SETTINGS, parseSettings, serializeSettings } from '@/config/settings';

export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

const readBrowserStorage = (): Storage | null => {
  try {
    const storage = window.localStorage;
    const probe = '__noel_storage_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
};

export const createBrowserStorage = (): SettingsStorage | null => readBrowserStorage();

export class SettingsStore {
  private current: Settings;
  private systemPrefersReducedMotion: boolean;
  private readonly listeners = new Set<(settings: Settings) => void>();

  constructor(
    private readonly storage: SettingsStorage | null,
    systemPrefersReducedMotion: boolean,
  ) {
    this.systemPrefersReducedMotion = systemPrefersReducedMotion;
    this.current = this.load();
  }

  private load(): Settings {
    if (!this.storage) return DEFAULT_SETTINGS;

    try {
      const raw = this.storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return DEFAULT_SETTINGS;

      return parseSettings(JSON.parse(raw) as unknown);
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  private persist(): void {
    if (!this.storage) return;

    try {
      this.storage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(this.current));
    } catch {
      // Storage can fail in private browsing or when quota is exhausted.
      // The in-memory session remains fully functional.
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.current);
    }
  }

  get(): Settings {
    return this.current;
  }

  update(patch: Partial<Omit<Settings, 'version'>>): Settings {
    this.current = {
      ...this.current,
      ...patch,
      version: 1,
    };
    this.persist();
    this.notify();
    return this.current;
  }

  setLocale(locale: Locale): Settings {
    return this.update({ locale });
  }

  setQuality(quality: QualityMode): Settings {
    return this.update({ quality });
  }

  setMotion(motion: MotionPreference): Settings {
    return this.update({ motion });
  }

  setEnvironment(environment: EnvironmentId): Settings {
    return this.update({ environment });
  }

  setShowPerf(showPerf: boolean): Settings {
    return this.update({ showPerf });
  }

  setSystemPrefersReducedMotion(value: boolean): void {
    if (this.systemPrefersReducedMotion === value) return;

    this.systemPrefersReducedMotion = value;
    this.notify();
  }

  resolvedMotion(): 'reduce' | 'full' {
    if (this.current.motion === 'reduce') return 'reduce';
    if (this.current.motion === 'full') return 'full';
    return this.systemPrefersReducedMotion ? 'reduce' : 'full';
  }

  subscribe(listener: (settings: Settings) => void): Unsubscribe {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }
}

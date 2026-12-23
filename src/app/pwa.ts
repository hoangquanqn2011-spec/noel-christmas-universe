import type { PwaSnapshot } from '@/contracts';
import { registerServiceWorker } from './register-sw';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const readStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const media =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return iosStandalone || media;
};

/**
 * Owns the optional progressive-web-app lifecycle: install prompt, offline
 * shell readiness, network status and the reload notice after an update.
 * Nothing is persisted; every field is derived from the current session.
 */
export class PwaController {
  private current: PwaSnapshot;
  private deferredPrompt: InstallPromptEvent | null = null;
  private started = false;
  private readonly standaloneQuery: MediaQueryList | null;
  private readonly onChange: (snapshot: PwaSnapshot) => void;

  constructor(onChange: (snapshot: PwaSnapshot) => void) {
    this.onChange = onChange;
    this.standaloneQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    this.current = {
      installed: readStandalone(),
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
      offlineSupported:
        import.meta.env.PROD &&
        typeof window !== 'undefined' &&
        window.isSecureContext &&
        'serviceWorker' in navigator,
      offlineReady: false,
      installable: false,
      updateReady: false,
    };
  }

  get snapshot(): PwaSnapshot {
    return this.current;
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    window.addEventListener('beforeinstallprompt', this.handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', this.handleAppInstalled);
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    this.standaloneQuery?.addEventListener('change', this.handleStandaloneChange);

    if (this.current.offlineSupported) {
      registerServiceWorker({
        onReady: () => this.patch({ offlineReady: true }),
        onUpdateReady: () => this.patch({ updateReady: true }),
      });
    }
  }

  async install(): Promise<void> {
    const event = this.deferredPrompt;
    if (!event) return;

    // A browser prompt can only be shown once; keep it hidden until the
    // browser offers a fresh event.
    this.deferredPrompt = null;
    this.patch({ installable: false });

    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === 'accepted') {
        this.patch({ installed: true });
      }
    } catch {
      // A dismissed or unsupported prompt must never disturb the scene.
    }
  }

  reload(): void {
    window.location.reload();
  }

  dispose(): void {
    if (!this.started) return;
    this.started = false;
    this.deferredPrompt = null;
    window.removeEventListener('beforeinstallprompt', this.handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', this.handleAppInstalled);
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    this.standaloneQuery?.removeEventListener('change', this.handleStandaloneChange);
  }

  private patch(change: Partial<PwaSnapshot>): void {
    if (!this.started) return;
    const next: PwaSnapshot = { ...this.current, ...change };
    if (
      next.installed === this.current.installed &&
      next.online === this.current.online &&
      next.offlineSupported === this.current.offlineSupported &&
      next.offlineReady === this.current.offlineReady &&
      next.installable === this.current.installable &&
      next.updateReady === this.current.updateReady
    ) {
      return;
    }
    this.current = next;
    this.onChange(next);
  }

  private readonly handleBeforeInstallPrompt = (event: Event): void => {
    const prompt = event as InstallPromptEvent;
    prompt.preventDefault();
    if (this.current.installed) return;
    this.deferredPrompt = prompt;
    this.patch({ installable: true });
  };

  private readonly handleAppInstalled = (): void => {
    this.deferredPrompt = null;
    this.patch({ installed: true, installable: false });
  };

  private readonly handleOnline = (): void => {
    this.patch({ online: true });
  };

  private readonly handleOffline = (): void => {
    this.patch({ online: false });
  };

  private readonly handleStandaloneChange = (event: MediaQueryListEvent): void => {
    if (event.matches) this.patch({ installed: true });
  };
}

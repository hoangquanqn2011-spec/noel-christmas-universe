/** Lifecycle callbacks for the optional offline shell. */
export interface ServiceWorkerEvents {
  /** The same-origin worker is active and the shell can be served offline. */
  readonly onReady?: () => void;
  /** A newer worker took control of a page that already had a worker. */
  readonly onUpdateReady?: () => void;
}

/**
 * Registers the offline shell in production builds only.
 *
 * Development keeps a clean network path for Vite's module graph and HMR. The
 * worker is same-origin, has no push or background-sync permission and only
 * stores responses the page already requested.
 */
export const registerServiceWorker = (events: ServiceWorkerEvents = {}): void => {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  const register = (): void => {
    // A page already controlled by an older worker is an update, not a first
    // install. The first-install `clients.claim()` must not look like one.
    const hadController = Boolean(navigator.serviceWorker.controller);
    let updateNotified = false;
    const notifyUpdate = (): void => {
      if (updateNotified) return;
      updateNotified = true;
      events.onUpdateReady?.();
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) notifyUpdate();
    });

    const track = (worker: ServiceWorker | null): void => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (hadController && worker.state === 'installed') notifyUpdate();
      });
    };

    const worker = new URL('sw.js', document.baseURI);
    void navigator.serviceWorker
      .register(worker, { updateViaCache: 'none' })
      .then((registration) => {
        if (hadController && registration.waiting) notifyUpdate();
        track(registration.installing);
        registration.addEventListener('updatefound', () => track(registration.installing));

        void navigator.serviceWorker.ready.then(() => {
          events.onReady?.();
        });
      })
      .catch(() => {
        // Offline support is optional: a failed registration must never
        // disturb the scene.
      });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
};

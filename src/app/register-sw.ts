/**
 * Registers the offline shell in production builds only.
 *
 * Development keeps a clean network path for Vite's module graph and HMR. The
 * worker is same-origin, has no push or background-sync permission and only
 * stores responses the page already requested.
 */
export const registerServiceWorker = (): void => {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  window.addEventListener(
    'load',
    () => {
      const worker = new URL('sw.js', document.baseURI);
      void navigator.serviceWorker.register(worker, { updateViaCache: 'none' }).catch(() => {
        // Offline support is optional: a failed registration must never
        // disturb the scene.
      });
    },
    { once: true },
  );
};

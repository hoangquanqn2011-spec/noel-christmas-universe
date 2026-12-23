/** Progressive web app lifecycle exposed in Settings and debug snapshots. */
export interface PwaSnapshot {
  /** Running as an installed app or after the browser fired `appinstalled`. */
  readonly installed: boolean;
  /** Navigator online state; false while the browser is offline. */
  readonly online: boolean;
  /** Production secure context with service worker support. */
  readonly offlineSupported: boolean;
  /** The same-origin offline shell is registered and ready. */
  readonly offlineReady: boolean;
  /** The browser offered an install prompt that can still be shown. */
  readonly installable: boolean;
  /** A newer worker took over the page and waits for a reload. */
  readonly updateReady: boolean;
}

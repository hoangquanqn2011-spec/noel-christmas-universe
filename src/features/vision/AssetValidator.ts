import type { AssetValidation, AssetValidatorLike } from '@/contracts/camera';
import { visionAssetPaths } from '@/config/vision';

export interface AssetValidatorOptions {
  /** Vite `BASE_URL`; defaults to the current build. */
  readonly baseUrl?: string;
  /** Injected for tests. */
  readonly fetchImpl?: typeof fetch;
}

/**
 * Checks that the local MediaPipe runtime and hand model are served from this
 * origin. Runs only after the user asks for gestures, never on page load.
 *
 * GitHub Pages can answer a missing path with `index.html` and status 200, so
 * an `ok` response is not enough: the content type must not be HTML.
 */
export class AssetValidator implements AssetValidatorLike {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AssetValidatorOptions = {}) {
    this.baseUrl = options.baseUrl ?? import.meta.env.BASE_URL;
    // `fetch` is a Window method: calling a detached reference throws
    // "Illegal invocation" in Chromium, so keep it bound to the global.
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
  }

  async validate(): Promise<AssetValidation> {
    const paths = visionAssetPaths(this.baseUrl);
    const targets = [paths.wasmLoader, paths.wasmBinary, paths.model];
    const results = await Promise.all(targets.map((url) => this.check(url)));
    const missing = targets.filter((_, index) => !results[index]);

    return missing.length > 0 ? { ok: false, missing } : { ok: true, missing: [] };
  }

  private async check(url: string): Promise<boolean> {
    try {
      const response = await this.fetchImpl(url, { method: 'HEAD', cache: 'no-store' });

      if (!response.ok) return false;

      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) return false;

      const rawLength = response.headers.get('content-length');
      if (rawLength !== null && Number(rawLength) <= 0) return false;

      return true;
    } catch {
      return false;
    }
  }
}

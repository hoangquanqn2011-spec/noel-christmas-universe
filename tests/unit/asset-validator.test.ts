import { describe, expect, it, vi } from 'vitest';
import { AssetValidator } from '@/features/vision/AssetValidator';

const createFetch = (handler: (url: string) => Response | Promise<Response>): typeof fetch =>
  vi.fn(handler) as unknown as typeof fetch;

const fileResponse = (contentType: string, length = '1024'): Response =>
  new Response('', {
    status: 200,
    headers: { 'content-type': contentType, 'content-length': length },
  });

describe('AssetValidator', () => {
  it('accepts local WASM and model files', async () => {
    const fetchImpl = createFetch((url) =>
      url.endsWith('.task')
        ? fileResponse('application/octet-stream')
        : fileResponse(url.endsWith('.js') ? 'application/javascript' : 'application/wasm'),
    );
    const validator = new AssetValidator({ baseUrl: '/app/', fetchImpl });

    await expect(validator.validate()).resolves.toEqual({ ok: true, missing: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('reports the files that return 404', async () => {
    const fetchImpl = createFetch((url) =>
      url.endsWith('.wasm')
        ? new Response('', { status: 404 })
        : fileResponse('application/octet-stream'),
    );
    const validator = new AssetValidator({ baseUrl: '/app/', fetchImpl });

    const result = await validator.validate();

    expect(result.ok).toBe(false);
    expect(result.missing).toEqual(['/app/mediapipe/wasm/vision_wasm_module_internal.wasm']);
  });

  it('rejects an HTML fallback served with status 200', async () => {
    const fetchImpl = createFetch(() => fileResponse('text/html; charset=utf-8'));
    const validator = new AssetValidator({ baseUrl: '/app/', fetchImpl });

    const result = await validator.validate();

    expect(result.ok).toBe(false);
    expect(result.missing).toHaveLength(3);
  });

  it('rejects an empty file', async () => {
    const fetchImpl = createFetch(() => fileResponse('application/octet-stream', '0'));
    const validator = new AssetValidator({ baseUrl: '/app/', fetchImpl });

    await expect(validator.validate()).resolves.toMatchObject({ ok: false });
  });

  it('treats a network failure as a missing asset', async () => {
    const fetchImpl = createFetch(() => Promise.reject(new Error('offline')));
    const validator = new AssetValidator({ baseUrl: '/app/', fetchImpl });

    const result = await validator.validate();

    expect(result.ok).toBe(false);
    expect(result.missing).toHaveLength(3);
  });

  it('requests only same-origin paths derived from the base URL', async () => {
    const fetchImpl = createFetch(() => fileResponse('application/octet-stream'));
    const validator = new AssetValidator({ baseUrl: '/noel/', fetchImpl });

    await validator.validate();

    const urls = vi
      .mocked(fetchImpl)
      .mock.calls.map(([url]) =>
        typeof url === 'string' ? url : url instanceof URL ? url.href : url.url,
      );
    expect(urls).toEqual([
      '/noel/mediapipe/wasm/vision_wasm_module_internal.js',
      '/noel/mediapipe/wasm/vision_wasm_module_internal.wasm',
      '/noel/mediapipe/models/hand_landmarker.task',
    ]);
  });
});

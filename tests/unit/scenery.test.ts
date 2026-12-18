import { describe, expect, it, vi } from 'vitest';
import {
  SCENERY_PATHS,
  isUsableAssetResponse,
  probeScenery,
  sceneryUrl,
} from '@/features/atelier/scenery';

const HEAD_OK = (): Response =>
  new Response(null, {
    status: 200,
    headers: { 'content-type': 'image/jpeg' },
  });

/** RequestInfo can be a string, a URL or a Request; read it without stringifying. */
const urlOf = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
};

describe('scenery URLs', () => {
  it('keeps every runtime path relative to the same origin', () => {
    for (const path of Object.keys(SCENERY_PATHS) as (keyof typeof SCENERY_PATHS)[]) {
      const url = sceneryUrl(path, './');
      expect(url.startsWith('./scenery/')).toBe(true);
      expect(url).not.toMatch(/^https?:/);
    }
  });

  it('respects the Vite base URL for GitHub Pages subpaths', () => {
    expect(sceneryUrl('hdri', '/repo/')).toBe('/repo/scenery/hdri/winter_evening_2k.hdr');
    expect(sceneryUrl('snowDiffuse', '/repo')).toBe('/repo/scenery/snow/snow_02_diff_1k.jpg');
  });
});

describe('asset response classification', () => {
  it('accepts a non-HTML success', () => {
    expect(isUsableAssetResponse(200, 'image/jpeg')).toBe(true);
    expect(isUsableAssetResponse(206, 'application/octet-stream')).toBe(true);
  });

  it('rejects an HTML app-shell fallback and a missing file', () => {
    expect(isUsableAssetResponse(200, 'text/html; charset=utf-8')).toBe(false);
    expect(isUsableAssetResponse(404, 'text/html')).toBe(false);
    expect(isUsableAssetResponse(500, null)).toBe(false);
  });
});

describe('probeScenery', () => {
  it('probes every file with HEAD and reports each complete group', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(HEAD_OK()),
    );

    const availability = await probeScenery(fetchMock, './');

    expect(availability).toEqual({
      hdri: true,
      snow: true,
      bark: true,
      stone: true,
      fabric: true,
      rockModel: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(18);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(urlOf(url)).toContain('./scenery/');
      expect(init?.method).toBe('HEAD');
    }
  });

  it('drops a group when one of its files is missing', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(
        urlOf(input).includes('snow_02_nor_gl') ? new Response(null, { status: 404 }) : HEAD_OK(),
      ),
    );

    const availability = await probeScenery(fetchMock, './');

    expect(availability).toEqual({
      hdri: true,
      snow: false,
      bark: true,
      stone: true,
      fabric: true,
      rockModel: true,
    });
  });

  it('keeps the whole set off when the HDRI is an HTML fallback', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response('<!doctype html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
      ),
    );

    const availability = await probeScenery(fetchMock, './');

    expect(availability).toEqual({
      hdri: false,
      snow: false,
      bark: false,
      stone: false,
      fabric: false,
      rockModel: false,
    });
  });

  it('never throws when the network request rejects', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));

    await expect(probeScenery(fetchMock, './')).resolves.toEqual({
      hdri: false,
      snow: false,
      bark: false,
      stone: false,
      fabric: false,
      rockModel: false,
    });
  });
});

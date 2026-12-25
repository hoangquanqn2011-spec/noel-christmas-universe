/**
 * NOËL offline shell.
 *
 * The cache version must match `package.json`; `scripts/check-project.mjs`
 * enforces it so a release can never serve a stale shell. Everything cached is
 * same-origin: the app has no runtime third-party request. Navigation is
 * network-first (a fresh deploy wins when online) and falls back to the cached
 * shell; static assets are cache-first with a background refresh.
 */
const CACHE_VERSION = '7.2.0';
const CACHE_PREFIX = 'noel-';
const CACHE_NAME = `${CACHE_PREFIX}shell-${CACHE_VERSION}`;

const SHELL = [
  './',
  './index.html',
  './favicon.svg',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const refresh = (request, response) => {
  if (!response.ok) return response;

  const copy = response.clone();
  void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
  return response;
};

const navigate = async (request) => {
  try {
    return refresh(request, await fetch(request));
  } catch {
    const cached = (await caches.match('./index.html')) ?? (await caches.match('./'));
    return cached ?? Response.error();
  }
};

const asset = async (request) => {
  const cached = await caches.match(request);
  const network = fetch(request)
    .then((response) => refresh(request, response))
    .catch(() => cached ?? Response.error());

  return cached ?? network;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigate(request));
    return;
  }

  event.respondWith(asset(request));
});

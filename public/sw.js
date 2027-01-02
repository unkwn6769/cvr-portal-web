/*
 * Minimal zero-storage app-shell service worker.
 * - Caches static shell assets (icons, fonts, CSS/JS bundles) under a versioned cache key.
 * - Purges outdated caches on activate.
 * - Strictly bypasses /api/*, /api/auth/*, /api/files/*, /landing/*, /healthz,
 *   blob: URLs, cross-origin requests, and all non-GET requests.
 */

const CACHE_NAME = 'cvr-portal-shell-v3';
const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests or blob: URLs.
  if (request.method !== 'GET' || request.url.startsWith('blob:')) {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  // Strictly bypass (network-only, never cache) all API, auth, file, landing, and health routes.
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/landing') ||
    url.pathname === '/healthz'
  ) {
    return;
  }

  // Never cache HTML navigations so auth/session redirects stay fresh.
  if (request.mode === 'navigate') {
    return;
  }

  // Cache-first only for static shell assets (icons, fonts, CSS/JS bundles, static images).
  const isStaticAsset =
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.ttf') ||
    url.pathname === '/manifest.webmanifest';

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

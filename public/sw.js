const APP_CACHE = 'arcana-app-v6';
const CARDS_CACHE = 'arcana-cards-v3';

const CORE_PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon-180.png',
  './cards/card-back.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(CORE_PRECACHE))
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
            .filter((key) => key !== APP_CACHE && key !== CARDS_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept cross-origin API calls (DeepSeek, Google Fonts, etc.)
  if (url.origin !== self.location.origin) return;

  // Card artworks: Cache-First in persistent card cache for instant 0ms offline flipping
  if (/\/cards\/.+\.(webp|png|jpe?g|avif)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(CARDS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  // Hashed static assets & icons: Cache-First
  if (/\/(assets|icons)\//.test(url.pathname)) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  // HTML navigations & manifest: Network-First with offline fallback so deployments update cleanly
  if (request.mode === 'navigate' || url.pathname.endsWith('manifest.webmanifest')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || caches.match('./index.html');
        }),
    );
  }
});

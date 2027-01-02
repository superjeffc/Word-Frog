const CACHE_NAME = 'wordfrog-shell-v4';
const PRECACHE_URLS = [
  '/',
  '/site.webmanifest',
  '/favicon.ico',
  '/favicon-96x96.png?v=2',
  '/apple-touch-icon.png?v=2',
  '/web-app-manifest-192x192.png?v=2',
  '/web-app-manifest-512x512.png?v=2',
  '/icon-maskable-192.png?v=2',
  '/icon-maskable-512.png?v=2',
];

const STATIC_ASSET_RE = /\.(?:png|ico|svg|jpg|jpeg|webp|webmanifest)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            fetch(url, { cache: 'no-cache' }).then((res) => {
              if (res.ok && res.type === 'basic') {
                return cache.put(url, res);
              }
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('wordfrog-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Bypass cross-origin requests (worker APIs, external links)
  if (url.origin !== self.location.origin) return;

  // Bypass API, Cloudflare internals, SW script, version checks, and explicit no-store freshness probes
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/cdn-cgi/') ||
    url.pathname.startsWith('/.well-known/') ||
    url.pathname === '/sw.js' ||
    url.pathname === '/version.json' ||
    request.cache === 'no-store'
  ) {
    return;
  }

  // Network-first for HTML navigations so fresh deploys appear immediately, falling back to cached shell offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy);
            });
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match('/'))
            .then((fallback) => fallback || Response.error())
        )
    );
    return;
  }

  // Cache-first for immutable content-hashed Expo JS/CSS bundles and bundled static assets
  if (
    url.pathname.startsWith('/_expo/static/') ||
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Stale-while-revalidate for same-origin icons, manifest, and static images
  if (STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || Response.error());
        return cached || networkFetch;
      })
    );
  }
});

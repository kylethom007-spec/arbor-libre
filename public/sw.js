/*
 * Canopy Ledger service worker
 * ----------------------------
 * WHY: The journal database already lives in IndexedDB. This worker caches only
 * the application shell and assets so the interface can open when Kiowa or the
 * field connection is unavailable. It never reads, copies, or uploads tree data.
 */

const CACHE_NAME = 'canopy-ledger-shell-v1';

function scopedUrl(relativePath) {
  return new URL(relativePath, self.registration.scope).toString();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        scopedUrl('./'),
        scopedUrl('./index.html'),
        scopedUrl('./manifest.webmanifest'),
        scopedUrl('./icons/canopy-ledger.svg'),
        scopedUrl('./icons/canopy-ledger-192.png'),
        scopedUrl('./icons/canopy-ledger-512.png'),
      ]),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  // WHY: Navigation falls back to index.html because the React application owns
  // the screen. Hash routing means Apache does not need special rewrite rules.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(scopedUrl('./index.html'))),
    );
    return;
  }

  // WHY: Cache successful same-origin assets as they are encountered. Vite uses
  // hashed filenames, so an app update naturally creates fresh cache entries.
  const requestUrl = new URL(request.url);
  if (requestUrl.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

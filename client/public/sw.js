/* LIKAsys PWA — cache i shpejtë për UI-në, rrjet për API-në. */
const CACHE = 'likasys-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // API-në gjithmonë nga rrjeti (të dhënat të jenë gjithmonë të freskëta)
  if (url.pathname.startsWith('/api/')) return;
  if (event.request.method !== 'GET') return;

  // Stale-while-revalidate: kthe menjëherë nga cache, përditëso në sfond
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(event.request);
      const network = fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            cache.put(event.request, res.clone()).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

const CACHE = 'kannmu-world-v3';
self.addEventListener('install', (event) => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const fetchAndCache = async () => {
    const response = await fetch(request);
    const safeNavigation = request.mode !== 'navigate' || response.headers.get('Content-Type')?.toLowerCase().startsWith('text/html');
    const cacheable = response.ok && safeNavigation && !/\b(?:private|no-store)\b/i.test(response.headers.get('Cache-Control') ?? '');
    if (cacheable) {
      try { await (await caches.open(CACHE)).put(request, response.clone()); }
      catch { /* Cache storage is optional; keep the successful network response. */ }
    }
    return response;
  };

  if (request.mode === 'navigate') {
    // Refresh navigations online so a cached shell does not pin old bundle URLs.
    event.respondWith(fetchAndCache().catch(async () =>
      await caches.match(request, { ignoreSearch: true }) ??
      await caches.match('./index.html') ?? Response.error()
    ));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached ?? fetchAndCache())
    .catch(async () => await caches.match(request, { ignoreSearch: true }) ?? Response.error()));
});

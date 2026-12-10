const FINGERPRINT = "8a595fa556b75070";
const ASSETS = ["assets/index-CSobJkiR.css","assets/index-Ct5dwj8s.js"];
const SITE = true;
const OPTIONAL = ["webmcp.mjs?h=4023629b9f61","../shared/webmcp.mjs"];
const prefix = `tactile-field:${self.registration.scope}:`;
const cacheName = prefix + FINGERPRINT;
const scope = new URL(self.registration.scope);
const absolute = path => new URL(path, scope).href;
const pages = new Map([[scope.pathname, absolute('./')], [new URL('index.html', scope).pathname, absolute('./')]]);
if (SITE) {
  pages.set(new URL('zh/', scope).pathname, absolute('zh/'));
  pages.set(new URL('zh/index.html', scope).pathname, absolute('zh/'));
}
const assets = new Set([...ASSETS, 'llms.txt', 'info.json'].map(absolute));
const sharedAssets = new Set(SITE ? ['../shared/tool-header.css', '../shared/icons.svg', '../../css/locale-control.css', '../../js/site-sound.mjs', '../shared/ui-sound.mjs', '../shared/tactile-voices.mjs'].map(absolute) : []);
// WebMCP is not required for normal play or precached at install; its same-origin modules
// are cached on demand only when a browser with the API requests the optional adapter.
const optionalAssets = new Set(SITE ? OPTIONAL.map(absolute) : []);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...new Set(pages.values()), ...assets, ...sharedAssets].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  const page = request.mode === 'navigate' && pages.get(url.pathname);
  if (page) {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(cacheName)).match(page)) || Response.error()));
  } else if (optionalAssets.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      // Fingerprinted adapter: immutable. Shared registrar: network first, with offline fallback.
      if (url.search) {
        const cached = await cache.match(request);
        if (cached) return cached;
      }
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone()).catch(() => undefined);
        return response;
      } catch {
        return (await cache.match(request)) || Response.error();
      }
    })());
  } else {
    const shared = sharedAssets.has(url.origin + url.pathname);
    if (shared) url.search = '';
    if (shared || assets.has(url.href)) event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      if (shared) return fetch(request).catch(async () => (await cache.match(url.href)) || Response.error());
      return (await cache.match(url.href)) || fetch(request);
    })());
  }
});

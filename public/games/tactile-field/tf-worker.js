const FINGERPRINT = "c6391b7bda87c260";
const ASSETS = ["assets/index-Dof3LvMk.js","assets/index-DrgtB95D.css"];
const SITE = true;
const OPTIONAL = ["webmcp.mjs?h=4023629b9f61","../shared/webmcp.mjs"];
const SHARED = ["/css/site.css","/css/site-chrome.css","/css/locale-control.css","/css/site-palette.css","/css/readability.css","/js/site-chrome.js","/js/site-sound.mjs","/js/ui-sound.mjs","/js/tactile-voices.mjs","/js/site-search.js","/js/site-prefetch.js","/js/site-webmcp.js","/js/webmcp.mjs","/js/article-search.mjs","/js/catalog-search.mjs","/js/fetch-json.mjs","/tools/shared/dialog-events.mjs","/tools/shared/icons.svg","/pwa/manifest.json","/favicon.ico","/search.json"];
if (SITE) importScripts('/js/offline-document.js');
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
const sharedAssets = new Set(SHARED.map(absolute));
const optionalAssets = new Set(SITE ? OPTIONAL.map(absolute) : []);
const reload = url => new Request(url, { cache: 'reload' });

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(cacheName);
      const documentRequests = [...new Set(pages.values())].map(url => SITE ? offlineDocument.request(url) : reload(url));
      // The pinned Vite assets may already be in the HTTP cache after first paint.
      const pinned = ASSETS.map(path => new Request(absolute(path), { cache: 'force-cache' }));
      const metadata = ['llms.txt', 'info.json'].map(path => reload(absolute(path)));
      await cache.addAll([...documentRequests, ...pinned, ...metadata, ...[...sharedAssets].map(reload)]);
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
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
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      const stored = SITE ? await offlineDocument.match(cache, page) : await cache.match(page);
      return stored || Response.error();
    }));
  } else if (optionalAssets.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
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

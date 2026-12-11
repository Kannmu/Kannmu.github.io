/* Service worker for public page navigations. Based on the Apache-2.0
 * worker by @huxpro (2016). */
importScripts('/js/offline-document.js');
const OFFLINE_URL = new URL('/offline.html', self.location.origin).href;
const OFFLINE_ZH_URL = new URL('/zh/offline.html', self.location.origin).href;
const OFFLINE_CACHE = 'main-offline-documents';
const NAVIGATION_CACHE = 'main-navigation-v1';
const NAVIGATION_LIMIT = 24;
const LEGACY_CACHES = [
  'precache-v1', 'runtime', 'main-precache-v1', 'main-runtime', 'main-offline-v1',
  'main-precache-then-runtime', 'main-precache-then-runtime-v2', 'main-precache-then-runtime-v3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(OFFLINE_CACHE)
    .then((cache) => cache.addAll([OFFLINE_URL, OFFLINE_ZH_URL].map(offlineDocument.request)))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all(LEGACY_CACHES.map((name) => caches.delete(name)))
    .then(() => self.clients.claim()));
});

function cacheable(response, url) {
  return response.status === 200 && response.url === url.href && !response.redirected &&
    /^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type') || '') &&
    !response.headers.has('cf-mitigated') && !response.headers.has('set-cookie') &&
    !/\b(no-store|private)\b/i.test(response.headers.get('cache-control') || '') &&
    !/(?:^|,)\s*(?:\*|cookie|authorization)\s*(?:,|$)/i.test(response.headers.get('vary') || '');
}

async function remember(request, response) {
  const cache = await caches.open(NAVIGATION_CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - NAVIGATION_LIMIT))
    .map((key) => cache.delete(key)));
}

async function offline(request, canStore) {
  const url = new URL(request.url);
  const zh = /^\/zh(?:\/|$)|^\/(?:tools|games|gyms)\/[^/]+\/zh(?:\/|$)/.test(url.pathname) ||
    /^zh(?:-cn)?$/i.test(url.searchParams.get('lang') || '');
  try {
    if (canStore) {
      const saved = await (await caches.open(NAVIGATION_CACHE)).match(request);
      if (saved) return saved;
    }
    const cache = await caches.open(OFFLINE_CACHE);
    const fallback = (zh ? await offlineDocument.match(cache, OFFLINE_ZH_URL) : null)
      || await offlineDocument.match(cache, OFFLINE_URL);
    // Pages may redirect /offline.html during install; do not return a
    // redirected response to a navigation with a manual redirect mode.
    if (fallback) return new Response(fallback.body, {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' }
    });
  } catch { /* An unavailable cache must not mask the offline response. */ }
  return new Response(zh ? '离线' : 'Offline', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  // The browser owns speculative navigations and their retry behavior.
  if (/\bprefetch\b/.test(request.headers.get('Sec-Purpose') || '') || request.headers.get('Purpose') === 'prefetch') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(?:api|gpt-image-api|cdn-cgi)(?:\/|$)/.test(url.pathname) ||
      ['authorization', 'x-api-key', 'x-goog-api-key'].some((name) => request.headers.has(name))) return;

  // Keep the browser's usual HTTP/CDN caching and the original query and headers.
  const canStore = !url.search && url.href !== OFFLINE_URL && url.href !== OFFLINE_ZH_URL;
  const online = fetch(request);
  event.respondWith(online.catch(() => offline(request, canStore)));
  if (canStore) {
    event.waitUntil(online.then((response) => {
      if (cacheable(response, url)) return remember(request, response.clone());
    }).catch(() => {}));
  }
});

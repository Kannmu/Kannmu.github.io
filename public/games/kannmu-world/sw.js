// The build substitutes a content fingerprint and the complete generated bundle list.
// A failed update leaves the last fully installed world usable offline.
const PREFIX = 'kannmu-world-';
const CACHE = PREFIX + '671da6074740ee';
const ASSETS = ["assets/audio.worklet-CHD2WwOi.js","assets/first-light-worker-C3ZSok5z.js","assets/index-d372e369.js","assets/index-D6D7kqhu.css"];
const SITE = true;
if (SITE) importScripts('/js/offline-document.js');

const scope = self.registration.scope;
const absolute = (path) => new URL(path, scope).href;
const pages = new Set(['./', './zh/'].map(absolute));
const reload = (url) => new Request(url, { cache: 'reload' });
const matchPage = (cache, url) => SITE ? offlineDocument.match(cache, url) : cache.match(url);

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    const requests = [...pages].map(url => SITE ? offlineDocument.request(url) : reload(url));
    await cache.addAll([...requests, ...ASSETS.map(path => reload(absolute(path)))]);
    if (SITE) {
      const chrome = new Set([
        '/js/ui-sound.mjs', '/js/tactile-voices.mjs', '/js/article-search.mjs',
        '/js/catalog-search.mjs', '/js/webmcp.mjs', '/tools/shared/dialog-events.mjs',
        '/js/fetch-json.mjs', '/search.json', './webmcp.mjs', '../shared/webmcp.mjs',
      ].map(absolute));
      for (const base of pages) {
        const page = await matchPage(cache, base);
        for (const [tag] of (await page.text()).matchAll(/<(?:script|link)\b[^>]*>/gi)) {
          if (!/^<script\b/i.test(tag) && !/\brel=["'](?:stylesheet|icon|apple-touch-icon|manifest)["']/i.test(tag)) continue;
          const reference = tag.match(/\b(?:src|href)=["']([^"']+)["']/i)?.[1];
          if (!reference) continue;
          const url = new URL(reference.replace(/&amp;/g, '&'), base);
          if (url.origin === self.location.origin && !url.href.startsWith(absolute('assets/'))) chrome.add(url.href);
        }
      }
      await Promise.all([...chrome].map(url => cache.add(reload(url)).catch(() => {})));
    }
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range') || request.headers.has('authorization')) return;
  const navigate = request.mode === 'navigate';
  if (navigate && !url.href.startsWith(scope)) return;
  event.respondWith((async () => {
    let cache, hit;
    try {
      cache = await caches.open(CACHE);
      if (navigate) {
        url.search = '';
        url.pathname = url.pathname.replace(/\/index\.html$/, '/');
        if (pages.has(url.href)) hit = await matchPage(cache, url.href);
      } else {
        hit = await cache.match(request);
      }
    } catch { /* Normal online navigation is still available if Cache Storage is disabled. */ }
    if (hit && !navigate) return hit;
    try {
      const response = await fetch(request);
      const resource = ['script', 'style', 'audioworklet'].includes(request.destination);
      if (!navigate && resource && response.ok && cache && !/\b(private|no-store)\b/i.test(response.headers.get('Cache-Control') || '')) {
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return response;
    } catch (error) {
      if (hit) return hit;
      throw error;
    }
  })());
});

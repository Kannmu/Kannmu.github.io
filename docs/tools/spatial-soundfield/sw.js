const CACHE = 'spatial-soundfield-v14';
const BASE = new URL('./', self.location.href);
const SHELL = [
  './', './zh/', './spatial-soundfield.css?v=11', './spatial-soundfield.js?v=12', './field-state.js?v=11', './field-view.js?v=11', './field-map.js?v=10',
  './audio-engine.js?v=11', './audio-worklet.js?v=11', './audio-space.js?v=10', './audio-dsp.js?v=11', './audio-level.js?v=11', './sounds.js?v=11', './samples.js?v=10', './manifest.webmanifest', './soundfield-mark.svg',
  '../shared/icons.svg', '../shared/tool.css', '../shared/tool-guide.css', '../shared/tool-header.css', '../shared/localized-app.css', '../shared/copy-feedback.mjs', '../shared/runtime.js', '../shared/webmcp.mjs',
  './soundfield-192.png', './soundfield-512.png', './samples/credits.html', '../../js/site-locale.js', '../../js/site-chrome.js', '../../css/site-palette.css', '../../css/locale-control.css',
].map((path) => new URL(path, BASE).href);
const documents = new Set([SHELL[0], SHELL[1]]);
const shellPaths = new Set(SHELL);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Leave connections free for the first user gesture and its audio buffers.
    for (let index = 0; index < SHELL.length; index += 3) {
      const batch = SHELL.slice(index, index + 3);
      await cache.addAll(batch.map((url) => new Request(url, { cache: 'reload' })));
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('spatial-soundfield-v') && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function navigate(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (!response.ok) return await cache.match(key) || response;
    await cache.put(key, response.clone()).catch(() => {});
    return response;
  } catch {
    return await cache.match(key) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== BASE.origin) return;
  const key = url.origin + url.pathname;
  if (event.request.mode === 'navigate') {
    const page = key.endsWith('/index.html') ? key.slice(0, -'index.html'.length) : key;
    if (documents.has(page) || shellPaths.has(key)) event.respondWith(navigate(event.request, page));
  } else if (url.search && shellPaths.has(url.href)) {
    // Keep each editor/worklet version under its own key through a deployment.
    event.respondWith(caches.open(CACHE).then(async (cache) => await cache.match(url.href) || fetch(event.request)));
  } else if (shellPaths.has(key)) {
    event.respondWith(caches.open(CACHE).then(async (cache) => {
      // Versioned shared assets must update independently of this tool's service worker.
      if (url.search) {
        try {
          const response = await fetch(event.request);
          if (response.ok) await cache.put(key, response.clone()).catch(() => {});
          return response;
        } catch { return await cache.match(key) || Response.error(); }
      }
      return await cache.match(key) || fetch(event.request);
    }));
  }
});

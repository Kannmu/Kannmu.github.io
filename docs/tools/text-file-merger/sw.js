// Bump VERSION whenever the released shell or its shared dependencies change.
const VERSION = 1;
const BASE = new URL('./', self.location.href);
const CACHE_PREFIX = `kannmu-text-file-merger:${BASE.pathname}:`;
const CACHE = `${CACHE_PREFIX}${VERSION}`;
const PAGES = ['./', './zh/'].map((path) => new URL(path, BASE).href);
const ASSETS = [
  './style.css', './app.mjs', './merge.mjs', './sort.mjs', './viewer.mjs', './offline.mjs',
  './manifest.webmanifest', './icon-192.png', './icon-512.png',
  '../shared/runtime.js', '../shared/document-text.mjs', '../shared/document-word-output.mjs',
  '../shared/tool.css', '../shared/tool-header.css', '../shared/tool-guide.css', '../shared/icons.svg',
  '../../css/readability.css', '../../css/site-palette.css', '../../js/site-locale.js',
  '../../favicon.ico', '../../img/favicon_K.ico',
].map((path) => new URL(path, BASE).href);
const SHELL = [...PAGES, ...ASSETS];
const pagePaths = new Set(PAGES);
const assetPaths = new Set(ASSETS);
let preparing;

async function ready() {
  if (!await caches.has(CACHE)) return false;
  const cache = await caches.open(CACHE);
  const saved = new Set((await cache.keys()).map(({ url }) => url));
  return SHELL.every((url) => saved.has(url));
}

function prepare() {
  preparing ??= (async () => {
    if (await ready()) return;
    const cache = await caches.open(CACHE);
    // addAll is atomic. Only public, fixed shell URLs are written; never runtime requests.
    await cache.addAll(SHELL.map((url) => new Request(url, {
      cache: 'reload', mode: 'same-origin', credentials: 'omit', redirect: 'error',
    })));
  })().finally(() => { preparing = undefined; });
  return preparing;
}

self.addEventListener('install', (event) => {
  event.waitUntil(prepare());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const { data, ports, source } = event;
  if (!ports[0] || !source?.url || !source.url.startsWith(BASE.href)) return;
  if (data !== 'tfm-offline-status' && data !== 'tfm-offline-prepare') return;
  event.waitUntil((async () => {
    let complete = false;
    try {
      if (data === 'tfm-offline-prepare') await prepare();
      complete = await ready();
    } catch { /* The page can offer a retry. */ }
    ports[0].postMessage(complete);
  })());
});

async function fromShell(key, request) {
  try {
    if (await caches.has(CACHE)) {
      const stored = await (await caches.open(CACHE)).match(key);
      if (stored) return stored;
    }
  } catch { /* An unavailable cache should not stop normal online use. */ }
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== BASE.origin) return;
  const key = url.origin + url.pathname;
  if (request.mode === 'navigate') {
    const page = key.replace(/\/index\.html$/, '/');
    const canonical = page === `${BASE.href}zh` ? `${page}/` : page;
    if (pagePaths.has(canonical)) event.respondWith(fromShell(canonical, request));
  } else if (assetPaths.has(key) && (!url.search || /^\?v=[\w.-]+$/.test(url.search))) {
    // Cache the HTML and assets from the same release; never blend versions mid-session.
    event.respondWith(fromShell(key, request));
  }
});

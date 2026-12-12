import { toolOfflineShellAssets } from '../../../../lib/tool-offline-worker.js';

export default function renderSoundfieldWorker({ site }) {
  const assets = [
    ...toolOfflineShellAssets(site), '/tools/shared/icons.svg',
    `/tools/shared/localized-app.css?v=${site.asset_versions.localized_app_css}`,
    './spatial-soundfield.css?v=11', './spatial-soundfield.js?v=12',
    './field-state.js?v=11', './field-view.js?v=11', './field-map.js?v=10',
    './audio-engine.js?v=11', './audio-worklet.js?v=11', './audio-space.js?v=10',
    './audio-dsp.js?v=11', './audio-level.js?v=11', './sounds.js?v=11', './samples.js?v=10',
    './manifest.webmanifest', './soundfield-mark.svg', './soundfield-192.png', './soundfield-512.png',
  ];
  return `importScripts('/js/offline-document.js');
const PREFIX = 'spatial-soundfield-v';
const CACHE = PREFIX + '${site.time.getTime()}';
const BASE = new URL('./', self.location.href);
const absolute = (path) => new URL(path, BASE).href;
const documents = new Map([
  ['./', './'], ['./index.html', './'], ['./zh/', './zh/'], ['./zh/index.html', './zh/'],
  ['./samples/credits.html', './samples/credits.html'], ['./samples/credits', './samples/credits.html'],
].map(([path, entry]) => [absolute(path), absolute(entry)]));
const assets = new Set(${JSON.stringify([...new Set(assets)])}.map(absolute));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const shell = [
      ...[...new Set(documents.values())].map(offlineDocument.request),
      ...[...assets].map((url) => new Request(url, { cache: 'reload' })),
    ];
    try {
      // Leave connections available for audio requested by the player's first gesture.
      for (let index = 0; index < shell.length; index += 3) {
        await cache.addAll(shell.slice(index, index + 3));
      }
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function navigate(request, key) {
  const fallback = async () => offlineDocument.match(await caches.open(CACHE), key);
  try {
    const response = await fetch(request);
    if (response.ok || response.type === 'opaqueredirect') return response;
    return await fallback() || response;
  } catch {
    return await fallback() || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== BASE.origin) return;
  url.hash = '';
  if (request.mode === 'navigate') {
    const page = documents.get(url.origin + url.pathname);
    if (page) event.respondWith(navigate(request, page));
  } else if (assets.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(url.href)).catch(() => null)
      .then(hit => hit || fetch(request)));
  }
});
`;
}

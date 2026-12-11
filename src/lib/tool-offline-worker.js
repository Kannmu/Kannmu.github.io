export function toolOfflineShellAssets(site) {
  const versions = site.asset_versions;
  const versioned = (path, key) => `${path}?v=${versions[key]}`;
  return [
    site.tool_icon_path,
    versioned('/tools/shared/tool.css', 'tool_css'),
    '/tools/shared/runtime.js', '/tools/shared/copy-feedback.mjs',
    '/tools/shared/tool-guide.css', '/tools/shared/webmcp.mjs', '/tools/shared/dialog-events.mjs',
    '/js/browser-utils.mjs', '/js/copy-feedback.mjs', '/js/ui-sound.mjs', '/js/tactile-voices.mjs', '/js/webmcp.mjs',
    '/js/article-search.mjs', '/js/catalog-search.mjs',
    versioned('/js/fetch-json.mjs', 'fetch_json_js'),
    versioned('/js/site-sound.mjs', 'site_sound_js'),
    ...['site-locale', 'site-chrome', 'site-search', 'site-prefetch', 'site-webmcp']
      .map(key => versioned(`/js/${key}.js`, `${key.replace('-', '_')}_js`)),
    ...['locale-control', 'site-chrome', 'site-palette', 'readability']
      .map(key => versioned(`/css/${key}.css`, `${key.replace('-', '_')}${key === 'site-palette' ? '' : '_css'}`)),
    '/favicon.ico', '/img/favicon_K.ico',
  ];
}

// Keep the incumbent worker while an editor is open so documents and modules stay in sync.
export function renderToolOfflineWorker(site, assets) {
  const shell = [
    ...toolOfflineShellAssets(site),
    `/tools/shared/boot.js?v=${site.asset_versions.tool_boot_js}`,
    './manifest.webmanifest', './manifest.zh.webmanifest',
  ];
  return `importScripts('/js/offline-document.js');
const root = new URL('./', self.location.href);
const prefix = \`kannmu-offline:\${root.pathname}:\`;
const name = \`\${prefix}${site.time.getTime()}\`;
const pages = new Set(['./', './zh/'].map(path => new URL(path, root).href));
const resources = new Set(${JSON.stringify([...new Set([...shell, ...assets])])}.map(path => new URL(path, root).href));
self.addEventListener('install', event => event.waitUntil((async () => {
  try {
    const cache = await caches.open(name);
    await cache.addAll([
      ...[...pages].map(offlineDocument.request),
      ...[...resources].map(url => new Request(url, { cache: 'reload', mode: 'same-origin', credentials: 'omit' })),
    ]);
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const stale = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== name);
  await Promise.all(stale.map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return;
  const url = new URL(request.url); url.hash = '';
  const navigate = request.mode === 'navigate';
  const key = navigate ? url.origin + url.pathname.replace(/\\/index\\.html$/, '/') : url.href;
  if (!(navigate ? pages : resources).has(key)) return;
  event.respondWith(caches.open(name).then(cache => navigate
    ? offlineDocument.match(cache, key, { online: self.navigator.onLine }) : cache.match(key))
    .catch(() => null).then(hit => hit || fetch(request)));
});
`;
}

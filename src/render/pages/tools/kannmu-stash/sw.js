export default function renderPagesToolsKannmuStashSwJs({ site }) {
  const runtime = site.data.stash_runtime;
  const versions = site.asset_versions;
  const version = versions.stash_runtime;
  const versioned = (path, hash) => `${path}?v=${hash}`;
  const assets = [
    ...[...runtime.modules, ...runtime.styles, runtime.icons].map(path => versioned(path, version)),
    './app/assets/install-192.png', './app/assets/install-512.png', './manifest.webmanifest', './manifest.zh.webmanifest',
    ...['boot.js', 'tool.css'].map((file, i) => versioned(`../shared/${file}`, [versions.tool_boot_js, versions.tool_css][i])),
    ...['runtime.js', 'copy-feedback.mjs', 'tool-guide.css', 'color-values.mjs', 'csv-export.mjs', 'dialog-events.mjs', 'document-text.mjs', 'document-word-output.mjs',
      'file-intake.mjs', 'local-photo.mjs', 'qr-code.mjs', 'sha256.mjs', 'table-format.mjs', 'text-clean.mjs', 'text-codec.mjs', 'url-tools.mjs',
      'webmcp.mjs', 'zip-reader.mjs', 'zip-store.mjs'].map(file => `../shared/${file}`),
    ...['tactile-voices.mjs', 'browser-utils.mjs', 'copy-feedback.mjs', 'webmcp.mjs', 'csv-export.mjs', 'zip-store.mjs'].map(file => `/js/${file}`),
    ...['site-sound', 'site-locale', 'site-chrome', 'site-search', 'site-prefetch', 'site-webmcp'].map(key => versioned(`/js/${key}.${key === 'site-sound' ? 'mjs' : 'js'}`, versions[`${key.replace('-', '_')}_js`])),
    ...['locale-control', 'site-chrome', 'site-palette', 'readability'].map(key => versioned(`/css/${key}.css`, versions[`${key.replace('-', '_')}${key === 'site-palette' ? '' : '_css'}`])),
    '/favicon.ico', '/img/favicon_K.ico',
  ];
  // A matched HTML/module/cache snapshot keeps both locales usable offline.
  // Do not skipWaiting: an open editor may still be saving against the old snapshot.
  return `const root = new URL('./', self.location.href);
const prefix = \`kannmu-offline:\${root.pathname}:\`;
const name = \`\${prefix}${version}-${versions.site_chrome_css}-${versions.site_sound_js}-${versions.tool_boot_js}-${site.time.getTime()}\`;
const pages = new Set(['./','./zh/'].map(path => new URL(path, root).href));
const resources = new Set(${JSON.stringify(assets)}.map(path => new URL(path, root).href));
self.addEventListener('install', event => event.waitUntil((async () => {
  try {
    const cache = await caches.open(name);
    await cache.addAll([...new Set([...pages, ...resources])].map(url => new Request(url, { cache: 'reload', mode: 'same-origin', credentials: 'omit' })));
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
  const key = request.mode === 'navigate' ? url.origin + url.pathname.replace(/\\/index\\.html$/, '/') : url.href;
  if (!(request.mode === 'navigate' ? pages : resources).has(key)) return;
  event.respondWith(caches.open(name).then(cache => cache.match(key)).catch(() => null).then(hit => hit || fetch(request)));
});
`;
}

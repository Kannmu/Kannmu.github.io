import { formatDate } from '../../../../lib/format.js';
export default function renderPagesToolsKannmuDialSwJs({ site } = {}) {
  return `// Generated at publish time. Cache a matching pair of documents and modules atomically.
const local = ["./app/app.js","./app/assets/core.mjs","./app/assets/en.mjs","./app/assets/feedback.mjs","./app/assets/install-192.png","./app/assets/install-512.png","./app/assets/instrument.mjs","./app/assets/motion.mjs","./app/assets/physics.mjs","./app/assets/zh.mjs","./app/style.css","./manifest.webmanifest","./manifest.zh.webmanifest"];
const root = new URL('./', self.location.href);
const prefix = \`kannmu-offline:\${root.pathname}:\`;
const name = \`\${prefix}4e74ec9783c5708f:${formatDate(site.time, '%s')}\`;
const shared = [
  '/js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}',
  '/games/shared/game-app-boot.mjs?v=${site.asset_versions?.game_app_boot_js ?? ''}',
  '/games/shared/game-storage.mjs?v=${site.asset_versions?.game_app_boot_js ?? ''}',
  '/games/shared/game-runtime.mjs?v=${site.asset_versions?.game_app_boot_js ?? ''}', '/games/shared/game-storage.mjs?v=${site.asset_versions?.game_app_boot_js ?? ''}',
  '/games/shared/game-shell.css?v=${site.asset_versions?.game_shell_css ?? ''}', '/games/shared/game-guide.css', '/games/shared/game-icons.svg', '/games/shared/webmcp.mjs',
  '/js/browser-utils.mjs', '/js/copy-feedback.mjs', '/js/webmcp.mjs', '/js/ui-sound.mjs', '/js/tactile-voices.mjs', ${JSON.stringify(site.game_icon_path ?? null) ?? ''},
  '/css/locale-control.css?v=${site.asset_versions?.locale_control_css ?? ''}', '/css/site-palette.css?v=${site.asset_versions?.site_palette ?? ''}',
  '/css/site.css?v=${site.asset_versions?.site_css ?? ''}', '/css/site-chrome.css?v=${site.asset_versions?.site_chrome_css ?? ''}',
  '/css/readability.css?v=${site.asset_versions?.readability_css ?? ''}', '/js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}',
  '/js/site-chrome.js?v=${site.asset_versions?.site_chrome_js ?? ''}', '/js/site-search.js?v=${site.asset_versions?.site_search_js ?? ''}',
  '/js/site-prefetch.js?v=${site.asset_versions?.site_prefetch_js ?? ''}', '../../favicon.ico', '../../img/favicon_K.ico',
];
const pages = new Set(['./','./zh/'].map(p => new URL(p, root).href));
const urls = new Set([...local, ...shared].map(p => new URL(p, root).href));
const webmcp = new URL('/games/shared/webmcp.mjs', root.origin).href;
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(name);
  await cache.addAll([...pages, ...urls].map(p => new Request(p, { cache: 'reload', mode: 'same-origin', credentials: 'omit' })));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const stale = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== name);
  await Promise.all(stale.map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range') || req.headers.has('authorization')) return;
  const u = new URL(req.url); u.hash = '';
  let key = u.href;
  if (req.mode === 'navigate') {
    key = u.origin + u.pathname.replace(/\\/index\\.html$/, '/');
    if (!pages.has(key)) return;
  } else if (key === webmcp) {
    e.respondWith(fetch(req).then(async response => {
      if (response.ok) await caches.open(name).then(c => c.put(key, response.clone())).catch(() => {});
      return response;
    }).catch(async () => await (await caches.open(name)).match(key) || Response.error()));
    return;
  } else if (!urls.has(key)) return;
  e.respondWith(caches.open(name).then(c => c.match(key)).catch(() => null).then(hit => hit || fetch(req)));
});
`;
}

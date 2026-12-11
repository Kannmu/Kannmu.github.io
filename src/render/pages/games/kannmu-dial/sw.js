import { formatDate } from '../../../../lib/format.js';
export default function renderPagesGamesKannmuDialSwJs({ site } = {}) {
  return `// Generated at publish time. Cache a matching pair of documents and modules atomically.
importScripts('/js/offline-document.js');
const local = ["./app/app.js","./app/assets/core.mjs","./app/assets/en.mjs","./app/assets/feedback.mjs","./app/assets/install-192.png","./app/assets/install-512.png","./app/assets/instrument.mjs","./app/assets/motion.mjs","./app/assets/physics.mjs","./app/assets/zh.mjs","./app/style.css","./manifest.webmanifest","./manifest.zh.webmanifest"];
const root = new URL('./', self.location.href);
const prefix = \`kannmu-offline:\${root.pathname}:\`;
const name = \`\${prefix}4e74ec9783c5708f:${formatDate(site.time, '%s')}\`;
const shared = [
  '/js/sw-registration.js?v=${site.asset_versions?.sw_registration_js ?? ''}',
  '/js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}',
  '/games/shared/game-app-boot.mjs?v=${site.asset_versions?.game_app_boot_js ?? ''}',
  '/games/shared/game-storage.mjs', '/games/shared/game-runtime.mjs',
  '/games/shared/game-shell.css?v=${site.asset_versions?.game_shell_css ?? ''}', '/games/shared/game-guide.css?v=${site.asset_versions?.game_guide_css ?? ''}', '/games/shared/webmcp.mjs',
  '${site.game_icon_path ?? '/games/shared/game-icons.svg'}?v=${site.asset_versions?.game_icons ?? ''}', '${site.tool_icon_path}',
  '/js/article-search.mjs', '/js/catalog-search.mjs', '/tools/shared/dialog-events.mjs', '/search.json',
  '/js/fetch-json.mjs?v=${site.asset_versions?.fetch_json_js ?? ''}', '/js/site-webmcp.js?v=${site.asset_versions?.site_webmcp_js ?? ''}',
  '/js/browser-utils.mjs', '/js/copy-feedback.mjs', '/js/webmcp.mjs', '/js/ui-sound.mjs', '/js/tactile-voices.mjs',
  '/css/locale-control.css?v=${site.asset_versions?.locale_control_css ?? ''}', '/css/site-palette.css?v=${site.asset_versions?.site_palette ?? ''}',
  '/css/site.css?v=${site.asset_versions?.site_css ?? ''}', '/css/site-chrome.css?v=${site.asset_versions?.site_chrome_css ?? ''}',
  '/css/readability.css?v=${site.asset_versions?.readability_css ?? ''}', '/js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}',
  '/js/site-chrome.js?v=${site.asset_versions?.site_chrome_js ?? ''}', '/js/site-search.js?v=${site.asset_versions?.site_search_js ?? ''}',
  '/js/site-prefetch.js?v=${site.asset_versions?.site_prefetch_js ?? ''}', '/favicon.ico', '/img/favicon_K.ico',
  '/fonts/webfonts/InterVar.woff2', '/fonts/webfonts/JetBrainsMono.woff2', '/fonts/webfonts/InstrumentSerif-Regular.woff2',
];
const pages = new Set(['./','./zh/'].map(p => new URL(p, root).href));
const urls = new Set([...local, ...shared].map(p => new URL(p, root).href));
const webmcp = new URL('/games/shared/webmcp.mjs', root.origin).href;
self.addEventListener('install', e => e.waitUntil((async () => {
  try {
    const cache = await caches.open(name);
    await cache.addAll([
      ...[...pages].map(offlineDocument.request),
      ...[...urls].map(url => new Request(url, { cache: 'reload', mode: 'same-origin', credentials: 'omit' })),
    ]);
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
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
  e.respondWith(caches.open(name).then(c => req.mode === 'navigate'
    ? offlineDocument.match(c, key, { online: self.navigator.onLine }) : c.match(key))
    .catch(() => null).then(hit => hit || fetch(req)));
});
`;
}

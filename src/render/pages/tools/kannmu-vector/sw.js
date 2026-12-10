import { formatDate } from '../../../../lib/format.js';
export default function renderPagesToolsKannmuVectorSwJs({ site } = {}) {
  return `// Generated at publish time. Cache a matching pair of documents and modules atomically.
const local = ["./app/app.js","./app/assets/appearance-canvas.mjs","./app/assets/appearance-panel.mjs","./app/assets/appearance.mjs","./app/assets/art.mjs","./app/assets/commands.mjs","./app/assets/exchange.mjs","./app/assets/flatten.mjs","./app/assets/geometry.mjs","./app/assets/gestures.mjs","./app/assets/install-192.png","./app/assets/install-512.png","./app/assets/model.mjs","./app/assets/outline.mjs","./app/assets/panels.mjs","./app/assets/polybool-2.0.11.mjs","./app/assets/polybool-LICENSE.txt","./app/assets/render.mjs","./app/assets/shape-handles.mjs","./app/assets/ui.mjs","./app/style.css","./manifest.webmanifest","./manifest.zh.webmanifest"];
const root = new URL('./', self.location.href);
const prefix = \`kannmu-offline:\${root.pathname}:\`;
const name = \`\${prefix}24cf730c6807669a:${formatDate(site.time, '%s')}\`;
const shared = [
  '../../js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}', '../shared/ui-sound.mjs', '../shared/tactile-voices.mjs',
  '../shared/boot.js?v=${site.asset_versions?.tool_boot_js ?? ''}', '../shared/runtime.js', '../shared/copy-feedback.mjs', '../shared/webmcp.mjs',
  '../shared/tool.css?v=${site.asset_versions?.tool_css ?? ''}', '../shared/tool-header.css?v=${site.asset_versions?.tool_header_css ?? ''}',
  '../shared/tool-guide.css', ${JSON.stringify(site.tool_icon_path ?? null) ?? ''},
  '../../css/locale-control.css?v=${site.asset_versions?.locale_control_css ?? ''}', '../../css/site-palette.css?v=${site.asset_versions?.site_palette ?? ''}',
  '../../css/readability.css?v=${site.asset_versions?.readability_css ?? ''}', '../../js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}',
  '../../js/site-chrome.js?v=${site.asset_versions?.site_chrome_js ?? ''}', '../../favicon.ico', '../../img/favicon_K.ico',
];
const pages = new Set(['./','./zh/'].map(p => new URL(p, root).href));
const urls = new Set([...local, ...shared].map(p => new URL(p, root).href));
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
  } else if (!urls.has(key)) return;
  e.respondWith(caches.open(name).then(c => c.match(key)).catch(() => null).then(hit => hit || fetch(req)));
});
`;
}

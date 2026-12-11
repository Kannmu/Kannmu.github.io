import { formatDate } from '../../../../lib/format.js';
export default function renderPagesToolsKannmuStashSwJs({ site } = {}) {
  return `// Generated at publish time. Cache a matching pair of documents and modules atomically.
const local = ["./app/app.js","./app/assets/app.mjs","./app/assets/archive.mjs","./app/assets/capture.mjs","./app/assets/detail.mjs","./app/assets/dom.mjs","./app/assets/edit-tools.mjs","./app/assets/image-canvas.mjs","./app/assets/image-editor.css","./app/assets/image-editor.mjs","./app/assets/image-state.mjs","./app/assets/install-192.png","./app/assets/install-512.png","./app/assets/model.mjs","./app/assets/store.mjs","./app/assets/timeline.mjs","./app/assets/webmcp.mjs","./app/style.css","./manifest.webmanifest","./manifest.zh.webmanifest","../shared/color-values.mjs","../shared/csv-export.mjs","../shared/dialog-events.mjs","../shared/document-text.mjs","../shared/document-word-output.mjs","../shared/file-intake.mjs","../shared/local-photo.mjs","../shared/qr-code.mjs","../shared/sha256.mjs","../shared/svg-render.mjs","../shared/table-format.mjs","../shared/text-clean.mjs","../shared/text-codec.mjs","../shared/toast.mjs","../shared/ui-sound.mjs","../../js/ui-sound.mjs","../../js/tactile-voices.mjs","../../js/browser-utils.mjs","../../js/copy-feedback.mjs","../../js/webmcp.mjs","../../js/csv-export.mjs","../../js/zip-store.mjs","../shared/url-tools.mjs","../shared/webmcp.mjs","../shared/zip-reader.mjs","../shared/zip-store.mjs"];
const root = new URL('./', self.location.href);
const prefix = \`kannmu-offline:\${root.pathname}:\`;
const name = \`\${prefix}40450613ca3a8c98:${formatDate(site.time, '%s')}\`;
const shared = [
  '../../js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}', '../../js/tactile-voices.mjs',
  '../shared/boot.js?v=${site.asset_versions?.tool_boot_js ?? ''}', '../shared/runtime.js', '../shared/copy-feedback.mjs',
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

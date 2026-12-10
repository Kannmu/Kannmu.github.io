export default function renderPagesToolsTextFileMergerSwJs({ site } = {}) {
  return `// Bump VERSION when the merger shell or an unversioned dependency changes.
const VERSION = 4;
const BASE = new URL('./', self.location.href);
const CACHE_PREFIX = \`kannmu-text-file-merger:\${BASE.pathname}:\`;
const PAGES = ['./', './zh/'].map((path) => new URL(path, BASE).href);
const ASSETS = [
  '../../js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}', '../shared/tactile-voices.mjs', '../shared/ui-sound.mjs',
  './style.css', './app.mjs', './merge.mjs', './sort.mjs', './viewer.mjs', './offline.mjs',
  './manifest.webmanifest', './icon-192.png', './icon-512.png',
  '../shared/runtime.js', '../shared/document-text.mjs', '../shared/document-word-output.mjs', '../shared/webmcp.mjs',
  '../shared/tool.css?v=${site.asset_versions?.tool_css ?? ''}',
  '../shared/tool-header.css?v=${site.asset_versions?.tool_header_css ?? ''}', '../shared/tool-guide.css',
  ${JSON.stringify(site.tool_icon_path ?? null) ?? ''},
  '../../css/readability.css?v=${site.asset_versions?.readability_css ?? ''}',
  '../../css/site-palette.css?v=${site.asset_versions?.site_palette ?? ''}',
  '../../css/locale-control.css?v=${site.asset_versions?.locale_control_css ?? ''}',
  '../../js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}',
  '../../js/site-chrome.js?v=${site.asset_versions?.site_chrome_js ?? ''}',
  '../../favicon.ico', '../../img/favicon_K.ico',
].map((path) => new URL(path, BASE).href);
const fingerprints = ASSETS.map((url) => new URL(url).searchParams.get('v')).filter(Boolean);
const CACHE = \`\${CACHE_PREFIX}\${VERSION}:\${fingerprints.join('.')}\`;
const SHELL = [...PAGES, ...ASSETS];
const pagePaths = new Set(PAGES);
const assetURLs = new Set(ASSETS);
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
  // SVG <use> requests may include a fragment identifying the symbol.
  url.hash = '';
  const key = url.origin + url.pathname;
  if (request.mode === 'navigate') {
    const page = key.replace(/\\/index\\.html$/, '/');
    const canonical = page === \`\${BASE.href}zh\` ? \`\${page}/\` : page;
    if (pagePaths.has(canonical)) event.respondWith(fromShell(canonical, request));
  } else if (assetURLs.has(url.href)) {
    // Match the fingerprint in the cached HTML so requests for another version do not get stale bytes.
    event.respondWith(fromShell(url.href, request));
  }
});
`;
}

import { versioned } from '../lib/asset-url.js';
import { escapeHtml } from '../lib/format.js';

// Use the URL the browser will actually import, including any page-specific mapping.
export function modulePreloads(urls) {
  return [...new Set(urls)].map(url =>
    `<link rel="modulepreload" href="${escapeHtml(url)}">`).join('\n');
}

export default function renderModuleFingerprintsHtml(_, { files = [], fingerprint, preload = false } = {}) {
  const imports = Object.fromEntries(files.map(file => [file, versioned(file, fingerprint)]));
  const map = JSON.stringify({ imports }).replaceAll('<', '\\u003c');
  const hints = preload ? modulePreloads(Object.values(imports)) : '';
  return `<script type="importmap">${map}</script>\n${hints}`;
}

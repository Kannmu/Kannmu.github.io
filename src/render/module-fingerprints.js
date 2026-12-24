import { versioned } from '../lib/asset-url.js';
import { escapeHtml } from '../lib/format.js';

// Use the URL the browser will actually import, including any page-specific mapping.
export function modulePreloads(urls) {
  return [...new Set(urls)].map(url =>
    `<link rel="modulepreload" href="${escapeHtml(url)}" media="(scripting: enabled)">`).join('\n');
}

export default function renderModuleFingerprintsHtml(_, { files = [], fingerprint, preload = false, startup } = {}) {
  const imports = Object.fromEntries(files.map(file => [file, versioned(file, fingerprint)]));
  if (startup) Object.assign(imports, startup.aliases);
  const map = JSON.stringify({ imports }).replaceAll('<', '\\u003c');
  const hints = modulePreloads(startup?.urls ?? (preload ? Object.values(imports) : []));
  if (!Object.keys(imports).length) return hints;
  return `<script type="importmap">${map}</script>\n${hints}`;
}

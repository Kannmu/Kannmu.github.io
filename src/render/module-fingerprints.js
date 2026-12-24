import { versioned } from '../lib/asset-url.js';
import { escapeHtml } from '../lib/format.js';

// Use the URL the browser will actually import, including any page-specific mapping.
export function modulePreloads(urls, { lowPriority = false } = {}) {
  const priority = lowPriority ? ' fetchpriority="low"' : '';
  return [...new Set(urls)].map(url =>
    `<link rel="modulepreload" href="${escapeHtml(url)}" media="(scripting: enabled)"${priority}>`).join('\n');
}

export default function renderModuleFingerprintsHtml(_, { files = [], fingerprint, preload = false, aliases } = {}) {
  const imports = Object.fromEntries(files.map(file => [file, versioned(file, fingerprint)]));
  if (aliases) Object.assign(imports, aliases);
  const map = JSON.stringify({ imports }).replaceAll('<', '\\u003c');
  const hints = preload ? modulePreloads(Object.values(imports)) : '';
  if (!Object.keys(imports).length) return hints;
  return `<script type="importmap">${map}</script>\n${hints}`;
}

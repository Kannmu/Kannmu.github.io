import { versioned } from '../lib/asset-url.js';
import { escapeHtml } from '../lib/format.js';

export default function renderModuleFingerprintsHtml(_, { files = [], fingerprint, preload = false } = {}) {
  const imports = Object.fromEntries(files.map(file => [file, versioned(file, fingerprint)]));
  const map = JSON.stringify({ imports }).replaceAll('<', '\\u003c');
  const hints = preload ? Object.values(imports).map(url =>
    `<link rel="modulepreload" href="${escapeHtml(url)}">`).join('\n') : '';
  return `<script type="importmap">${map}</script>\n${hints}`;
}

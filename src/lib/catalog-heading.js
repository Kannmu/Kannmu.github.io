import { directoryIllustration, registry } from './catalog-art/index.mjs';
const previews = import.meta.glob('../assets/catalog/*.webp', { eager: true, import: 'default' });

// Insert the same small catalog artwork in the first workspace heading at build time.
export function catalogHeading(html, section, id) {
  if (!Object.hasOwn(registry[section], id)) return html;
  const { preview, markup } = directoryIllustration(section, id);
  const attrs = `class="workspace-cover" aria-hidden="true" style="view-transition-name:catalog-cover-${id}"`;
  const cover = preview
    ? `<img ${attrs} src="${previews[`../assets/catalog/${preview}`].src}" alt="" width="160" height="96">`
    : `<svg ${attrs} viewBox="0 0 160 96" focusable="false">${markup}</svg>`;
  return html.replace(/<h1\b([^>]*)>/i, (_, attrs) => `<h1${attrs} style="view-transition-name:catalog-title-${id}">${cover}`);
}

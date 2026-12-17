import { catalogArtwork, workspacePreview } from './catalog-artwork.js';
import { registry } from './catalog-art/index.mjs';

// Insert the same small catalog artwork in the first workspace heading at build time.
export async function catalogHeading(html, section, id) {
  if (!Object.hasOwn(registry[section], id) || !/<h1\b/i.test(html)) return html;
  const { image, markup } = catalogArtwork(section, id);
  const attrs = `class="workspace-cover" aria-hidden="true" style="view-transition-name:catalog-cover-${id}"`;
  const cover = image
    ? `<img ${attrs} src="${await workspacePreview(image)}" alt="" width="160" height="96">`
    : `<svg ${attrs} viewBox="0 0 160 96" focusable="false">${markup}</svg>`;
  return html.replace(/<h1\b([^>]*)>/i, (_, attrs) => `<h1${attrs} style="view-transition-name:catalog-title-${id}">${cover}`);
}

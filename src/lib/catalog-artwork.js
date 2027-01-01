import { getImage } from 'astro:assets';
import { directoryIllustration } from './catalog-art/index.mjs';

const previews = import.meta.glob('../assets/catalog/*.webp', { eager: true, import: 'default' });

// Resolve Astro's fingerprint once for cards, workspace headings and install manifests.
export function catalogArtwork(section, id, projectPage) {
  const { motif, markup, preview } = directoryIllustration(section, id, projectPage);
  const image = preview && previews[`../assets/catalog/${preview}`];
  if (preview && !image) throw new Error(`Missing preview for ${section}/${id}: ${preview}`);
  return { motif, markup, image };
}

// At 1.8em an installed workspace only needs a small, high-DPI title image.
export async function workspacePreview(image) {
  return (await getImage({ src: image, width: 120, format: 'webp', quality: 80 })).src;
}

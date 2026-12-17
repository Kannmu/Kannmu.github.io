import { catalogArtwork, workspacePreview } from '../lib/catalog-artwork.js';
import { renderToolOfflineWorker } from '../lib/tool-offline-worker.js';

export default async function renderStudioWorker({ page, site }) {
  const app = new URL('./app/', new URL(page.url, site.url)).pathname;
  const files = site.static_files.map(({ path }) => path)
    .filter(path => path.startsWith(app)).sort();
  const { image } = catalogArtwork('tools', app.split('/')[2]);
  if (image) files.push(await workspacePreview(image));
  return renderToolOfflineWorker(site, files);
}

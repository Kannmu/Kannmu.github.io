import { renderToolOfflineWorker } from '../lib/tool-offline-worker.js';

export default function renderStudioWorker({ page, site }) {
  const app = new URL('./app/', new URL(page.url, site.url)).pathname;
  const files = site.static_files.map(({ path }) => path)
    .filter(path => path.startsWith(app)).sort();
  return renderToolOfflineWorker(site, [site.tool_icon_path, ...files]);
}

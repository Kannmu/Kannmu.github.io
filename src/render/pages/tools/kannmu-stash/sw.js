import { renderToolOfflineWorker } from '../../../../lib/tool-offline-worker.js';

export default function renderStashWorker({ site }) {
  const { modules, styles, icons } = site.data.stash_runtime;
  const assets = [
    ...[...modules, ...styles, icons].map(path => `${path}?v=${site.asset_versions.stash_runtime}`),
    './app/assets/install-192.png', './app/assets/install-512.png',
    ...['color-values.mjs', 'csv-export.mjs', 'document-text.mjs', 'document-word-output.mjs',
      'file-intake.mjs', 'local-photo.mjs', 'qr-code.mjs', 'sha256.mjs', 'table-format.mjs',
      'text-clean.mjs', 'text-codec.mjs', 'url-tools.mjs', 'zip-reader.mjs', 'zip-store.mjs']
      .map(file => `../shared/${file}`),
    '/js/csv-export.mjs', '/js/zip-store.mjs',
  ];
  return renderToolOfflineWorker(site, assets);
}

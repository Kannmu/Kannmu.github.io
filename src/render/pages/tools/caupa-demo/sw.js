import { renderToolOfflineWorker } from '../../../../lib/tool-offline-worker.js';

export default function caupaWorker({ site }) {
  const { modules, styles, icons } = site.data.caupa_runtime;
  const v = site.asset_versions;
  return renderToolOfflineWorker(site, [
    ...[...modules, ...styles, icons].map((path) => `${path}?v=${v.caupa_runtime}`),
    './app/assets/install-192.png',
    './app/assets/install-512.png',
    `/css/site-transitions.css?v=${v.site_transitions_css}`,
    `/js/catalog-search.mjs?v=${v.catalog_directory_js}`,
    `/js/article-search.mjs?v=${v.catalog_directory_js}`,
    `/js/sw-registration.js?v=${v.sw_registration_js}`,
  ]);
}

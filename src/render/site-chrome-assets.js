import renderLocaleControlAssetsHtml from './locale-control-assets.js';
import renderSiteThemeRuntimeHtml from './site-theme-runtime.js';
import renderSiteWebmcpHtml from './site-webmcp.js';
import { versioned } from '../lib/asset-url.js';

export default function renderSiteChromeAssetsHtml({ site, page }) {
  const versions = site.asset_versions;
  // Bundled games discover their offline shell by enumerating script[src] in the document.
  const eagerSearch = page?.game_id === 'kannmu-world';
  return `<link rel="stylesheet" href="${versioned('/css/site-transitions.css', versions.site_transitions_css)}">
<link rel="stylesheet" href="${versioned('/css/site-chrome.css', versions.site_chrome_css)}">
${renderLocaleControlAssetsHtml({ site })}
${renderSiteThemeRuntimeHtml({ site })}
${eagerSearch ? `<script data-cfasync="false" src="${versioned('/js/site-search.js', versions.site_search_js)}" type="module"></script>` : ''}
<script data-cfasync="false" src="${versioned('/js/site-prefetch.js', versions.site_prefetch_js)}" type="module"></script>
${renderSiteWebmcpHtml({ site })}`;
}

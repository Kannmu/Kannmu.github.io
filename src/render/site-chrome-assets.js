import renderLocaleControlAssetsHtml from './locale-control-assets.js';
import renderSiteThemeRuntimeHtml from './site-theme-runtime.js';
import renderSiteWebmcpHtml from './site-webmcp.js';
export default function renderSiteChromeAssetsHtml({ site } = {}) {
  return `<link rel="stylesheet" href="/css/site-transitions.css?v=${site.asset_versions?.site_transitions_css ?? ''}">
<link rel="stylesheet" href="/css/site-chrome.css?v=${site.asset_versions?.site_chrome_css ?? ''}">
${renderLocaleControlAssetsHtml({
  site,
})}
${renderSiteThemeRuntimeHtml({
  site,
})}
<script data-cfasync="false" src="/js/site-search.js?v=${site.asset_versions?.site_search_js ?? ''}" type="module"></script>
<script data-cfasync="false" src="/js/site-prefetch.js?v=${site.asset_versions?.site_prefetch_js ?? ''}" type="module"></script>
${renderSiteWebmcpHtml({
  site,
})}
`;
}

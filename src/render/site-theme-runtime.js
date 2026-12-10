export default function renderSiteThemeRuntimeHtml({ site } = {}) {
  return `<script src="/js/site-chrome.js?v=${site.asset_versions?.site_chrome_js ?? ''}" defer></script>
`;
}

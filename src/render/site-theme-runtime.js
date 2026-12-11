export default function renderSiteThemeRuntimeHtml({ site } = {}) {
  return `<script data-cfasync="false" type="module" src="/js/site-sound.mjs?v=${site.asset_versions?.site_sound_js ?? ''}"></script>
<script data-cfasync="false" src="/js/site-chrome.js?v=${site.asset_versions?.site_chrome_js ?? ''}" defer></script>
`;
}

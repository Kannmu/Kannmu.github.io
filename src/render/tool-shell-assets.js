import renderLocaleControlAssetsHtml from './locale-control-assets.js';
import renderSiteLocaleHtml from './site-locale.js';
import renderSiteThemeRuntimeHtml from './site-theme-runtime.js';
import renderSiteThemeHtml from './site-theme.js';
export default function renderToolShellAssetsHtml({ page, site } = {}, props = {}) {
  return `${renderSiteThemeHtml(
    {},
    {
      chrome_only: props.chrome_only,
      scheme: props.scheme,
    },
  )}
${props.shared_chrome ? '' : `${renderSiteThemeRuntimeHtml({site})}
<link rel="stylesheet" href="/tools/shared/tool-header.css?v=${site.asset_versions?.tool_header_css ?? ''}">
${renderLocaleControlAssetsHtml({site})}`}
${renderSiteLocaleHtml({page,site},{shared_chrome:props.shared_chrome})}
`;
}
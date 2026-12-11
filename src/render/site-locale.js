import renderSiteLocaleRuntimeJs from './site-locale-runtime.js';
import renderSiteWebmcpHtml from './site-webmcp.js';
export default function renderSiteLocaleHtml({ page, site } = {}, props = {}) {
  if (props.early) {
    return `<script data-cfasync="false" data-locale-endpoint="/site-locale"${page.noindex ? ' data-locale-fixed' : ''}>
${renderSiteLocaleRuntimeJs({})}
</script>`;
  }
  const browser = page.tool_offline || page.gym_id ? ' data-locale-browser' : '';
  const query = props.query ? ' data-locale-query' : page.noindex ? ' data-locale-fixed' : '';
  return `<script data-cfasync="false" defer src="/js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}" data-locale-endpoint="/site-locale"${browser}${query}></script>
${props.shared_chrome ? '' : renderSiteWebmcpHtml({site})}`;
}
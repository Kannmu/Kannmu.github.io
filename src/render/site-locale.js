import renderSiteLocaleRuntimeJs from './site-locale-runtime.js';
import renderSiteWebmcpHtml from './site-webmcp.js';
export default function renderSiteLocaleHtml({ page, site } = {}, props = {}) {
  return `${
    props.early
      ? `

<script data-locale-endpoint="/site-locale"${page.noindex ? ` data-locale-fixed` : ''}>
${renderSiteLocaleRuntimeJs({})}
</script>
`
      : `
<script defer src="/js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}" data-locale-endpoint="/site-locale"${page.tool_offline || page.gym_id ? ` data-locale-browser` : ''}${props.query ? ` data-locale-query` : page.noindex ? ` data-locale-fixed` : ''}></script>
${renderSiteWebmcpHtml({
  site,
})}
`
  }
`;
}

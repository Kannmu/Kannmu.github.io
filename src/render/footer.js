import renderSiteFooterHtml from './site-footer.js';
export default function renderFooterHtml({ document_lang, page, site } = {}, props = {}) {
  return `${renderSiteFooterHtml({
    document_lang,
    page,
    site,
  })}

${
  props.interactions !== false && page.site_interactions !== false
    ? `
<script data-cfasync="false" src="/js/site.js?v=${site.asset_versions?.site_js ?? ''}" defer></script>
`
    : ''
}
${
  page.academic_sync
    ? `
<script data-cfasync="false" src="/js/academic-sync.js?v=${site.asset_versions?.academic_sync_js ?? ''}" defer fetchpriority="low"></script>
`
    : ''
}
${
  site['service-worker']
    ? `
<script data-cfasync="false" src="/js/sw-registration.js?v=${site.asset_versions?.sw_registration_js ?? ''}" defer></script>
`
    : ''
}
`;
}

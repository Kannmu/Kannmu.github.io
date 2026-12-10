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
<script src="/js/site.js?v=${site.asset_versions?.site_js ?? ''}" defer></script>
`
    : ''
}
${
  page.academic_sync
    ? `
<script src="/js/academic-sync.js?v=${site.asset_versions?.academic_sync_js ?? ''}" defer fetchpriority="low"></script>
`
    : ''
}
${
  site['service-worker']
    ? `
<script src="/js/sw-registration.js" defer></script>
`
    : ''
}
`;
}

import renderSearchHtml from './search.js';
import renderSiteNavHtml from './site-nav.js';
export default function renderHeaderHtml({ document_lang, page, site } = {}, props = {}) {
  return `<a class="skip-link" href="#${props.main_id ?? ''}">${document_lang === 'zh-CN' ? `跳到正文` : `Skip to content`}</a>
${renderSiteNavHtml({
  document_lang,
  page,
  site,
})}
${renderSearchHtml({
  document_lang,
  site,
})}
`;
}

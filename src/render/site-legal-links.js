import renderUiIconHtml from './ui-icon.js';
import { fallback } from '../lib/format.js';
export default function renderSiteLegalLinksHtml({ page, site } = {}, props = {}) {
  let contact_route, footer_lang, footer_prefix, privacy_route;
  footer_prefix = '';
  footer_lang = fallback(page.lang, site.lang);
  if (footer_lang === 'zh-CN') {
    footer_prefix = '/zh';
  }
  privacy_route = String(footer_prefix ?? '') + '/privacy/';
  contact_route = String(footer_prefix ?? '') + '/contact/';
  return `${props.list ? `<li>` : ''}<a href="${privacy_route ?? ''}"${page.url === privacy_route ? ` aria-current="page"` : ''}>${renderUiIconHtml(
    {
      site,
    },
    {
      name: 'shield',
    },
  )}<span>${footer_prefix === '/zh' ? `隐私` : `Privacy`}</span></a>${props.list ? `</li>` : ''}
${props.list ? `<li>` : ''}<a href="${contact_route ?? ''}"${page.url === contact_route ? ` aria-current="page"` : ''}>${renderUiIconHtml(
    {
      site,
    },
    {
      name: 'mail',
    },
  )}<span>${footer_prefix === '/zh' ? `联系` : `Contact`}</span></a>${props.list ? `</li>` : ''}
`;
}

import { inlineScript } from '../lib/inline-script.js';
import runtime from '../../public/js/site-locale.js?raw';
import renderSiteWebmcpHtml from './site-webmcp.js';

const endpoint = ' data-locale-endpoint="/site-locale"';
const early = inlineScript(runtime, endpoint);
const fixed = inlineScript(runtime, endpoint + ' data-locale-fixed');

export default function renderSiteLocaleHtml({ page, site } = {}, props = {}) {
  if (props.early) return page.noindex ? fixed : early;
  const browser = page.tool_offline || page.gym_id ? ' data-locale-browser' : '';
  const query = props.query ? ' data-locale-query' : page.noindex ? ' data-locale-fixed' : '';
  return `<script data-cfasync="false" defer src="/js/site-locale.js?v=${site.asset_versions?.site_locale_js ?? ''}" data-locale-endpoint="/site-locale"${browser}${query}></script>
${props.shared_chrome ? '' : renderSiteWebmcpHtml({site})}`;
}
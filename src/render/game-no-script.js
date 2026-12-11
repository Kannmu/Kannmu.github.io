import { escapeHtml } from '../lib/format.js';
export default function renderGameNoScriptHtml({page,site}={},props={}) {
  const lang=page.lang==='zh-CN'?'zh-CN':'en';
  const copy=site.data?.game_interfaces?.[page.game_id]?.[lang] ?? page.description;
  const title=props.heading ?? page.title;
  return `<noscript><div class="kt-editorial tool-fallback"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(copy)}</p></div></noscript>`;
}

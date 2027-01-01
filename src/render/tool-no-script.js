import renderToolGuideHtml from './tool-guide.js';
import { escapeHtml, fallback } from '../lib/format.js';
export default function renderToolNoScriptHtml({ page, site } = {}, props = {}) {
  let fallback_base, fallback_copy, fallback_entry, fallback_lang, fallback_machine;
  let output = '';
  fallback_lang = fallback(page.lang, 'en');
  fallback_copy = site.data?.tool_interfaces?.[page.tool_id]?.[fallback_lang];
  if (fallback_copy || props.force) {
    fallback_entry = ((site.data?.tools?.tools ?? []).concat(site.data?.tools?.unlisted ?? []) ?? []).filter(
      (item) => item?.id === page.tool_id,
    )?.[0];
    fallback_base = String('/tools/' + String(page.tool_id ?? '')) + '/';
    fallback_machine = fallback_entry?.machine;
    output += `<noscript>
  ${props.hide ? `<style>${props.hide ?? ''} { display: none !important; }</style>` : ''}
  <${props.landmark ? `main` : `div`} class="kt-editorial tool-fallback" data-tool-fallback>
    ${props.heading ? `<h1>${escapeHtml(props.heading)}</h1>` : ''}
    <p>${escapeHtml(fallback(fallback_copy, page.description))}</p>
    ${
      props.guide
        ? `${renderToolGuideHtml(
            {
              page,
              site,
            },
            {
              tool_id: page.tool_id,
              lang: fallback_lang,
            },
          )}`
        : ''
    }
    ${
      fallback_machine?.context || fallback_machine?.overview || fallback_machine?.data
        ? `
    <ul>
      ${fallback_machine?.context ? `<li><a href="${escapeHtml(String(fallback_base ?? '') + String(fallback_machine?.context ?? ''))}">${fallback_lang === 'zh-CN' ? `数据字段与用法` : `Data fields and how to use them`}</a></li>` : ''}
      ${fallback_machine?.overview ? `<li><a href="${escapeHtml(String(fallback_base ?? '') + String(fallback_machine?.overview ?? ''))}">${fallback_lang === 'zh-CN' ? `数据摘要（JSON）` : `Data summary (JSON)`}</a></li>` : ''}
      ${fallback_machine?.data ? `<li><a href="${escapeHtml(String(fallback_base ?? '') + String(fallback_machine?.data ?? ''))}">${fallback_lang === 'zh-CN' ? `完整数据文件` : `Full data file`}</a></li>` : ''}
    </ul>
    `
        : ''
    }
  </${props.landmark ? `main` : `div`}>
</noscript>`;
  }
  return output;
}

import { localizedPages } from '../../lib/localized-pages.js';
import panelKey from '../panel-key.js';
import renderDatasetJsonldHtml from '../dataset-jsonld.js';
import renderToolGuideHtml from '../tool-guide.js';
import { entriesOf, escapeHtml, fallback, sizeOf, sliceFrom } from '../../lib/format.js';
import { projectNotes } from '../../lib/project-notes.js';

export default function renderResearchToolHtml({ page, site } = {}, props = {}) {
  let research_base,
    research_catalog,
    research_citation_label,
    research_css_path,
    research_data_label,
    research_data_path,
    research_default_ids,
    research_default_related,
    research_id,
    research_lang,
    research_license_scheme,
    research_license_url,
    research_related_copy,
    research_related_ids,
    research_related_items,
    research_related_label,
    research_related_page,
    research_related_tool,
    research_snapshot,
    research_source_items,
    research_source_scheme,
    research_source_url,
  research_source_urls,
    research_license_urls,
    research_sources_label,
    research_updated,
    research_updated_label;
  let output = '';
  research_id = page.tool_id;
  research_lang = fallback(page.lang, 'en');
  research_snapshot = site.data?.research?.[research_id];
  research_base = String('/tools/' + String(research_id ?? '')) + '/';
  research_data_path = String(research_base ?? '') + 'data.json';
  research_css_path = '/tools/shared/research.css';
  research_updated = String(research_snapshot?.updated_at ?? '').trim();
  research_updated_label = 'Snapshot updated';
  research_sources_label = 'Data sources';
  research_related_label = 'Related tools';
  research_data_label = 'Dataset (JSON)';
  research_citation_label = 'How to use and cite the data';
  if (research_lang === 'zh-CN') {
    research_updated_label = '快照更新';
    research_sources_label = '数据来源';
    research_related_label = '相关工具';
    research_data_label = '数据集（JSON）';
    research_citation_label = '数据用法与引用说明';
  }
  research_catalog = (site.data?.tools?.tools ?? []).filter((item) => item?.group === 'research');
  switch (research_id) {
    case 'oa-journal-finder':
      research_default_related = 'journal-apc-compare,journal-output-trends';
      break;
    case 'journal-apc-compare':
      research_default_related = 'oa-journal-finder,journal-output-trends';
      break;
    case 'conference-proceedings':
      research_default_related = 'paper-status-lookup,oa-journal-finder';
      break;
    case 'journal-output-trends':
      research_default_related = 'oa-journal-finder,journal-apc-compare';
      break;
    case 'paper-status-lookup':
      research_default_related = 'conference-proceedings,oa-journal-finder';
  }
  research_default_ids = String(research_default_related ?? '')
    .split(',')
    .filter(Boolean);
  research_related_ids = [...new Set(fallback(page.related, research_default_ids))];
  research_related_items = '';
  const items1 = entriesOf(research_related_ids);
  for (const research_related_id of items1) {
    if (research_related_id === research_id) {
      continue;
    }
    research_related_tool = research_catalog?.find(item => item.id === research_related_id);
    if (!research_related_tool) continue;
    research_related_page = localizedPages(site, { tool_id: research_related_id }).find(item => item.lang === research_lang);
    if (!research_related_page || research_related_page.noindex) continue;
    research_related_copy = site.data?.tool_editorial_en?.[research_related_id];
    if (research_lang === 'zh-CN') {
      research_related_copy = research_related_copy?.zh;
    }
    research_related_items += `<li><a href="${escapeHtml(research_related_page?.url)}">${escapeHtml(fallback(research_related_copy?.name, research_related_tool?.name))}</a></li>`;
  }
  output += `
${!(page.tool_css === research_css_path) ? `<link rel="stylesheet" href="${escapeHtml(research_css_path)}">` : ''}
<div class="research-tool">
  <header class="kt-title research-heading">
    <h1>${escapeHtml(page.title)}</h1>
    ${
      site.data?.tool_guides?.[research_id]
        ? `
      ${renderToolGuideHtml({
        page,
        site,
      })}
    `
        : page.research_intro
          ? `
      <p>${escapeHtml(page.research_intro)}</p>
    `
          : ''
    }
    ${research_updated !== '' ? `<p class="research-fine">${research_updated_label ?? ''}: <time datetime="${escapeHtml(research_updated)}">${escapeHtml(sliceFrom(research_updated, 0, 10))} UTC</time></p>` : ''}
  </header>

  ${props.body ?? ''}
  ${projectNotes({ page, site })}

  <details class="research-meta">${panelKey({site},{icon:'book-open',label:research_sources_label})}`;
  research_source_urls = ''.split(',').filter(Boolean);
  research_license_urls = ''.split(',').filter(Boolean);
  research_source_items = '';
  const items2 = entriesOf(research_snapshot?.sources);
  for (const research_source of items2) {
    research_source_url = String(research_source?.url ?? '').trim();
    research_source_scheme = sliceFrom(research_source_url, 0, 8);
    if (research_source_scheme === 'https://' && sizeOf(research_source_url) > 8) {
      research_source_urls = [...(research_source_urls ?? []), research_source_url];
      research_license_url = String(research_source?.license_url ?? '').trim();
      research_license_scheme = sliceFrom(research_license_url, 0, 8);
      if (research_license_scheme === 'https://' && sizeOf(research_license_url) > 8) {
        research_license_urls = [...(research_license_urls ?? []), research_license_url];
      }
      research_source_items += `<li>
            <a href="${escapeHtml(research_source_url)}">${escapeHtml(research_source?.name)}</a>
            ${
              research_source?.license
                ? `
            <span class="research-fine">(${research_license_scheme === 'https://' && sizeOf(research_license_url) > 8 ? `<a href="${escapeHtml(research_license_url)}">${escapeHtml(research_source?.license)}</a>` : `${escapeHtml(research_source?.license)}`})</span>
            `
                : ''
            }
          </li>`;
    }
  }
  output += `
    ${research_source_items !== '' ? `<ul class="research-source-list">${research_source_items ?? ''}</ul>` : ''}
    <ul class="research-links" role="list">
      <li><a href="${escapeHtml(research_data_path)}">${research_data_label ?? ''}</a></li>
      <li><a href="${escapeHtml(String(research_base ?? '') + 'llms.txt')}">${research_citation_label ?? ''}</a></li>
    </ul>
  </details>

  ${
    research_related_items !== ''
      ? `
  <nav class="research-meta" aria-labelledby="research-related-heading">
    <h2 id="research-related-heading">${research_related_label ?? ''}</h2>
    <ul class="research-links" role="list">${research_related_items ?? ''}</ul>
  </nav>
  `
      : ''
  }
</div>
${
  research_snapshot
    ? `
${renderDatasetJsonldHtml(
  {
    page,
    site,
  },
  {
    data_path: research_data_path,
    identifier: research_id,
    date_modified: research_updated,
    sources: research_source_urls,
    license_url: research_license_urls[0] ?? '',
  },
)}
`
    : ''
}
`;
  return output;
}

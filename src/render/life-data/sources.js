import { entriesOf, escapeHtml, fallback, sizeOf, sliceFrom } from '../../lib/format.js';
export default function renderLifeDataSourcesHtml({ page } = {}, props = {}) {
  let output = '';
  let life_as_of,
    life_base,
    life_date_label,
    life_id,
    life_items,
    life_license,
    life_license_label,
    life_license_scheme,
    life_license_url,
    life_scheme,
    life_snapshot,
    life_sources_heading,
    life_url;
  life_snapshot = props.snapshot;
  if (life_snapshot) {
    life_id = fallback(page.tool_id, life_snapshot?.id);
    life_base = String('/tools/' + String(life_id ?? '')) + '/';
    life_as_of = String(life_snapshot?.as_of ?? '').trim();
    life_sources_heading = 'Data sources';
    life_date_label = 'Data reference date';
    life_license_label = 'License';
    if (page.lang === 'zh-CN') {
      life_sources_heading = '数据来源';
      life_date_label = '数据基准日';
      life_license_label = '许可';
    }
    life_items = '';
    const items1 = entriesOf(life_snapshot?.sources);
    for (const life_source of items1) {
      life_url = String(life_source?.url ?? '').trim();
      life_scheme = sliceFrom(life_url, 0, 8);
      if (life_scheme === 'https://' && sizeOf(life_url) > 8) {
        life_license = String(life_source?.license ?? '').trim();
        life_license_url = String(life_source?.license_url ?? '').trim();
        life_license_scheme = sliceFrom(life_license_url, 0, 8);
        life_items += `<li>
      <a href="${escapeHtml(life_url)}">${escapeHtml(fallback(life_source?.name, life_url))}</a>
      ${
        life_license_scheme === 'https://' && sizeOf(life_license_url) > 8
          ? `
      <span class="life-license">(<a href="${escapeHtml(life_license_url)}">${escapeHtml(fallback(life_license, life_license_label))}</a>)</span>
      `
          : life_license !== ''
            ? `
      <span class="life-license">(${escapeHtml(life_license)})</span>
      `
            : ''
      }
    </li>`;
      }
    }
    output += `
<section class="life-sources" aria-labelledby="life-sources-heading">
  <h2 id="life-sources-heading">${life_sources_heading ?? ''}</h2>
  ${
    life_as_of !== ''
      ? `
  <p class="life-as-of">${life_date_label ?? ''}: <time datetime="${escapeHtml(life_as_of)}">${escapeHtml(life_as_of)}</time></p>
  `
      : ''
  }
  ${
    life_items !== ''
      ? `
  <ul class="life-source-list">${life_items ?? ''}</ul>
  `
      : ''
  }
  <ul class="life-links" role="list">
    <li><a href="${escapeHtml(String(life_base ?? '') + 'data.json')}">data.json</a></li>
    <li><a href="${escapeHtml(String(life_base ?? '') + 'llms.txt')}">llms.txt</a></li>
  </ul>
</section>`;
  }
  return output + `
`;
}

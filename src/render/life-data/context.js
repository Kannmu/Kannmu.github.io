import { entriesOf, escapeHtml, fallback, sizeOf, sliceFrom } from '../../lib/format.js';
export default function renderLifeDataContextTxt({ page, site } = {}, props = {}) {
  let life_as_of, life_base, life_id, life_name, life_scheme, life_snapshot, life_source_lines, life_url, life_zh;
  life_snapshot = props.snapshot;
  life_id = fallback(page.tool_id, life_snapshot?.id);
  life_base = String('/tools/' + String(life_id ?? '')) + '/';
  life_as_of = String(life_snapshot?.as_of ?? '').trim();
  life_zh = false;
  if (page.lang === 'zh-CN') {
    life_zh = true;
  }
  life_source_lines = '';
  const items1 = entriesOf(life_snapshot?.sources);
  for (const life_source of items1) {
    life_url = String(life_source?.url ?? '').trim();
    life_scheme = sliceFrom(life_url, 0, 8);
    if (life_scheme === 'https://' && sizeOf(life_url) > 8) {
      life_name = escapeHtml(
        String(fallback(life_source?.name, life_url) ?? '')
          .trim()
          .replace(/\s+/g, ' '),
      );
      life_source_lines += `- [${String(String(String(life_name ?? '').replaceAll('[', '&#91;') ?? '').replaceAll(']', '&#93;') ?? '').replaceAll('\\', '&#92;') ?? ''}](<${String(String(String(String(String(life_url ?? '').replace(/[\r\n]/g, '') ?? '').replaceAll(' ', '%20') ?? '').replaceAll('<', '%3C') ?? '').replaceAll('>', '%3E') ?? '').replaceAll('\\', '%5C') ?? ''}>)
    `;
    }
  }
  return `# ${escapeHtml(
    String(page.title ?? '')
      .trim()
      .replace(/\s+/g, ' '),
  )}

${escapeHtml(
  String(page.description ?? '')
    .trim()
    .replace(/\s+/g, ' '),
)}

${
  life_as_of !== ''
    ? `${life_zh ? `数据基准日` : `Data reference date`}: ${escapeHtml(life_as_of)}

`
    : ''
}## ${life_zh ? `页面与数据` : `Pages and data`}

- [English](${new URL(life_base ?? '', site.url).href})
- [简体中文](${new URL(String(life_base ?? '') + 'zh/', site.url).href})
- [data.json](${new URL(String(life_base ?? '') + 'data.json', site.url).href})

${
  page.dataset_summary && page.dataset_summary !== ''
    ? `## ${life_zh ? `数据方法` : `Method`}

${escapeHtml(
  String(page.dataset_summary ?? '')
    .trim()
    .replace(/\s+/g, ' '),
)}

`
    : ''
}${
    life_source_lines !== ''
      ? `## ${life_zh ? `数据来源` : `Sources`}

${String(life_source_lines ?? '').trim() ?? ''}
`
      : ''
  }`;
}

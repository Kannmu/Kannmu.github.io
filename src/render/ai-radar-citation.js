import { entriesOf, escapeHtml, fallback, sizeOf, sliceFrom } from '../lib/format.js';
export default function renderAiRadarCitationTxt({ page, site } = {}) {
  let radar_citation_base,
    radar_citation_config,
    radar_citation_copy,
    radar_citation_snapshot,
    radar_ref_http,
    radar_ref_name,
    radar_ref_prefix,
    radar_ref_url;
  let output = '';
  radar_citation_config = site.data?.ai_radar_tools?.[page.tool_id];
  radar_citation_snapshot = site.data?.ai_radar?.[page.tool_id];
  radar_citation_copy = radar_citation_config?.en;
  radar_citation_base = String('/tools/' + String(page.tool_id ?? '')) + '/';
  output += `# ${escapeHtml(String(radar_citation_copy?.title ?? '').replace(/[\r\n]/g, ''))}

> ${escapeHtml(String(radar_citation_copy?.description ?? '').replace(/[\r\n]/g, ''))}

${
  radar_citation_snapshot?.updated_at
    ? `Data updated (UTC): ${escapeHtml(radar_citation_snapshot?.updated_at)}
`
    : ''
}
## Views

- [English tool](${new URL(radar_citation_base ?? '', site.url).href})
- [简体中文工具](${new URL(String(radar_citation_base ?? '') + 'zh/', site.url).href})
- [JSON snapshot](${new URL(String(radar_citation_base ?? '') + 'data.json', site.url).href})

## Method

${escapeHtml(String(radar_citation_copy?.method ?? '').replace(/[\r\n]/g, ''))}

## Cite the data

When citing a value, include the snapshot time from \`updated_at\` and the source URL. Use \`metrics\` for the summary values, \`chart\` for the plotted points, and \`rows[].cells\` for the table values in the JSON file. When available, \`rows[].url\` links to the original item for that row.

`;
  const items1 = entriesOf(radar_citation_config?.columns);
  for (const radar_field of items1) {
    output += `- \`${escapeHtml(radar_field?.key)}\` (${escapeHtml(radar_field?.type)}): ${escapeHtml(String(fallback(radar_citation_copy?.columns?.[radar_field?.key], radar_field?.key) ?? '').replace(/[\r\n]/g, ''))}
`;
  }
  output += `
`;
  if (sizeOf(radar_citation_snapshot?.sources) > 0) {
    output += `## Sources

`;
    const items2 = entriesOf(radar_citation_snapshot?.sources);
    for (const radar_ref of items2) {
      radar_ref_url = String(radar_ref?.url ?? '').trim();
      radar_ref_prefix = sliceFrom(String(radar_ref_url ?? '').toLowerCase(), 0, 8);
      radar_ref_http = sliceFrom(radar_ref_prefix, 0, 7);
      radar_ref_name = String(
        String(
          escapeHtml(String(radar_ref?.name ?? '').replace(/[\r\n]/g, '')).replaceAll('[', '&#91;') ?? '',
        ).replaceAll(']', '&#93;') ?? '',
      ).replaceAll('`', '&#96;');
      output += `${
        radar_ref_prefix === 'https://' || radar_ref_http === 'http://'
          ? `- [${radar_ref_name ?? ''}](<${String(String(String(String(String(radar_ref_url ?? '').replace(/[\r\n]/g, '') ?? '').replaceAll(' ', '%20') ?? '').replaceAll('<', '%3C') ?? '').replaceAll('>', '%3E') ?? '').replaceAll('\\', '%5C') ?? ''}>)
`
          : `- ${radar_ref_name ?? ''}
`
      }`;
    }
  }
  return output;
}

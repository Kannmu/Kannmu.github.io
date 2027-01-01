import queryValues from './tool-query-values.js';
import { entriesOf, fallback, sizeOf } from '../lib/format.js';
export default function renderToolQueryContextTxt({ page, site } = {}, props = {}) {
  let query_archive_count,
    query_base,
    query_count,
    query_data,
    query_date,
    query_id,
    query_live_count,
    query_radar,
    query_schema,
    query_spec,
    query_static,
    query_tool,
    query_unit;
  let output = '';
  ({
    query_archive_count,
    query_base,
    query_count,
    query_data,
    query_date,
    query_id,
    query_live_count,
    query_schema,
    query_spec,
    query_static,
    query_tool,
    query_unit,
  } = queryValues(
    {
      page,
      site,
    },
    {
      id: props.id,
    },
  ));
  output += `

## Query contract

- ${fallback(query_spec?.date_label, 'Snapshot') ?? ''} (UTC): ${fallback(query_date, 'unknown') ?? ''}.
- Data schema version: ${query_schema ?? ''}.
- Record count: ${query_count ?? ''} (unit: ${query_unit ?? ''}).
- Upstream license/reuse: ${query_spec?.license ?? ''}
- Query parameters (in code): ${query_spec?.filter ?? ''}. The [full JSON](${new URL(String(query_base ?? '') + String(query_tool?.machine?.data ?? ''), site.url).href}) is a static download; URL query strings do not filter it. Parse the JSON and apply these filters locally.
`;
  if (query_spec?.source === 'ai_radar') {
    query_radar = site.data?.ai_radar_tools?.[query_id];
    output += `- Interactive page URL parameters: \`q\` searches, \`sort\` selects a column, \`dir\` is \`asc\` or \`desc\``;
    if (sizeOf(query_radar?.filters) > 0) {
      output += `, and `;
      const items1 = entriesOf(query_radar?.filters);
      for (const [index1, facet] of items1.entries()) {
        const loop1 = {
          index0: index1,
          index: index1 + 1,
          first: index1 === 0,
          last: index1 === items1.length - 1,
        };
        output += `\`f.${fallback(facet?.key, facet) ?? ''}\`${!loop1.last ? `, ` : ''}`;
      }
      output += ` select exact facet values`;
    }
    output += `.
`;
  } else
    output += query_spec?.url_params
      ? `- Interactive page URL parameters: ${query_spec?.url_params ?? ''}
`
      : `- Interactive page URL parameters: no query-string filters.
`;
  if (query_spec?.browser_actions) {
    output += `- Open the tool page in a browser that supports WebMCP to use these actions: `;
    const items2 = entriesOf(query_spec?.browser_actions);
    for (const [index2, action] of items2.entries()) {
      const loop2 = {
        index0: index2,
        index: index2 + 1,
        first: index2 === 0,
        last: index2 === items2.length - 1,
      };
      output += `\`${action ?? ''}\`${!loop2.last ? `, ` : ''}`;
    }
    output += `.
`;
  }
  output += `${
    query_tool?.machine?.overview
      ? `- [Summary JSON](${new URL(String(query_base ?? '') + String(query_tool?.machine?.overview ?? ''), site.url).href}): aggregates, filter values and representative items without loading the complete dataset.
`
      : ''
  }- Zero vs unknown: ${query_spec?.missing ?? ''}
`;
  return output;
}

import values from './game-query-values.js';
import { entriesOf, fallback } from '../lib/format.js';

export default function renderGameQueryContextTxt({ page, site } = {}, props = {}) {
  const { id, game, spec, data, snapshot, date, count, schema, unit } = values(
    { page, site }, { id: props.id },
  );
  const base = `/games/${id}/`;
  const dataUrl = new URL(base + (game?.machine?.data ?? ''), site.url).href;
  let output = `

## Game data

- ${fallback(spec?.date_label, 'Snapshot')} (UTC): ${date ?? 'unknown'}.
- Data schema version: ${schema ?? 'unknown'}.
- Record count: ${count ?? 'unknown'} (unit: ${unit}).
- Upstream license/reuse: ${spec?.license ?? 'Not stated'}.
- Query parameters (in code): ${spec?.filter ?? 'No dataset filter'}; the static file is not filtered by URL query parameters.
- Interactive page URL parameters: ${spec?.url_params ?? 'no query-string filters'}.
- [Game data JSON](${dataUrl}): parse locally and apply the listed filters.
`;
  if (spec?.browser_actions?.length) {
    output += `- WebMCP (in supported browsers): ${entriesOf(spec.browser_actions).map(action => `\`${action}\``).join(', ')}.\n`;
  }
  if (game?.machine?.overview) {
    output += `- [Game summary JSON](${new URL(base + game.machine.overview, site.url).href}): compact aggregates, filters and representative records.\n`;
  }
  output += `- Zero vs unknown: ${spec?.missing ?? 'No matching result means no record matches the requested filters.'}\n`;
  if (snapshot?.snapshot_utc && !output.includes(snapshot.snapshot_utc)) {
    output += `- Summary snapshot (UTC): ${snapshot.snapshot_utc}.\n`;
  }
  if (data && spec?.source === 'research') {
    output += `- Aggregates: ${JSON.stringify(data.aggregates ?? {})}.\n`;
  }
  return output;
}

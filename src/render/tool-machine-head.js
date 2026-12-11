import { escapeHtml } from '../lib/format.js';
export default function renderToolMachineHeadHtml({ page, site } = {}) {
  let machine, machine_base, machine_entry, machine_updated;
  let output = '';
  machine_entry = ((site.data?.tools?.tools ?? []).concat(site.data?.tools?.unlisted ?? []) ?? []).filter(
    (item) => item?.id === page.tool_id,
  )?.[0];
  machine_base = String('/tools/' + String(page.tool_id ?? '')) + '/';
  machine = machine_entry?.machine;
  output += `${machine?.context ? `<link rel="alternate" type="text/plain" title="Machine reference" href="${escapeHtml(new URL(String(machine_base ?? '') + String(machine?.context ?? ''), site.url).href)}">` : ''}${machine?.overview ? `<link rel="alternate" type="application/json" title="Data summary" href="${escapeHtml(new URL(String(machine_base ?? '') + String(machine?.overview ?? ''), site.url).href)}">` : ''}${machine?.data ? `<link rel="alternate" type="application/json" title="Full data" href="${escapeHtml(new URL(String(machine_base ?? '') + String(machine?.data ?? ''), site.url).href)}">` : ''}${machine?.csv ? `<link rel="alternate" type="text/csv" title="Data CSV" href="${escapeHtml(new URL(String(machine_base ?? '') + String(machine?.csv ?? ''), site.url).href)}">` : ''}`;
  machine_updated = site.data?.tool_updates?.[page.tool_id];
  output += `${machine_updated ? `<meta property="article:modified_time" content="${escapeHtml(machine_updated)}">` : ''}
`;
  return output;
}

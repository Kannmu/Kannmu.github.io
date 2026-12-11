import { entriesOf } from '../lib/format.js';
export default function renderModuleFingerprintsHtml({} = {}, props = {}) {
  let module_url;
  let output = '';
  output += `
<script type="importmap">{"imports":{`;
  const items1 = entriesOf(props.files);
  for (const [index1, file] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    module_url = file;
    output += `${JSON.stringify(module_url ?? null) ?? ''}:${JSON.stringify(String(String(module_url ?? '') + '?v=') + String(props.fingerprint ?? '')) ?? ''}${!loop1.last ? `,` : ''}`;
  }
  output += `}}</script>
`;
  return output;
}

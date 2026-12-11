import { entriesOf, escapeHtml } from '../../lib/format.js';
export default function renderResearchOaJournalPreviewLabelHtml({} = {}, props = {}) {
  let jf_display_label, jf_pair;
  jf_display_label = '';
  const items1 = entriesOf(props.labels);
  for (const jf_entry of items1) {
    jf_pair = String(jf_entry ?? '')
      .split('|')
      .filter(Boolean);
    if (jf_pair?.[0] === props.value) {
      jf_display_label = jf_pair?.[1];
      break;
    }
  }
  return `${jf_display_label !== '' ? `${escapeHtml(jf_display_label)}` : `<span lang="en">${escapeHtml(props.value)}</span>`}`;
}

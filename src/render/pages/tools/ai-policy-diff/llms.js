import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, sliceFrom } from '../../../../lib/format.js';
export default function renderPagesToolsAiPolicyDiffLlmsTxt({ page, site } = {}) {
  let feed, home, provider;
  let output = '';
  feed = site.data?.ai_policy_diff;
  home = new URL('/tools/ai-policy-diff/', site.url).href;
  output += `# AI Policy & Prompt Diff

> Date-stamped changes to AI privacy policies, terms of service, API deprecations, and publicly released system prompts. The original-language redlines and first-party citations are available in both interfaces.

- [English timeline](${home ?? ''})
- [简体中文](${new URL('/tools/ai-policy-diff/zh/', site.url).href})
- [Change history JSON](${new URL('/tools/ai-policy-diff/data.json', site.url).href})

## Dates and evidence

- Changes are checked every ${feed?.cadenceHours ?? ''} hours. A document's \`snapshotAt\` dates its last saved text, including its initial baseline.
- \`official-history\` compares two first-party versions. Its \`observedAt\` is the newer vendor version date (YYYY-MM-DD). \`observed\` records when the collector first saw changed text (UTC).
- \`hunks\` contain normalized text with two surrounding lines where present. \`oldNumber\` and \`newNumber\` count normalized document lines. \`add\` and \`remove\` identify changed text; \`context\` is unchanged text.
- \`summaryMethod\`: \`editorial\` is a verified archive summary, \`diff\` is derived directly from the line diff, and \`ai\` is an optional generated summary. Cite the first-party versions and stable change links for claims.

## Recent changes

`;
  const items1 = entriesOf(feed?.events).slice(0, 30);
  for (const event of items1) {
    output += `- [${sliceFrom(event?.observedAt, 0, 10) ?? ''}: ${String(String(String(event?.summary?.en ?? '').replace(/[\r\n]/g, '') ?? '').replaceAll('[', '(') ?? '').replaceAll(']', ')') ?? ''}](${home ?? ''}#${event?.id ?? ''}), ${event?.kind ?? ''}. [Official text](${event?.sourceUrl ?? ''})${event?.previousSourceUrl ? `, [previous version](${event?.previousSourceUrl ?? ''})` : ''}.
`;
  }
  output += `
## Monitored documents

`;
  const items2 = entriesOf(feed?.documents);
  for (const doc of items2) {
    provider = (feed?.providers ?? []).filter((item) => item?.id === doc?.providerId)?.[0];
    output += `- [${provider?.name ?? ''}: ${doc?.title?.en ?? ''}](${doc?.url ?? ''})${doc?.snapshotAt ? `, saved ${sliceFrom(doc?.snapshotAt, 0, 10) ?? ''}` : ''}.
`;
  }
  output += `

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-policy-diff',
  },
)}
`;
  return output;
}

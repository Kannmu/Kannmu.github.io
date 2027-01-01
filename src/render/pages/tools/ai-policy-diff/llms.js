import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, sliceFrom } from '../../../../lib/format.js';
export default function renderPagesToolsAiPolicyDiffLlmsTxt({ page, site } = {}) {
  let feed, home, provider;
  let output = '';
  feed = site.data?.ai_policy_diff;
  home = new URL('/tools/ai-policy-diff/', site.url).href;
  output += `# AI Policy & Prompt Diff

> Track changes to selected public AI privacy policies, terms of service, API deprecation notices, and system prompts. Both interfaces show the changes in the source language and link to the publisher.

- [English timeline](${home ?? ''})
- [简体中文](${new URL('/tools/ai-policy-diff/zh/', site.url).href})
- [Change history JSON](${new URL('/tools/ai-policy-diff/data.json', site.url).href})

## Dates and evidence

- The collector checks for changes every ${feed?.cadenceHours ?? ''} hours. A document's \`snapshotAt\` gives the date of the last saved text, including the first copy used for later comparisons.
- \`official-history\` compares two versions from the publisher. Its \`observedAt\` is the publisher's date for the newer version (YYYY-MM-DD). For \`observed\`, this field gives the UTC time when the collector first saw the change. Check the official source for any effective date.
- \`hunks\` show normalized text with two surrounding lines where available. \`oldNumber\` and \`newNumber\` give line numbers in the normalized versions. \`add\` marks an added line, \`remove\` marks a removed line, and \`context\` marks an unchanged line.
- In \`summaryMethod\`, \`editorial\` is a verified archive summary, \`diff\` is based directly on the changed lines, and \`ai\` is an optional generated summary. Cite the publisher's versions and use the stable link to identify the change record.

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

import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf } from '../../../../lib/format.js';
export default function renderPagesToolsAiPricesLlmsTxt({ page, site } = {}) {
  let p;
  let output = '';
  p = site.data?.ai_prices;
  output += `# AI Subscription Prices

> Compare regular individual subscriptions for Google Gemini, Anthropic Claude and OpenAI ChatGPT, including Go, Plus, and Pro tiers. Latest full snapshot: ${p?.checkedAt ?? ''}.

## Views

- [English price comparison](${new URL('/tools/ai-prices/', site.url).href})
- [简体中文价格对比](${new URL('/tools/ai-prices/zh/', site.url).href})
- [Structured price and history JSON](${new URL('/tools/ai-prices/data.json', site.url).href})

## Citation notes

- Quote fields: \`plan\`, \`market\` (ISO code or \`null\` for USD reference), \`channel\`, \`cycle\`, \`currency\`, \`amount\`, \`seenAt\`, \`source\`.
- \`usd\` and \`rankable\` are computed at \`checkedAt\`. Compare the same plan, \`channel\` and \`cycle\`.
- \`cycle: listed\` identifies an iOS listing without a billing period. \`amounts\` lists its published prices.
- \`history\` records official announcements and observed changes in original currency.

## Sources

`;
  const items1 = entriesOf(p?.providers);
  for (const provider of items1) {
    output += `- [${provider?.name ?? ''}](${provider?.url ?? ''})
`;
  }
  output += `- [Apple App Store](https://apps.apple.com/) regional Claude and ChatGPT listings.
- [Claude Pro billing](https://support.claude.com/en/articles/8325606-what-is-the-pro-plan) describes local pricing where supported.
- [OpenAI web billing](https://help.openai.com/en/articles/10421635-multicurrency-billing) lists supported billing currencies, not country prices.
- [Frankfurter](https://frankfurter.dev/) reference exchange rates.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-prices',
  },
)}
`;
  return output;
}

import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf } from '../../../../lib/format.js';
export default function renderPagesToolsDeepseekPricesLlmsTxt({ page, site } = {}) {
  let output = '';
  output += `# DeepSeek V4.1 Flash 1017 prices

> Compare published subscription fees and pay-as-you-go prices for DeepSeek V4.1 Flash 1017, released 2026-10-17. The API prices cover text tokens.

- [English comparison](${new URL('/tools/deepseek-prices/', site.url).href})
- [简体中文比价](${new URL('/tools/deepseek-prices/zh/', site.url).href})
- [Current pricing JSON](${new URL('/tools/deepseek-prices/data.json', site.url).href})
- [Model release](https://api-docs.deepseek.com/news/news261017/)

## Reading the snapshot

- Snapshot last changed: ${site.data?.deepseek_prices?.updated_at ?? ''} (UTC).
- \`model.id\` identifies the exact release. When verified, \`sources[].model_id\` gives the provider's public request alias. Other versions of V4.1 Flash have their own model records.
- Each row in \`api_offers\` describes one route in its billing currency. \`rates\` gives the published price per million text tokens for ordinary input, cached input, and output. A value of \`null\` means the source did not publish that price. Compare live and asynchronous batch prices separately.
- \`peakRates\` gives the higher rates. With \`china-holidays\`, they apply during DeepSeek's peak hours, except on Chinese holidays. With \`utc-weekdays\`, they apply under OpenRouter's weekday overrides. With \`range\`, they give the published upper rates and the source has no confirmed time basis.
- \`default_winner_id\` identifies the lowest comparable live USD estimate at off-peak rates for 1M input, 0.25M output, and 0% cache hits. If an estimate covers a range, use its upper value for ordering. CNY prices come directly from the source's published CNY rates.
- \`plans\` groups regular monthly fees by \`currency\`. \`monthly_total\` includes the minimum number of seats. Introductory prices may include a duration and expiry. \`monthlyQuota\` gives a shared allowance in the provider's unit. \`monthlyUsage\` gives the allowance for this model valued in USD.
- \`source-error\` means the public evidence was unavailable or could not be read. \`unverified\` means the exact release could not be confirmed. The snapshot includes no ranked prices from either of these sources.

## Public sources

`;
  const items1 = entriesOf(site.data?.deepseek_prices?.sources);
  for (const source of items1) {
    output += `- [${source?.name ?? ''}](${source?.url ?? ''})${source?.evidence_url ? `, [model evidence](${source?.evidence_url ?? ''})` : ''}
`;
  }
  output += `${renderToolQueryContextTxt(
    {
      page,
      site,
    },
    {
      id: 'deepseek-prices',
    },
  )}
`;
  return output;
}

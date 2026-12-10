import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf } from '../../../../lib/format.js';
export default function renderPagesToolsDeepseekPricesLlmsTxt({ page, site } = {}) {
  let output = '';
  output += `# DeepSeek V4.1 Flash 1017 prices

> Compare public pay-as-you-go text token rates and subscription fees for DeepSeek V4.1 Flash 1017, released 2026-10-17.

- [English comparison](${new URL('/tools/deepseek-prices/', site.url).href})
- [简体中文比价](${new URL('/tools/deepseek-prices/zh/', site.url).href})
- [Current pricing JSON](${new URL('/tools/deepseek-prices/data.json', site.url).href})
- [Model release](https://api-docs.deepseek.com/news/news261017/)

## Reading the snapshot

- Published change time: ${site.data?.deepseek_prices?.updated_at ?? ''} (UTC).
- \`model.id\` identifies the exact release. \`sources[].model_id\` is the provider's public request alias, if verified. Other versions of V4.1 Flash are separate models.
- Each \`api_offers\` row is one route in its invoice currency. \`rates\` are listed prices per million ordinary input, cached input, and output text tokens; \`null\` indicates no published price. Live and asynchronous batch prices are separate.
- \`peakRates\` is the higher rate for \`china-holidays\` (DeepSeek's peak hours except Chinese holidays), \`utc-weekdays\` (OpenRouter's weekday overrides), or \`range\` (published upper bound without a confirmed time basis).
- \`default_winner_id\` refers to the lowest comparable live USD estimate for 1M input, 0.25M output and 0% cache hits at off-peak rates. Ranges use their upper estimate for ordering. CNY is shown at the source's CNY tariff, not an exchange-rate conversion.
- \`plans\` groups regular monthly fees by \`currency\`. \`monthly_total\` accounts for the minimum seat count. Introductory prices can specify their duration and expiry. \`monthlyQuota\` is a shared allowance in the provider's unit; \`monthlyUsage\` is a USD-valued allowance for this model.
- \`source-error\` marks unavailable or unreadable public evidence; \`unverified\` means the exact release is not proven. These sources contribute no ranked prices in that snapshot.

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

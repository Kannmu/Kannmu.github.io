import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsAiModelScoutLlmsTxt({ page, site } = {}) {
  let b;
  b = site.data?.ai_model_scout;
  return `# AI Model Scout

> Compare creative writing and coding scores and estimated text API costs for ${sizeOf(b?.models) ?? ''} Arena configurations in the latest verified snapshot.

## Data

- [Structured comparison data](${new URL('/tools/ai-model-scout/data.json', site.url).href}): Versioned JSON with source dates, three leaders and results for each configuration. Each rating includes confidence bounds, a vote count and a percentile. Price fields use USD per million tokens. \`defaultCost\` is the estimate in USD for 100 tasks using the default token counts. \`null\` marks a missing value.
- [English comparison](${new URL('/tools/ai-model-scout/', site.url).href}): Rankings and interactive API cost estimate.
- [简体中文](${new URL('/tools/ai-model-scout/zh/', site.url).href}): Chinese interface for the same snapshot.

## How the rankings are calculated

- Writing: Arena’s published style-controlled creative writing rating, ordered from highest to lowest, for configurations with at least 100 votes. Published ${b?.dates?.writing ?? ''}.
- Coding: The average of the rank percentiles from Text Coding (${b?.dates?.coding ?? ''}) and WebDev (${b?.dates?.webdev ?? ''}). The same configuration needs at least 100 votes on each board.
- Coding value: By default, the ranking includes configurations within 8 coding points of the leader and with matched uncached text rates. It lists the lowest estimated cost first for 100 tasks with 10,000 input and 2,000 output tokens each. A missing rate leaves the cost unknown. Price snapshot: ${b?.dates?.pricing ?? ''}.

## Provenance

- [Arena Leaderboard Dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset): Arena Team, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), filtered and rescored here. \`text_style_control/latest\` supplies creative writing and text coding; \`webdev/latest\` supplies web app building.
- [Models.dev API catalog](https://models.dev/api.json): First-party token rates for verified configurations, [MIT notice](${new URL('/tools/ai-model-scout/models-dev-license.txt', site.url).href}).

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'ai-model-scout',
  },
)}
`;
}

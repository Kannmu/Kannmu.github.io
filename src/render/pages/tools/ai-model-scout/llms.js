import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsAiModelScoutLlmsTxt({ page, site } = {}) {
  let b;
  b = site.data?.ai_model_scout;
  return `# AI Model Scout

> Creative writing, coding and estimated text API costs for ${sizeOf(b?.models) ?? ''} Arena configurations in the latest verified snapshot.

## Data

- [Structured comparison data](${new URL('/tools/ai-model-scout/data.json', site.url).href}): Versioned JSON with source dates, three leaders and per-model results. Each rating includes confidence bounds, vote count and percentile. Price fields are USD per million tokens. \`defaultCost\` is USD per 100 assumed tasks. \`null\` marks a missing value.
- [English comparison](${new URL('/tools/ai-model-scout/', site.url).href}): Rankings and interactive API cost estimate.
- [简体中文](${new URL('/tools/ai-model-scout/zh/', site.url).href}): Chinese interface for the same snapshot.

## Citation Notes

- Writing: highest published Arena style-controlled creative writing rating among configurations with at least 100 votes. Published ${b?.dates?.writing ?? ''}.
- Coding: arithmetic mean of the Text Coding (${b?.dates?.coding ?? ''}) and WebDev (${b?.dates?.webdev ?? ''}) percentiles. Each test requires at least 100 votes for the identical configuration.
- Coding value: cheapest verified price among models within 8 coding points of the leader, assuming 100 tasks with 10,000 input and 2,000 output tokens each. Price snapshot: ${b?.dates?.pricing ?? ''}.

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

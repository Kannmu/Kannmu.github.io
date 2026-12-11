import renderGameQueryContextTxt from '../../../game-query-context.js';
export default function renderPagesToolsKannmuDialLlmsTxt({ page, site } = {}) {
  return `# Kannmu Dial — Decision Wheel

> Browse bilingual built-in option packs, or spin a local weighted decision wheel.

- [English game](${new URL('/games/kannmu-dial/', site.url).href})
- [简体中文](${new URL('/games/kannmu-dial/zh/', site.url).href})

The site snapshot contains only the supplied choices, grouped by locale and scene. Takeout (\`delivery\`) uses the locale’s meal buckets; \`meal_tags\` describes letters in their keys.

${renderGameQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'kannmu-dial',
  },
)}

## Browser actions

In a browser with WebMCP support: \`kannmu_dial_list_choices\` filters the built-in options. \`kannmu_dial_simulate_spin\` simulates a choice without altering the page’s active wheel.
`;
}

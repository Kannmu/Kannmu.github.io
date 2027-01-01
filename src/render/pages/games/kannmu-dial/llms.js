import renderGameQueryContextTxt from '../../../game-query-context.js';
export default function renderPagesToolsKannmuDialLlmsTxt({ page, site } = {}) {
  return `# Kannmu Dial: Decision Wheel

> Browse the built-in choices in English or Simplified Chinese, or put your own choices on a wheel in your browser.

- [English game](${new URL('/games/kannmu-dial/', site.url).href})
- [简体中文](${new URL('/games/kannmu-dial/zh/', site.url).href})

The site snapshot lists the built-in choices by language and scenario. For takeout (\`delivery\`), each language groups meals by tags. See \`meal_tags\` for the meaning of each letter in the group keys.

The percentages in Settings show how much of the wheel each choice covers. Where the pointer lands depends on the wheel’s motion. Wheels you save stay in the browser. A share link carries the choices and weights for the shared layout; it leaves out the full custom word bag and the spin result.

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

In a browser with WebMCP support, \`kannmu_dial_list_choices\` filters the built-in choices. To see where a simulated wheel stops, call \`kannmu_dial_simulate_spin\` with its choices, weights and starting motion. The simulation leaves the open wheel unchanged and does not read saved choices.
`;
}

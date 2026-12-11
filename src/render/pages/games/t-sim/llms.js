import renderGameQueryContextTxt from '../../../game-query-context.js';
export default function renderPagesToolsTSimLlmsTxt({ page, site } = {}) {
  return `# T-Sim 做T训练场

> Replay historical stock and ETF market sessions with a sharded Eastmoney scenario snapshot.

- [English game](${new URL('/games/t-sim/', site.url).href})
- [简体中文](${new URL('/games/t-sim/zh/', site.url).href})

## Snapshot contents

- [Eastmoney market quotes](https://quote.eastmoney.com/): public 5-minute klines and 1-minute trends.
- The index provides file paths relative to \`data/index.json\`. Each symbol file holds \`daily\` and intraday \`days\`; \`g\` is \`m1\` or \`m5\`. An instrument can have separate 1-minute and 5-minute sessions on the same China market date. The payload is a historical replay snapshot, not a live quote.

${renderGameQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 't-sim',
  },
)}

## Browser actions

In a browser with WebMCP support: \`t_sim_calculate_fees({ side, price, shares, kind, preset? })\` estimates fees locally. For historical filtering use the snapshot; this action does not query it.
`;
}

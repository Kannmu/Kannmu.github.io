import renderGameQueryContextTxt from '../../../game-query-context.js';
export default function renderPagesToolsTSimLlmsTxt({ page, site } = {}) {
  return `# T-Sim 做T训练场

> Replay past stock and ETF trading sessions. The snapshot stores Eastmoney market data in separate files by symbol.

- [English game](${new URL('/games/t-sim/', site.url).href})
- [简体中文](${new URL('/games/t-sim/zh/', site.url).href})

## Snapshot contents

- [Eastmoney market quotes](https://quote.eastmoney.com/): public 5-minute klines and 1-minute trends.
- Resolve the paths in the index relative to \`data/index.json\`. Each symbol file contains \`daily\` bars and intraday \`days\`. In \`days\`, \`g\` is \`m1\` for 1-minute data or \`m5\` for 5-minute data. A symbol may have a session of each type on the same trading date in China. All prices in the snapshot are historical.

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

In a browser with WebMCP support, use \`t_sim_calculate_fees({ side, price, shares, kind, preset? })\` to estimate fees locally. The action only uses the trade details and fee preset you pass in. Use the snapshot to filter historical sessions.
`;
}

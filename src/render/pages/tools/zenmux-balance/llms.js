export default function renderPagesToolsZenmuxBalanceLlmsTxt({ site } = {}) {
  return `# ZenMux Balance Monitor

> Check the rolling quotas, pay-as-you-go balance, and model usage for your ZenMux account.

- [English tool](${new URL('/tools/zenmux-balance/', site.url).href})
- [简体中文](${new URL('/tools/zenmux-balance/zh/', site.url).href})

Enter a ZenMux Management API key to open the dashboard. Overview shows five-hour and seven-day rolling quotas when the data is available. The monthly card shows plan limits. Analytics groups usage by cost or tokens.

In Request lookup, use a regular ZenMux API key and a Request ID to read the usage and timings for one call. The browser saves both keys.

The site publishes no dataset or account records for this tool.
`;
}

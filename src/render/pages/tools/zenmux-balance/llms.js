export default function renderPagesToolsZenmuxBalanceLlmsTxt({ site } = {}) {
  return `# ZenMux Balance Monitor

> View your own ZenMux usage and balances with your key; no account data is published.

- [English tool](${new URL('/tools/zenmux-balance/', site.url).href})
- [简体中文](${new URL('/tools/zenmux-balance/zh/', site.url).href})

No site dataset is published for this tool.
`;
}

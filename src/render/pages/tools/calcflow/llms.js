export default function renderPagesToolsCalcflowLlmsTxt({ site } = {}) {
  return `# CalcFlow

> Calculate linked expressions locally in a reactive formula workspace.

- [English tool](${new URL('/tools/calcflow/', site.url).href})
- [简体中文](${new URL('/tools/calcflow/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support: \`calcflow_evaluate_expression({ expression })\` evaluates a bounded standalone expression and returns \`value\`; it does not read or edit the workspace.
`;
}

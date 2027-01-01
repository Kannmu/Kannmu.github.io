export default function renderPagesToolsCalcflowLlmsTxt({ site } = {}) {
  return `# CalcFlow

> Give calculations names and refer to them in other formulas. When an input changes, CalcFlow updates the results that use it.

* [English tool](${new URL('/tools/calcflow/', site.url).href})
* [简体中文](${new URL('/tools/calcflow/zh/', site.url).href})

There is no published dataset. The workspace stays in the current browser. To save a copy, use **Workspace** → **Download workspace** to export JSON. **Open workspace** accepts a file up to 2 MB. A workspace can hold up to 200 calculations.

## Browser actions

In a browser with WebMCP support, call \`calcflow_evaluate_expression({ expression })\` to evaluate one expression. Pass a string of 1 to 128 characters. Use ASCII numbers, scientific notation, parentheses and \`+\`, \`-\`, \`*\`, \`/\`, \`%\`, \`^\`. Variables and function calls are unavailable. The call returns a finite numeric \`value\` and has no access to read or edit the workspace.
`;
}

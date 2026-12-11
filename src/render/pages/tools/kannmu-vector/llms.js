export default function renderPagesToolsKannmuVectorLlmsTxt({ site } = {}) {
  return `# Kannmu Vector

> Draw and export vector artwork locally in the browser.

- [English tool](${new URL('/tools/kannmu-vector/', site.url).href})
- [简体中文](${new URL('/tools/kannmu-vector/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support: \`kannmu_vector_normalize_svg_path\` normalizes supplied SVG path data without editing the active project.
`;
}

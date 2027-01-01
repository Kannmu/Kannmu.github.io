export default function renderPagesToolsKannmuVectorLlmsTxt({ site } = {}) {
  return `# Kannmu Vector

> Draw and export vector artwork locally in the browser.

- [English tool](${new URL('/tools/kannmu-vector/', site.url).href})
- [简体中文](${new URL('/tools/kannmu-vector/zh/', site.url).href})

No site dataset is published for this tool. Drawings stay in the browser. **Save project** writes a .kvec.svg file that keeps editable shapes, including the shapes used in Boolean operations.

## Browser actions

In a browser with WebMCP support, \`kannmu_vector_normalize_svg_path\` takes the supplied SVG path data (the \`d\` string). It returns the normalized path and the counts of contours, closed contours and nodes. It leaves the active project unchanged.
`;
}

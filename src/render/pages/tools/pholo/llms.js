export default function renderPagesToolsPholoLlmsTxt({ site } = {}) {
  return `# PhoLo

> Arrange photos on one canvas. Each photo keeps its full frame and its original proportions.

* [English tool](${new URL('/tools/pholo/', site.url).href})
* [简体中文](${new URL('/tools/pholo/zh/', site.url).href})

PhoLo processes and exports photos locally in the browser. The site publishes no dataset for this tool.

## Browser actions

The following actions require a browser with WebMCP support. Neither action reads local photos.

* \`pholo_check_frame({ width, height, mode })\` checks pixel dimensions. Use \`rectangle\` (default) or \`shape\` for \`mode\`. The result contains \`valid\` and \`issue\`. The issue is \`edge\` for an invalid side length, \`area\` for too many pixels, or \`null\` for valid dimensions.
* \`pholo_fit_frame_gap({ width, height, gap, aspects, order })\` takes a fixed rectangle, a requested gap in pixels and a list of photo width-to-height ratios. Use \`auto\` (default), \`row\` or \`column\` for \`order\`. The result contains a fitting \`gap\` in pixels. The action does not generate a layout.
`;
}

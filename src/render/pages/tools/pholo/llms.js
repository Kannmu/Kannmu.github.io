export default function renderPagesToolsPholoLlmsTxt({ site } = {}) {
  return `# PhoLo

> Arrange multiple photos in one canvas without stretching or cropping.

- [English tool](${new URL('/tools/pholo/', site.url).href})
- [简体中文](${new URL('/tools/pholo/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support: \`pholo_check_frame({ width, height, mode })\` reports \`valid\` and \`issue\`; \`pholo_fit_frame_gap({ width, height, gap, aspects, order })\` returns a fitting \`gap\`. They do not read local photos.
`;
}

export default function renderPagesToolsKannmuSkylightLlmsTxt({ site } = {}) {
  return `# Kannmu Skylight

> Explore architectural daylight or follow a local daylight calculation.

- [English tool](${new URL('/tools/kannmu-skylight/', site.url).href})
- [简体中文](${new URL('/tools/kannmu-skylight/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support: \`kannmu_skylight_calculate_daylight\` calculates local daylight using the supplied coordinates and time.
`;
}

export default function renderPagesToolsKannmuSkylightLlmsTxt({ site } = {}) {
  return `# Kannmu Skylight

> Move the sun through a room in the browser, follow local daylight or save the view as a 4K PNG.

- [English tool](${new URL('/tools/kannmu-skylight/', site.url).href})
- [简体中文](${new URL('/tools/kannmu-skylight/zh/', site.url).href})

In Studio controls, choose Hand-set sun to set the solar hour, or Local daylight to use your device’s date and time with a latitude and longitude. Save 4K print downloads a PNG. If live 3D is unavailable, the export uses the still illustration. Rendering and the daylight calculation run in the browser. The site publishes no dataset for this tool.

## Browser actions

In a browser with WebMCP support, \`kannmu_skylight_calculate_daylight\` takes coordinates and a UTC timestamp. It returns the approximate light direction and the day and night blend used by the scene. The result contains no sunrise or sunset times.
`;
}

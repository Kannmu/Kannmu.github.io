export default function renderPagesToolsUmhDisplayLlmsTxt({ site } = {}) {
  return `# UMH Display

> Preview acoustic particle and shape settings or estimate the mass of a spherical bead. The connected hardware remains manual.

- [English tool](${new URL('/tools/umh-display/', site.url).href})
- [简体中文](${new URL('/tools/umh-display/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support: \`umh_display_bead_mass({ diameterMm, densityKgM3 })\` returns \`massKg\` for a sphere; hardware control is not exposed.
`;
}

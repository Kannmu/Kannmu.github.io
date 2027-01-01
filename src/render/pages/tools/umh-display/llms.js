export default function renderPagesToolsUmhDisplayLlmsTxt({ site } = {}) {
  return `# UMH Display

> Use the browser simulator to see how a bead moves along a shape in an acoustic trap. You can also calculate the mass of a spherical bead. To control connected hardware, use the page controls.

- [English tool](${new URL('/tools/umh-display/', site.url).href})
- [简体中文](${new URL('/tools/umh-display/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support, call \`umh_display_bead_mass({ diameterMm, densityKgM3 })\` to calculate the mass of a sphere. Give the diameter in millimeters (0.5 to 20) and the density in kilograms per cubic meter (1 to 500). The result is \`massKg\`. This action runs in the browser and has no access to hardware controls.
`;
}

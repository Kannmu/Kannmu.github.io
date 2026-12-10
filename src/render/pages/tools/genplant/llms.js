export default function renderPagesToolsGenplantLlmsTxt({ site } = {}) {
  return `# GenPlant

> Generate a reproducible 3D plant from a seed and local shape parameters.

- [English tool](${new URL('/tools/genplant/', site.url).href})
- [简体中文](${new URL('/tools/genplant/zh/', site.url).href})

No site dataset is published for this tool.

## Browser actions

In a browser with WebMCP support: \`genplant_describe_plant({ baseSeed, gravitropism?, leafiness?, bloom? })\` returns the seeded specimen description without changing the displayed plant.
`;
}

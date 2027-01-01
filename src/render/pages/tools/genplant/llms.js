export default function renderPagesToolsGenplantLlmsTxt({ site } = {}) {
  return `# GenPlant

> GenPlant builds a 3D plant in your browser from a seed and shape settings. Use the same seed and settings to rebuild the plant.

* [English tool](${new URL('/tools/genplant/', site.url).href})
* [简体中文](${new URL('/tools/genplant/zh/', site.url).href})

No site dataset is published for this tool. Saved templates stay in the current browser. Copy the full text from the Plant seed panel to carry the seed and its settings to another GenPlant workspace. Export GLB downloads the model geometry without the workspace’s light and wind settings.

## Browser actions

In a browser with WebMCP support, call \`genplant_describe_plant({ baseSeed, gravitropism?, leafiness?, bloom? })\` to read the specimen’s \`name\`, \`traits\`, and \`specimen\` labels. The call leaves the displayed plant unchanged. Use an integer \`baseSeed\` from 1 to 10,000,000,000. The optional \`gravitropism\` ranges from −1 to 1, and \`leafiness\` and \`bloom\` each range from 0 to 1.
`;
}

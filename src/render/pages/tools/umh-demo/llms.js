export default function renderPagesToolsUmhDemoLlmsTxt({ site } = {}) {
  return `# UMH Demo

> Run an ultrasonic haptics demonstration in simulation or on manually connected hardware.

- [Tool](${new URL('/tools/umh-demo/', site.url).href})

No site dataset is published for this tool.
`;
}

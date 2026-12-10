export default function renderPagesToolsImageStudioLlmsTxt({ site } = {}) {
  return `# Kannmu Image Studio

> Generate or edit images using your selected third-party provider and credentials.

- [English tool](${new URL('/tools/image-studio/', site.url).href})
- [简体中文](${new URL('/tools/image-studio/zh/', site.url).href})

No site dataset is published for this tool.
`;
}

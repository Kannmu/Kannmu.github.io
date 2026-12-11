import renderToolGuideHtml from '../tool-guide.js';
export default function renderStaticToolsImageStudioHeaderHtml({ page, site } = {}) {
  return `<div class="studio-language">
  ${renderToolGuideHtml(
    {
      page,
      site,
    },
    {
      tool_id: 'image-studio',
    },
  )}
</div>
`;
}

import renderToolGuideHtml from '../tool-guide.js';
export default function renderStaticToolsTSimHeaderHtml({ page, site } = {}) {
  return `<div class="sim-language">
  ${renderToolGuideHtml(
    {
      page,
      site,
    },
    {
      tool_id: 't-sim',
    },
  )}
</div>
`;
}

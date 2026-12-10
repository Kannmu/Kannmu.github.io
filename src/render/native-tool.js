import renderToolGuideHtml from './tool-guide.js';
import { escapeHtml, fallback } from '../lib/format.js';
export default function renderNativeToolHtml({ page, site, tool_base, tool_meta } = {}) {
  let default_entry, tool_intro;
  let output = '';
  tool_intro = '';
  tool_intro += `<header class="kt-title">
  <h1>${escapeHtml(page.title)}</h1>
  <p>${escapeHtml(page.description)}</p>
</header>
${renderToolGuideHtml(
  {
    page,
    site,
  },
  {
    guide: tool_meta?.guide,
  },
)}`;
  output += `
${!page.tool_offline ? `${tool_intro ?? ''}` : ''}
`;
  default_entry = String(tool_base ?? '') + 'app.js';
  output += `
<section id="tool-app" data-tool-id="${escapeHtml(page.tool_id)}" data-tool-entry="${fallback(page.tool_entry, default_entry) ?? ''}" data-tool-icons="${site.tool_icon_path ?? ''}" aria-label="${page.lang === 'zh-CN' ? `工具工作区` : `Tool workspace`}"></section>
<p class="kt-status" id="tool-status" role="status"></p>
${page.tool_offline ? `${tool_intro ?? ''}` : ''}
`;
  return output;
}

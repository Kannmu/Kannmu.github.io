import { projectNotes } from '../lib/project-notes.js';
import { renderToolBackHtml } from './tool-header.js';
import renderToolGuideHtml from './tool-guide.js';
import { escapeHtml, fallback } from '../lib/format.js';
export default function renderNativeToolHtml({ page, site, tool_base, tool_meta, tool_icons } = {}, { notes = true } = {}) {
  let default_entry, tool_intro;
  let output = '';
  tool_intro = '';
  tool_intro += `<header class="kt-title${page.tool_compact ? ' kt-title--compact' : ''}">
  ${page.tool_back ? renderToolBackHtml({ page, site }) : ''}<h1>${escapeHtml(page.title)}</h1>
${page.tool_compact ? '' : '</header>'}
${renderToolGuideHtml(
  {
    page,
    site,
  },
  {
    guide: tool_meta?.guide,
  },
)}${page.tool_compact ? '</header>' : ''}`;
  output += `
${!page.tool_offline || page.tool_compact ? `${tool_intro ?? ''}` : ''}
`;
  default_entry = String(tool_base ?? '') + 'app.js';
  output += `
<section id="tool-app" data-tool-id="${escapeHtml(page.tool_id)}" data-tool-entry="${fallback(page.tool_entry, default_entry) ?? ''}" data-tool-icons="${escapeHtml(tool_icons ?? site.tool_icon_path)}" aria-label="${page.lang === 'zh-CN' ? `工具工作区` : `Tool workspace`}"></section>
${page.tool_compact ? '<aside class="kt-tool-toast" data-tool-toast hidden></aside>' : '<p class="kt-status" id="tool-status" role="status"></p>'}
${page.tool_offline && !page.tool_compact ? `${tool_intro ?? ''}` : ''}
${notes ? projectNotes({ page, site }) : ''}
`;
  return output;
}

import { escapeHtml, fallback } from '../lib/format.js';
export default function renderCopyFeedbackIconHtml({ site } = {}, props = {}) {
  return `<svg aria-hidden="true" focusable="false" class="kt-copy-icon"><use href="${site.tool_icon_path ?? ''}#${escapeHtml(fallback(props.name, 'copy'))}" class="kt-copy-icon-idle"></use><use href="${site.tool_icon_path ?? ''}#${escapeHtml(fallback(props.done, 'check'))}" class="kt-copy-icon-done"></use></svg>
`;
}

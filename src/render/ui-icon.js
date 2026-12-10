import { escapeHtml } from '../lib/format.js';
export default function renderUiIconHtml({ site } = {}, props = {}) {
  return `<svg class="ui-icon${props.class ? ` ${escapeHtml(props.class)}` : ''}" aria-hidden="true" focusable="false" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><use href="${site.tool_icon_path ?? ''}#${escapeHtml(props.name)}"></use></svg>
`;
}

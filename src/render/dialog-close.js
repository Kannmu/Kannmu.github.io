import renderUiIconHtml from './ui-icon.js';
import { escapeHtml, fallback } from '../lib/format.js';
export default function renderDialogCloseHtml({ site } = {}, props = {}) {
  return `<form method="dialog" class="site-dialog__dismiss">
  <button type="submit" class="${escapeHtml(fallback(props.button_class, 'site-dialog__close'))}"${props.id ? ` id="${escapeHtml(props.id)}"` : ''} aria-label="${escapeHtml(props.label)}"${props.tooltip ? ` title="${escapeHtml(props.label)}"` : ''}${props.autofocus ? ` autofocus` : ''}>
    ${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'x',
      },
    )}
  </button>
</form>
`;
}

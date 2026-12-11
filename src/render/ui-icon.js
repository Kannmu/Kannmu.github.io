import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { escapeHtml } from '../lib/format.js';
// Build-time expansion of the existing sprite, not a second icon set.
let symbols;
function inlineIcon(name) {
  symbols ??= new Map([...readFileSync(resolve('public/tools/shared/icons.svg'), 'utf8')
    .matchAll(/<symbol id="([^"]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)]
    .map(([, id, viewBox, body]) => [id, { viewBox, body }]));
  const icon = symbols.get(name);
  if (!icon) throw new Error(`Unknown inline UI icon: ${name}`);
  return icon;
}

export default function renderUiIconHtml({ site } = {}, props = {}) {
  const icon = props.inline ? inlineIcon(props.name) : null;
  return `<svg class="ui-icon${props.class ? ` ${escapeHtml(props.class)}` : ''}" aria-hidden="true" focusable="false" width="20" height="20"${icon ? ` viewBox="${icon.viewBox}"` : ''} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon ? icon.body : `<use href="${site.tool_icon_path ?? ''}#${escapeHtml(props.name)}"></use>`}</svg>
`;
}

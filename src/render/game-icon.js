import { escapeHtml } from '../lib/format.js';
export default function renderGameIconHtml({site}={},props={}) {
  const path=site.game_icon_path ?? '/games/shared/game-icons.svg';
  const version=site.asset_versions?.game_icons;
  const sprite=version ? `${path}${path.includes('?')?'&':'?'}v=${version}` : path;
  return `<svg class="ui-icon${props.class ? ` ${escapeHtml(props.class)}` : ''}" aria-hidden="true" focusable="false" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><use href="${escapeHtml(sprite)}#${escapeHtml(props.name)}"></use></svg>
`;
}

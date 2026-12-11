import renderGameGuideBackHtml from './game-guide-back.js';
import { escapeHtml } from '../lib/format.js';
export default function renderInfiniteCastleGuideHtml({ page, site } = {}) {
  let t;
  t = site.data?.infinite_castle?.[page.lang];
  return `${renderGameGuideBackHtml(
    {
      page,
      site,
    },
    {
      id: 'back-to-castle',
      label: t?.back_to_castle,
      query: 'seed,inspect,no-pointer-lock,debug=1,vista=well',
    },
  )}
<p>${escapeHtml(t?.seed_tip)}</p>

<h2>${escapeHtml(t?.keyboard)}</h2>
<dl>
  <dt>${escapeHtml(t?.move)}</dt><dd><kbd>WASD</kbd> / <kbd>${escapeHtml(t?.arrows)}</kbd></dd>
  <dt>${escapeHtml(t?.look)}</dt><dd>${escapeHtml(t?.mouse)} / <kbd>IJKL</kbd></dd>
  <dt>${escapeHtml(t?.jump)}</dt><dd><kbd>${escapeHtml(t?.space)}</kbd></dd>
  <dt>${escapeHtml(t?.run)}</dt><dd><kbd>Shift</kbd></dd>
  <dt>${escapeHtml(t?.crouch)}</dt><dd><kbd>C</kbd></dd>
  <dt>${escapeHtml(t?.switch_mode)}</dt><dd><kbd>V</kbd> / <kbd>M</kbd></dd>
  <dt>${escapeHtml(t?.rise)}</dt><dd><kbd>Q</kbd> / <kbd>${escapeHtml(t?.space)}</kbd></dd>
  <dt>${escapeHtml(t?.sink)}</dt><dd><kbd>E</kbd> / <kbd>C</kbd></dd>
  <dt>${escapeHtml(t?.pause)}</dt><dd><kbd>Esc</kbd></dd>
  <dt>${escapeHtml(t?.performance)}</dt><dd><kbd>P</kbd></dd>
</dl>

<h2>${escapeHtml(t?.touch)}</h2>
<dl>
  <dt>${escapeHtml(t?.move)}</dt><dd>${escapeHtml(t?.joystick)}</dd>
  <dt>${escapeHtml(t?.look)}</dt><dd>${escapeHtml(t?.swipe)}</dd>
  <dt>${escapeHtml(t?.switch_mode)}</dt><dd>${escapeHtml(t?.mode_switch_name)}</dd>
</dl>
`;
}

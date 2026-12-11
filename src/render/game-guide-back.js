import renderUiIconHtml from './game-icon.js';
import { escapeHtml } from '../lib/format.js';
export default function renderGameGuideBackHtml({ page, site } = {}, props = {}) {
  let game_guide_home;
  game_guide_home = String(page.url ?? '').replaceAll('guide/', '');
  return `<p><a class="rd-game-back" id="${escapeHtml(props.id)}" href="${game_guide_home ?? ''}" data-game-guide-query="${escapeHtml(props.query)}">${renderUiIconHtml(
    {
      site,
    },
    {
      name: 'arrow-left',
    },
  )} ${escapeHtml(props.label)}</a></p>
<script>
  (() => {
    const back = document.querySelector('a[data-game-guide-query]');
    const from = new URLSearchParams(location.search);
    // The guide provides the allowed replay keys. Bare keys also accept an empty flag.
    const replay = [];
    for (const rule of back.dataset.gameGuideQuery.split(',')) {
      const [key, required] = rule.split('=');
      const value = from.get(key);
      if (value !== null && (required === undefined || value === required)) replay.push([key, value]);
    }
    for (const link of [back, ...document.querySelectorAll('a[data-site-language]')]) {
      const target = new URL(link.href);
      for (const [key, value] of replay) target.searchParams.set(key, value);
      link.href = target.href;
    }
  })();
</script>
`;
}

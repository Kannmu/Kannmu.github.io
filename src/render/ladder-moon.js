import uiIcon from './ui-icon.js';
import { units, BOOST } from '../../public/games/ladder-moon/rules.mjs';

// Silhouettes of the ten construction crews, in shop order.
const drawings = [
  'M8 16V4Q8 2 10 2H19Q21 2 21 4V16M6 17H25V21H6ZM9 21L7 30M22 21L24 30M12 7V13M17 7V13',
  'M4 29L12 3M17 29L25 3M6 24H18M8 18H20M10 12H22M12 6H24M25 3L29 29M21 19H28',
  'M5 30V3M27 30V3M3 5H29M3 17H29M3 28H29M6 6L26 16M26 6L6 16M6 18L26 27M26 18L6 27',
  'M6 30H18M9 29V11M15 29V11M10 14L15 19L10 24L15 28M2 7H30V11H2ZM4 7L12 2L27 7M25 11V19Q30 24 24 24Q22 24 22 22M3 11V15H7V11',
  'M3 30H29M5 29V14H12M12 29V7H23V29M23 18H28V29M16 7V3M19 7V1M16 12H19M16 17H19M16 22H19M9 19V20M9 24V25',
  'M2 30Q16 22 30 30M14 26V18M18 26V18M14 9V2M18 9V2M10 9H22V18H10ZM13 13H19M6 14V6L3 10M26 14V22L29 18',
  'M3 26Q15 16 28 26M6 11L13 14L15 8L8 5ZM17 15L24 18L26 12L19 9ZM16 13L13 22Q12 26 9 23M15 6L16 3M6 30Q15 24 25 30',
  'M6 16A10 10 0 1 1 26 16A10 10 0 1 1 6 16M6 14C-8 26 13 22 24 17C35 11 30 9 24 10M11 9L17 14L14 17M21 19L18 24',
  'M3 21L13 3L28 7L22 24ZM13 3L16 15L22 24M3 21L16 15L28 7M16 15L10 27L16 29M27 22L24 28M30 24L27 30',
  'M2 29Q10 19 21 12M8 30Q15 20 24 16M4 28L9 29M8 23L13 24M14 18L18 19M18 14L22 16M18 10A6 6 0 1 1 25 16M9 4V10M6 7H12M25 23V29M22 26H28',
];

export default function render(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const t = (en, cn) => zh ? cn : en;
  const icon = name => uiIcon(context, { name, inline: true });
  const tool = (id, name, text) => `<button class="inc-button" data-panel="${id}" title="${text}" aria-label="${text}">${icon(name)}</button>`;
  const modal = (id, title, body) => `<dialog id="${id}" aria-labelledby="${id}-title"><div class="inc-panel">
    <header class="inc-heading"><h2 id="${id}-title">${title}</h2><form method="dialog"><button class="inc-button" aria-label="${t('Close','关闭')}">${icon('x')}</button></form></header>${body}</div></dialog>`;
  const stats = t('Climb log','攀升记录'), prizes = t('Achievements','成就'), saves = t('Save','存档');
  const climb = t('Climb','垫高'), guide = t('Guide','玩法指南');
  return `<main class="incremental" id="game">
    <header class="lm-bar inc-heading"><h1>${page.title}</h1>
      ${tool('log','activity',stats)}${tool('prizes','sparkles',prizes)}${tool('saves','hard-drive',saves)}
      <a class="inc-button" href="${page.url}guide/" title="${guide}" aria-label="${guide}">${icon('book-open')}</a>
    </header>
    <div id="warning" role="alert" hidden></div>
    <div class="lm-play">
      <div class="lm-route">
        <div class="lm-stage">
          <button id="climb" disabled aria-describedby="intro">
            <canvas aria-hidden="true"></canvas>
            <span class="lm-alt"><b id="height">0 ${t('m','米')}</b><span id="speed"></span></span>
            <span class="lm-goal">384,400 ${t('km','公里')}<small id="multiplier"></small></span>
            <span class="lm-push">${icon('arrow-up')}<strong>${climb}</strong><span id="stride">+0.5 ${t('m','米')}</span></span>
          </button>
          <button id="comet" disabled>${icon('sparkles')}<b>×${BOOST}</b><span></span></button>
          <button class="inc-button" id="return" data-panel="prestige" hidden>${icon('refresh-cw')}${t('Return','返回地球')} <b></b></button>
          <span id="flash" role="status"></span>
        </div>
        <div class="lm-next">${icon('compass')}<b id="stop"></b><span id="distance"></span>
          <progress class="inc-progress" id="segment" aria-label="${t('Next landmark','下一站')}"></progress>
        </div>
      </div>
      <section class="lm-shop" aria-label="${t('Construction crews','施工队')}">
        <div class="inc-resources"><div class="inc-resource" title="${t('Building credits','建材')}">${icon('layers')}<b class="inc-value" id="credits">0</b></div>
          <div class="lm-batch" role="group" aria-label="${t('Buy quantity','购买数量')}">
            ${['×1','×10', t('Max','最多')].map((text, i) => `<button class="inc-button" aria-pressed="${i === 0}">${text}</button>`).join('')}
          </div>
        </div>
        <div class="inc-grid">${units.map((u, i) => `<button class="inc-card inc-button" disabled>
          <span class="inc-icon"><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${drawings[i]}"/></svg></span>
          <span class="lm-name">${t(u.en,u.zh)}</span><b class="lm-count">0</b>
          <span class="lm-cost">${icon('layers')}<b>${u.spent[1]}</b></span><span class="inc-rate"></span>
        </button>`).join('')}</div>
      </section>
    </div>
    <p id="intro">${t('Tap the sky to climb. Each full metre earns one building credit.', '点天空垫高。每爬满 1 米，就能获得 1 份建材。')}</p>
    <nav class="lm-links"><a href="${t('/games/', '/zh/games/')}">${icon('arrow-left')}${t('All games','全部游戏')}</a><a href="${page.url}guide/">${guide}</a></nav>
    ${modal('log', stats, '<dl class="inc-stats"></dl>')}
    ${modal('prizes', prizes, '<ul class="inc-achievements"></ul>')}
    ${modal('saves', saves, `<p class="inc-note">${t('The game saves automatically in this browser and counts up to 8 hours of offline progress each time you leave.', '进度会自动保存在当前浏览器。每次离开后最多结算 8 小时的离线进度。')}</p>
      <button class="inc-button" id="export">${icon('download')}${t('Export JSON','导出存档')}</button>
      <button class="inc-button" id="import">${icon('arrow-up-to-line')}${t('Import JSON','导入存档')}</button>
      <input type="file" accept=".json,application/json" id="file" hidden>
      <button class="inc-button" id="reset">${icon('trash')}${t('Erase progress','清空进度')}</button><p role="status" id="result"></p>`)}
    ${modal('prestige',t('Return to Earth?','返回地球？'), `<div class="inc-prestige"><b id="bonus"></b><p>${t('Select Climb again to reset your altitude, crews, credits and comet charge. You keep your achievements and records.', '点「重新攀升」后，高度、施工队、建材和彗星充能都会归零，成就和记录会保留。')}</p><button id="again" class="inc-button inc-button--primary">${t('Climb again','重新攀升')}</button></div>`)}
  </main>`;
}

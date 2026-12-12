import { escapeHtml } from '../lib/format.js';

export default function renderStrataCourtsHtml({ page, site }) {
  const words = site.data[page.game_id][page.lang];
  const t = key => escapeHtml(words[key]);
  const exit = page.lang === 'zh-CN' ? '/zh/games/' : '/games/';
  const range = (key, min, max, step, value) => `
    <label for="${key}">${t(key)}<output id="${key}-value" for="${key}"></output></label>
    <input id="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}">`;
  return `<main id="game" data-state="loading" data-session="title" aria-label="Strata Courts">
    <canvas id="city" tabindex="-1" aria-label="${t('canvas')}"></canvas>
    <div id="start-screen">
      <h1>Strata Courts</h1>
      <p id="status" role="status">${t('loading')}</p>
      <noscript>${t('javascript')} <a href="${exit}">${t('exit')}</a></noscript>
      <button id="start-game" type="button" disabled>${t('start')}</button>
      <div id="failure" hidden><button id="retry">${t('retry')}</button> <a href="${exit}">${t('exit')}</a></div>
    </div>
    <div id="stick" aria-hidden="true"><span></span></div>
    <button id="pause-game" aria-keyshortcuts="Escape" aria-label="${t('pause')}" aria-haspopup="dialog" aria-controls="pause-menu"></button>
    <dialog id="pause-menu" aria-labelledby="pause-title">
      <div class="menu">
        <h2 id="pause-title">${t('paused')}</h2>
        <button id="resume-game" autofocus>${t('resume')}</button>
        <div class="setting"><label for="resolution">${t('resolution')}</label><select id="resolution"></select></div>
        ${range('fov', 40, 110, 1, 69)}
        ${range('sensitivity', 25, 250, 5, 100)}
        ${range('exposure', -3, 3, .25, 0)}
        <label class="setting" for="soundscape">${t('sound')}<input type="checkbox" id="soundscape"></label>
        <form id="seed-form" method="get" action="${escapeHtml(page.url)}">
          <label for="seed">${t('seed')}</label>
          <div class="setting"><input id="seed" name="seed" maxlength="48" spellcheck="false" autocapitalize="off" dir="auto"><button>${t('open')}</button></div>
        </form>
        <div class="links"><button id="fullscreen" hidden>${t('fullscreen')}</button><a id="manual" href="${escapeHtml(page.url)}guide/">${t('controls')}</a><a href="${exit}">${t('exit')}</a></div>
      </div>
    </dialog>
  </main><script type="application/json" id="words">${JSON.stringify(words).replaceAll('<','\\u003c')}</script>`;
}

import switchLocale from './locale-switch.js';
import localeAssets from './locale-control-assets.js';
import palette from './site-palette.js';
import themeToggle, { controlsRuntime } from './theme-toggle.js';
import uiIcon from './ui-icon.js';
import { GOAL, rings } from '../../public/games/skyloom/flight.mjs';

export default function skyloom(context) {
  const { page } = context;
  const zh = page.lang === 'zh-CN';
  const icon = name => uiIcon(context, { name, inline: true });
  const flight = zh ? '启程' : 'Take flight';
  const goal = zh ? `全程有 ${rings.length} 道环。穿过至少 ${GOAL} 道，飞完就能看到日出。` : `There are ${rings.length} rings. Pass at least ${GOAL} to see the sunrise at the end of the flight.`;
  const steer = zh ? '按住空格键、鼠标左键，或用手指按住游戏画面，龙就会上升。松手后，龙会俯冲。' : 'Hold Space, hold the left mouse button, or press and hold on the screen to rise. Release to dive.';
  const pause = zh ? '暂停' : 'Pause';
  return `${palette(context)}${localeAssets(context)}
  <main id="game" data-state="title">
    <canvas id="scroll" tabindex="-1" aria-label="${page.title}" aria-describedby="instructions"></canvas>
    <nav class="site-header">
      <a class="key" id="back" href="${zh ? '/zh' : ''}/games/">${icon('arrow-left')}${zh ? '游戏' : 'Games'}</a>
      <div class="keys">
        ${themeToggle({}, { lang: page.lang, class: 'key' })}
        ${switchLocale(context, { inline: true })}
        <button id="pause" class="key" aria-label="${pause}" title="${pause} (Esc)" hidden>${icon('pause')}</button>
      </div>
    </nav>
    ${controlsRuntime}
    <section id="title" aria-labelledby="name">
      <h1 id="name">${page.title}<svg class="seal" viewBox="0 0 34 48" aria-hidden="true"><rect x="1" y="1" width="32" height="46" rx="4"/><g fill="none" stroke="#fff0c8" stroke-width="2"><rect x="4.5" y="4.5" width="25" height="39" rx="2"/><circle cx="17" cy="15" r="6"/><path d="M8 24h18M8 28h10a3 3 0 1 1-3 3M26 32h-4a6 6 0 0 1-6 6H8m0-4h5m8 4h5"/></g></svg></h1>
      <p>${goal}</p>
      <p id="instructions">${steer}</p>
      <div class="launch"><button class="primary" id="start" disabled>${icon('play')}${flight}</button>
        <span class="best" hidden>${zh ? '最高分' : 'Best'} <b></b></span></div>
      <noscript>${zh ? '启用 JavaScript 后即可飞行。' : 'Enable JavaScript to fly.'}</noscript>
    </section>
    <section id="hud" hidden>
      <div class="tally"><b id="score">0</b><div class="power" aria-hidden="true">${'<i></i>'.repeat(5)}</div></div>
      <div class="goal">${icon('circle')}${icon('check')}<b id="hits">0</b><span>/ ${GOAL}</span></div>
      <div class="route"><div></div></div>
      <p id="prompt">${zh ? '按住上升，松开俯冲。' : 'Hold to rise, release to dive.'}</p>
      <span id="points" data-perfect="${zh ? '正中' : 'Perfect'}" data-fire="${zh ? '金龙' : 'Sunfire'} ×2" data-miss="${zh ? '错过' : 'Miss'}"></span>
    </section>
    <section id="panel" aria-labelledby="status" hidden>
      <h2 tabindex="-1" id="status" data-pause="${zh ? '飞行暂停' : 'Paused'}" data-win="${zh ? '朝阳重现' : 'Daybreak'}" data-lose="${zh ? '长夜未尽' : 'Still night'}"></h2>
      <p id="rule">${zh ? '普通穿环蓄一格，正中内圈蓄两格。蓄力时漏过一环就清零。攒满五格后，接下来三道环的外圈会加宽，穿过它们可得双倍分数。' : 'An ordinary pass fills one slot. A perfect hit fills two. A miss clears the charge while you are filling the meter. Fill all five slots to widen the next three rings at the outer edge and earn double points when you pass them.'}</p>
      <button id="echo" hidden aria-pressed="false">
        <canvas width="720" height="144" aria-hidden="true"></canvas>
        <span>${icon('play')}${zh ? '回听这段飞行' : 'Hear your flight'}</span>
        <span>${icon('pause')}${zh ? '停止回听' : 'Stop listening'}</span>
      </button>
      <dl>
        <div><dt>${zh ? '得分' : 'Score'}</dt><dd id="total"></dd></div>
        <div><dt>${zh ? '穿环' : 'Rings'}</dt><dd id="count"></dd></div>
        <div><dt>${zh ? '正中' : 'Perfect'}</dt><dd id="precision"></dd></div>
        <div><dt>${zh ? '最长连击' : 'Best chain'}</dt><dd id="chain"></dd></div>
      </dl>
      <p class="best" hidden>${zh ? '最高分' : 'Best'} <b></b></p>
      <button id="resume" class="primary">${icon('play')}${zh ? '继续' : 'Resume'}</button>
      <button id="retry" class="secondary">${icon('refresh-cw')}${zh ? '重新飞行' : 'Fly again'}</button>
      <button id="save" class="secondary" hidden>${icon('download')}${zh ? '保存画卷' : 'Save scroll'}</button>
      <button id="quit" class="secondary">${icon('arrow-left')}${zh ? '返回标题' : 'Title screen'}</button>
      <p role="status" id="error" hidden>${zh ? '画卷生成失败，请重试。' : 'Could not save your scroll. Try again.'}</p>
    </section>
  </main>`;
}

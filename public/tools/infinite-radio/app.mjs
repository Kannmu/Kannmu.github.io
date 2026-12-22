import { bindDialogDismiss } from '../shared/dialog-events.mjs';
import { registerWebMCP, schema } from '../shared/webmcp.mjs';
import { createRadio } from './audio.mjs';
import { stage } from './stage.mjs';
import { waterfall } from './waterfall.mjs';
import { openStream } from './score.mjs';

const freshSeed = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function previewTool() {
  const number = { type: 'number' }, integer = { type: 'integer' };
  registerWebMCP({
    name: 'infinite_radio_preview',
    description: 'Read the opening note events of a seeded scripted rehearsal. Does not play audio or change the station.',
    inputSchema: schema({ seed: { type: 'string', minLength: 1, maxLength: 64 },
      limit: { type: 'integer', minimum: 1, maximum: 64 } }, ['seed']),
    outputSchema: schema({ events: { type: 'array', maxItems: 64, items: schema({
      seconds: number, voice: integer, pitch: integer, velocity: integer, duration: number,
    }) } }),
    execute({ seed, limit = 16 }) {
      const stream = openStream(seed);
      return { events: Array.from({ length: limit }, () => stream.next().value) };
    },
  });
}

export function mount({ root, lang, icon }) {
  const zh = lang === 'zh-CN';
  const text = zh ? {
    play: '播放', pause: '暂停', another: '随机换台', seed: '输入种子', confirm: '从头播放',
    volume: '音量', done: '确定', close: '关闭', menu: '显示导航和指南', focus: '沉浸模式', back: '回到乐队',
    waterfall: '音符瀑布', stage: '乐器舞台',
    players: ['架子鼓', '低音提琴', '爵士吉他', '三角钢琴', '电钢琴', '大提琴', '中音萨克斯'],
    error: '无法开始演奏，请检查网络和浏览器音频权限，再按播放重试。',
  } : {
    play: 'Play', pause: 'Pause', another: 'Random station', seed: 'Enter seed', confirm: 'Play from the start',
    volume: 'Volume', done: 'Done', close: 'Close', menu: 'Show navigation and guide', focus: 'Immersive mode', back: 'Back to the band',
    waterfall: 'Note waterfall', stage: 'Instrument stage',
    players: ['Drum kit', 'Double bass', 'Jazz guitar', 'Grand piano', 'Electric piano', 'Cello', 'Alto saxophone'],
    error: 'Check the connection and audio permissions, then press Play to try again.',
  };
  root.innerHTML = `
    <button class="ir-play" type="button"></button>
    <div class="ir-controls" inert>
      <button class="kt-button ir-menu" type="button"></button>
      <button class="kt-button ir-back" type="button" hidden></button>
      <button class="kt-button ir-view" type="button"></button>
      <button class="kt-button ir-level" type="button" aria-haspopup="dialog"></button>
      <button class="kt-button ir-seed" type="button" aria-haspopup="dialog"></button>
      <button class="kt-button ir-roll" type="button"></button>
    </div>
    <div class="ir-stage" inert>
      <div class="ir-band"></div>
      <div class="ir-fall station-art" inert></div>
    </div>
    <dialog class="ir-panel"><form method="dialog">
      <button class="kt-button ir-close" type="button"></button>
      <input class="kt-field" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" required>
      <input type="range" min="0" max="100" value="83" hidden>
      <button class="kt-button ir-apply" type="submit"></button>
    </form></dialog>
    <p class="ir-error" role="alert"></p>`;
  const find = selector => root.querySelector(selector);
  function decorate(el, symbol, label) {
    el.setAttribute('aria-label', label);
    el.replaceChildren(icon(symbol));
    if (!el.matches('.ir-play')) el.title = label;
    return el;
  }
  const play = decorate(find('.ir-play'), 'play', text.play);
  const menu = decorate(find('.ir-menu'), 'menu', text.menu);
  const view = decorate(find('.ir-view'), 'piano-roll', text.waterfall);
  const roll = decorate(find('.ir-roll'), 'refresh-cw', text.another);
  const enter = decorate(find('.ir-seed'), 'pen-line', text.seed);
  const volume = decorate(find('.ir-level'), 'sliders', text.volume);
  const close = decorate(find('.ir-close'), 'x', text.close);
  const back = decorate(find('.ir-back'), 'arrow-left', text.back);
  const host = find('.ir-stage'), controls = find('.ir-controls');
  const panel = find('dialog'), field = find('[type=text]'), level = find('[type=range]');
  const error = find('.ir-error');
  field.setAttribute('aria-label', text.seed);
  level.setAttribute('aria-label', text.volume);
  const scene = find('.ir-band'), tracks = find('.ir-fall');
  const band = stage(scene, text.players, back);
  let radio, seed, playing = false, drawing, snapshot, rollView;
  let renderer = band;

  function showNotes(on) {
    if (on) rollView ??= waterfall(tracks, text.players);
    renderer = on ? rollView : band;
    scene.inert = on;
    tracks.inert = !on;
    root.classList.toggle('ir-notes', on);
    decorate(view, on ? 'stage-cube' : 'piano-roll', on ? text.stage : text.waterfall);
    if (snapshot) renderer.frame(snapshot);
  }
  view.onclick = () => showNotes(renderer === band);

  function update() {
    snapshot = radio?.performance();
    if (snapshot) renderer.frame(snapshot);
    if (playing) drawing = requestAnimationFrame(update);
  }
  function toggle(on) {
    playing = on;
    decorate(play, on ? 'pause' : 'play', on ? text.pause : text.play);
    cancelAnimationFrame(drawing);
    if (on) update();
  }
  function failed() {
    radio?.close();
    radio = undefined;
    toggle(false);
    panel.close();
    snapshot = undefined;
    showNotes(false);
    band.exit();
    play.removeAttribute('aria-busy');
    root.classList.remove('ir-live');
    host.inert = controls.inert = true;
    error.textContent = text.error;
    play.focus();
  }
  function ready() {
    play.removeAttribute('aria-busy');
    root.classList.add('ir-live');
    host.inert = controls.inert = false;
    toggle(true);
  }
  async function start(next) {
    if (play.hasAttribute('aria-busy')) return;
    play.setAttribute('aria-busy', 'true');
    error.textContent = '';
    seed = next;
    try {
      radio ??= createRadio(new AudioContext(), { ready, failed });
      radio.level(level.valueAsNumber/100);
      await radio.start(seed, band.load());
    } catch { failed(); }
  }
  function playback() {
    if (play.hasAttribute('aria-busy')) return;
    if (!radio) return start(freshSeed());
    if (playing) radio.pause();
    else void radio.resume();
    toggle(!playing);
  }
  play.onclick = playback;
  roll.onclick = () => start(freshSeed());
  const shell = open => {
    root.classList.toggle('ir-window', open);
    decorate(menu, open ? 'focus' : 'menu', open ? text.focus : text.menu);
    if (!open) window.scrollTo(0, 0);
  };
  menu.onclick = () => shell(!root.classList.contains('ir-window'));
  function showPanel(edit) {
    decorate(find('.ir-apply'), 'check', edit ? text.confirm : text.done);
    field.disabled = field.hidden = !edit;
    level.hidden = edit;
    field.value = seed;
    panel.setAttribute('aria-label', edit ? text.seed : text.volume);
    panel.showModal();
    if (edit) { field.focus(); field.select(); }
    else level.focus();
  }
  enter.onclick = () => showPanel(true);
  volume.onclick = () => showPanel(false);
  level.oninput = () => radio.level(level.valueAsNumber/100);
  bindDialogDismiss(panel, () => panel.close(), { button: close });
  find('form').onsubmit = event => {
    event.preventDefault();
    panel.close();
    if (!field.disabled) void start(field.value);
  };
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || panel.open || event.isComposing || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
      if (!renderer.exit()) shell(!root.classList.contains('ir-window'));
    } else if (event.code === 'Space' && !event.target.closest('input,button,summary,a,textarea,select')) {
      event.preventDefault();
      playback();
    }
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) {
      if (playing) playback();
    } else {
      cancelAnimationFrame(drawing);
      radio?.close();
    }
  });
  previewTool();
}

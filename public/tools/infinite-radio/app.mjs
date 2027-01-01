import { bindDialogDismiss } from '../shared/dialog-events.mjs';
import { registerWebMCP, schema } from '../shared/webmcp.mjs';
import { createRadio, createRecordings } from './audio.mjs';
import { stage } from './stage.mjs';
import { waterfall } from './waterfall.mjs';
import { createSource } from './source.mjs';

const freshSeed = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function previewTool(source, jazz) {
  const number = { type: 'number' }, integer = { type: 'integer' };
  registerWebMCP({
    name: jazz ? 'infinite_jazz_preview' : 'infinite_radio_preview',
    description: `Generate opening notes with the local ${jazz ? 'jazz' : 'Continuo'} model. Loads model assets on first use. Does not play audio or change the station.`,
    inputSchema: schema({ seed: { type: 'string', minLength: 1, maxLength: 64 },
      limit: { type: 'integer', minimum: 1, maximum: 64 } }, ['seed']),
    outputSchema: schema({ events: { type: 'array', maxItems: 64, items: schema({
      seconds: number, voice: integer, pitch: integer, velocity: integer, duration: number,
    }) } }),
    async execute({ seed, limit = 16 }, { signal }) {
      return { events: await source.pull({ seed, count: limit, preview: true }, signal) };
    },
  });
}

export function mount({ root, lang, icon }) {
  const jazz = root.dataset.toolId === 'infinite-jazz';
  const size = jazz ? '11.1' : '26.2';
  const zh = lang === 'zh-CN';
  const text = zh ? {
    play: '播放', pause: '暂停', another: '随机换台', seed: '输入种子', confirm: '从头播放',
    volume: '音量', done: '确定', close: '关闭', menu: '显示站点导航', focus: '收起站点导航', back: '回到乐队',
    waterfall: '音符瀑布', stage: '乐器舞台',
    players: ['架子鼓', '低音提琴', '爵士吉他', '三角钢琴', '电钢琴', '大提琴', '中音萨克斯'],
    hint: `点「播放」后，等音乐开始。首次加载的模型和运行文件在压缩前合计约 ${size} MB。乐器录音和图片会按需加载。`, starting: '正在启动模型',
    loading: '正在加载模型', preparing: '正在准备乐器', generating: '正在生成音乐',
    error: '播放器未能正常播放。请检查网络连接，并确认浏览器允许此站点播放声音，再点「播放」重试。',
    unsupported: '请通过 HTTPS 或 localhost 打开此页。播放需要浏览器支持 WebAssembly SIMD、Web Audio、Web Crypto 和模块 Worker。',
  } : {
    play: 'Play', pause: 'Pause', another: 'Random station', seed: 'Enter seed', confirm: 'Play from the start',
    volume: 'Volume', done: 'Done', close: 'Close', menu: 'Show site navigation', focus: 'Hide site navigation', back: 'Back to the band',
    waterfall: 'Note waterfall', stage: 'Instrument stage',
    players: ['Drum kit', 'Double bass', 'Jazz guitar', 'Grand piano', 'Electric piano', 'Cello', 'Alto saxophone'],
    hint: `Click Play and wait for the music to start. The model and the files it needs on first load total about ${size} MB before compression. Instrument recordings and images load as needed.`, starting: 'Starting model',
    loading: 'Loading model', preparing: 'Preparing instruments', generating: 'Generating music',
    error: 'Playback failed. Check your connection and make sure your browser allows this site to play audio, then click Play to try again.',
    unsupported: 'Open this page over HTTPS or on localhost. Playback requires a browser with WebAssembly SIMD, Web Audio, Web Crypto and module workers.',
  };
  // Preserve the sample bank's indices, including sax at 6.
  if (jazz) delete text.players[5];
  root.innerHTML = `
    <button class="ir-play" type="button"></button>
    <p class="ir-hint">${text.hint}</p>
    <div class="ir-loading" hidden>
      <span id="ir-phase" role="status"></span><span aria-hidden="true"></span>
      <progress max="100" value="0" aria-labelledby="ir-phase"></progress>
      <span class="ir-bytes" aria-hidden="true"></span>
    </div>
    <div class="ir-controls" inert>
      <div>
        <button class="kt-button ir-menu" type="button"></button>
        <button class="kt-button ir-seed" type="button" aria-haspopup="dialog"></button>
        <button class="kt-button ir-roll" type="button"></button>
      </div>
      <div>
        <button class="kt-button ir-view" type="button"></button>
        <button class="kt-button ir-level" type="button" aria-haspopup="dialog"></button>
        <button class="kt-button ir-back" type="button" hidden></button>
      </div>
    </div>
    <div class="ir-stage" inert>
      <div class="ir-band"></div>
      <div class="ir-fall station-art" inert></div>
    </div>
    <dialog class="ir-panel"><form method="dialog">
      <button class="kt-button ir-close" type="button"></button>
      <input class="kt-field" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" required>
      <input type="range" min="0" max="100" value="60" hidden>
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
  const meter = document.createElement('span');
  meter.setAttribute('aria-hidden', 'true');
  volume.append(meter);
  const close = decorate(find('.ir-close'), 'x', text.close);
  const back = decorate(find('.ir-back'), 'arrow-left', text.back);
  const host = find('.ir-stage'), controls = find('.ir-controls');
  const panel = find('dialog'), field = find('[type=text]'), level = find('[type=range]');
  const error = find('.ir-error');
  const loading = find('.ir-loading');
  const [phase, reading, bar, bytes] = loading.children;
  const source = createSource(updateLoading, jazz);
  const recordings = createRecordings();
  let instrumentsReady, buffered;
  function prepared() {
    instrumentsReady = true;
    updateLoading();
  }
  function updateLoading() {
    if (loading.hidden) return;
    // Only the graph and WASM have a fixed total. Instruments are discovered
    // while generating the score, so never grow the denominator mid-load.
    const { received = 0, total = 0 } = source.download ?? {};
    const label = source.percent < 100 ? text.loading : !buffered ? text.starting :
      buffered === 1 && !instrumentsReady ? text.preparing : text.generating;
    const value = Math.floor((total ? 80 * received / total : 0) + 15 * buffered + (instrumentsReady ? 5 : 0));
    if (phase.textContent !== label) phase.textContent = label;
    play.setAttribute('aria-label', label);
    play.style.setProperty('--loaded', `${value}%`);
    bar.value = value;
    reading.textContent = `${value}%`;
    bytes.textContent = total && received < total ? `${(received / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB` : '';
  }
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
  function buffering(fraction) {
    if (!loading.hidden) {
      buffered = fraction;
      return updateLoading();
    }
    play.classList.toggle('ir-buffering', fraction < 1);
    play.style.setProperty('--loaded', `${fraction*100}%`);
  }
  function failed(reason) {
    console.error(root.dataset.toolId, reason);
    loading.hidden = true;
    // The source resets its own failed Worker. A failed instrument or
    // audio context can retry without discarding a healthy loaded model.
    radio?.close();
    radio = undefined;
    toggle(false);
    panel.close();
    snapshot = undefined;
    showNotes(false);
    band.exit();
    play.classList.remove('ir-buffering');
    play.removeAttribute('aria-busy');
    play.style.removeProperty('--loaded');
    root.classList.remove('ir-live');
    shell(false);
    host.inert = controls.inert = true;
    error.textContent = reason?.name === 'NotSupportedError' ? text.unsupported : text.error;
    play.focus();
  }
  function ready() {
    loading.hidden = true;
    play.style.removeProperty('--loaded');
    play.removeAttribute('aria-busy');
    enter.disabled = roll.disabled = false;
    root.classList.add('ir-live');
    host.inert = controls.inert = false;
    toggle(true);
  }
  async function start(next) {
    if (play.hasAttribute('aria-busy')) return;
    play.setAttribute('aria-busy', 'true');
    play.classList.remove('ir-buffering');
    enter.disabled = roll.disabled = true;
    play.style.removeProperty('--loaded');
    if (radio) play.setAttribute('aria-label', text.generating);
    else {
      instrumentsReady = false;
      buffered = 0;
      loading.hidden = false;
      updateLoading();
    }
    error.textContent = '';
    seed = next;
    try {
      if (!window.AudioContext || !window.crypto?.subtle || !window.Worker || !window.WebAssembly) {
        throw new DOMException(text.unsupported, 'NotSupportedError');
      }
      radio ??= createRadio(new AudioContext(), { ready, failed, buffering, prepared, recordings, pull: source.pull });
      radio.level(level.valueAsNumber/100);
      await radio.start(seed, band.load);
    } catch (error) { failed(error); }
  }
  function playback() {
    if (play.hasAttribute('aria-busy')) return;
    if (!radio) return start(seed ?? freshSeed());
    if (playing) radio.pause();
    else void radio.resume();
    toggle(!playing);
  }
  // Hover, touch-down or keyboard focus can cover the worker module round trips.
  // A failed warm-up is optional; the click path still reports actionable errors.
  function prepare() {
    if (window.Worker && !radio) {
      try { source.prepare?.(); } catch { /* Retry on Play. */ }
    }
  }
  play.addEventListener('pointerenter', prepare, { once: true });
  play.addEventListener('focus', prepare, { once: true });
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
  level.oninput = () => {
    meter.style.setProperty('--volume', `${level.value}%`);
    volume.title = `${text.volume} ${level.value}%`;
    radio?.level(level.valueAsNumber/100);
  };
  level.oninput();
  bindDialogDismiss(panel, () => panel.close(), { button: close });
  find('form').onsubmit = event => {
    event.preventDefault();
    panel.close();
    if (!field.disabled) void start(field.value);
  };
  const guide = document.querySelector('.kt-title .tool-guide');
  function dismissGuide(event) {
    if (guide?.open && !guide.contains(event.target)) guide.open = false;
  }
  document.addEventListener('pointerdown', dismissGuide);
  document.addEventListener('focusin', dismissGuide);
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || panel.open || event.isComposing || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
      if (guide?.open) {
        guide.open = false;
        guide.querySelector('summary').focus();
      } else if (root.classList.contains('ir-live') && !document.querySelector('.nav-open') && !renderer.exit()) {
        shell(!root.classList.contains('ir-window'));
      }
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
      source.close();
    }
  });
  previewTool(source, jazz);
}

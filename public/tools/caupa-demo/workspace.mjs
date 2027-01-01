import { controls, modes } from './controls.mjs';
import { add, mul, clamp } from './field.mjs';
import { camera } from './depth.mjs';
import { View, slicePoint } from './view.mjs';
import { maxZoomGainDb } from '../shared/acoustic-beamformer.mjs';

// Only the active inspector is shown. Hardware actions are deliberately separate
// from navigation and preview, and stop controls always stay outside the drawer.
export function workspace(root, ctx, { edit, finish, preview, refresh }) {
  const { t, icon, s } = ctx;
  const { button, pick, label, check, n, row } = controls(ctx);
  const el = (id) => root.querySelector('#cp-' + id);
  const nav = (id) => root.querySelector(`[data-nav="${id}"]`);
  const paths = {
    orbit: 'M20 9c-1-2-4-3-8-3C6 6 2 9 2 12s4 6 10 6 10-3 10-6 M16 9h4V5 M12 2v3m0 14v3',
    move: 'M2 12h20m-3-3 3 3-3 3M5 9l-3 3 3 3M12 2v20M9 5l3-3 3 3m-6 14 3 3 3-3',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    shrink: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
    cube: 'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5m-9 5v10',
    help: 'M9 8a3 3 0 1 1 4 3c-1 .4-1 1-1 2.5m0 3v.1 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  };
  const glyph = (id) =>
    paths[id]
      ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`
      : icon(id).outerHTML;
  const panels = {
    settings: ['sliders', 'Controls|参数'],
    display: ['layers', 'Display|显示'],
    monitor: ['activity', 'Monitor|监视'],
    device: ['plug', 'Device|设备'],
    help: ['help', 'Navigation|操作指南'],
  };
  const key = (id, symbol, title, caption = false) =>
    `<button type="button" class="kt-button" data-nav="${id}" ${panels[id] ? 'aria-controls="cp-drawer" aria-expanded="false"' : ''} title="${label(title)}" aria-label="${label(title)}">${glyph(symbol)}${caption ? `<span>${label(title)}</span>` : ''}</button>`;
  const menu = (symbol, html) =>
    `<div class="cp-select">${glyph(symbol)}${html}${glyph('chevron-down')}</div>`;
  const shortcuts = [
    ['Rotate|旋转', 'Drag|拖动'],
    ['Pan|平移', 'Right drag / Shift + drag|右键拖动 / Shift + 拖动'],
    ['Zoom|缩放', 'Scroll / pinch|滚轮 / 双指捏合'],
    ['Center here|此处归中', 'Double-click|双击'],
    ['Move focus|移动焦点', 'Drag crosshair|拖动准星', true],
    ['Move along axis|沿轴移动', 'G → drag X, Y, Z|G → 拖动 X、Y、Z', true],
    ['Orbit / pan|旋转 / 平移', 'R / H'],
    ['Frame focus|焦点归中', 'F'],
    ['Reset view|复位视角', 'Home / 0'],
    ['Front / side / top|前视 / 侧视 / 俯视', '1 / 3 / 7'],
    ['Perspective / ortho|透视 / 正交', '5'],
    ['Orbit by 10°|旋转 10°', 'Alt + ← ↑ ↓ →'],
    ['Pan|平移', 'Alt + Shift + ← ↑ ↓ →'],
    ['Zoom|缩放', '+ / −'],
    ['XY / Z · 1 mm', '← ↑ ↓ → / PgUp PgDn', true],
    ['Fine step|微调', 'Shift · 0.1 mm', true],
    ['Preview / stop|预览 / 停发', 'Space|空格', true],
    ['E-stop|急停', 'Esc'],
  ];
  const slider = (k, l, lo, hi, unit) =>
    `<label class="cp-range"><span>${label(l)} <b>${s[k]} ${unit}</b></span><input type="range" min="${lo}" max="${hi}" step="1" data-key="s.${k}" value="${s[k]}" data-unit="${unit}"></label>`;
  root.innerHTML = `<div id="cp-stage">
    <div class="cp-bar">
      <div class="cp-cluster" id="cp-mode">${menu('cube', pick('mode', 'Experiment|实验', modes))}
        ${button('preview', 'Preview|预览', 'play', true)}${button('depth', 'Start|启动', 'play', true)}<strong id="cp-state"></strong></div>
      <div class="cp-cluster" id="cp-live" hidden>${button('run', 'Run on device|实机运行', 'activity', true)}${button('stop', 'Stop|停发', 'square')}${button('hard', 'E-stop|急停')}</div>
      <div class="cp-cluster cp-tabs">${['settings', 'display', 'monitor', 'device'].map((id) => key(id, ...panels[id], true)).join('')}${key('full', 'expand', 'Full screen|全屏')}</div>
    </div>
    <div id="cp-viewport">
      <canvas id="cp-gl" aria-hidden="true"></canvas>
      <canvas id="cp-map" tabindex="0" aria-label="${t('Acoustic field. Drag to rotate. Arrows move the focus. Home resets the view.', '三维声场。拖动旋转，方向键移动焦点，Home 复位视角。')}"></canvas>
      <div id="cp-cloud" hidden></div><div id="cp-cursor" hidden></div>
      <div id="cp-slice">${menu('layers', pick('slice', 'View|视角', { '3D': '3D', XY: 'XY', XZ: 'XZ', YZ: 'YZ' }))}</div>
      <div id="cp-axes">${['X', 'Y', 'Z'].map((a, i) => `<button type="button" data-nav="${a}" title="${label(['Side|侧视', 'Front|前视', 'Top|俯视'][i])}">${a}</button>`).join('')}</div>
      <div class="cp-rail">
        <div>${key('orbit', 'orbit', 'Rotate (R)|旋转 (R)')}${key('pan', 'hand', 'Pan (H)|平移 (H)')}${key('move', 'move', 'Move focus (G)|移动焦点 (G)')}</div>
        <div>${key('in', 'plus', 'Zoom in (+)|放大 (+)')}${key('out', 'minus', 'Zoom out (−)|缩小 (−)')}${key('center', 'focus', 'Frame focus (F)|焦点归中 (F)')}${key('reset', 'refresh-cw', 'Reset view (Home)|复位视角 (Home)')}</div>
        <div>${key('help', ...panels.help)}</div>
      </div>
      <section id="cp-acoustic" hidden>
        <div class="cp-listen">
          <div class="cp-pair"><strong id="cp-listen-state" role="status"></strong><span id="cp-frequency"></span></div>
          <div class="cp-pair cp-listen-inputs">
            ${slider('listenGain', 'Input gain|拾音增益', 0, maxZoomGainDb, 'dB')}
            ${slider('suppression', 'Noise reduction|降噪强度', 0, 100, '%')}
            ${slider('volume', 'Headphone volume|耳机音量', 0, 100, '%')}
          </div>
          <div class="cp-pair">${button('noise', 'Learn background|采样底噪')}<span id="cp-noise" role="status"></span></div>
          <div class="cp-pair"><span>${t('Set gain / Limiter reduction', '设定倍数 / 限幅衰减')}</span><span id="cp-boost"></span></div>
          <div class="cp-pair"><span>${t('RX0–RX3 level', 'RX0–RX3 电平')}</span><span id="cp-listen-level"></span></div>
          <div class="cp-pair"><span>${t('Beam direction', '拾音方向')}</span><span id="cp-rx"></span></div>
          <p>${t('Start with low headphone volume. Ultrasound stays off.', '请从低耳机音量开始。超声发射保持关闭。')}</p>
        </div>
      </section>
      <div id="cp-hint"></div><output role="status" id="cp-message"></output>
      <output id="cp-focus-coord" aria-live="polite"></output>
      <div id="cp-legend"><div><span></span><span></span></div><i></i></div>
      <button id="cp-xyz" type="button" data-nav="settings" title="${t('Edit coordinates', '编辑坐标')}"></button>
    </div>
    <aside id="cp-drawer" class="kt-panel" hidden aria-labelledby="cp-heading">
      <div class="cp-pair"><h2 id="cp-heading"></h2>${key('close', 'x', 'Close|关闭')}</div>
      <section id="cp-settings" hidden><div id="cp-panel"></div></section>
      <section id="cp-display" hidden><div id="cp-options"></div></section>
      <section id="cp-monitor" hidden>
        <div class="cp-pair"><h3>${t('Aperture', '阵元孔径')}</h3><strong id="cp-count"></strong></div><div id="cp-layer"></div>
        <canvas id="cp-aperture" width="440" height="440" aria-label="${t('84 transmitters and 4 microphones', '84 个换能器与 4 个麦克风')}"></canvas>
        <output id="cp-probe"></output>
        <h3>${t('Signal', '信号')}</h3><div id="cp-trace"></div>
        <canvas id="cp-scope" width="650" height="200" aria-label="${t('Signal traces', '信号波形')}"></canvas><output id="cp-reading"></output>
        <output id="cp-metrics"></output>
      </section>
      <section id="cp-device" hidden><div id="cp-ports"></div><div id="cp-board"></div><h3>${t('Device status', '设备遥测')}</h3><output id="cp-info"></output></section>
      <section id="cp-help" hidden><dl></dl></section>
    </aside>
    </div><input hidden type="file" id="cp-file">`;
  const map = el('map'),
    stage = el('stage'),
    drawer = el('drawer');
  const fieldLabel = map.getAttribute('aria-label');
  const view = new View(map, el('aperture'), el('gl'), (error, reason) => {
    if (['depth', 'acoustic'].includes(s.mode)) { view.updated = true; return; }
    const message = el('message');
    const detail = error.message?.split('\n')[0].slice(0, 160);
    message.textContent = {
      insecure: t('Open this page over HTTPS or on localhost to use WebGPU.', '请通过 HTTPS 或 localhost 打开此页，以使用 WebGPU。'),
      api: t('WebGPU is unavailable in this browser. Open the page in a browser with WebGPU support.', '当前浏览器未提供 WebGPU，请在支持 WebGPU 的浏览器中打开此页。'),
      adapter: t('WebGPU could not find a graphics adapter. Check that graphics acceleration is on and that your graphics driver is up to date.', 'WebGPU 找不到可用的图形适配器。请确认已开启图形加速，并检查显卡驱动是否需要更新。'),
      lost: t('WebGPU lost its connection to the graphics device. Reload the page to try again.', 'WebGPU 与图形设备的连接已中断。请重新加载页面再试。'),
      render: t('WebGPU rendering failed', 'WebGPU 渲染失败') + (detail ? t(`: ${detail}`, `：${detail}`) : ''),
    }[reason];
    message.classList.add('cp-error');
    console.error('CAUPA WebGPU:', error);
  }),
    cam = view.camera;
  const orbit = () => s.slice === '3D';
  let open = '',
    hideHint = false,
    settle,
    from;
  function show(id, source) {
    open = id;
    drawer.hidden = !id;
    for (const k in panels) {
      el(k).hidden = k !== id;
      nav(k).setAttribute('aria-expanded', String(id === k));
    }
    view.updated = true;
    if (id) {
      from = source ?? nav(id);
      el('heading').textContent = label(panels[id][1]);
      el(id).scrollTop = 0;
      nav('close').focus({ preventScroll: true });
    } else from?.focus({ preventScroll: true });
  }
  function updateTools() {
    nav('orbit').hidden = !orbit();
    el('axes').hidden = !orbit();
    for (const k of ['orbit', 'move', 'pan']) nav(k).setAttribute('aria-pressed', String(k === view.tool));
    map.dataset.tool = view.tool;
    el('hint').textContent = s.mode === 'depth'
      ? t('Start emits ultrasound bursts. Drag to rotate. Hover over a point to see its XYZ coordinates.', '「启动」会发射超声短脉冲。拖动可旋转视图，将光标移到点上可查看 XYZ 坐标。')
      : s.draw
      ? t('Draw a path', '拖动绘制轨迹')
      : view.tool === 'move'
        ? t('Drag to move focus', '拖动移动焦点')
        : hideHint
          ? ''
          : matchMedia('(pointer:coarse)').matches
            ? t('Drag to rotate. Pinch to zoom.', '拖动旋转，双指缩放')
            : t(
                'Drag to rotate   ·   Scroll to zoom   ·   Drag crosshair to move',
                '拖动旋转　滚轮缩放　拖动准星移动焦点',
              );
    view.updated = true;
  }
  function render() {
    const three = orbit();
    const depth = s.mode === 'depth', acoustic = s.mode === 'acoustic';
    stage.classList.toggle('cp-listening', acoustic);
    el('acoustic').hidden = !acoustic;
    nav('display').hidden = acoustic;
    if (acoustic) {
      for (const input of el('acoustic').querySelectorAll('[type=range]')) {
        input.value = s[input.dataset.key.slice(2)];
        input.parentElement.querySelector('b').textContent = `${input.value} ${input.dataset.unit}`;
      }
    }
    for (const e of [el('slice'), nav('move'), nav('monitor'),
      root.querySelector('[data-do="run"]'), root.querySelector('[data-do="preview"]')]) e.hidden = depth || acoustic;
    root.querySelector('[data-do="depth"]').hidden = !depth && !acoustic;
    el('cloud').hidden = !depth;
    el('help').firstElementChild.innerHTML = shortcuts.filter(([, , fieldOnly]) => !depth || !fieldOnly)
      .map(([a, b]) => `<dt>${label(a)}</dt><dd>${label(b)}</dd>`).join('');
    el('cursor').hidden = true;
    map.setAttribute('aria-label', depth ? t('3D ultrasound echoes. Drag to rotate. Home resets the view.', '三维超声回波。拖动旋转，Home 复位。') : fieldLabel);
    const projection = `<label class="cp-check"><input type="checkbox" id="cp-projection" ${cam.perspective ? 'checked' : ''}>${t('Perspective', '透视')}</label>`;
    el('options').innerHTML = depth ?
      projection + check('gridVisible', 'Grid|网格') + check('arrayVisible', 'Array|阵列') +
      `<p>${t('Grid in mm. Color shows range from the array. Brighter points have stronger support.', '网格单位为毫米。颜色表示到阵列的距离，越亮表示信号支持越强。')}</p>` :
      pick('field', 'Field|声场', {
        db: 'Pressure / dB|声压 dB',
        linear: 'Magnitude|声压幅值',
        phase: 'Phase|相位',
        ...(!three ? { potential: 'Gor’kov U', force: '−∇U' } : {}),
      }) +
      (s.mode !== 'tweezers' ? '' :
        (three && s.field !== 'phase' ? check('envelope', 'TDM RMS envelope|TDM 均方根包络') : '') +
        (['potential', 'force'].includes(s.field) ? check('average', 'Time-averaged U|时间平均势场') : '') +
        pick('slot', 'Instantaneous slot|瞬时槽', { 0: '1', 1: '2', ...(s.trap === 'vortexBottle' ? { 2: '3', 3: '4' } : {}) })) +
      (three
        ? slider('cutoff', 'Show above|显示阈值', -40, -3, 'dB') +
          slider('opacity', 'Opacity|不透明度', 5, 100, '%') +
          projection +
          check('fieldVisible', 'Sound field|声场') +
          (s.field === 'phase' ? '' : check('surfaces', 'Pressure surfaces|等压面')) +
          pick('section', 'Cutaway|剖开声场', { none: 'Off|关闭', XY: 'XY', XZ: 'XZ', YZ: 'YZ' }) +
          (s.section === 'none' ? '' : slider('cutOffset', 'From focus|距焦点', -100, 100, 'mm'))
        : row(
            n('span', 'Width / mm|宽度 mm', 1),
            n('offset', 'Offset / mm|偏移 mm'),
            '',
          ) + (['linear', 'db'].includes(s.field) ? check('iso', 'Contours|等压线') : '')) +
      (['potential', 'force'].includes(s.field) || (s.mode === 'tweezers' && three && s.envelope && s.field !== 'phase')
        ? '' : check('travel', 'Slow waves|慢放行波')) +
      check('gridVisible', 'Grid|网格') +
      check('arrayVisible', 'Array|阵列') +
      check('targetVisible', 'Focus|焦点') +
      check('pov', 'Light trail|光轨') +
      `<p>${t('The pressure scale uses the peak in the current volume or slice as its reference. Use it to compare points within that view. The model assumes the saved phase trims cancel emitter errors. The Drive layer shows the electrical commands.', '声压图以当前体积或切面的峰值为基准，可以用图例比较同一幅图里的不同位置。模型假定已存的相位补偿会抵消阵元误差。「发射」图层显示驱动指令。')}</p>`;
    if (three)
      el('projection').onchange = (e) => {
        cam.perspective = e.target.checked;
        view.updated = true;
      };
    el('xyz').hidden = depth || s.mode === 'cal';
    refresh('s.slice');
    updateTools();
  }
  function hud() {
    const xyz = s.center.map((v, i) => `${'XYZ'[i]} ${+v.toFixed(2)}`).join('   ') + ' mm';
    if (el('xyz').textContent !== xyz) el('xyz').textContent = xyz;
    const focus = el('focus-coord');
    if (focus) {
      const age = view.focusActivity ? performance.now() - view.focusActivity : Infinity;
      if (view.focusScreen && age < 950) {
        const opacity = age < 130 ? Math.min(1, age / 90) : age < 280 ? 1 : Math.max(0, 1 - (age - 280) / 670);
        focus.hidden = false;
        focus.style.left = `${Math.min(86, Math.max(14, (view.focusScreen[0] / Math.max(1, map.clientWidth)) * 100))}%`;
        focus.style.top = `${Math.min(82, Math.max(18, (view.focusScreen[1] / Math.max(1, map.clientHeight)) * 100))}%`;
        focus.style.opacity = String(opacity);
        focus.textContent = s.center.map((v, i) => `${'XYZ'[i]} ${+v.toFixed(2)}`).join('   ') + ' mm';
      } else {
        focus.hidden = true;
      }
    }
    if (orbit())
      for (const [i, id] of ['X', 'Y', 'Z'].entries()) {
        const a = nav(id),
          x = cam.right[i],
          y = -cam.up[i];
        a.style.left = `${50 + 35 * x}%`;
        a.style.top = `${50 + 35 * y}%`;
        a.style.setProperty('--arm', `${Math.max(0, Math.hypot(x, y) * 35 - 12)}px`);
        a.style.setProperty('--angle', `${Math.atan2(-y, -x)}rad`);
        a.style.zIndex = Math.round(10 + 5 * cam.back[i]);
      }
    const legend = el('legend'),
      cut = orbit() ? s.cutoff : -32;
    legend.hidden = s.mode !== 'depth' && orbit() && !s.fieldVisible;
    const depth = s.mode === 'depth';
    const { near: low, far: high } = camera;
    const id = depth ? `depth${low}/${high}` : s.field + cut + orbit();
    if (legend.dataset.key !== id) {
      legend.dataset.key = id;
      legend.dataset.field = depth ? 'depth' : s.field;
      legend.classList.toggle('cp-slice', !orbit());
      const [a, b] =
        depth ? [`${low} m`, `${high} m`] : s.field === 'db'
          ? [`${cut}`, '0 dB']
          : s.field === 'linear'
            ? ['0', '1']
            : s.field === 'phase'
              ? ['−π', 'π']
              : ['min', 'max'];
      legend.querySelector('span').textContent = a;
      legend.querySelector('span:last-child').textContent = b;
    }
  }
  function changed(focus = false) {
    el('cursor').hidden = true;
    if (!hideHint) {
      hideHint = true;
      updateTools();
    }
    if (s.mode === 'depth') view.autoRange = false;
    view.updated = view.fast = true;
    if (focus) view.focusActivity = performance.now();
    clearTimeout(settle);
    settle = setTimeout(() => {
      view.fast = false;
      view.updated = true;
    }, 150);
    refresh('s.span', 's.offset');
  }
  function reset() {
    view.reset(s, false, ctx.boards);
    if (el('projection')) el('projection').checked = cam.perspective;
    view.tool = orbit() ? 'orbit' : 'move';
    updateTools();
  }
  function full(on) {
    stage.classList.toggle('cp-full', on);
    const b = nav('full'),
      title = on ? t('Exit full screen', '退出全屏') : t('Full screen', '全屏');
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = glyph(on ? 'shrink' : 'expand');
  }
  document.addEventListener('fullscreenchange', () => full(document.fullscreenElement === stage));
  function command(id, source) {
    if (s.mode === 'depth' && id === 'move') return;
    if (panels[id] || id === 'close') return show(id === open || id === 'close' ? '' : id, source);
    if (id === 'full') {
      if (document.fullscreenElement) void document.exitFullscreen();
      else if (stage.classList.contains('cp-full')) full(false);
      else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => full(true));
      else full(true);
      return;
    }
    map.focus({ preventScroll: true });
    if (id === 'reset') reset();
    if (id === 'center') view.reset(s, true);
    if (id === 'in' || id === 'out') view.zoom(s, id === 'in' ? 0.8 : 1.25);
    if (['pan', 'move', 'orbit'].includes(id)) {
      if (id === 'orbit' && !orbit()) return;
      view.tool = id;
      if (id === 'move') {
        s.targetVisible = true;
        refresh('s.targetVisible');
      }
    }
    if (orbit()) {
      if (id === 'X') cam.angles(cam.back[0] > 0.999 ? -90 : 90, 0);
      if (id === 'Y') cam.angles(cam.back[1] < -0.999 ? 180 : 0, 0);
      if (id === 'Z') cam.angles(0, cam.pitch === 90 ? -90 : 90);
      if (id === 'projection') cam.perspective = !cam.perspective;
      el('projection').checked = cam.perspective;
    }
    if (id !== 'reset') changed();
    updateTools();
  }
  stage.addEventListener('click', (e) => {
    const button = e.target.closest('[data-nav]');
    if (button === el('xyz')) {
      if (open !== 'settings') show('settings', button);
      el('settings').scrollTop = 0;
      root.querySelector('[data-key="s.center.0"]')?.select();
    } else if (button) command(button.dataset.nav, button);
  });
  function escape() {
    if (open) show('');
    if (!document.fullscreenElement && stage.classList.contains('cp-full')) full(false);
  }
  const pointers = new Map();
  let drag;
  const point = (e) => {
    const r = map.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const pinch = () => {
    const [a, b] = pointers.values();
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]))];
  };
  function slice(x, y) {
    const w = map.clientWidth,
      h = map.clientHeight;
    edit(slicePoint(s, x / w - 0.5, (h / 2 - y) / w, view.pan));
  }
  map.oncontextmenu = (e) => e.preventDefault();
  map.onpointerleave = () => (el('cursor').hidden = true);
  map.onwheel = (e) => {
    e.preventDefault();
    view.zoom(s, Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1) * 0.0015, -0.5, 0.5)), ...point(e));
    changed();
  };
  map.onpointerdown = (e) => {
    if (e.button > 2) return;
    el('cursor').hidden = true;
    e.preventDefault();
    map.focus({ preventScroll: true });
    map.setPointerCapture(e.pointerId);
    const [x, y] = point(e);
    pointers.set(e.pointerId, [x, y]);
    if (pointers.size > 1) {
      drag = null;
      return;
    }
    const hit = (p) => Math.hypot(p.x - x, p.y - y) < (e.pointerType === 'touch' ? 26 : 18);
    const axis = view.arrows?.find(hit),
      handle = view.handles?.find(hit);
    const mode =
      e.button || e.shiftKey || view.tool === 'pan' ? 'pan' : s.draw || axis || handle ? 'move' : view.tool;
    const z = cam.project(handle?.point ?? s.center, map.clientWidth, map.clientHeight)[2];
    drag = { mode, axis, origin: s.center, x, y, z: cam.convergence * z >= 0.999 ? 0 : z };
    map.dataset.drag = mode;
    if (mode === 'move' && !orbit() && e.pointerType !== 'touch') slice(x, y);
  };
  map.onpointermove = (e) => {
    const prev = pointers.get(e.pointerId),
      [x, y] = point(e);
    if (!prev) {
      if (s.mode === 'depth') {
        const hit = view.returns?.findLast(({ screen: [u, v] }) => Math.hypot(x - u, y - v) < 10);
        const cursor = el('cursor');
        cursor.hidden = !hit;
        if (hit) cursor.textContent = hit.mm.map((v, i) => `${'XYZ'[i]} ${Math.round(v)}`).join('  ') +
          ` mm\nR ${hit.range.toFixed(3)} m   +${hit.db.toFixed(1)} dB`;
        return;
      }
      const near = (p) => Math.hypot(x - p.x, y - p.y) < 18;
      map.classList.toggle('cp-hit', !!(view.arrows?.some(near) || view.handles?.some(near)));
      return;
    }
    if (pointers.size > 1) {
      const [a, b, d] = pinch();
      pointers.set(e.pointerId, [x, y]);
      const [u, v, r] = pinch();
      view.zoom(s, d / r, a, b);
      view.shift(s, u - a, v - b);
      changed();
      return;
    }
    if (!drag) return;
    const dx = x - prev[0],
      dy = y - prev[1];
    pointers.set(e.pointerId, [x, y]);
    if (drag.mode === 'pan') view.shift(s, dx, dy);
    else if (drag.mode === 'orbit') cam.angles(cam.yaw - dx * 0.4, cam.pitch + dy * 0.4);
    else if (drag.axis) {
      const p = [...drag.origin];
      p[drag.axis.i] += drag.axis.distance(x - drag.x, y - drag.y);
      edit(p);
    } else if (orbit()) edit(add(s.center, cam.delta(dx, dy, map.clientHeight, drag.z)));
    else slice(x, y);
    changed(drag?.mode === 'move');
  };
  map.onpointerup =
    map.onpointercancel =
    map.onlostpointercapture =
      (e) => {
        if (!pointers.delete(e.pointerId)) return;
        if (drag?.mode === 'move' && !orbit() && e.pointerType === 'touch' && e.type === 'pointerup')
          slice(...point(e));
        if (!pointers.size) {
          drag = null;
          delete map.dataset.drag;
          finish();
        }
      };
  map.ondblclick = (e) => {
    if (!orbit() || view.tool === 'move') return;
    const [x, y] = point(e);
    view.shift(s, map.clientWidth / 2 - x, map.clientHeight / 2 - y);
      changed(true);
  };
  map.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const arrow = {
      ArrowUp: [0, 1, 0],
      ArrowDown: [0, -1, 0],
      ArrowLeft: [-1, 0, 0],
      ArrowRight: [1, 0, 0],
      PageUp: [0, 0, 1],
      PageDown: [0, 0, -1],
    }[e.key];
    const id = {
      r: 'orbit',
      g: 'move',
      h: 'pan',
      f: 'center',
      0: 'reset',
      home: 'reset',
      '+': 'in',
      '=': 'in',
      '-': 'out',
      1: 'Y',
      3: 'X',
      7: 'Z',
      5: 'projection',
      '?': 'help',
    }[e.key.toLowerCase()];
    if (e.code === 'Space') {
      if (!e.repeat) preview();
    } else if (arrow) {
      if (e.altKey) {
        if (e.shiftKey || !orbit()) view.shift(s, arrow[0] * 24, -arrow[1] * 24);
        else cam.angles(cam.yaw + arrow[0] * 10, cam.pitch + arrow[1] * 10);
      } else if (s.mode !== 'depth') edit(add(s.center, mul(arrow, e.shiftKey ? 0.1 : 1)));
    } else if (id) command(id);
    else return;
    e.preventDefault();
    changed(!!arrow);
  };
  reset();
  // Enter native fullscreen only in response to the user's button press.
  full(true);
  return { view, show, render, reset, hud, escape };
}

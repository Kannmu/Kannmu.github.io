import { serializeCsv } from '../shared/csv-export.mjs';
import { bindFilePicker } from '../shared/file-intake.mjs';
import { registerWebMCP, schema } from '../shared/webmcp.mjs';
import {
  defaults,
  amplitude,
  board,
  source,
  participants,
  arrange,
  neutral,
  formulas,
  rawFrame,
  dynamicTrapFrames,
  trapMode,
  trapPoint,
  phasePairs,
  jointFocus,
  physical,
  wavelength,
  envelopeRate,
  sameCarrier,
  microphones,
  centerMic,
  pose,
  rotate,
  add,
  sub,
  mul,
  length,
  clamp,
  byte,
  illumination,
} from './field.mjs';
import { OP, bytes, guard, medium, node, direct, encodeTrims, MICROPHONE_PCM_RATE } from './protocol.mjs';
import { Session, connect, poll, configure, synchronize, readTrims } from './session.mjs';
import { controls, access, scene, preset } from './controls.mjs';
import { sample, trackCenter, buildPath, readPath, apertureAt, options, dynamicRoute, TrapMotion } from './path.mjs';
import { workspace } from './workspace.mjs';
import { scope, waterfall } from './view.mjs';
import { analyze, simulatedCapture, AudioSource } from './signal.mjs';
import { createAcousticZoom } from '../shared/acoustic-beamformer.mjs';
import { AudioOutput } from '../shared/audio-output.mjs';
import { depthPlan } from './depth.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flags = (x, list) =>
  list
    .split(' ')
    .filter((_, i) => x & (1 << i))
    .join(' ') || '—';
const stateNames = ['IDLE', 'WAIT', 'MEASURE', 'SOLVE', 'VERIFY', 'OK', 'FAIL', 'WRITE'];
const round = (n, d = 2) => (Number.isFinite(n) ? +n.toFixed(d) : '—');
const point = (e, el) => {
  const r = el.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
};
export function mount({ root, lang, downloadFile, storage, icon }) {
  const t = (en, zh) => (lang === 'zh-CN' ? zh : en);
  const s = defaults(),
    boards = [board()],
    local = {
      board: 0,
      open: {},
      index: 0,
      group: 'single',
      selected: new Set([0]),
      phase: 0,
      power: 128,
      on: true,
      mic: centerMic,
      trace: 'amplitude',
    };
  scene(s, 'haptics');
  const el = (id) => root.querySelector('#cp-' + id);
  const btn = (k) => root.querySelector(`[data-do="${k}"]`);
  const field = (k) => root.querySelector(`[data-key="${k}"]`);
  const set = (id, msg) => {
    const e = el(id);
    if (e && e.textContent !== String(msg)) e.textContent = msg;
  };
  const ctx = {
    s,
    boards,
    local,
    get b() {
      return boards[local.board];
    },
    t,
    icon,
  };
  const current = () => ctx.b;
  const sensing = () => ['depth', 'acoustic'].includes(s.mode);
  let acoustic, player;
  const { row, button, pick, select } = controls(ctx);
  const ui = workspace(root, ctx, {
    edit,
    refresh,
    finish() {
      if (s.draw && drawing.length > 1) {
        s.draw = false;
        render();
      }
      drawing = [];
    },
    preview() {
      if (sensing()) {
        if (task) void halt(false);
        return;
      }
      if (session.tweezers) session.tweezers.follow();
      else if (session.running) void halt(false);
      else if (!btn('preview').disabled) btn('preview').click();
    },
  });
  const { view } = ui;
  let playing = false,
    time = 0,
    dirty = true,
    path = [],
    last = performance.now(),
    hover = null,
    scanId = 0,
    grid = null,
    depth = null,
    measurement,
    task = false;
  let drawing = [],
    parked, route, simulation,
    previousRate = s.rate,
    ramp = 0,
    previewAudio = new AudioSource();
  const notify = (msg, error = false) => {
    set('message', msg);
    el('message').classList.toggle('cp-error', error);
  };
  const fail = (e) => {
    if (!['AbortError', 'NotFoundError'].includes(e.name)) notify(e.message || String(e), true);
  };
  const session = new Session(boards, fail, status);
  const linked = () => boards.filter((b) => b.link);
  const canUseHeight = (b) => b.link && b.cal?.state === 5 && b.cal.distance >= 40 && b.cal.distance <= 250;
  let liveTimer;
  function status() {
    const active = linked(),
      armed = active.filter((b) => b.armed);
    if (session.running && !session.engine.endsWith('Seq')) {
      if (!liveTimer) liveTimer = setInterval(stream, 1);
    } else if (liveTimer) {
      clearInterval(liveTimer);
      liveTimer = null;
    }
    const calibrating = active.some((b) => b.job || b.status?.mode === 4 || b.status?.state === 7);
    const auxiliary = calibrating
      ? t('Calibration', '校准中')
      : active.some((b) => b.solo)
        ? 'DIRECT'
        : task
          ? t('Acquiring…', '采集中…')
          : '';
    set(
      'state',
      armed.length
        ? `PA9 / ${t('Armed', '已武装')} ${armed.map((b) => b.name).join(' ')}`
        : session.busy
          ? t('Uploading…', '上传中…')
          : session.running
            ? t('Device running', '实机运行中')
            : auxiliary || (sensing()
              ? current().link ? `USB ${current().name}` : t('Not connected', '未连接')
              : active.length ? `USB × ${active.length}` : t('Simulation', '仿真')),
    );
    el('live').hidden = !active.length;
    el('state').classList.toggle('cp-live-status', !!active.length);
    btn('run').disabled =
      !participants(boards, s).some((b) => b.enabled && b.link) ||
      session.busy ||
      calibrating ||
      task ||
      ['sonar', 'cal', 'depth', 'acoustic'].includes(s.mode);
    btn('depth').disabled = !!(task || session.running || session.busy || calibrating);
    if (el('transmit')) {
      el('transmit').disabled = task;
      if (btn('points')) btn('points').disabled = !cloud().length;
    }
    const driver = session.tweezers;
    if (btn('lock')) {
      btn('lock').disabled = !session.running || driver?.stage !== 'catch';
      btn('track').disabled = driver?.stage !== 'track' || !route;
      btn('hover').disabled = driver?.stage !== 'track';
      field('b.speed').disabled = !!driver;
      for (const k of ['maxSpeed', 'maxAccel', 'workMaster'])
        field('s.' + k).disabled = driver?.stage === 'lock';
    }
    if (driver) btn('run').disabled = true;
    btn('stop').lastChild.textContent = s.mode === 'tweezers' ? t('Release', '释放停发') : t('Stop', '停发');
    btn('run').lastChild.textContent = s.mode === 'tweezers' ? t('Catch', '捕获') : session.running
      ? t('Apply & restart', '重新运行')
      : t('Run on device', '实机运行');
    // A paused viewport must not suggest that resident output is paused.
    btn('preview').disabled = !!(session.running || session.busy);
    field('local.board').disabled = !!(
      session.busy ||
      task ||
      (session.running && ['up', 'down'].includes(s.layout))
    );
    for (const k of ['solo', 'commit', 'cal', 'capture', 'grid', 'bscan', 'sync', 'pair', 'trimSweep']) {
      if (btn(k))
        btn(k).disabled = !!(
          session.busy ||
          task ||
          calibrating ||
          (['solo', 'commit', 'cal', 'sync'].includes(k) && !current().link)
        );
    }
    if (btn('resonate')) btn('resonate').disabled = !!(calibrating || session.busy || task ||
      !current().link || !current().resonance || current().sync?.mode);
    if (btn('calHeight')) btn('calHeight').disabled = calibrating || !canUseHeight(current());
    btn('preview').lastChild.textContent = playing ? t('Pause', '暂停') : t('Preview', '预览');
    btn('preview')
      .querySelector('use')
      .setAttribute(
        'href',
        icon(playing ? 'pause' : 'play')
          .querySelector('use')
          .getAttribute('href'),
      );
    for (const k of ['read', 'apply', 'red', 'green', 'blue', 'dark', 'light', 'micStop'])
      if (btn(k)) btn(k).disabled = calibrating || !current().link;
    if (btn('swap')) btn('swap').disabled = !session.running || !s.engine.endsWith('Seq') || s.wait;
    if (btn('target')) btn('target').disabled = !session.running || s.engine !== 'spaceSeq' || s.nodes !== 1;
    for (const k of ['addBoard', 'removeBoard', 'connect', 'disconnect'])
      if (btn(k)) btn(k).disabled = !!(session.running || session.busy || task);
  }
  function useBoard(i) {
    acoustic = null;
    local.board = i;
    s.primary = i;
    grid = null;
    depth = null;
    measurement = null;
    selectTx(0);
    render();
  }
  function render(focusKey) {
    const scroll = el('panel').parentElement.scrollTop;
    const b = current();
    const { panels, device } = controls(ctx);
    const deviceScroll = el('device').scrollTop;
    el('ports').innerHTML = row(
      select(
        'local.board',
        'Board|板卡',
        Object.fromEntries(boards.map((b, i) => [i, `${b.name} / ${b.link ? 'USB' : t('Sim', '仿真')}`])),
      ),
      button('addBoard', 'Board|板卡', 'plus'),
      boards.length > 1 && !b.link ? button('removeBoard', 'Remove|移除', 'minus') : '',
      b.link ? button('disconnect', 'Disconnect|断开', 'plug') : button('connect', 'Connect|连接', 'plug'),
    );
    ui.render();
    el('board').innerHTML = device();
    el('device').scrollTop = deviceScroll;
    el('layer').innerHTML = pick('layer', 'Layer|图层', {
      drive: 'Drive|发射',
      trim: 'Trims|校准',
      echo: 'Echo|回波',
    });
    el('trace').innerHTML = select('local.trace', 'Signal|信号', {
      amplitude: 'A-scan / D',
      phase: 'Phase|相位',
      iq: 'I/Q',
      displacement: 'ΔZ / mm',
      doppler: 'Doppler|多普勒',
      waterfall: 'STFT|频谱瀑布',
      audio: 'Audio + ENV|音频与包络',
      spectrum: 'Audio FFT|音频频谱',
      grid: 'C-scan|面扫描',
    });
    el('panel').innerHTML = panels();
    if (focusKey) field(focusKey)?.focus({ preventScroll: true });
    el('panel').parentElement.scrollTop = focusKey === 's.mode' ? 0 : scroll;
    status();
    dirty = true;
  }
  function refresh(...keys) {
    for (const k of keys) {
      const e = field(k);
      if (!e || document.activeElement === e) continue;
      const x = access(ctx, k);
      if (e.type === 'checkbox') e.checked = x;
      else e.value = typeof x === 'number' ? round(x, 5) : x;
    }
  }
  function updateXYZ() {
    refresh('s.center.0', 's.center.1', 's.center.2');
    dirty = true;
  }
  function rebuild() {
    formulas(s);
    path = buildPath(s);
    route = s.mode === 'tweezers' ? dynamicRoute(s, path) : null;
    const distance = path.reduce((d, p, i) => d + (s.hold && !i ? 0 : length(sub(p.p, path.at(i - 1).p))), 0);
    s.frequency = 1e6 / s.stepUs / Math.max(1, s.nodes - Number(s.hold));
    if (s.mode === 'tweezers') s.frequency = route ? 1 / route.duration : 0;
    s.velocity = (s.frequency * distance) / 1000;
    refresh('s.frequency', 's.velocity', 's.stepUs');
    dirty = true;
  }
  function selectTx(index, click = false) {
    const b = current(),
      ps = b.profile.coordinates,
      [x, y] = ps[index];
    local.index = index;
    if (local.group === 'multi' && click) {
      if (local.selected.has(index)) local.selected.delete(index);
      else local.selected.add(index);
    } else {
      const test = ([a, c], i) =>
        local.group === 'all' ||
        i === index ||
        (local.group === 'ring' && Math.abs(Math.hypot(x, y) - Math.hypot(a, c)) < 220) ||
        (local.group === 'mirror' &&
          Math.abs(Math.abs(a) - Math.abs(x)) <= 100 &&
          Math.abs(c) === Math.abs(y));
      local.selected = new Set(ps.flatMap((p, i) => (test(p, i) ? [i] : [])));
    }
    const q = s.mode === 'cal' ? b.draft.channels[index] : b.edits[index];
    local.phase = q?.phase ?? 0;
    local.on = !!(q?.enabled ?? true);
    local.power = q?.gain ?? q?.level ?? 128;
  }
  function topology() {
    if (['dual', 'side'].includes(s.layout) && boards.length === 1) boards.push(board(1));
    arrange(boards, s);
    ui.reset();
    dirty = true;
  }
  const loc = (at = time) => {
    if (s.mode === 'tweezers') return session.tweezers?.location ?? simulation?.location ??
      { amp: 128, p: s.center, rgb: illumination(s, 0, 128, 0) };
    const p = sample(path, s, at);
    if (s.engine === 'env') {
      const a = session.running ? session.audio : previewAudio;
      p.amp =
        s.mode === 'audio'
          ? a.cursor
            ? byte(a.env[(a.cursor - 1) & 1023] * 128, 128)
            : s.bias
          : byte(s.level * amplitude(s, at), 128);
    }
    if (s.paint === 'flash' || s.paint === 'level') p.rgb = illumination(s, at, p.amp, 0);
    return p;
  };
  const driveChanged = () => {
    if (s.mode === 'tweezers') {
      session.tweezers?.follow();
      simulation?.hover();
      return;
    }
    if (session.running) void session.live(s, loc(), time, true);
  };
  function change(e) {
    const k = e.dataset.key;
    if (!k) return;
    if (k === 's.workMaster' && Number(e.value) > 154) {
      alert(t('Master capped at 154 (≈30% duty). Higher drive risks nonlinear shocks and phase reversal overshoot.',
        '工作增益上限为 154（约 30% 占空比）。过高会产生非线性激波或倒相过冲。'));
      e.value = 154;
    }
    if (!e.checkValidity() || e.value === '') {
      e.reportValidity();
      e.value = access(ctx, k);
      return;
    }
    const [head, ...parts] = k.split('.'),
      key = parts.pop();
    const object = parts.reduce((v, p) => v[p], ctx[head]);
    const value =
      e.type === 'checkbox' ? e.checked : typeof object[key] === 'number' ? Number(e.value) : e.value;
    object[key] = value;
    const b = current();
    // Camera, slice and display changes never enter the device edit path.
    if (
      k === 'local.trace' ||
      (head === 's' &&
        parts.length === 0 &&
        [
          'average', 'envelope', 'slot',
          'slice',
          'span',
          'offset',
          'cutAngle',
          'field',
          'gridVisible',
          'fieldVisible',
          'arrayVisible',
          'targetVisible',
          'section',
          'cutOffset',
          'opacity',
          'cutoff',
          'iso',
          'surfaces',
          'pov',
          'travel',
          'layer',
        ].includes(key))
    ) {
      if (k === 'local.trace') scope(el('scope'), []);
      if (k === 's.slice') {
        if (value === '3D' && ['potential', 'force'].includes(s.field)) s.field = 'db';
        s.draw = false;
        if (value !== '3D') ui.reset();
        else view.tool = 'orbit';
        render(k);
      } else if (k === 's.field' || k === 's.section' || k === 's.envelope') {
        ui.render();
        field(k).focus({ preventScroll: true });
      }
      view.updated = true;
      return;
    }
    if (k === 'local.board') {
      useBoard(value);
      return;
    }
    if (['local.index', 'local.group'].includes(k)) {
      selectTx(local.index);
      render(k);
      return;
    }
    const oldEngine = s.engine;
    if (sensing() && k !== 's.mode') {
      if (k === 's.volume') player?.volume(value);
      else if (k === 's.listenGain') acoustic?.setGain(value);
      else if (k === 's.suppression') acoustic?.setSuppression(value);
      else if (s.mode === 'acoustic' && acoustic && ['s.aimX', 's.aimY'].includes(k))
        acoustic.setDirection(s.aimX, s.aimY);
      else if (!task) acoustic = null;
      dirty = true;
      return;
    }
    if (k === 's.layout' && (session.active.length || task)) void halt(true);
    if (k === 's.mode') {
      if (session.active.length || task || linked().some((b) => b.cap || b.solo || b.job)) void halt(true);
      for (const device of boards) if (!device.link) device.cap = null;
      scanId++;
      previewAudio.close();
      acoustic = null;
      scene(s, value);
      simulation = parked = null;
      depth = null;
      previewAudio.reset();
      local.open = {};
      local.trace = value === 'audio' || value === 'haptics' ? 'audio' : 'amplitude';
      grid = null;
      time = 0;
      playing = false;
      topology();
      if (sensing()) ui.show('');
      selectTx(0);
      notify('');
    }
    if (s.mode === 'tweezers') {
      if (k.startsWith('s.center')) {
        s.center = trapPoint(s.center);
        e.value = s.center[key];
        updateXYZ();
      }
      if (k === 's.trap') s.slot = 0;
      if (head === 's' && k !== 's.workMaster' && k !== 's.mode') {
        const retime = !['s.trap', 's.hz'].includes(k);
        const driver = session.tweezers;
        if (driver?.motion.route && (retime || driver.resident || driver.upload)) driver.follow();
        if (retime) simulation = null;
      }
    }
    if (k === 's.segments') while (s.segmentColors.length < s.segments) s.segmentColors.push(s.color);
    if (k === 's.preset') {
      preset(s, value);
      time = 0;
    }
    if (k === 's.step' && s.step < s.width) {
      s.step = s.width;
      e.value = s.step;
    }
    if (k === 's.layout') {
      if (value === 'side') s.center = [s.gap / 2, 0, 0];
      if (value === 'dual') s.center = [0, 0, s.gap / 2];
    }
    if (['layout', 'height', 'elevation', 'gap', 'dx', 'dy', 'tiltX', 'tiltY'].includes(key)) topology();
    if (k === 'b.enabled' && !value && b.link) void halt(true);
    if (k === 's.engine' && value === 'spaceSeq') for (const q of s.sources) q.motion = 'off';
    if (k === 's.engine' && ['spaceSeq', 'space'].includes(value)) {
      s.beam = 'focus';
      s.taper = 'none';
      s.iterations = 0;
      s.phaseOnly = false;
    }
    if (k === 's.path' && s.path === 'custom' && !s.custom.length) s.custom = [[0, 0, 0]];
    if (k === 's.frequency' || k === 's.velocity') {
      if (k === 's.velocity') {
        const dist = path.reduce((d, p, i) => d + (s.hold && !i ? 0 : length(sub(p.p, path.at(i - 1).p))), 0);
        if (dist) s.frequency = (value * 1000) / dist;
      }
      if (s.frequency > 0)
        s.stepUs = clamp(Math.round(1e6 / s.frequency / Math.max(1, s.nodes - Number(s.hold))), 25, 1e9);
    }
    if (['s.input', 's.outputDivider', 's.prebuffer'].includes(k) && session.running && session.engine === 'env')
      void halt(true);
    if (k === 's.signal') {
      playing = false;
      previewAudio.close();
      previewAudio.reset();
      if (session.running && session.engine === 'env') void halt(true);
    }
    if (k === 's.seek') {
      session.audio.reset(value);
      previewAudio.reset(value);
    }
    if (k === 's.rate') ramp = s.ease / 1000;
    if (k === 's.width' && s.step < s.width) {
      s.step = s.width;
      refresh('s.step');
    }

    if (
      ['s.path', 's.lm'].includes(k) &&
      s.engine === 'env' &&
      s.mode === 'haptics' &&
      (s.path !== 'static' || s.lm)
    )
      s.engine = 'spaceSeq';
    if (
      (s.beam !== 'focus' ||
        s.taper !== 'none' ||
        s.iterations ||
        s.phaseOnly ||
        (s.engine === 'spaceSeq' && s.sources.some((q) => q.motion !== 'off'))) &&
      ['space', 'spaceSeq'].includes(s.engine)
    ) {
      s.engine = s.engine === 'space' ? 'direct' : 'rawSeq';
      refresh('s.engine');
    }

    if ((session.busy && head === 's') || (session.running && session.engine !== s.engine)) void halt(true);
    if (k === 's.variable') {
      s.from = value === 'z' ? 60 : value === 'charge' ? -3 : 0;
      s.to = value === 'z' ? 150 : value === 'charge' ? 3 : 128;
      s.increment = value === 'level' ? 8 : 1;
    }
    if (
      ['s.continuous', 's.baseband', 's.width', 's.count', 's.step', 's.start', 's.fft'].includes(k) &&
      !b.link
    )
      b.cap = null;
    if (k === 's.continuous') local.trace = value ? 'doppler' : 'amplitude';
    if (k === 's.baseband' && value) local.trace = 'amplitude';
    rebuild();
    status();
    if (
      s.engine !== oldEngine ||
      [
        's.mode',
        's.preset',
        's.trap',
        's.engine',
        's.beam',
        's.layout',
        's.path',
        's.wave',
        's.signal',
        's.taper',
        's.lm',
        's.paint',
        's.segments',
        's.sourceIndex',
        's.probe',
        's.pad',
        's.variable',
        's.wait',
        's.continuous',
        's.baseband',
      ].includes(k)
    )
      render(k);
    if (k === 's.engine' && s.engine === 'phaseSeq')
      notify(t('PHASE frames use level 128.', 'PHASE 序列使用统一电平 128。'));
    if (k.startsWith('s.center') || k.startsWith('s.angles') || k === 's.rate') driveChanged();
    if (s.mode === 'tweezers') return;
    if (session.running && session.active.includes(b) && ['b.master', 'b.steps', 'b.brightness'].includes(k))
      void b.link.send(OP.GUARD, guard(b)).catch(fail);
    if (
      session.running &&
      session.engine.endsWith('Seq') &&
      head === 's' &&
      !(s.engine === 'spaceSeq' && (k.startsWith('s.center') || k.startsWith('s.angles'))) &&
      k !== 's.rate'
    )
      notify(t('Use Hot swap to send edited nodes.', '使用「热切换」发送修改后的节点。'));
  }
  root.addEventListener('input', ({ target }) => {
    if (target.type !== 'range') return;
    target.parentElement.querySelector('b').textContent = target.value + ' ' + target.dataset.unit;
    change(target);
  });
  root.addEventListener('change', (e) => {
    try {
      change(e.target);
    } catch (err) {
      fail(err);
    }
  });
  root.addEventListener(
    'toggle',
    (e) => {
      if (e.target.dataset.part && e.target.isConnected) local.open[e.target.dataset.part] = e.target.open;
    },
    true,
  );
  function mute() {
    acoustic = null;
    player?.close();
    player = null;
  }
  async function halt(hard) {
    mute();
    simulation = null;
    playing = false;
    task = false;
    scanId++;
    session.audio.close();
    previewAudio.close();
    try {
      await session.stop(hard);
      // Publish the last completed image before announcing that the cloud is frozen.
      if (s.mode === 'depth' && depth?.shots && !task) drawDepth();
      notify(hard ? 'ESTOP' : 'STOP');
    } catch (e) {
      fail(e);
    } finally {
      render();
    }
  }
  let fileMode = '';
  function file(id, accept) {
    fileMode = id;
    el('file').accept = accept;
    el('file').click();
  }
  bindFilePicker(el('file'), async (files) => {
    try {
      const f = files[0],
        b = current();
      if (fileMode === 'audio') {
        s.end = await session.audio.file(f);
        s.seek = 0;
        session.audio.reset();
        previewAudio.samples = session.audio.samples;
        previewAudio.sampleRate = session.audio.sampleRate;
        previewAudio.reset();
        s.signal = 'file';
      } else if (fileMode === 'path') {
        const ps = readPath(await f.text(), f.name.split('.').pop().toLowerCase());
        if (!ps.length || !ps.every((p) => p.length >= 3 && p.slice(0, 3).every(Number.isFinite)))
          throw Error(t('The path file must contain at least one point. Each point needs valid X, Y and Z coordinates.', '轨迹文件至少要有一个点，每个点都需要有效的 X、Y 和 Z 坐标。'));
        s.custom = ps;
        s.path = 'custom';
        if (s.mode === 'haptics' && s.engine === 'env') {
          s.engine = s.beam === 'focus' ? 'spaceSeq' : 'rawSeq';
          if (session.active.length) await halt(true);
        }
        if (/\.(csv|json)$/i.test(f.name)) {
          s.radius = s.rise = s.stretch = 1;
        }
        rebuild();
      } else {
        const trims = JSON.parse(await f.text());
        encodeTrims(trims);
        b.draft = trims;
        selectTx(local.index);
      }
      render();
      notify(f.name);
    } catch (e) {
      fail(e);
    }
  });
  const csv = (rows, name) => downloadFile(serializeCsv(rows), `caupa-${name}.csv`, 'text/csv');

  function cloud() {
    return depth?.bands.flatMap((band) => band.points) ?? [];
  }
  async function detect(b) {
    if (task || session.running || session.busy || !sensing()) return;
    if (s.mode === 'depth' && (!b.enabled || !b.master)) throw Error(t('Enable transmission and master gain in Device.', '请在「设备」中勾选参与发射并设置总增益。'));
    const token = ++scanId;
    task = true;
    status();
    let started = false;
    try {
      const listening = s.mode === 'acoustic';
      let audioReady;
      if (listening) {
        player = new AudioOutput(s.volume);
        audioReady = player.start(MICROPHONE_PCM_RATE);
        void audioReady.catch(() => {});
      }
      if (!b.link) await action('connect');
      if (token !== scanId || b !== current() || document.hidden) return;
      const state = await b.link.send(OP.STATUS);
      if (token !== scanId || document.hidden) return;
      b.status = state;
      if (state.generation !== b.profile.generation) await readTrims(b, state.generation);
      if (token !== scanId || document.hidden) return;
      if (state.mode || b.job || state.state === 7) throw Error('UMH-84 BUSY');
      if (listening) {
        if (state.sense || b.sync?.mode) throw Error('MIC / PA9');
        await audioReady;
        if (token !== scanId || document.hidden) return;
        started = true;
        acoustic = createAcousticZoom({ positions: microphones, sampleRate: MICROPHONE_PCM_RATE, speed: b.speed,
          azimuth: s.aimX, elevation: s.aimY, gainDb: s.listenGain, suppression: s.suppression });
        try {
          await session.listenPassive(b, acoustic, (pcm) => player?.play(pcm));
        } catch (e) {
          if (e.code === 1 || e.code === 6)
            throw Error(t('Update the UMH-84 MCU and FPGA firmware to enable PCM capture.',
              '请更新 UMH-84 的 MCU 和 FPGA 固件以启用 PCM 采集。'));
          throw e;
        }
        return;
      }
      depth = depthPlan(b);
      if (!depth.bands.every((band) => band.gain.some(Boolean))) throw Error(t('No active emitters.', '没有有效发射阵元。'));
      started = dirty = true;
      await session.depth(b, depth, () => (dirty = true));
    } catch (e) {
      if (token !== scanId) return;
      if (started && !b.link) {
        mute();
        await session.stop(true);
        throw Error(`USB ${b.name} ×`);
      }
      if (started) await halt(true);
      throw e;
    } finally {
      if (token === scanId) {
        mute();
        task = false;
        dirty = true;
        status();
      }
    }
  }

  function drawAcoustic() {
    const b = current();
    set('listen-state', !task ? t('Ready', '就绪') : acoustic?.live
      ? t('Listening', '监听中') : t('Starting…', '启动中…'));
    set('frequency', b.link ? '40 kHz PCM' : 'USB —');
    const reduction = acoustic?.live ? `${round(acoustic.reductionDb, 1)} dB` : '—';
    set('boost', `${round(10 ** (s.listenGain / 20), 1)}× / ${reduction}`);
    const profile = acoustic?.noiseProfile ?? 'off';
    const noise = btn('noise');
    noise.disabled = !acoustic?.live || (!s.suppression && profile === 'off');
    const title = profile === 'off' ? t('Learn background', '采样底噪') : t('Clear background', '清除底噪样本');
    if (noise.textContent !== title) noise.textContent = title;
    set('noise', profile === 'learning' ? t('Sampling…', '采样中…')
      : !s.suppression ? t('Noise reduction off', '降噪已关闭')
      : profile === 'active' ? t('Background learned', '已应用底噪样本')
      : t('Keep the source quiet for 1.5 s', '采样时让目标声源静音 1.5 秒'));
    set('listen-level', acoustic?.live ? acoustic.levelsDb.map((level) => Math.round(level)).join(' / ') + ' dBFS' : '—');
    set('tx-level', t('Passive · TX off', '被动拾音 · 发射关闭'));
    set('rx', `${s.aimX}° / ${s.aimY}°`);
  }

  function drawDepth() {
    if (!depth && !(current().speed >= 200 && current().speed <= 500)) {
      view.clear();
      set('cloud', '200–500 m/s');
      dirty = false;
      return;
    }
    depth ??= depthPlan(current());
    const [near] = depth.bands, points = cloud();
    const hz = (band) => band.fps ? `${band.fps.toFixed(1)} Hz` : '—';
    set('cloud', `${points.length} ${t('points', '点')}` + (task && near.fps ? `   ${t('Near · rolling', '近景滚动')} ${hz(near)}` : '') +
      (task && !near.channels ? `   ${Math.min(near.shots, near.frames.length)}/${near.frames.length}` : ''));
    set('depth-stats', depth.bands.map((band) =>
      `${band.near}–${band.far} m   ${t('Rolling', '滚动')} ${hz(band)}\n` +
      `${t('Full exposure', '整组采集')}   ${band.seconds ? band.seconds.toFixed(2) + ' s' : '—'}\n` +
      `${t('Range step', '距离采样间距')}   ${(band.gates.width * depth.metres * 1000).toFixed(1)} mm\n` +
      `RX   ${band.channels?.join(' / ') || '—'}`).join('\n\n'));
    btn('points').disabled = !points.length;
    view.drawDepth(s, depth, points, current());
    ui.hud();
    dirty = false;
  }

  async function capture(b, gridMode) {
    const id = session.epoch,
      token = ++scanId;
    const line = gridMode === 'bscan';
    const cfg = gridMode
      ? { ...s, probe: 'focus', continuous: false, wait: false, baseband: false, gridPoint: true }
      : { ...s };
    const image = (grid = gridMode
      ? {
          values: Array(cfg.grid * (line ? cfg.count : cfg.grid)).fill(0),
          tof: Array(cfg.grid ** 2).fill(0),
          n: cfg.grid,
          line,
        }
      : null);
    local.trace = gridMode ? 'grid' : s.continuous && !s.baseband ? 'doppler' : 'amplitude';
    render();
    if (b.link && !cfg.continuous && !cfg.wait) {
      await session.idle(b, id);
      session.check(id);
      await configure(b);
    }
    for (let i = 0; i < (line ? cfg.grid : (image?.values.length ?? 1)); i++) {
      if (token !== scanId || id !== session.epoch) return;
      if (gridMode)
        cfg.center = add(
          s.center,
          [i % cfg.grid, Math.floor(i / cfg.grid), 0].map((x, j) =>
            j === 2 || (j === 1 && line) ? 0 : ((2 * x) / (cfg.grid - 1) - 1) * cfg.extent,
          ),
        );
      if (b.link) await session.measure(b, cfg, local.index, id);
      else b.cap = simulatedCapture(cfg, b, time);
      if (token !== scanId || id !== session.epoch) return;
      if (gridMode) {
        const m = analyze(b.cap, b.speed, cfg.fft, local.mic, cfg.coherent, b.background);
        if (line) m.traces[local.mic].forEach((v, j) => (image.values[j * cfg.grid + i] = v));
        else {
          image.values[i] = m.strength ?? 0;
          image.tof[i] = m.tof ?? 0;
        }
        if (!(i % 8)) {
          scope(el('scope'), [], null, image);
          await sleep(0);
        }
      }
    }
  }
  async function scan(trim) {
    const token = ++scanId,
      b = current();
    const steps = trim ? 256 : Math.floor(Math.abs(s.to - s.from) / s.increment) + 1;
    for (let i = 0; token === scanId && (trim ? i < steps : !s.scanLoops || i < s.scanLoops * steps); i++) {
      const v = trim ? i : s.from + Math.sign(s.to - s.from) * (i % steps) * s.increment;
      if (trim) {
        b.trim = v;
        refresh('b.trim');
        if (b.link) await synchronize(b);
      } else {
        if (s.variable === 'level') s.level = byte(v, 128);
        else if (s.variable === 'z') s.center[2] = v;
        else s.charge = v;
        refresh('s.level', 's.center.2', 's.charge');
        rebuild();
        driveChanged();
        set('step', `${1 + (i % steps)} / ${steps}   ${s.variable} = ${v}`);
      }
      await sleep(trim ? 100 : s.dwell * 1000);
    }
  }
  async function action(id) {
    const b = current(),
      link = b.link;
    if (['stop', 'hard'].includes(id)) return halt(id === 'hard' || linked().some((v) => v.job || v.status?.mode === 4));
    notify('');
    switch (id) {
      case 'depth':
        return detect(b);
      case 'noise':
        if (!acoustic?.live) return;
        if (acoustic.noiseProfile === 'off') acoustic.learnNoise();
        else acoustic.clearNoise();
        dirty = true;
        return;
      case 'points':
        return csv([['x_m', 'y_m', 'z_m', 'range_m', 'contrast_db', 'origin_us'],
          ...cloud().map((p) => [...p.xyz, p.range, p.db, p.origin])], 'points');
      case 'connect': {
        if (!navigator.serial)
          throw Error(
            t(
              'Web Serial requires Chrome or Edge over HTTPS or localhost.',
              'Web Serial 需使用 Chrome 或 Edge，通过 HTTPS 或 localhost 打开。',
            ),
          );
        const port = await navigator.serial.requestPort();
        if (linked().some((other) => other.link.port === port))
          throw Error(t('This USB port is already connected. Choose the port for the other board.', '此 USB 串口已连接，请选择另一块板卡的串口。'));
        await connect(
          b,
          port,
          (e) => {
            if (s.mode === 'acoustic' && task && current() === b) {
              void halt(true).then(() => fail(e));
              return;
            }
            fail(e);
            if (session.active.includes(b)) void session.stop(true).catch(fail);
          },
          () => {
            if (s.mode === 'acoustic' && task && current() === b) mute();
            if (session.active.includes(b)) void session.stop(true).catch(fail);
            notify(`USB ${b.name} ×`, true);
            render();
          },
        );
        if (!boards.includes(b)) {
          await b.link.close();
          return;
        }
        acoustic = depth = null;
        selectTx(0);
        break;
      }
      case 'disconnect':
        await halt(true);
        await link.close();
        acoustic = null;
        b.link = null;
        b.status = b.sync = b.env = null;
        break;
      case 'addBoard':
        boards.push(board(boards.length));
        if (sensing() || s.mode === 'tweezers') {
          topology();
          return useBoard(boards.length - 1);
        }
        if (boards.length > 2) s.layout = 'free';
        else s.layout = 'dual';
        topology();
        return useBoard(boards.length - 1);
      case 'removeBoard':
        if (!link && boards.length > 1) {
          boards.splice(local.board, 1);
          boards.forEach((v, i) => (v.name = String.fromCharCode(65 + i)));
          if (boards.length === 1) s.layout = 'up';
          topology();
          return useBoard(0);
        }
        break;
      case 'lock':
        return session.tweezers?.lock();
      case 'hover':
        return session.tweezers?.follow();
      case 'track':
        rebuild();
        return session.tweezers?.follow(route);
      case 'preview':
        playing = !playing;
        view.updated = true;
        status();
        if (!playing) previewAudio.close();
        else if (s.signal === 'mic' && !session.running) {
          try {
            await previewAudio.microphone();
            if (!playing) previewAudio.close();
          } catch (error) {
            playing = false;
            status();
            previewAudio.close();
            throw error;
          }
        }
        return;
      case 'run':
      case 'swap': {
        if (
          id === 'swap' &&
          (!session.running || !s.engine.endsWith('Seq') || session.engine !== s.engine || s.wait)
        )
          throw Error('SEQ_PLAY ?');
        if (s.mode === 'tweezers') {
          if (session.active.length) return;
          playing = false;
          simulation = null;
          time = 0;
        }
        if (session.running && id === 'run') {
          const epoch = session.epoch;
          await halt(true);
          session.check(epoch + 1);
        }
        const fraction = session.period ? (time / session.period) % 1 : 0;
        previewAudio.close();
        rebuild();
        await session.run(s, path, id === 'swap');
        if (session.running) {
          time = id === 'swap' && s.keep ? fraction * session.period : 0;
          playing = true;
          if (session.tweezers) ui.show('settings');
          tracked = null;
          last = performance.now();
        }
        break;
      }
      case 'target': {
        if (!session.running || s.engine !== 'spaceSeq' || path.length !== 1) throw Error('SPACE × 1');
        await Promise.all(
          session.active.map((v) =>
            v.link.send(OP.SEQ_TARGET, node({ ...path[0], p: rotate(pose(v).inverse, path[0].p) })),
          ),
        );
        break;
      }
      case 'sync':
        await synchronize(b);
        break;
      case 'pair': {
        if (boards.length < 2) {
          s.layout = 'dual';
          topology();
        }
        if (!sameCarrier(boards.slice(0, 2).filter((v) => v.link)))
          throw Error(t('Phase lock requires matching carrier frequencies.', '两块板的载波频率不同，无法锁相。'));
        boards[0].syncMode = 2;
        boards[1].syncMode = 1;
        for (const v of boards.slice(0, 2)) if (v.link) await synchronize(v);
        break;
      }
      case 'saveTrim':
        if (!storage.set(`trim-${s.pairName}-${b.name}`, b.trim)) throw Error('Storage');
        notify('✓');
        return;
      case 'loadTrim':
        b.trim = storage.get(`trim-${s.pairName}-${b.name}`, 0);
        break;
      case 'speed': {
        const speed = { air: 331.3, co2: 258, he: 972 }[s.gas] * Math.sqrt((273.15 + s.temperature) / 273.15);
        if ((speed >= 200 && speed <= 500) || !b.link) b.speed = round(speed, 3);
        notify(`${round(speed, 3)} m/s${speed > 500 ? '  /  MEDIUM 200–500' : ''}`);
        break;
      }
      case 'syncSpeed':
        for (const q of boards) {
          q.speed = b.speed;
          if (q.link) await q.link.send(OP.MEDIUM, medium(q));
        }
        break;
      case 'apply':
        await configure(b);
        driveChanged();
        break;
      case 'red':
      case 'green':
      case 'blue':
      case 'dark':
        await link.send(OP.RGB, bytes(...['red', 'green', 'blue'].map((x) => (x === id ? 255 : 0))));
        break;
      case 'align': {
        const c = b.cap;
        if (!c?.rows.length || c.config.baseband || c.broken) throw Error('MIC I/Q ?');
        const ch = local.mic;
        const row = c.rows.reduce((a, x) =>
          Math.hypot(a[ch], a[ch + 4]) > Math.hypot(x[ch], x[ch + 4]) ? a : x,
        );
        if (!row[ch] && !row[ch + 4]) throw Error('I/Q = 0');
        const phi = (Math.atan2(row[ch + 4], row[ch]) * 128) / Math.PI;
        const radial = Math.hypot(...microphones[ch]);
        b.suggested =
          Math.round(b.trim + phi - (Math.hypot(s.gap + 7, radial) / wavelength(b.speed, b.profile.carrier)) * 256) & 255;
        set('phase', `φ ${round((phi * 360) / 256)}°   Δφ / trim ≈ ${b.suggested}`);
        return;
      }
      case 'useAlignment':
        if (b.suggested == null) throw Error('Δφ ?');
        b.trim = b.suggested;
        break;
      case 'light':
        await link.send(
          OP.RGB,
          bytes(
            ...illumination({ ...s, color: b.independent ? b.color : s.color, paint: 'fixed' }, 0, 128, 0),
          ),
        );
        break;
      case 'coords':
        csv(
          [['us_tx', 'x_um', 'y_um', 'z_um'], ...b.profile.coordinates.map((p, i) => [i, ...p])],
          'coordinates',
        );
        return;
      case 'reverse':
        s.charge *= -1;
        break;
      case 'addSource':
        if (s.sources.length < 8) {
          s.sourceIndex = s.sources.length;
          s.sources.push({ ...source(10 * s.sources.length), amp: 128 });
        }
        break;
      case 'removeSource':
        if (s.sources.length > 1) {
          s.sources.splice(s.sourceIndex, 1);
          s.sourceIndex = 0;
        }
        break;
      case 'park':
      case 'recall': {
        if (id === 'park') parked = s.center.slice();
        s.center = id === 'park' ? [0, 0, 35] : parked ?? [0, 0, 45];
        updateXYZ();
        rebuild();
        driveChanged();
        return;
      }
      case 'draw':
        s.draw = !s.draw;
        if (s.draw) {
          if (!['XY', 'XZ', 'YZ'].includes(s.slice)) s.slice = 'XY';
          ui.reset();
          ui.show('');
          drawing = [];
        }
        break;
      case 'path':
        return file(id, '.svg,.csv,.json,.obj');
      case 'audio':
        return file(id, 'audio/*,.wav,.mp3,.ogg,.flac');
      case 'importCal':
        return file(id, '.json');
      case 'pathOut':
        csv([['x', 'y', 'z', 'jump'], ...path.map((v) => [...v.p, +v.jump])], 'path');
        return;
      case 'calHeight':
        if (!canUseHeight(b)) return;
        s.height = round(b.cal.distance, 1);
        s.layout = 'down';
        s.center = [0, 0, s.height / 2];
        topology();
        notify(`H = ${s.height} mm`);
        break;
      case 'read':
        await readTrims(b);
        selectTx(local.index);
        break;
      case 'neutral':
        b.draft = neutral();
        selectTx(local.index);
        break;
      case 'saveCal':
        downloadFile(JSON.stringify(b.draft, null, 2), 'caupa-trims.json', 'application/json');
        return;
      case 'resonate':
      case 'cal':
      case 'commit': {
        if (id === 'resonate' && !confirm(t(
          `Sweep ${b.name} with ultrasound and save the verified frequency to EEPROM?`,
          `对 ${b.name} 板发射超声扫频，通过验证后将频率写入 EEPROM？`,
        ))) return;
        if (
          id === 'commit' &&
          !confirm(t(`Write ${b.name} trims to EEPROM?`, `将 ${b.name} 的校准表写入 EEPROM？`))
        )
          return;
        if (session.running) {
          const before = session.epoch;
          await halt(true);
          session.check(before + 1);
        }
        task = true;
        status();
        try {
          await session.calibrate(b, id === 'commit', id === 'resonate');
        } finally {
          task = false;
          status();
        }
        break;
      }
      case 'edit':
        for (const i of local.selected) {
          const q = { phase: local.phase, enabled: +local.on };
          if (s.mode === 'cal') b.draft.channels[i] = { ...q, gain: local.power };
          else b.edits[i] = { ...q, level: local.power };
        }
        break;
      case 'clearEdits':
        if (s.mode === 'cal') b.draft = structuredClone(b.trims);
        else b.edits = {};
        selectTx(local.index);
        break;
      case 'solo': {
        if (session.running) {
          const before = session.epoch;
          await halt(true);
          session.check(before + 1);
        }
        const epoch = session.epoch;
        await configure(b);
        session.check(epoch);
        const data = b.profile.coordinates.map((_, i) => [
          local.phase,
          local.selected.has(i) ? Math.min(128, local.power) : 0,
        ]);
        await link.send(OP.DIRECT, direct(0, data, options(s), s.gain, loc().rgb));
        session.check(epoch);
        b.solo = true;
        break;
      }
      case 'frame':
        if (session.running && s.engine !== 'rawSeq') await halt(true);
        b.frames.push(rawFrame(s, b, loc(), time));
        s.engine = 'rawSeq';
        break;
      case 'undo':
        b.frames.pop();
        break;
      case 'clearFrames':
        b.frames = [];
        break;
      case 'background':
        if (!b.cap?.rows.length || b.cap.config.continuous) throw Error('GATED ?');
        b.background = structuredClone(b.cap.rows);
        notify('− BG');
        return;
      case 'clearBg':
        b.background = null;
        break;
      case 'capture':
      case 'grid':
      case 'bscan': {
        if (task) return;
        if (session.running && (id !== 'capture' || (!s.continuous && !s.wait))) {
          const before = session.epoch;
          await halt(true);
          session.check(before + 1);
        }
        task = true;
        status();
        try {
          await capture(b, id === 'capture' ? false : id);
        } finally {
          task = false;
          status();
        }
        break;
      }
      case 'micStop':
        scanId++;
        if (task) await halt(true);
        else await session.stopMic(b);
        break;
      case 'toGap':
      case 'toHeight':
        if (session.active.length) await halt(true);
        measurement = b.cap && analyze(b.cap, b.speed, s.fft, local.mic, s.coherent, b.background);
        if (id === 'toGap') {
          if (b.cap?.tx) throw Error('D: PA9 / WAIT_SYNC');
          const gap = round((measurement?.tof * b.speed) / 1000 - 7, 1);
          if (!(gap >= 30 && gap <= 600)) throw Error('D: 30–600 mm');
          s.gap = gap;
          s.layout = 'dual';
          s.center = [0, 0, gap / 2];
          topology();
          break;
        }
        if (measurement?.distance >= 10 && measurement.distance <= 500) {
          s.height = round(measurement.distance, 1);
          s.layout = 'down';
          if (s.mode === 'force') s.center[2] = 0;
          topology();
        } else throw Error('A-scan ?');
        break;
      case 'iqCsv':
      case 'iqBin': {
        const c = b.cap;
        if (!c?.rows.length) throw Error('MIC_DATA ?');
        if (id === 'iqCsv') csv(c.csv(), 'mic');
        else
          downloadFile(
            new Blob([
              new Uint32Array([c.first, c.origin, c.rows.length, c.config.width, +c.config.baseband]),
              Int16Array.from(c.rows.flat()),
            ]),
            `caupa-mic-${c.carrier}Hz.bin`,
          );
        return;
      }
      case 'scan':
      case 'trimSweep':
        return scan(id === 'trimSweep');
      case 'cancelScan':
        scanId++;
        return;
    }
    rebuild();
    render();
  }
  root.addEventListener('click', (e) => {
    const id = e.target.closest('[data-do]')?.dataset.do;
    if (id) void action(id).catch(fail);
  });
  const ap = el('aperture');
  const hit = (e) => {
    const p = mul(point(e, ap), 440);
    return view.hits?.findIndex((q) => length(sub(q, p)) < 18) ?? -1;
  };
  ap.onpointermove = (e) => {
    const i = hit(e);
    hover = i < 0 ? null : i;
  };
  ap.onpointerleave = () => (hover = null);
  ap.onclick = (e) => {
    const i = hit(e);
    if (i >= 0) {
      selectTx(i, true);
      render();
    }
  };
  function edit(p) {
    if (s.draw) {
      drawing.push(p);
      if (drawing.length > 1) {
        const size = Math.max(1, ...drawing.slice(-4096).map((q) => length(sub(q, s.center))));
        s.radius = s.rise = size;
        s.stretch = 1;
        s.angles = [0, 0, 0];
        s.custom = drawing.map((q) => mul(sub(q, s.center), 1 / size));
        s.path = 'custom';
        if (s.engine === 'env' && s.mode === 'haptics') {
          s.engine = s.beam === 'focus' ? 'spaceSeq' : 'rawSeq';
          if (session.active.length) void halt(true);
        }
        rebuild();
        refresh('s.path');
      }
    } else {
      s.center = p.map((v) => round(v, 5));
      if (s.mode === 'tweezers') s.center = trapPoint(s.center);
      s.offset = 0;
      refresh('s.offset');
      updateXYZ();
      driveChanged();
    }
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) {
      ui.escape();
      const wasDrawing = s.draw;
      s.draw = false;
      drawing = [];
      if (linked().length || playing || task) void halt(true);
      else {
        notify('');
        if (wasDrawing) render();
      }
    }
  });
  window.addEventListener('pagehide', () => {
    if (linked().length) void halt(true);
    previewAudio.close();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && sensing() && task) void halt(true);
  });
  function gamepad(dt) {
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((g) => g?.mapping === 'standard');
    if (!pad) return;
    const values = [...pad.axes.slice(0, 4), -(pad.buttons[6]?.value ?? 0), pad.buttons[7]?.value ?? 0];
    let move = false;
    values.forEach((v, i) => {
      if (Math.abs(v) < 0.12) return;
      const k = s.bindings[i],
        j = ['x', 'y', 'z'].indexOf(k),
        a = ['roll', 'pitch', 'yaw'].indexOf(k),
        d = v * dt * 60;
      if (j !== -1) s.center[j] += d;
      else if (a !== -1) {
        s.angles[a] += d;
        refresh('s.angles.' + a);
      } else if (k === 'gain' && (s.engine === 'env' || s.engine.endsWith('Seq'))) {
        const b = current(),
          old = b.master;
        b.master = byte(old + Math.sign(v) * Math.max(1, Math.abs(d)));
        refresh('b.master');
        if (old !== b.master && session.active.includes(b) && session.running && !b.armed)
          void b.link.send(OP.GUARD, guard(b)).catch(fail);
      } else {
        s[k] =
          k === 'gain'
            ? byte(s[k] + Math.sign(v) * Math.max(1, Math.abs(d)))
            : k === 'theta'
              ? clamp(s[k] + d, -90, 90)
              : (s[k] + d + 360) % 360;
        refresh('s.' + k);
      }
      move = true;
    });
    if (move) {
      updateXYZ();
      driveChanged();
    }
  }
  function telemetry(b) {
    const m = b.status,
      y = b.sync,
      g = b.link && b.cal,
      cal = [];
    let lines = [
      `UMH-84 v8   84 TX   4 RX\n${b.profile.carrier / 1000} kHz   ${b.profile.timebase / 1e6} MHz   ${b.profile.arena / 1024} KiB`,
      `${b.speed} m/s   λ/2 = ${round(wavelength(b.speed, b.profile.carrier) / 2, 3)} mm`,
    ];
    if (b.link && m && y) {
      lines.push(
        `Gen ${m.generation}   ${['IDLE', 'DIRECT', 'SEQUENCE', 'ENVELOPE', 'CALIBRATING'][m.mode]}   CPU ${m.load}‰`,
        `missed ${m.missed}   FIFO ${m.fifo}/1024   RX ${m.ready}`,
        `FPGA  ${flags(m.link, 'CREDIT RUNNING MODULATING PLL_LOCK AWAKE OVERFLOW DONE UNDERRUN')}`,
        `FAULT  ${flags(m.faults, 'SPI SYNC NV CAL TIMING OVERFLOW UNDERRUN OLED')}`,
        `PA9  ${['EDGE', 'FOLLOWER', 'SOURCE'][y.mode]}   LOCK ${m.locked}   ${flags(y.flags, 'TRACKING LOST')}`,
        `trim ${y.trim}   φ ${y.phase}   losses ${y.losses}`,
        `${y.drift} ppb   age ${y.age ?? '—'} µs`,
        `edge ${y.tick} µs   ${flags(y.edge, 'VALID NEW OVER HIGH')}`,
        `device ${y.time} µs`,
      );
      if (b.env) lines.push(`ENV ${b.env.buffered}/65536   ${b.env.started ? '▶' : 'Ⅱ'}   ${b.env.ppm} ppm`);
      if (g) {
        const q = t(
          'Coupling Weak-RX Residual Reserved Dead Geometry Verification Capture',
          '覆盖或耦合不足 有效回波接收路不足 残差过大 保留 坏道过多 几何超界 验证失败 采集失败',
        );
        cal.push(`${stateNames[g.state]}  ${g.progress}%` + (g.quality ? `   ${flags(g.quality, q)}` : ''));
        if (g.receivers != null)
          cal.push(`${t('Qualified', '通过初筛')}  ${flags(g.receivers, 'RX0 RX1 RX2 RX3')}`);
        if (g.distance > 0) cal.push(`${round(g.distance)} mm`);
        if (g.distance > 0 && (g.state === 5 || g.quality & 0x40))
          cal.push(`RMS ${round(g.rms)}°   ${round(g.gain)} dB   ${t('Dead', '坏道')} ${g.dead}`);
        else if (g.quality & 4) cal.push(`RMS ${round(g.rms)}°`);
        if (g.state === 6 && g.quality) cal.push(t('No new trims saved', '本次未写入校准表'));
      }
      if (!b.job && !m.mode && m.generation === b.profile.generation)
        cal.push(m.generation ? `${t('Read', '已读取')} EEPROM Gen ${m.generation}` : t('No EEPROM trims loaded', '未加载有效 EEPROM 校准表'));
    } else lines.push(t('No live telemetry', '未连接实机'));
    if (el('sweep')) {
      const r = b.link && b.resonance;
      const source = !b.link ? t('Simulation', '仿真') : !r ? t('Fixed-carrier firmware', '固件不支持扫频')
        : r.saved ? 'EEPROM' : t('Nominal', '未标定');
      const result = [`${b.profile.carrier} Hz   ${source}`];
      if (r && y?.mode) result.push(t('Set PA9 to Edge first.', '请先将 PA9 设为外触发。'));
      if (r?.state) {
        const stages = t(['', 'Waiting', 'Coarse', 'Fine', 'Verifying', 'Verified', 'Failed', 'Writing'],
          ['', '等待', '粗扫', '细扫', '复测', '验证通过', '失败', '写入中']);
        result.push(`${stages[r.state]}  ${r.progress}%`);
        if (r.distance > 0) result.push(`H ${round(r.distance, 1)} mm`);
        if (r.test) result.push(`${r.test} Hz   ${t('Echo', '回波')} ${round(r.score)}   ${flags(r.receivers, 'RX0 RX1 RX2 RX3')}`);
        if (r.best) result.push(`${t('Peak', '峰值')} ${r.best} Hz   ${round(r.peak)}`);
        if (r.state === 5 && r.nominal > 0 && r.score > 0)
          result.push(`${t('Recheck vs 40 kHz', '相对 40 kHz 复测')}   ${round(20 * Math.log10(r.score / r.nominal))} dB`);
        if (r.quality) result.push(flags(r.quality, t('— Weak-RX Unstable-peak EEPROM Weak-signal Geometry Verification Capture/abort',
          '— 接收覆盖不足 峰位不稳或超界 EEPROM 信号不足 反射面距离异常 复测未通过 采集失败或中止')));
      }
      el('sweep').value = r?.progress ?? 0;
      set('resonance', result.join('\n'));
    }
    if (el('progress')) el('progress').value = g?.progress ?? 0;
    set('cal', cal.join('\n'));
    set('info', lines.join('\n'));
    const size =
      (s.mode === 'raw' && b.frames.length && s.engine !== 'spaceSeq' ? b.frames.length : s.nodes) *
      ({ phaseSeq: 84, rawSeq: 168 }[s.engine] ?? 16);
    set('arena', `${size} / ${b.profile.arena - (b.liveBytes || 0)} B`);
  }
  function monitor(b, dt) {
    const canvas = el('scope'),
      trace = local.trace;
    const cap = b.cap?.rows.length ? b.cap : (b.lastGates ?? (!b.link ? simulatedCapture(s, b, time) : null));
    measurement = cap ? analyze(cap, b.speed, s.fft, local.mic, s.coherent, b.background) : null;
    const m = measurement;
    if (
      b.link &&
      cap?.epoch === session.epoch &&
      session.active.includes(b) &&
      session.running &&
      s.feedback !== 'off' &&
      m &&
      !cap.broken &&
      !b.armed
    ) {
      if (s.feedback === 'z' && m.distance > 0) {
        const a = pose(b),
          d = m.distance * s.mapping - (a.local(s.center)[2] - 7);
        s.center = add(s.center, mul(a.normal, d * s.smooth));
        updateXYZ();
        driveChanged();
      }
      if (s.feedback === 'xyz' && m.position) {
        const p = pose(b).world(add(mul(m.position, s.mapping), [0, 0, 7]));
        s.center = add(s.center, mul(sub(p, s.center), s.smooth));
        updateXYZ();
        driveChanged();
      }
      if (s.feedback === 'gain' && m.distance > 0) {
        s.preGain = clamp(m.distance * s.mapping, -24, 36);
        refresh('s.preGain');
      }
      if (s.feedback === 'cutoff' && m.distance > 0) {
        s.lp = clamp(m.distance * s.mapping, 500, 20000);
        refresh('s.lp');
      }
      if (s.feedback === 'am' && Number.isFinite(m.velocity)) {
        s.amHz += s.smooth * (Math.abs(m.velocity * s.mapping) - s.amHz);
        refresh('s.amHz');
      }
      if (s.feedback === 'rgb' && Number.isFinite(m.velocity))
        void b.link.send(OP.RGB, bytes(byte(255 * Math.abs(m.velocity * s.mapping)), 0, 50)).catch(fail);
    }
    const audio = session.running && session.engine === 'env' ? session.audio : previewAudio;
    if (
      audio === previewAudio &&
      (s.mode === 'audio' || trace === 'audio' || trace === 'spectrum') &&
      (playing || dirty || !audio.cursor)
    )
      audio.render(s, playing ? Math.min(32768, Math.ceil(s.input * dt)) : 1024);
    if (trace === 'audio' || trace === 'spectrum') {
      const lines = audio.trace();
      scope(canvas, trace === 'audio' ? lines.slice(0, 2) : lines.slice(2));
      set('time', `${round(audio.time)} s`);
      set(
        'reading',
        `${s.input} → ${envelopeRate(b, s)} Hz    ${t('Input / envelope', '输入 / 包络')}   ${round(audio.time)} s`,
      );
      return;
    }
    if (trace === 'grid' && grid) {
      const tof = !grid.line && s.gridLayer === 'tof',
        values = tof ? grid.tof : grid.values;
      scope(canvas, [], null, { ...grid, values });
      set(
        'reading',
        `${grid.line ? 'B' : 'C'}   ${grid.n} × ${values.length / grid.n}    0 – ${round(Math.max(...values))} ${tof ? 'µs' : ''}`,
      );
      return;
    }
    if (!m) {
      scope(canvas, []);
      set('reading', t('No samples yet. Start a capture to see a trace.', '暂无采样。开始采集后可查看信号波形。'));
      return;
    }
    const data = { phase: m.phases, displacement: m.displacement, doppler: m.power }[trace];
    if (trace === 'waterfall' && m.power) waterfall(canvas, m.power);
    else scope(canvas, data ? [data] : m.traces, trace === 'iq' ? m.iq : null);
    set(
      'reading',
      `${cap.simulated ? t('Simulated', '模拟') : 'FPGA'}${cap.broken ? ' / GAP' : ''}   ${cap.rows.length}   origin ${cap.origin ?? '—'} µs\n` +
        (cap.config.baseband
          ? 'D0–D3'
          : cap.config.continuous
            ? `${round(m.doppler)} Hz   ${round(m.velocity, 4)} m/s   ΔZ ${round(m.displacement.at(-1), 4)} mm`
            : `${t('Peak', '峰值')} ${round(m.tof)} µs   ${cap.tx ? t('Mirror H', '镜面 H') : '≈'} ${round(m.distance)} mm`) +
        (m.position ? `  XYZ ≈ ${m.position.map((x) => round(x, 1)).join(' / ')} mm` : '') +
        (b.background ? '  − BG' : ''),
    );
  }
  let clockSecond = -1,
    tracked;
  let lastScope = 0,
    lastLive = 0,
    lastDraw = 0;
  function tick(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (s.mode === 'acoustic') {
      if (dirty || now - lastScope >= (task ? 80 : 500)) {
        drawAcoustic();
        telemetry(current());
        dirty = false;
        lastScope = now;
      }
      return;
    }
    if (s.mode === 'depth') {
      if (now - lastScope >= 250) {
        telemetry(current());
        lastScope = now;
      }
      if (dirty || view.updated) drawDepth();
      return;
    }
    const dynamic = s.mode === 'tweezers', driver = session.tweezers;
    if (dynamic && playing && !driver) {
      if (!simulation) {
        simulation = new TrapMotion(s);
        simulation.follow(dynamicRoute(s, path));
      }
      for (let remaining = Math.min(0.1, dt); remaining > 0; remaining -= 1 / 60)
        simulation.advance(remaining);
    }
    if (s.pad && !dynamic) gamepad(dt);
    if (playing && !session.active.some((v) => v.armed)) {
      previousRate = ramp > 0 ? previousRate + (s.rate - previousRate) * Math.min(1, dt / ramp) : s.rate;
      ramp -= dt;
      time += dt * previousRate;
      if (s.spin.some(Boolean)) {
        s.angles = add(s.angles, mul(s.spin, dt)).map((x) => x % 360);
        refresh('s.angles.0', 's.angles.1', 's.angles.2');
        driveChanged();
        dirty = true;
      }
      if (s.path === 'clock' && clockSecond !== Math.floor(Date.now() / 1000)) {
        clockSecond = Math.floor(Date.now() / 1000);
        rebuild();
        const motion = driver?.motion ?? simulation;
        if (dynamic && motion?.route) motion.nextLoop = route;
      }
    }
    const b = current(),
      location = loc();
    if (s.engine === 'spaceSeq' && playing) {
      tracked = trackCenter(tracked, location.p, dt, s);
      location.p = tracked.p;
    } else tracked = null;

    if (now - lastScope >= 125) {
      telemetry(b);
      monitor(b, (now - lastScope) / 1000);
      lastScope = now;
    }
    if (
      now - lastDraw < (view.fast ? 14 : 32) ||
      (!dirty && !view.updated && !playing && (el('monitor').hidden || now - lastDraw < 250))
    )
      return;
    lastDraw = now;
    const candidates = session.running ? session.active : participants(boards, s);
    // Never draw a stationary interference pattern from different carriers.
    const mixed = !sameCarrier(candidates.filter((v) => v.enabled));
    const visible = mixed ? [b] : candidates;
    const resident = ['rawSeq', 'phaseSeq'].includes(s.engine);
    const joint = resident ? null : jointFocus(s, visible, location);
    const entries = boards.map((v) => {
      if (dynamic) {
        if (v !== b) return { b: v };
        const mode = driver?.mode ?? trapMode(s.trap, location.p);
        const cycle = dynamicTrapFrames(mode, v, location.p).map(phasePairs);
        const master = driver?.master ?? s.workMaster;
        const slots = cycle.map((raw) => physical(raw, { ...v, master }, s));
        const index = Math.floor(time * 2) % slots.length;
        return { b: v, slots, raw: cycle[index], frame: slots[index] };
      }
      const raw = resident ? apertureAt(s, v, path, time, visible) : rawFrame(s, v, location, time, joint);
      return { b: v, raw, frame: physical(raw, v, s, s.mode === 'cal' ? v.draft : v.trims, location.amp) };
    });
    const { frame, raw, slots } = entries[local.board];
    if (dynamic) {
      const stage = !driver ? t('Preview', '预览') : driver.stage === 'catch' ? t('Catch', '捕获')
        : driver.stage === 'lock' ? t('Lock', '锁紧') : driver.resident ? t('On board', '片上常驻')
        : driver.motion.route ? t('Track · USB', '轨迹 · USB') : t('Hover', '悬停');
      const fallback = s.trap === 'vortexBottle' && location.p[2] > 48;
      set('trap', `${stage}  /  ${slots.length} × ${1e6 / s.hz} μs  /  ${driver?.master ?? s.workMaster}` +
        (fallback ? t('  Z > 48: alternating vortex', '  Z > 48：交替涡旋') : ''));
    }
    if (dirty || view.updated || playing) {
      view.draw(
        s,
        entries.filter((e) => visible.includes(e.b)),
        path,
        location,
        time,
        playing,
      );
      ui.hud();
    }
    if (!el('monitor').hidden) view.aperture(b, s, frame, local.selected);
    dirty = false;
    const idx = hover ?? local.index,
      tr = (s.mode === 'cal' ? b.draft : b.trims).channels[idx];
    set(
      'probe',
      `us_tx[${idx}]   ${b.profile.coordinates[idx].join(' / ')} µm\nφ ${raw[idx][0]} → ${frame[idx][0]}   PWM ${frame[idx][1]} / 128\nΔφ ${tr.phase}   G ${tr.gain}   ${tr.enabled ? 'ON' : 'OFF'}   ${t('Echo', '回波')} ${b.cal?.amplitude[idx] ?? '—'}`,
    );
    const slot = slots ? `TDM ${1 + Math.floor(time * 2) % slots.length}/${slots.length}   ` : '';
    set('count', `${slot}${frame.filter((v) => v[1]).length} / 84`);
    const hz = dynamic ? s.hz : s.engine === 'env' && s.mode !== 'audio'
        ? s.amHz
        : s.engine === 'env'
          ? envelopeRate(b, s)
          : s.frequency * s.rate;
    set(
      'metrics',
      `${mixed ? t('Different carriers: preview only', '载波不同，单板预览') : t('Model', '模型')} ${visible.map((x) => x.name).join('+')}   ${s.engine.toUpperCase()}     ${round(hz, 3)} Hz    ${round(s.velocity * s.rate, 3)} m/s    t ${round(time, 3)} s`,
    );
  }
  // DIRECT streaming has its own schedule: drawing the canvas should not cap a
  // 120 Hz update request at the display refresh rate. Never queue late frames.
  function stream() {
    if (!session.running || session.engine.endsWith('Seq')) return;
    const now = performance.now(),
      dt = 1000 / s.streamHz;
    if (now - lastLive >= dt) {
      lastLive = now;
      const t = time + ((now - last) / 1000) * previousRate;
      try {
        void session.live(s, loc(t), t);
      } catch (error) {
        session.fail(session.epoch, error);
      }
    }
  }
  function animate(now) {
    try {
      tick(now);
    } catch (e) {
      if (sensing() && task) void halt(true);
      if (session.running) session.fail(session.epoch, e);
      else fail(e);
      playing = false;
    }
    requestAnimationFrame(animate);
  }
  setInterval(() => {
    for (const b of linked()) {
      const driver = session.tweezers;
      if (driver?.b === b && (driver.inFlight || (driver.resident && el('device').hidden))) continue;
      if (b.polling || session.busy || (sensing() && task && current() === b)) continue;
      const epoch = session.epoch,
        prev = b.profile.generation;
      poll(b).then(
        () => {
          if (session.tweezers && epoch === session.epoch && session.active.includes(b) && b.status.faults)
            session.fail(epoch, Error(`FAULT ${b.status.faults}`));
          if (b.profile.generation !== prev) {
            if (session.tweezers?.resident) session.tweezers.follow();
            dirty = true;
            if (b === current()) {
              depth = grid = measurement = null;
              rebuild();
              selectTx(local.index);
              render();
            }
          }
          if (
            epoch === session.epoch &&
            session.running &&
            session.active.includes(b) &&
            !b.armed &&
            b.status?.mode === 0
          ) {
            if (session.engine.endsWith('Seq') && s.loops && !s.hold) {
              session.active = session.active.filter((device) => device !== b);
              if (!session.active.length) {
                session.running = false;
                playing = false;
              }
            } else session.fail(epoch, Error(`${b.name}: IDLE`));
          }
          status();
        },
        (error) => {
          if (epoch === session.epoch && session.active.includes(b)) session.fail(epoch, error);
          else fail(error);
          status();
        },
      );
    }
  }, 500);
  local.trace = 'audio';
  rebuild();
  render();
  requestAnimationFrame(animate);
  registerWebMCP({
    name: 'caupa_wave_spacing',
    description:
      'Compute the wavelength (optional carrierHz, otherwise the selected board) and standing-wave spacing, in millimetres. No hardware access.',
    inputSchema: schema({
      speed: { type: 'number', minimum: 200, maximum: 500 },
      carrierHz: { type: 'integer', minimum: 36000, maximum: 44000 },
    }, ['speed']),
    outputSchema: schema({ wavelengthMm: { type: 'number' }, spacingMm: { type: 'number' } }),
    execute: ({ speed, carrierHz = current().profile.carrier }) => {
      const wavelengthMm = wavelength(speed, carrierHz);
      return { wavelengthMm, spacingMm: wavelengthMm / 2 };
    },
  });
}

import { addWebmDuration } from '../shared/webm-duration.mjs';
import { registerWebMCP, schema } from '../shared/webmcp.mjs';

const resolutions = { 720: [1280, 720], 1080: [1920, 1080], 1440: [2560, 1440], 2160: [3840, 2160] };
const qualities = { compact: 0.06, balanced: 0.12, high: 0.22 };
const audioBitsPerSecond = 128_000;
const byteLimit = 500_000_000;

// A ceiling, not a crop or an upscale. Portrait sources get portrait bounds.
export function recordingPlan({ width, height, resolution, fps, quality }) {
  const bounds = resolutions[resolution];
  const ratio = bounds ? Math.min(1, bounds[0] / Math.max(width, height), bounds[1] / Math.min(width, height)) : 1;
  const targetWidth = Math.max(1, Math.floor(width * ratio));
  const targetHeight = Math.max(1, Math.floor(height * ratio));
  const raw = targetWidth * targetHeight * fps * qualities[quality];
  return {
    width: targetWidth, height: targetHeight, maxFps: fps,
    videoBitsPerSecond: Math.round(Math.max(750_000, Math.min(36_000_000, raw)) / 50_000) * 50_000,
  };
}

const int = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const choice = (...values) => ({ type: typeof values[0], enum: values });
const planTool = {
  name: 'plan_screen_recording',
  description: 'Estimate screen recording dimensions and video bitrate for a given source and quality preset. Never accesses the screen or microphone. The browser may negotiate a different result.',
  inputSchema: schema({ width: int(1, 32768), height: int(1, 32768), resolution: choice('source', ...Object.keys(resolutions)), fps: choice(24, 30, 60), quality: choice(...Object.keys(qualities)) }),
  outputSchema: schema({ width: int(1, 32768), height: int(1, 32768), maxFps: choice(24, 30, 60), videoBitsPerSecond: int(750_000, 36_000_000) }),
  execute: recordingPlan,
};

function mimeOptions(format, audio) {
  const mp4 = [`video/mp4;codecs=avc1${audio ? ',mp4a.40.2' : ''}`, 'video/mp4'];
  const webm = [`video/webm;codecs=vp8${audio ? ',opus' : ''}`, 'video/webm'];
  return format === 'auto' ? [...mp4, ...webm, ''] : format === 'mp4' ? mp4 : webm;
}

function canEncode(Recorder, mime) {
  return !mime || (typeof Recorder.isTypeSupported === 'function' && Recorder.isTypeSupported(mime));
}

const text = {
  en: {
    source: 'What to record', any: 'Choose in the browser', monitor: 'Entire screen', window: 'App window', browser: 'Browser tab',
    sound: 'Sound', mic: 'Microphone', system: 'Shared audio',
    soundTip: 'If the browser offers “Share audio,” turn it on there too.',
    settings: 'More settings', resolution: 'Resolution limit', original: 'Original size', fps: 'Frame rate',
    quality: 'Video quality', compact: 'Smaller file', balanced: 'Balanced', high: 'More detail', format: 'File format', auto: 'Auto',
    limit: 'Stop after', unlimited: 'Manually', minutes: n => `${n} min`, device: 'Microphone input', defaultMic: 'System default', unnamedMic: n => `Microphone ${n}`,
    start: 'Start recording', again: 'New recording', pause: 'Pause', resume: 'Resume', stop: 'Stop', cancel: 'Cancel',
    preview: 'Show live preview', playback: 'Recording playback', download: 'Download video',
    idle: 'Ready to record', choosing: 'Choose what to share', preparing: 'Getting ready', recording: 'Recording', paused: 'Paused',
    finishing: 'Preparing video', ready: 'Recording ready',
    idleHint: 'Your recording will appear here.', choosingHint: 'Pick a screen, window or tab in the browser window.',
    preparingHint: 'Allow microphone access if your browser asks.', liveHint: 'Only the source you shared is being recorded.', pausedHint: 'Resume when you’re ready.',
    finishingHint: 'Getting the full video ready to play and download.',
    local: 'Download to keep your video.', limitsTip: 'Actual size and frame rate depend on the source. Recording stops at about 500 MB.',
    secure: 'Open this tool over HTTPS or localhost to record.',
    unsupported: 'This browser can’t record the screen. Try a current desktop browser, such as Chrome or Edge.',
    denied: 'Nothing was shared. Try again and choose a source in the browser.',
    osBlocked: 'The browser couldn’t read that source. Check your system’s screen recording permission or choose a different source.',
    focusError: 'Bring this tab to the front and try again.',
    startError: 'Couldn’t start recording. Try Auto format or a lower resolution and frame rate.',
    noMic: 'The microphone was not available. Check permission or select another input for the next recording.',
    noAudio: 'No shared audio was provided. Choose a tab with “Share audio” on, or try a different source.',
    micEnded: 'The microphone disconnected. The video is still recording.',
    audioEnded: 'Shared audio stopped. The video is still recording.',
    noLimits: 'The browser couldn’t apply all video limits and is using the available settings.',
    mixError: 'Couldn’t mix both audio sources. Try selecting just one.',
    ended: 'Sharing stopped. Your video is ready.',
    autoStop: 'The time limit was reached. Your video is ready.',
    storageStop: 'Stopped at around 500 MB to keep the recording usable. Download it before making another.',
    partial: 'The browser interrupted recording. You can try playing or downloading what was captured.',
    empty: 'No video was saved. Keep the source open and record for a bit longer.',
    failedPlay: 'This browser couldn’t play the video. You can still download it.',
    downloaded: 'Download requested.',
    silent: 'No audio', micOnly: 'Microphone', sharedOnly: 'Shared audio', mixed: 'Mixed audio',
    replace: 'Start a new recording?', replaceHint: 'The next recording will replace this one. Download it first if you want to keep it.', replaceGo: 'Start without downloading',
  },
  'zh-CN': {
    source: '录制来源', any: '在浏览器里选', monitor: '整个屏幕', window: '应用窗口', browser: '浏览器标签页',
    sound: '声音', mic: '麦克风', system: '共享声音', soundTip: '如果浏览器弹窗里有「共享音频」，也记得勾上。',
    settings: '更多设置', resolution: '分辨率上限', original: '原始尺寸', fps: '帧率',
    quality: '视频画质', compact: '文件更小', balanced: '均衡', high: '细节更多', format: '文件格式', auto: '自动',
    limit: '何时停止', unlimited: '手动停止', minutes: n => `${n} 分钟`, device: '麦克风输入', defaultMic: '系统默认', unnamedMic: n => `麦克风 ${n}`,
    start: '开始录制', again: '录一段新的', pause: '暂停', resume: '继续', stop: '停止', cancel: '取消',
    preview: '显示实时预览', playback: '录制回放', download: '下载视频',
    idle: '可以开始录制了', choosing: '选择要共享的画面', preparing: '正在准备', recording: '正在录制', paused: '已暂停',
    finishing: '正在生成视频', ready: '录制完成',
    idleHint: '录制后，视频会出现在这里。', choosingHint: '在浏览器弹窗里选一个屏幕、窗口或标签页。',
    preparingHint: '如果浏览器询问，请允许访问麦克风。', liveHint: '只录你共享的画面。', pausedHint: '准备好后，点「继续」。',
    finishingHint: '正在准备完整视频，很快就能播放和下载。',
    local: '点下载，保留这段视频。', limitsTip: '实际分辨率和帧率取决于来源。录到约 500 MB 时会停止。',
    secure: '请通过 HTTPS 或 localhost 打开这个工具。', unsupported: '这个浏览器不能录屏。请试试最新版的桌面浏览器，例如 Chrome 或 Edge。',
    denied: '没有共享任何画面。再试一次，从浏览器弹窗里选一个来源。',
    osBlocked: '浏览器无法读取该画面。请检查系统的录屏权限，或换一个来源。', focusError: '先回到这个标签页，再试一次。',
    startError: '无法开始录制。试试自动格式，或降低分辨率和帧率。',
    noMic: '无法使用麦克风。下次录制前请检查权限，或换一个输入设备。',
    noAudio: '浏览器没有提供共享声音。试试选择一个标签页并勾选「共享音频」，或换一个来源。',
    micEnded: '麦克风已断开，画面仍在录制。', audioEnded: '共享声音已停止，画面仍在录制。',
    noLimits: '浏览器没能应用所有画面限制，已使用可用的设置。', mixError: '没能同时录入两路声音，请试试只选一路。',
    ended: '共享已停止，视频已就绪。', autoStop: '已到设定时间，视频已就绪。',
    storageStop: '录到约 500 MB 后已自动停止。请先下载，再录下一段。', partial: '浏览器中断了录制，可以试着回放或下载已录下的部分。',
    empty: '没有录到视频。请保持来源打开，录久一点再试。', failedPlay: '当前浏览器无法播放这段视频，但你仍然可以下载。',
    downloaded: '已请求下载。', silent: '无声', micOnly: '麦克风', sharedOnly: '共享声音', mixed: '混合声音',
    replace: '开始新的录制？', replaceHint: '下一段录制会替换这一段。想保留的话，请先下载。', replaceGo: '不下载，直接录制',
  },
};

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
}

function extension(type) {
  const container = type.toLowerCase().split(';', 1)[0].trim();
  return ({ 'video/webm': 'webm', 'video/mp4': 'mp4', 'video/x-matroska': 'mkv' })[container] ?? 'video';
}

export function mount({ root, lang, report, downloadFile, storage, icon }) {
  const l = text[lang] ?? text.en;
  const win = root.ownerDocument.defaultView;
  const doc = root.ownerDocument;
  const Recorder = win.MediaRecorder;
  const Audio = win.AudioContext ?? win.webkitAudioContext;
  const media = win.navigator.mediaDevices;
  const canRecord = win.isSecureContext && typeof media?.getDisplayMedia === 'function' && typeof Recorder === 'function';
  const canMic = typeof media?.getUserMedia === 'function';
  const option = (value, label) => `<option value="${value}">${label}</option>`;
  const select = (name, label, options) => `<div class="sr-field"><label class="kt-label" for="sr-${name}">${label}</label><select class="kt-field" id="sr-${name}" name="${name}">${options.map(([value, name]) => option(value, name)).join('')}</select></div>`;
  // Only developer-authored strings are interpolated here; device names and status are set as text.
  root.innerHTML = `
    <div class="kt-panel sr-workspace">
      <div class="sr-setup">
        <fieldset class="sr-config" id="sr-config" aria-label="${l.settings}">
          ${select('surface', l.source, ['any', 'monitor', 'window', 'browser'].map(key => [key, l[key]]))}
          <fieldset class="sr-sound">
            <legend>${l.sound}</legend>
            <div class="sr-toggles">
              <div><input id="sr-mic" type="checkbox"><label for="sr-mic">${l.mic}</label></div>
              <div><input id="sr-system" type="checkbox" aria-describedby="sr-sound-tip"><label for="sr-system">${l.system}</label></div>
            </div>
            <p id="sr-sound-tip" class="sr-help" hidden>${l.soundTip}</p>
          </fieldset>
          <details id="sr-settings">
            <summary>${l.settings}</summary>
            <div class="sr-settings-grid">
              ${select('resolution', l.resolution, [['source', l.original], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '2160p / 4K']])}
              ${select('fps', l.fps, [24, 30, 60].map(fps => [fps, `${fps} fps`]))}
              ${select('quality', l.quality, Object.keys(qualities).map(key => [key, l[key]]))}
              ${select('format', l.format, [['auto', l.auto], ['mp4', 'MP4'], ['webm', 'WebM']])}
              ${select('limit', l.limit, [[0, l.unlimited], ...[5, 15, 30, 60].map(n => [n, l.minutes(n)])])}
              ${select('device', l.device, [['', l.defaultMic]])}
            </div>
            <p class="sr-help">${l.limitsTip}</p>
          </details>
        </fieldset>
        <div class="sr-actions kt-actions">
          <button type="button" class="kt-button kt-button--primary" id="sr-start"><span class="sr-dot" aria-hidden="true"></span><span>${l.start}</span></button>
          <button type="button" class="kt-button" id="sr-cancel" hidden>${l.cancel}</button>
          <button type="button" class="kt-button" id="sr-pause" hidden><span>${l.pause}</span></button>
          <button type="button" class="kt-button kt-button--primary" id="sr-stop" hidden><span class="sr-square" aria-hidden="true"></span>${l.stop}</button>
        </div>
        <div id="sr-preview-option" class="sr-preview-option" hidden><input type="checkbox" id="sr-preview"><label for="sr-preview">${l.preview}</label></div>
        <p class="sr-help sr-local">${l.local}</p>
      </div>
      <div class="sr-stage">
        <div class="sr-stage-head"><span id="sr-state" role="status">${l.idle}</span><span class="sr-timer" id="sr-timer">00:00:00</span></div>
        <div class="sr-media">
          <div class="sr-placeholder" id="sr-placeholder"><p>${l.idleHint}</p></div>
          <video id="sr-video" aria-label="${l.playback}" width="960" height="540" preload="metadata" playsinline hidden></video>
        </div>
        <div id="sr-result" class="sr-result" hidden>
          <ul id="sr-meta" class="sr-meta" role="list" aria-label="${l.playback}"></ul>
          <button id="sr-download" class="kt-button kt-button--primary" type="button">${l.download}</button>
        </div>
      </div>
      <dialog id="sr-replace" aria-labelledby="sr-replace-title" aria-describedby="sr-replace-hint">
        <h2 id="sr-replace-title">${l.replace}</h2><p id="sr-replace-hint">${l.replaceHint}</p>
        <form method="dialog" class="kt-actions">
          <button class="kt-button" autofocus>${l.cancel}</button>
          <button class="kt-button kt-button--primary" type="button" id="sr-replace-go">${l.replaceGo}</button>
        </form>
      </dialog>
    </div>`;
  const byId = id => root.querySelector(`#sr-${id}`);
  const ui = Object.fromEntries(['config', 'surface', 'mic', 'system', 'sound-tip', 'resolution', 'fps', 'quality', 'format', 'limit', 'device', 'start', 'cancel', 'pause', 'stop', 'preview', 'preview-option', 'state', 'timer', 'placeholder', 'video', 'result', 'meta', 'download', 'replace', 'replace-go'].map(id => [id, byId(id)]));
  ui.placeholder.prepend(icon('focus'));
  ui.download.prepend(icon('download'));
  ui.pause.prepend(icon('pause'));
  const selectIds = ['surface', 'resolution', 'fps', 'quality', 'format', 'limit'];
  const defaults = { surface: 'any', resolution: '1080', fps: '30', quality: 'balanced', format: 'auto', limit: '0' };
  const saved = storage.get('settings', {});
  if (canRecord) {
    for (const opt of [...ui.format.options]) {
      if (opt.value !== 'auto' && ![false, true].some(audio => mimeOptions(opt.value, audio).some(mime => canEncode(Recorder, mime)))) opt.remove();
    }
  }
  for (const key of selectIds) {
    const control = ui[key];
    const value = saved[key] ?? defaults[key];
    control.value = [...control.options].some(opt => opt.value === value) ? value : defaults[key];
    control.addEventListener('change', () => storage.set('settings', Object.fromEntries(selectIds.map(id => [id, ui[id].value]))));
  }
  ui.mic.disabled = !canMic;
  ui['sound-tip'].hidden = !ui.system.checked;
  ui.system.addEventListener('change', () => { ui['sound-tip'].hidden = !ui.system.checked; });

  let session = null;
  let result = null;
  let state = 'idle';
  let unloadGuard = false;
  const active = s => session === s;
  const showError = key => report(l[key], 'error');
  const beforeUnload = event => { event.preventDefault(); event.returnValue = true; };
  const elapsed = s => s.total + (s.since === null ? 0 : win.performance.now() - s.since);
  const holdClock = s => { s.total = elapsed(s); s.since = null; };
  const setGuard = () => {
    const needed = Boolean(session || (result && !result.downloaded));
    if (needed !== unloadGuard) {
      if (needed) win.addEventListener('beforeunload', beforeUnload);
      else win.removeEventListener('beforeunload', beforeUnload);
      unloadGuard = needed;
    }
  };

  function render(next) {
    state = next;
    root.dataset.state = next;
    const running = next === 'recording' || next === 'paused';
    const idle = next === 'idle' || next === 'ready';
    const ready = next === 'ready';
    ui.config.disabled = !idle || !canRecord;
    ui.device.disabled = !ui.mic.checked;
    ui.start.hidden = !idle;
    ui.start.disabled = !canRecord;
    ui.start.lastElementChild.textContent = result ? l.again : l.start;
    ui.cancel.hidden = next !== 'preparing';
    ui.pause.hidden = !running || !session?.recorder.pause || !session?.recorder.resume;
    ui.stop.hidden = !running;
    ui.pause.lastElementChild.textContent = next === 'paused' ? l.resume : l.pause;
    if (ui.pause.firstElementChild.tagName.toLowerCase() === 'svg') {
      ui.pause.firstElementChild.replaceWith(icon(next === 'paused' ? 'play' : 'pause'));
    }
    ui['preview-option'].hidden = !running;
    ui.result.hidden = !ready;
    const stateLabel = l[next];
    if (ui.state.textContent !== stateLabel) ui.state.textContent = stateLabel;
    if (idle) ui.timer.textContent = clock(result?.duration ?? 0);
    if (next === 'choosing') ui.timer.textContent = clock(0);
    ui.placeholder.lastElementChild.textContent = l[running ? (next === 'paused' ? 'pausedHint' : 'liveHint') : `${next}Hint`] ?? '';
    updatePreview();
    setGuard();
  }

  function updatePreview() {
    const playback = state === 'ready' && result;
    const live = (state === 'recording' || state === 'paused') && ui.preview.checked && session?.display;
    ui.video.hidden = !playback && !live;
    ui.placeholder.hidden = !ui.video.hidden;
    ui.video.controls = Boolean(playback);
    if (live) {
      if (ui.video.srcObject !== live) {
        ui.video.muted = true;
        ui.video.srcObject = live;
        ui.video.play().catch(() => { /* A preview failure does not affect recording. */ });
      }
    } else if (ui.video.srcObject) {
      ui.video.pause();
      ui.video.srcObject = null;
    }
  }

  function refreshInputs() {
    if (!media?.enumerateDevices) return;
    void media.enumerateDevices().then(devices => {
      const current = ui.device.value;
      const mics = devices.filter(device => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default');
      const options = mics.map(({ deviceId, label }, i) => new win.Option(label || l.unnamedMic(i + 1), deviceId));
      ui.device.replaceChildren(new win.Option(l.defaultMic, ''), ...options);
      if (mics.some(device => device.deviceId === current)) ui.device.value = current;
    }).catch(() => { /* System default remains available. */ });
  }

  function release(s) {
    s.watch.abort();
    win.clearInterval(s.timer);
    for (const stream of [s.display, s.microphone, s.combined]) stream?.getTracks().forEach(track => track.stop());
    if (s.context && s.context.state !== 'closed') void s.context.close().catch(() => {});
  }

  function abandon(s, error) {
    if (!active(s)) return;
    const restoreFocus = doc.activeElement === ui.cancel || doc.activeElement === doc.body;
    session = null;
    release(s);
    ui.video.muted = false;
    render(result ? 'ready' : 'idle');
    if (error) showError(error);
    if (restoreFocus && doc.hasFocus()) ui.start.focus();
  }

  function stop(s, reason = '') {
    if (!active(s) || state === 'finishing') return;
    if (!s.recorder) { abandon(s, reason); return; }
    holdClock(s);
    s.reason = reason;
    s.focusResult = [ui.stop, ui.pause].includes(doc.activeElement);
    ui.timer.textContent = clock(s.total);
    render('finishing');
    if (s.recorder.state !== 'inactive') s.recorder.stop();
  }

  function appendMetadata() {
    const { blob, width, height, fps, kind, audio } = result;
    const size = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(blob.size >= 1e6 ? blob.size / 1e6 : Math.max(1, blob.size / 1000));
    const labels = [kind.toUpperCase(), width && height ? `${width} × ${height}` : '', fps ? `${Math.round(fps)} fps` : '', `${size} ${blob.size >= 1e6 ? 'MB' : 'KB'}`, l[audio]];
    ui.meta.replaceChildren(...labels.filter(Boolean).map(label => {
      const li = doc.createElement('li');
      li.textContent = label;
      return li;
    }));
  }

  async function complete(s) {
    if (!active(s)) return;
    if (state !== 'finishing') stop(s, s.reason || 'ended');
    release(s);
    const detectedType = s.parts.find(chunk => chunk.type)?.type || s.recorder.mimeType || s.mime;
    let blob = new Blob(s.parts, { type: detectedType });
    s.parts.length = 0;
    if (!blob.size) { abandon(s, 'empty'); return; }
    const kind = extension(blob.type);
    if (kind === 'webm') blob = await addWebmDuration(blob, s.total);
    if (!active(s)) return;
    const previous = result;
    const filename = `screen-recording-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.${kind}`;
    result = { blob, kind, filename, duration: s.total, url: win.URL.createObjectURL(blob), downloaded: false, ...s.capture };
    session = null;
    ui.video.muted = false;
    ui.video.src = result.url;
    if (previous) win.URL.revokeObjectURL(previous.url);
    appendMetadata();
    render('ready');
    report([l[s.reason], ...[...s.warnings].map(key => l[key])].filter(Boolean).join(' '), s.reason === 'partial' || s.warnings.size ? 'error' : 'neutral');
    if (s.focusResult && doc.hasFocus()) ui.download.focus();
  }

  function startRecorder(s, stream, options) {
    for (const mime of mimeOptions(options.format, s.capture.audio !== 'silent')) {
      if (!canEncode(Recorder, mime)) continue;
      try {
        const recorder = new Recorder(stream, {
          ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: s.plan.videoBitsPerSecond,
          ...(s.capture.audio !== 'silent' ? { audioBitsPerSecond } : {}),
        });
        const { signal } = s.watch;
        recorder.addEventListener('dataavailable', ({ data }) => {
          if (!active(s) || !data.size) return;
          s.parts.push(data);
          s.bytes += data.size;
          if (s.bytes >= byteLimit) stop(s, 'storageStop');
        }, { signal });
        recorder.addEventListener('error', () => stop(s, 'partial'), { signal });
        recorder.addEventListener('stop', () => { void complete(s).catch(() => abandon(s, 'empty')); }, { once: true, signal });
        recorder.start(1000);
        s.mime = mime;
        return recorder;
      } catch { /* Runtime codec support can differ from isTypeSupported(). */ }
    }
    throw new Error('No supported recording configuration');
  }

  async function start() {
    if (!canRecord || session) return;
    const options = Object.fromEntries(selectIds.map(id => [id, ui[id].value]));
    options.fps = Number(options.fps);
    options.mic = canMic && ui.mic.checked;
    options.device = ui.device.value;
    options.system = ui.system.checked;
    const s = { watch: new AbortController(), total: 0, since: null, parts: [], bytes: 0, warnings: new Set() };
    session = s;
    if (options.mic && options.system && Audio) {
      try {
        s.context = new Audio();
        // Request playback activation within the same click as the capture picker.
        void s.context.resume().catch(() => {});
      } catch { /* Report if both sources require mixing and no context is available. */ }
    }
    if (result) ui.video.pause();
    ui.preview.checked = false;
    render('choosing');
    report('');
    let inPicker = true;
    const warnings = s.warnings;
    const announceWarnings = () => report([...warnings].map(key => l[key]).join(' '), 'error');
    try {
      const display = await media.getDisplayMedia({
        video: { frameRate: { ideal: options.fps }, ...(options.surface === 'any' ? {} : { displaySurface: options.surface }) },
        audio: options.system, selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude',
        systemAudio: options.system ? 'include' : 'exclude', windowAudio: options.system ? 'window' : 'exclude',
      });
      inPicker = false;
      if (!active(s)) { display.getTracks().forEach(track => track.stop()); return; }
      s.display = display;
      const video = display.getVideoTracks()[0];
      if (!video || video.readyState === 'ended') { abandon(s, 'empty'); return; }
      video.addEventListener('ended', () => stop(s, s.recorder ? 'ended' : 'empty'), { once: true, signal: s.watch.signal });
      render('preparing');
      if (doc.activeElement === doc.body && doc.hasFocus()) ui.cancel.focus();
      const initial = video.getSettings();
      const source = { width: initial.width || 1920, height: initial.height || 1080 };
      const wanted = recordingPlan({ ...options, ...source });
      try {
        const frameRate = { ideal: options.fps, max: options.fps };
        await video.applyConstraints({ frameRate, ...(options.resolution !== 'source' && initial.width && initial.height
          ? { width: { max: wanted.width }, height: { max: wanted.height } } : {}) });
      } catch { warnings.add('noLimits'); }
      if (!active(s)) return;
      if (options.mic) {
        try {
          const mic = await media.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true,
            ...(options.device ? { deviceId: { exact: options.device } } : {}) } });
          if (!active(s)) { mic.getTracks().forEach(track => track.stop()); return; }
          s.microphone = mic;
          refreshInputs();
        } catch { warnings.add('noMic'); }
      }
      if (!active(s)) return;
      const shared = options.system && display.getAudioTracks().find(track => track.readyState === 'live');
      const mic = s.microphone?.getAudioTracks().find(track => track.readyState === 'live');
      if (options.system && !shared) warnings.add('noAudio');
      if (options.mic && !mic) warnings.add('noMic');
      const tracks = [video];
      if (shared && mic) {
        if (!s.context || s.context.state !== 'running') { abandon(s, 'mixError'); return; }
        try {
          const destination = s.context.createMediaStreamDestination();
          // Both inputs feed one recording track, never the speakers. Leave headroom for the mix.
          for (const track of [shared, mic]) {
            const volume = s.context.createGain();
            volume.gain.value = 0.5;
            s.context.createMediaStreamSource(new win.MediaStream([track])).connect(volume).connect(destination);
          }
          tracks.push(destination.stream.getAudioTracks()[0]);
        } catch { abandon(s, 'mixError'); return; }
      } else if (shared || mic) tracks.push(shared || mic);
      for (const [track, key] of [[shared, 'audioEnded'], [mic, 'micEnded']]) {
        if (track) track.addEventListener('ended', () => {
          if (!active(s) || state === 'finishing') return;
          warnings.add(key);
          announceWarnings();
        }, { once: true, signal: s.watch.signal });
      }
      const actual = video.getSettings();
      if ((actual.frameRate && Math.round(actual.frameRate) > options.fps)
        || (options.resolution !== 'source' && initial.width && initial.height
          && (actual.width > wanted.width || actual.height > wanted.height))) warnings.add('noLimits');
      s.plan = recordingPlan({ ...options, width: actual.width || wanted.width, height: actual.height || wanted.height, resolution: 'source', fps: actual.frameRate || options.fps });
      s.capture = { width: actual.width, height: actual.height, fps: actual.frameRate,
        audio: shared && mic ? 'mixed' : shared ? 'sharedOnly' : mic ? 'micOnly' : 'silent' };
      s.combined = new win.MediaStream(tracks);
      s.recorder = startRecorder(s, s.combined, options);
      s.since = win.performance.now();
      const restoreFocus = [doc.body, ui.cancel].includes(doc.activeElement);
      render('recording');
      if (restoreFocus && doc.hasFocus()) ui.stop.focus();
      if (warnings.size) announceWarnings();
      s.timer = win.setInterval(() => {
        if (!active(s) || state !== 'recording') return;
        const ms = elapsed(s);
        const time = clock(ms);
        if (ui.timer.textContent !== time) ui.timer.textContent = time;
        if (Number(options.limit) && ms >= Number(options.limit) * 60_000) stop(s, 'autoStop');
      }, 250);
    } catch (error) {
      const reason = inPicker ? ({ NotAllowedError: 'denied', AbortError: 'denied', NotReadableError: 'osBlocked', InvalidStateError: 'focusError' })[error.name] : null;
      abandon(s, reason ?? 'startError');
    }
  }

  ui.start.addEventListener('click', () => {
    if (result && !result.downloaded) ui.replace.showModal();
    else void start();
  });
  ui['replace-go'].addEventListener('click', () => { ui.replace.close(); void start(); });
  ui.cancel.addEventListener('click', () => { if (session) abandon(session); });
  ui.pause.addEventListener('click', () => {
    const s = session;
    if (state === 'recording' && s?.recorder.state === 'recording') {
      s.recorder.pause();
      holdClock(s);
      render('paused');
    } else if (state === 'paused' && s?.recorder.state === 'paused') {
      s.recorder.resume();
      s.since = win.performance.now();
      render('recording');
    }
  });
  ui.preview.addEventListener('change', updatePreview);
  ui.video.addEventListener('loadedmetadata', () => {
    if (state !== 'ready' || !result) return;
    if (ui.video.videoWidth) result.width = ui.video.videoWidth;
    if (ui.video.videoHeight) result.height = ui.video.videoHeight;
    appendMetadata();
  });
  ui.video.addEventListener('error', () => { if (state === 'ready') showError('failedPlay'); });
  ui.stop.addEventListener('click', () => { if (session) stop(session); });
  ui.mic.addEventListener('change', () => { ui.device.disabled = !ui.mic.checked; if (ui.mic.checked) refreshInputs(); });
  media?.addEventListener?.('devicechange', refreshInputs);
  ui.download.addEventListener('click', () => {
    if (!result) return;
    downloadFile(result.blob, result.filename);
    result.downloaded = true;
    setGuard();
    report(l.downloaded);
  });
  win.addEventListener('pagehide', event => {
    if (session) abandon(session);
    if (result && !event.persisted) win.URL.revokeObjectURL(result.url);
  });
  render('idle');
  if (!canRecord) showError(win.isSecureContext ? 'unsupported' : 'secure');
  registerWebMCP(planTool, { document: doc });
}

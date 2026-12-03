import { CATEGORIES, PRESETS, SOUNDS, SOUND_BY_ID } from './sounds.js';
import { BREATHS, MOODS, MOTIONS, ROOMS } from './field-state.js';

export const isZh = document.documentElement.lang.startsWith('zh');
export const copy = (en, zh) => isZh ? zh : en;
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export const definitionOf = (track) => track?.custom ? track : SOUND_BY_ID.get(track?.soundId);
export const nameOf = (definition) => definition ? copy(definition.en, definition.zh) : '';
const iconPath = new URL('../shared/icons.svg', import.meta.url).href;
const sourceGlyphs = {
  music: '<path d="M9 18V5l12-2v13M9 10l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
  water: '<path d="M7 16a5 5 0 0 1-1-9.9A6 6 0 0 1 17.4 6a5 5 0 0 1 1.1 9.8M9 14l-2 5m7-5-2 6m7-6-2 5"/>',
};
export const icon = (name) => `<svg class="sf-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${sourceGlyphs[name] || `<use href="${iconPath}#${name}"></use>`}</svg>`;
const headphones = '<svg class="sf-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14v-3a9 9 0 0 1 18 0v3M3 14a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm13 0a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2z"/></svg>';
const categoryIcons = { music: 'music', water: 'water', nature: 'compass', room: 'house', journey: 'plane', color: 'activity', dream: 'sparkles' };
const button = (action, symbol, label, { text = true, attrs = '', primary = false } = {}) => `<button type="button" class="kt-button sf-button${text ? '' : ' sf-icon-button'}${primary ? ' kt-button--primary' : ''}" data-action="${action}" ${text ? '' : `aria-label="${esc(label)}" title="${esc(label)}"`} ${attrs}>${symbol ? icon(symbol) : ''}${text ? `<span>${esc(label)}</span>` : ''}</button>`;
const option = (value, label, selected) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
const directions = {
  x: [copy('Left', '左'), copy('Right', '右')],
  y: [copy('Behind', '后'), copy('Front', '前')],
  elevation: [copy('Below', '下'), copy('Above', '上')],
};
function rangeText(key, value) {
  if (key === 'carrier' || key === 'beat') return `${value} Hz`;
  if (key === 'turn') return `${value > 0 ? '+' : ''}${value}°`;
  if (key === 'spread') return value ? `${Math.round(value * 360)}°` : copy('One spot', '定点');
  if (key === 'motionSpeed') return `${value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}×`;
  if (directions[key]) {
    const coordinate = Number(value.toFixed(2));
    const direction = coordinate === 0 ? copy('Center', '居中') : directions[key][Number(coordinate > 0)];
    return `${direction} ${coordinate > 0 ? '+' : ''}${coordinate.toFixed(2)}`;
  }
  return `${Math.round(value * 100)}%`;
}
function range(key, label, value, { min = 0, max = 1, step = 0.01, field = 'track' } = {}) {
  const id = `sf-${field}-${key}`;
  // Match the native thumb's step even when imported values have extra precision.
  const stepped = Number((min + Math.round((value - min) / step) * step).toFixed(2));
  const text = rangeText(key, stepped);
  return `<div class="sf-range"><label for="${id}">${esc(label)}</label><output for="${id}" aria-live="off">${esc(text)}</output><input type="range" id="${id}" data-${field}="${key}" min="${min}" max="${max}" step="${step}" value="${stepped}" aria-valuetext="${esc(text)}"></div>`;
}
export function syncRange(input) {
  if (input?.type !== 'range') return;
  const text = rangeText(input.dataset.track || input.dataset.master || input.dataset.listener, input.valueAsNumber);
  input.parentElement.querySelector('output').value = text;
  input.setAttribute('aria-valuetext', text);
}
const checkbox = (key, label, checked, field = 'track') => `<div class="sf-check"><input type="checkbox" id="sf-${field}-${key}" data-${field}="${key}"${checked ? ' checked' : ''}><label for="sf-${field}-${key}">${esc(label)}</label></div>`;
const select = (key, label, options, selected, field = 'setting') => `<div class="sf-label"><label for="sf-${key}">${esc(label)}</label><select class="kt-field" id="sf-${key}" data-${field}="${key}">${options.map(([value, name]) => option(value, name, selected)).join('')}</select></div>`;
const duration = (key, label, value, min, max, disabled = false) => `<label class="sf-label"><span>${esc(label)}</span><input class="kt-field" type="number" data-setting="${key}" required min="${min}" max="${max}" step="1" value="${value}" inputmode="numeric"${disabled ? ' disabled' : ''}></label>`;
const close = () => button('close-panel', 'x', copy('Close', '关闭'), { text: false });

export function shell() {
  return `<header class="soundfield-topline">
    <h1>${copy('Spatial Soundfield', '空间声场')}</h1>
    <div class="soundfield-actions">
      ${button('name', 'pen-line', '', { attrs: 'id="sf-name" aria-haspopup="dialog"' })}
      ${button('share', 'link', copy('Share', '分享'))}
    </div>
  </header>
  <section class="soundfield-dock" aria-label="${copy('Sound field controls', '声场控制')}">
    <div class="dock-group dock-audio">
      ${button('play', 'play', copy('Play', '播放'), { primary: true, attrs: 'id="sf-play" aria-keyshortcuts="Space"' })}
      ${range('volume', copy('Volume', '总音量'), 0.45, { field: 'master' })}
    </div>
    <div class="dock-group dock-start">
      ${button('library', 'plus', copy('Add sounds', '添加声音'), { attrs: 'aria-haspopup="dialog"' })}
      ${button('scenes', 'layout-grid', copy('Scenes', '场景'), { attrs: 'aria-haspopup="dialog"' })}
      ${button('random', 'sparkles', copy('Random scene', '灵感随机'), { text: false, attrs: 'aria-keyshortcuts="R"' })}
    </div>
    <div class="dock-group dock-end">
      ${button('settings', 'activity', copy('Sound settings', '声音设置'), { attrs: 'aria-haspopup="dialog"' })}
      ${button('timer', 'clock', copy('Focus timer', '专注计时'), { attrs: 'aria-haspopup="dialog" id="sf-timer"' })}
      ${button('zen', 'focus', copy('Zen mode', '禅模式'), { text: false, attrs: 'aria-pressed="false" aria-keyshortcuts="Z"' })}
    </div>
  </section>
  <section class="soundfield-stage" aria-labelledby="sf-field-title">
    <h2 id="sf-field-title" class="sf-sr-only">${copy('Sound field', '声场画布')}</h2>
    <p class="sf-start-hint">${copy('Press Play, then drag the sounds around you.', '点播放，再把声音拖到你周围。')}</p>
    <p id="sf-keyboard" class="sf-sr-only">${copy('Arrow keys move a source. Press Enter to edit it.', '用方向键移动声源，按回车打开微调。')}</p>
    <div class="soundfield-field" id="soundfield-field">
      <div class="field-tint" aria-hidden="true"></div>
      <div class="field-visual-layer" aria-hidden="true"><canvas class="field-heat" id="sf-live-map"></canvas></div>
      ${button('field-visual', 'activity', copy('Live map', '实时声场'), { attrs: 'aria-pressed="true" aria-controls="sf-live-map"' })}
      <div class="field-plane">
        <div class="field-ring ring-one"></div><div class="field-ring ring-two"></div><div class="field-ring ring-three"></div>
        <button type="button" class="listener" data-action="turn" aria-expanded="false" aria-controls="sf-turn-controls" aria-label="${copy('You: turn to listen', '你：转头听一听')}">${headphones}<span>${copy('You', '你')}</span></button>
        <div class="field-orbs"></div>
      </div>
      <span class="field-direction" aria-hidden="true">${copy('Front', '前方')}</span>
      <span class="field-side side-left" aria-hidden="true">${copy('L', '左')}</span><span class="field-side side-right" aria-hidden="true">${copy('R', '右')}</span>
      <div class="sf-turn-controls kt-panel" id="sf-turn-controls" hidden>
        ${range('turn', copy('Turn to listen', '转头听一听'), 0, { field: 'listener', min: -90, max: 90, step: 1 })}
        ${button('center-head', null, copy('Face front', '回到正前方'))}
        ${button('device-turn', 'compass', copy('Follow phone turns', '跟随手机转动'), { attrs: 'hidden aria-pressed="false"' })}
      </div>
      <div class="field-empty" hidden>${button('library', 'plus', copy('Add your first sound', '添加第一个声源'), { attrs: 'aria-haspopup="dialog"' })}</div>
      <time class="field-timer" hidden></time>
      <div class="field-drop" hidden>${copy('Drop audio files', '松开以添加音频')}</div>
      <aside class="source-inspector" id="sf-inspector" aria-labelledby="sf-inspector-title" hidden></aside>
    </div>
  </section>
  <dialog class="sf-dialog" aria-labelledby="sf-dialog-title"></dialog>
  <input id="sf-audio-file" type="file" accept="audio/*,.mp3,.wav,.ogg,.opus,.m4a,.flac,.webm" multiple hidden>
  <input id="sf-config-file" type="file" accept="application/json,.json" hidden>
   <input id="sf-relink-file" type="file" accept="audio/*,.wav,.mp3,.ogg,.opus,.m4a,.flac,.webm" hidden>
  <div class="sf-share-fallback" hidden><label class="sf-label">${copy('Sound field link', '声场链接')}<input class="kt-field" readonly type="url"></label>${button('close-share', 'x', copy('Close link', '关闭链接'), { text: false })}</div>
  <p class="soundfield-toast" role="status"></p>`;
}

export const sourceIcon = (track) => track.custom ? 'activity' : categoryIcons[definitionOf(track)?.category] || 'activity';

export function inspector(track, state) {
  const def = definitionOf(track);
  const binaural = def?.kind === 'binaural';
  const soundMood = ['note', 'bell', 'bowl'].includes(def?.event) || def?.id === 'ambient-pad';
  const densityLabel = copy('How often sounds happen', '声音出现频率');
  return `<div class="sf-panel-head"><h2 id="sf-inspector-title">${esc(nameOf(def))}</h2>${button('close-inspector', 'x', copy('Close source settings', '关闭声源设置'), { text: false })}</div>
  <div class="sf-panel-body">
    ${range('volume', copy('Source volume', '声源音量'), track.volume)}
    ${binaural ? '' : range('spread', copy('Sound spread', '声源范围'), track.spread)}
    ${binaural ? '' : checkbox('outside', copy('Outside the window', '置于窗外'), track.outside)}
    ${track.custom ? button('relink', 'link', copy('Link a local file', '重新关联本地文件')) : ''}
    ${binaural ? '' : `<details class="sf-disclosure"><summary>${copy('Tone and motion', '音色与运动')}</summary><div>
      ${range('tone', copy('Brightness', '音色明暗'), track.tone)}
      ${select('breathMode', copy('Rise and fall', '起伏节奏'), BREATHS.map((mode, i) => [mode, [copy('Off', '关闭'), copy('Natural', '自然'), copy('Slow breathing', '缓慢呼吸')][i]]), track.breathMode, 'track')}
      ${select('motion', copy('Move the sound', '让声源动起来'), MOTIONS.map((mode, i) => [mode, [copy('Still', '静止'), copy('Gentle sway', '轻柔摆动'), copy('Orbit', '环绕'), copy('Wander', '自由漫步')][i]]), track.motion, 'track')}
      <div data-motion-speed${track.motion === 'still' ? ' hidden' : ''}>${range('motionSpeed', copy('Speed', '运动速度'), track.motionSpeed, { min: .25, max: 2 })}</div>
    </div></details>`}
    ${binaural ? range('tone', copy('Brightness', '音色明暗'), track.tone) : ''}
    ${def?.event && !def.recordingOnly ? range('density', densityLabel, track.density) : ''}
    ${soundMood && !binaural ? select('mood', copy('Tonal mood', '调性'), MOODS.map((value, i) => [value, [copy('Calm', '平静'), copy('Bright', '明亮'), copy('Dreamy', '梦幻'), copy('Melancholy', '沉静')][i]]), track.mood, 'track') : ''}
    ${binaural ? `${range('carrier', copy('Carrier frequency', '载波频率'), track.carrier, { min: 80, max: 600, step: 1 })}${range('beat', copy('Beat frequency', '双耳差频'), track.beat, { min: 1, max: 45, step: 0.5 })}${range('beatNoise', copy('Warm background noise', '暖底噪'), track.beatNoise ?? 0.12)}` : ''}
    <details class="sf-disclosure" data-position><summary>${copy('Precise position', '精确位置')}</summary><div>
      ${range('x', copy('Left / right', '左 / 右'), track.x, { min: -1, max: 1 })}
      ${range('y', copy('Behind / in front', '后 / 前'), track.y, { min: -1, max: 1 })}
      ${!binaural ? range('elevation', copy('Elevation', '垂直高度'), track.elevation, { min: -1, max: 1 }) : ''}
    </div></details>
  </div>
  <div class="sf-row sf-inspector-actions">
    ${button('solo', null, copy('Solo', '独奏'), { attrs: `aria-pressed="${state.soloUid === track.uid}"` })}
    ${button('mute-track', null, copy('Mute', '静音'), { attrs: `aria-pressed="${track.muted}"` })}
    ${button('remove', 'minus', copy('Remove', '移除'))}
  </div>`;
}

export function libraryBody(category, tracks = []) {
  return `<div class="sf-tabs" role="group" aria-label="${copy('Sound categories', '声源分类')}">
    ${CATEGORIES.map((item) => `<button type="button" class="kt-button sf-button" data-category="${item.id}" aria-pressed="${item.id === category}">${nameOf(item)}</button>`).join('')}
  </div>
  <div class="sf-library-items"><ul role="list">${libraryItems(category, tracks)}</ul></div>
  <div class="sf-panel-footer">${button('import-audio', 'arrow-up-to-line', copy('Import audio', '导入音频'))}</div>`;
}

export function libraryItems(category, tracks = []) {
  const counts = new Map();
  for (const track of tracks) {
    if (!track.custom) counts.set(track.soundId, (counts.get(track.soundId) || 0) + 1);
  }
  const sounds = SOUNDS.filter(sound => sound.category === category);
  if (category === 'room') {
    const index = sounds.findIndex(sound => sound.id === 'cafe-conversation');
    if (index > 1) sounds.splice(1, 0, ...sounds.splice(index, 1));
  }
  return sounds.map((sound) => {
    const name = nameOf(sound);
    const count = counts.get(sound.id) || 0;
    const existing = copy(`${count} in field`, `已有 ${count} 个`);
    const add = copy(`Add ${name}`, `添加${name}`);
    return `<li><button type="button" class="sf-library-sound" data-add="${sound.id}" aria-label="${esc(count ? `${add}, ${existing}` : add)}">
      <span class="sf-swatch" style="--hue:${sound.hue}">${icon(categoryIcons[sound.category])}</span>
      <span>${esc(name)}${count ? `<small class="sf-library-count">${existing}</small>` : ''}</span>${icon('plus')}
    </button></li>`;
  }).join('');
}

const builtinCount = (scene) => copy(`${scene.tracks.length} sounds`, `${scene.tracks.length} 个声源`);
export function sceneBody(state) {
  return `<div class="sf-scenes">
    <ul class="sf-default-scenes">${PRESETS.map((scene) => `<li><button type="button" class="sf-scene" data-scene="${scene.id}" aria-pressed="${scene.id === state.sceneId}" style="--swatch:${scene.color}"><strong>${esc(nameOf(scene))}</strong><small>${builtinCount(scene)}</small></button></li>`).join('')}</ul>
    <h3>${copy('Saved scenes', '已保存场景')}</h3>
    ${state.savedPresets.length ? `<ul class="sf-saved-scenes">${state.savedPresets.map((scene) => `<li>
      <button type="button" class="kt-button sf-button" data-scene="${scene.id}" aria-pressed="${scene.id === state.sceneId}">${esc(scene.name)}</button>
      <button type="button" class="kt-button sf-button sf-icon-button" data-manage="${scene.id}" aria-label="${esc(copy(`Manage ${scene.name}`, `管理 ${scene.name}`))}">${icon('menu')}</button>
    </li>`).join('')}</ul>` : `<p class="sf-quiet">${copy('No saved scenes yet.', '还没有已保存的场景。')}</p>`}
  </div>
  <div class="sf-panel-footer sf-row">
    ${button('save-scene', 'bookmark', copy('Save current field', '保存当前声场'))}
    ${button('import-config', 'arrow-up-to-line', copy('Import JSON', '导入 JSON'))}
    ${button('export-config', 'download', copy('Export JSON', '导出 JSON'))}
  </div>`;
}

function finishControl(state) {
  if (state.timerMode === 'pomodoro') {
    // Keep saved finish values compatible: both and chime ring; fade is silent.
    return {
      label: copy('Between intervals', '时段切换时'),
      choices: [['fade', copy('No chime', '无提示音')], ['chime', copy('Quiet singing bowl', '轻声颂钵')]],
      selected: state.timerFinish === 'fade' ? 'fade' : 'chime',
    };
  }
  return {
    label: copy('When the session ends', '时段结束时'),
    choices: [['fade', copy('Soft fade', '柔和淡出')], ['chime', copy('Quiet singing bowl', '轻声颂钵')], ['both', copy('Fade and singing bowl', '淡出并播放颂钵')]],
    selected: state.timerFinish,
  };
}

export function syncTimerControls(form, state) {
  const continuous = state.timerMode === 'pomodoro';
  const { label, choices, selected } = finishControl(state);
  const finish = form.querySelector('[data-setting="timerFinish"]');
  finish.labels[0].textContent = label;
  if (finish.options.length !== choices.length) {
    finish.replaceChildren(...choices.map(([value, name]) => new Option(name, value)));
  }
  finish.value = selected;
  form.querySelector('[data-pomodoro]').hidden = !continuous;
  const fade = form.querySelector('[data-fade]');
  fade.hidden = continuous || selected === 'chime';
  fade.querySelector('input').disabled = fade.hidden;
}

export function timerBody(state, active) {
  const scenes = [['', copy('Keep current field', '保留当前声场')], ...PRESETS.map((item) => [item.id, nameOf(item)]), ...state.savedPresets.map((item) => [item.id, item.name])];
  const finish = finishControl(state);
  const showFade = state.timerMode !== 'pomodoro' && finish.selected !== 'chime';
  return `<form class="sf-settings" data-form="timer">
    <div class="sf-row">${[25, 45, 60, 90].map((n) => `<button type="button" class="kt-button sf-button" data-minutes="${n}" aria-pressed="${n === state.focusDuration}">${n} ${copy('min', '分钟')}</button>`).join('')}</div>
    ${duration('focusDuration', copy('Focus minutes', '专注分钟数'), state.focusDuration, 1, 240)}
    ${select('timerMode', copy('Mode', '模式'), [['focus', copy('Countdown', '倒计时')], ['pomodoro', copy('Focus and break', '专注与休息')]], state.timerMode)}
    <div class="sf-settings" data-pomodoro${state.timerMode === 'pomodoro' ? '' : ' hidden'}>
      ${duration('breakDuration', copy('Break minutes', '休息分钟数'), state.breakDuration, 1, 60)}
      ${select('focusScene', copy('Focus scene', '专注声场'), scenes, state.focusScene)}
      ${select('breakScene', copy('Break scene', '休息声场'), scenes, state.breakScene)}
    </div>
    ${select('timerFinish', finish.label, finish.choices, finish.selected)}
    <details class="sf-disclosure"${state.weatherScene ? ' open' : ''}><summary>${copy('Slow scene change', '缓慢时段演变')}</summary><div>
      ${select('weatherScene', copy('Fade into', '渐变到'), [["", copy('Off', '关闭')], ...scenes.slice(1)], state.weatherScene)}
      <div data-weather-duration${state.weatherScene ? '' : ' hidden'}>${duration('weatherMinutes', copy('Over this many minutes', '过渡分钟数'), state.weatherMinutes, 5, 240, !state.weatherScene)}</div>
    </div></details>
    <div data-fade${showFade ? '' : ' hidden'}>${duration('timerFade', copy('Fade seconds', '淡出秒数'), state.timerFade, 15, 180, !showFade)}</div>
    <div class="sf-row"><button type="submit" class="kt-button kt-button--primary sf-button">${icon('play')}${active ? copy('Restart timer', '重新开始') : copy('Start timer', '开始计时')}</button>
    ${active ? button('cancel-timer', 'x', copy('Stop timer', '停止计时')) : ''}</div>
  </form>`;
}

export function settingsBody(state) {
  return `<div class="sf-settings">
    ${select('room', copy('Where are you?', '你在哪里？'), ROOMS.map((room, i) => [room, [copy('Open outdoors', '开阔户外'), copy('Wood cabin', '温馨木屋'), copy('Small room / café', '书房 / 咖啡馆'), copy('Large hall', '宽阔厅堂')][i]]), state.room)}
    ${select('spatialMode', copy('Output', '输出方式'), [['hrtf', copy('Headphones (3D)', '耳机（3D）')], ['stereo', copy('Speakers (stereo)', '扬声器（立体声）')]], state.spatialMode)}
    ${range('shelter', copy('Close the window', '隔窗程度'), state.shelter, { field: 'master' })}
    ${button('master-mute', null, copy('Mute all sounds', '全局静音'), { attrs: `aria-pressed="${state.masterMuted}" aria-keyshortcuts="M"` })}
    <details class="sf-disclosure"><summary>${copy('Headphone comfort', '耳机听感')}</summary><div>
      ${range('warmth', copy('Softer highs', '高频更柔和'), state.warmth, { field: 'master' })}
      ${range('voiceMask', copy('Mask nearby conversations', '遮蔽周围人声'), state.voiceMask, { field: 'master' })}
      ${checkbox('air', copy('Soft low air sound', '柔和空气底噪'), state.air, 'setting')}
      ${button('calibration', 'compass', copy('Fit the 3D sound to your ears', '校准耳机空间感'))}
    </div></details>
    <details class="sf-disclosure"><summary>${copy('Scene behavior', '场景变化')}</summary><div>
      ${checkbox('respond', copy('Sounds react to wind and thunder', '让声源随风声与雷声变化'), state.respond, 'setting')}
      ${checkbox('harmony', copy('Keep instruments in tune together', '让乐器用同一个调'), state.harmony, 'setting')}
      ${duration('zenIdle', copy('Auto-Zen seconds (0 = off)', '自动禅模式等待秒数（0 为关闭）'), state.zenIdle, 0, 300)}
    </div></details>
  </div>`;
}

export function calibrationBody(state) {
  return `<div class="sf-settings">
    <p>${copy('Wear headphones. Play the 30-second test and adjust until you can place the sound around you.', '戴上耳机，播放 30 秒测试，调到能分清声音从哪里来。')}</p>
    ${range('space', copy('How wide it sounds', '空间开阔度'), state.space, { field: 'master' })}
    ${range('frontBack', copy('Front and back clarity', '前后清晰度'), state.frontBack, { field: 'master' })}
    <p class="sf-calibration-status" role="status"></p>
    <div class="sf-row">${button('start-calibration', 'play', copy('Play test', '播放测试'), { primary: true })}
    ${button('settings', 'arrow-left', copy('Back to settings', '返回声音设置'))}</div>
  </div>`;
}

export function panel(title, body) {
  return `<div class="sf-panel-head"><h2 id="sf-dialog-title">${esc(title)}</h2>${close()}</div>${body}`;
}

export function editNameBody(name, label) {
  return `<form class="sf-settings" data-form="name"><label class="sf-label"><span>${esc(label)}</span><input class="kt-field" autofocus name="field-name" maxlength="64" value="${esc(name)}" required></label><div class="sf-row"><button class="kt-button kt-button--primary sf-button" type="submit">${icon('check')}${copy('Save', '保存')}</button></div></form>`;
}

export function manageBody(scene, confirmDelete) {
  return confirmDelete ? `<p>${copy('Delete this saved scene?', '删除这个已保存的场景？')}</p><div class="sf-row">${button('delete-confirm', 'check', copy('Delete', '删除'))}${button('scenes', 'arrow-left', copy('Back', '返回'))}</div>` :
    `<div class="sf-settings">${button('rename-scene', 'pen-line', copy('Rename', '重命名'))}${button('duplicate-scene', 'copy', copy('Duplicate', '复制'))}${button('overwrite-scene', 'bookmark', copy('Replace with current field', '用当前声场覆盖'))}${button('delete-scene', 'x', copy('Delete', '删除'))}</div>`;
}

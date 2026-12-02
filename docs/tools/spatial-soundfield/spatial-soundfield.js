import { SpatialAudioEngine } from './audio-engine.js';
import { PRESETS, SOUND_BY_ID } from './sounds.js';
import { MAX_PRESETS, MAX_TRACKS, clamp, collectOrphanAudio, exportLibrary, importLibrary, loadAudio, loadSession, loadState, newTrack, persist, position, readShare, registerAudioTab, saveMix, saveSession, shareHash, storeAudio, timerSettings, uid, withAudioImport } from './field-state.js';
import { copy, definitionOf, editNameBody, esc, icon, inspector as inspectorView, libraryBody, libraryItems, manageBody, nameOf, panel, sceneBody, settingsBody, shell, sourceIcon, syncRange, syncTimerControls, timerBody } from './field-view.js';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';
import { downloadFile } from '../shared/runtime.js';

await registerAudioTab();
const state = loadState();
const root = document.querySelector('#soundfield-root');
root.innerHTML = shell();
const $ = (selector) => root.querySelector(selector);
const field = $('.soundfield-field');
const plane = $('.field-plane');
const orbs = $('.field-orbs');
const inspector = $('.source-inspector');
const dialog = $('.sf-dialog');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const orbNodes = new Map();
const currentTrack = () => state.tracks.find(({ uid: id }) => id === selected);
const currentName = () => state.name || (state.sceneId === 'random' ? copy('Random sound field', '灵感声场') : nameOf(PRESETS.find(({ id }) => id === state.sceneId))) || copy('My sound field', '我的声场');
const sharedLocation = () => new URL(shareHash(state), location.origin + location.pathname).href;
const share = createCopyFeedback({ status: $('.soundfield-toast'), field: $('.sf-share-fallback input'), reveal: $('.sf-share-fallback'), clearAfter: 3500,
  copied: () => state.tracks.some((track) => track.custom) ? copy('Link copied. Local audio stays on this device.', '已复制链接。本地音频仅保存在此设备。') : copy('Link copied.', '已复制链接。') });
let selected, category = 'water', panelName, managed;
let relinkKey = null, fieldVisible = true;
let showResume = state.resume;
let saveJob, toastJob, zenJob, inactiveZen = false, drag, suppressClick = null, visualFrame = 0, lastSample = 0;
let session = loadSession(), starting = null, startingAttempt = null, desiredPlaying = false, audioLoading = false, pendingUploads = 0;
let detachShared = false, dirty = false, storageFailed = false, lastAnnouncement = '', unsupported = false;
let audioRootsChanged = true;
const unsupportedMessage = () => copy('Open this tool over HTTPS in a browser that supports AudioWorklet, such as a current version of Chrome, Firefox or Safari.', '请通过 HTTPS 并使用支持 AudioWorklet 的浏览器打开，例如新版 Chrome、Firefox 或 Safari。');

const audio = new SpatialAudioEngine({
  getState: () => state,
  loadLocal: loadAudio,
  onError: (error, details) => {
    console.warn('Spatial Soundfield:', error, details);
    if (details?.code === 'unsupported') unsupported = true;
    if (details?.code === 'local-missing' || details?.cause === 'local-missing') {
      announce(copy('Local audio is missing. Open its settings to link the file.', '本地录音缺失，请打开声源设置重新关联文件。'));
    } else if (details?.code === 'sample-failed') {
      announce(details.fallback ? copy('Recording unavailable. Using the generated sound.', '实录未能加载，已改用生成声音。') : copy('A recording could not be played.', '一份录音未能播放。'));
    }
    if (details?.code === 'sample-budget') announce(copy('Audio memory is full. Remove a sound to load more recordings.', '音频内存已满，请移除部分声源后再加载实录。'));
  },
  onTimerEnd: finishTimer,
});

function announce(message) {
  const status = (dialog.open && dialog.querySelector('[role="status"]')) || $('.soundfield-toast');
  clearTimeout(toastJob);
  lastAnnouncement = message === lastAnnouncement ? `${message}\u00a0` : message;
  status.textContent = lastAnnouncement;
  toastJob = setTimeout(() => { status.textContent = ''; }, 4000);
}

function flush(force = false) {
  clearTimeout(saveJob);
  const shouldPersist = dirty || force;
  const saved = !shouldPersist || persist(state);
  if (shouldPersist && saved && audioRootsChanged) {
    audioRootsChanged = false;
    void collectOrphanAudio(state);
  }
  dirty = !saved;
  if (!saved && !storageFailed) announce(copy('Browser storage is unavailable. Export your mix to keep it.', '浏览器无法保存，请导出混音以保留配置。'));
  storageFailed = !saved;
  if (detachShared && location.hash.startsWith('#s=')) {
    // A share contains no local tracks; never let a stale fragment win on reload.
    history.replaceState(history.state, '', saved ? location.pathname + location.search : sharedLocation());
  }
  detachShared = false;
  saveSession(session, session?.remaining ?? audio.timerRemaining());
  return saved;
}

function save(mixChanged = false) {
  dirty = true;
  clearTimeout(saveJob);
  saveJob = setTimeout(flush, 300);
  if (mixChanged) {
    detachShared = true;
    const manual = $('.sf-share-fallback');
    if (!manual.hidden) share.reset({ manualValue: sharedLocation() });
  }
}

function updateHeader() {
  $('#sf-name span').textContent = currentName();
  const theme = state.theme === 'day' ? copy('Dark theme', '深色主题') : copy('Light theme', '浅色主题');
  const themeButton = $('[data-action="theme"]');
  themeButton.setAttribute('aria-label', theme);
  themeButton.title = theme;
  themeButton.setAttribute('aria-pressed', String(state.theme === 'day'));
  document.body.dataset.theme = state.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'day' ? '#e5e9e3' : '#171f22');
}

function markFieldEdited() {
  if (state.sceneId) {
    state.sceneId = '';
    state.name = '';
    updateHeader();
    updatePlayback();
  }
  save(true);
}

function setZen() {
  document.body.classList.toggle('is-zen', state.zen || inactiveZen);
  $('[data-action="zen"]').setAttribute('aria-pressed', String(state.zen || inactiveZen));
}

function activity() {
  clearTimeout(zenJob);
  if (inactiveZen) { inactiveZen = false; setZen(); }
  if (state.zenIdle && state.playing && !state.zen && !dialog.open && !selected && !document.hidden) {
    zenJob = setTimeout(() => { inactiveZen = true; setZen(); }, state.zenIdle * 1000);
  }
}

function updatePlayback() {
  const play = $('#sf-play');
  const label = state.playing ? copy('Pause sound field', '暂停声场') : copy('Play sound field', '播放声场');
  play.setAttribute('aria-label', label);
  play.title = label;
  play.innerHTML = icon(state.playing ? 'pause' : 'play');
  play.setAttribute('aria-busy', String(audioLoading));
  root.classList.toggle('is-playing', state.playing);
  $('.resume-button').hidden = !showResume || state.playing || !state.tracks.length;
  $('.resume-button').setAttribute('aria-busy', String(audioLoading));
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused';
    if ('MediaMetadata' in window) navigator.mediaSession.metadata = new MediaMetadata({ title: currentName(), artist: copy('Spatial Soundfield', '空间声场') });
  }
  activity();
  requestVisuals();
}

function setPosition(element, track) {
  element.style.setProperty('--dx', `${track.x * 47}cqw`);
  element.style.setProperty('--dy', `${-track.y * 47}cqw`);
  element.style.setProperty('--near', (1 - Math.min(1, Math.hypot(track.x, track.y))).toFixed(3));
}

function updateTint() {
  const weight = (track) => track.volume * (1 - 0.6 * Math.hypot(track.x, track.y));
  const dominant = state.tracks.filter((track) => !track.muted && (!state.soloUid || state.soloUid === track.uid)).reduce((best, track) => !best || weight(track) > weight(best) ? track : best, null);
  const hue = definitionOf(dominant)?.hue;
  field.style.setProperty('--ambient', hue === undefined ? '#799a90' : `hsl(${hue} 24% 49%)`);
}

function updateOrbs({ morph = false, instant = false } = {}) {
  const ids = new Set(state.tracks.map((track) => track.uid));
  for (const [id, element] of orbNodes) {
    if (ids.has(id)) continue;
    orbNodes.delete(id);
    element.disabled = true;
    element.classList.add('is-exiting');
    const duration = instant || motionPreference.matches ? 0 : morph ? 3000 : 800;
    element.style.setProperty('--morph-ms', `${duration}ms`);
    if (!duration) element.remove();
    else setTimeout(() => element.remove(), duration + 40);
  }
  for (const track of state.tracks) {
    let element = orbNodes.get(track.uid);
    const entering = !element;
    if (entering) {
      element = document.createElement('button');
      element.type = 'button';
      element.className = 'source-orb';
      element.dataset.source = track.uid;
      element.setAttribute('aria-controls', inspector.id);
      element.setAttribute('aria-describedby', 'sf-keyboard');
      const label = nameOf(definitionOf(track));
      element.setAttribute('aria-label', label);
      element.innerHTML = `<span class="orb-face">${icon(sourceIcon(track))}</span><small>${esc(label)}</small>`;
      const hue = definitionOf(track)?.hue ?? 169;
      element.style.setProperty('--hue', hue);
      element.style.setProperty('--delay', `${-Math.random() * 5}s`);
      if (!instant && !motionPreference.matches) {
        element.classList.add('is-entering');
        setPosition(element, { x: track.x * 0.82, y: track.y * 0.82 });
      }
      orbs.append(element);
      orbNodes.set(track.uid, element);
    }
    element.style.setProperty('--morph-ms', `${instant ? 0 : morph ? 3000 : 850}ms`);
    element.classList.toggle('is-muted', track.muted || !!state.soloUid && state.soloUid !== track.uid);
    element.classList.toggle('is-solo', state.soloUid === track.uid);
    element.setAttribute('aria-expanded', String(track.uid === selected));
    if (entering && element.classList.contains('is-entering')) requestAnimationFrame(() => requestAnimationFrame(() => {
      element.classList.remove('is-entering');
      setPosition(element, track);
    }));
    else if (!element.classList.contains('is-entering')) setPosition(element, track);
  }
  $('.field-empty').hidden = state.tracks.length > 0;
  updateTint();
  requestVisuals();
}

function positionInspector() {
  if (inspector.hidden) return;
  const orb = orbNodes.get(selected);
  if (!orb) return;
  const panelBox = inspector.getBoundingClientRect();
  const fieldBox = field.getBoundingClientRect();
  const orbBox = orb.getBoundingClientRect();
  if (getComputedStyle(inspector).position === 'fixed') return;
  const leftSide = orbBox.left - fieldBox.left > fieldBox.width / 2;
  const left = leftSide ? orbBox.left - fieldBox.left - panelBox.width - 12 : orbBox.right - fieldBox.left + 12;
  inspector.style.setProperty('--panel-x', `${clamp(left, 12, Math.max(12, fieldBox.width - panelBox.width - 12))}px`);
  inspector.style.setProperty('--panel-y', `${clamp(orbBox.top - fieldBox.top - 28, 12, Math.max(12, fieldBox.height - panelBox.height - 12))}px`);
}

function selectTrack(id, focusPanel = false, returnFocus = false) {
  const previous = selected;
  selected = id;
  for (const [trackId, element] of orbNodes) element.setAttribute('aria-expanded', String(id === trackId));
  const track = currentTrack();
  inspector.hidden = !track;
  if (track) {
    inspector.innerHTML = inspectorView(track, state);
    positionInspector();
    if (focusPanel) inspector.querySelector('button').focus();
  } else {
    inspector.replaceChildren();
    if (returnFocus) (orbNodes.get(previous) || $('.dock-start [data-action="library"]')).focus();
  }
  activity();
}

function refreshInspectorActions() {
  const track = currentTrack();
  if (!track) return;
  $('[data-action="solo"]').setAttribute('aria-pressed', String(state.soloUid === selected));
  $('[data-action="mute-track"]').setAttribute('aria-pressed', String(track.muted));
}

function moveTrack(track, x, y, { announceMove = false, syncInputs = true } = {}) {
  Object.assign(track, position(x, y));
  const element = orbNodes.get(track.uid);
  if (element) setPosition(element, track);
  if (syncInputs && track.uid === selected) {
    for (const axis of ['x', 'y']) {
      const input = $(`[data-track="${axis}"]`);
      input.value = track[axis];
      syncRange(input);
    }
    positionInspector();
  }
  audio.updateTrack(track);
  updateTint();
  markFieldEdited();
  if (announceMove) {
    const horizontal = track.x < -0.15 ? copy('left', '左侧') : track.x > 0.15 ? copy('right', '右侧') : '';
    const depth = track.y > 0.15 ? copy('front', '前方') : track.y < -0.15 ? copy('behind', '后方') : '';
    announce(`${nameOf(definitionOf(track))}: ${[horizontal, depth].filter(Boolean).join(copy(', ', '、')) || copy('center', '中心')}`);
  }
}

function pointerDown(event) {
  const element = event.target.closest('.source-orb');
  if (event.button !== 0 || !event.isPrimary || !element || drag) return;
  const track = state.tracks.find(({ uid: id }) => id === element.dataset.source);
  if (!track) return;
  suppressClick = null;
  const board = plane.getBoundingClientRect();
  const source = element.getBoundingClientRect();
  const scale = board.width * 0.47;
  if (!scale) return;
  // Capture the rendered position, even halfway through a scene transition.
  drag = { element, track, pointer: event.pointerId, x: event.clientX, y: event.clientY, scale, moved: false,
    startX: (source.left + source.width / 2 - board.left - board.width / 2) / scale,
    startY: (board.top + board.height / 2 - source.top - source.height / 2) / scale };
  element.setPointerCapture(event.pointerId);
}

function pointerMove(event) {
  if (drag?.pointer !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  if (!drag.moved) {
    drag.moved = true;
    audio.setDragging(drag.track.uid);
    drag.element.classList.remove('is-roaming');
    drag.element.classList.add('is-dragging');
    if (selected) selectTrack(null);
  }
  moveTrack(drag.track, drag.startX + dx / drag.scale, drag.startY - dy / drag.scale);
}

function pointerEnd(event) {
  if (drag?.pointer !== event.pointerId) return;
  if (event.type === 'pointerup') pointerMove(event);
  if (drag.moved) {
    suppressClick = drag.track.uid;
    drag.element.classList.remove('is-dragging');
    if (event.type === 'pointerup') moveTrack(drag.track, drag.track.x, drag.track.y, { announceMove: true });
    audio.setDragging(null);
  }
  drag = null;
}

function resetRoaming() {
  for (const track of state.tracks) {
    const element = orbNodes.get(track.uid);
    if (!element?.classList.contains('is-roaming')) continue;
    setPosition(element, track);
    element.classList.remove('is-roaming');
  }
}

function requestVisuals() {
  if (!visualFrame && state.playing && fieldVisible && !document.hidden && !motionPreference.matches) visualFrame = requestAnimationFrame(visualTick);
}

function visualTick(time) {
  visualFrame = 0;
  if (!state.playing || !fieldVisible || document.hidden || motionPreference.matches) return;
  for (const track of state.tracks) {
    const element = orbNodes.get(track.uid);
    if (!element || drag?.moved && drag.track === track) continue;
    const point = track.motion !== 'still' && audio.motionPosition(track.uid);
    if (point) {
      element.classList.add('is-roaming');
      setPosition(element, point);
    } else if (element.classList.contains('is-roaming')) {
      setPosition(element, track);
      element.classList.remove('is-roaming');
    }
  }
  if (time - lastSample >= 66) {
    lastSample = time;
    for (const [id, element] of orbNodes) {
      const target = audio.readLowFrequency(id) || 0;
      const previous = Number(element.dataset.energy || 0);
      const energy = previous * 0.8 + target * 0.2;
      element.dataset.energy = energy;
      element.style.setProperty('--energy', energy.toFixed(3));
    }
  }
  requestVisuals();
}

function setMasterControls() {
  for (const control of root.querySelectorAll('[data-master]')) {
    control.value = state[control.dataset.master];
    syncRange(control);
  }
}

function play(wanted) {
  desiredPlaying = wanted;
  if (!wanted) {
    if (state.playing) {
      state.playing = false;
      starting = startingAttempt = null;
      audioLoading = false;
      audio.pause({ fadeSeconds: 0.95 });
      resetRoaming();
      updatePlayback();
      save();
    }
    return Promise.resolve(false);
  }
  if (starting) return starting;
  if (state.playing) return Promise.resolve(true);
  audioLoading = true;
  state.playing = true;
  showResume = false;
  updatePlayback();
  const attempt = audio.start({ fadeSeconds: state.resume ? 1.5 : 1.15 });
  starting = attempt.then((ready) => {
    if (attempt !== startingAttempt) return false;
    if (!desiredPlaying) return false;
    if (!ready) throw new Error('Audio start failed');
    state.playing = state.resume = true;
    if (session?.remaining != null) armTimer(session.remaining);
    return true;
  }).catch((error) => {
    if (attempt === startingAttempt && desiredPlaying) {
      console.warn('Spatial Soundfield:', error);
      state.playing = desiredPlaying = false;
      announce(unsupported ? unsupportedMessage() : copy('Audio could not start. Tap Play to try again.', '音频未能启动，请再点一次播放。'));
    }
    return false;
  }).finally(() => {
    if (attempt !== startingAttempt) return;
    starting = startingAttempt = null;
    audioLoading = false;
    updatePlayback();
    save();
  });
  startingAttempt = attempt;
  return starting;
}

function openPanel(key, focus = true) {
  panelName = key;
  const scene = state.savedPresets.find(({ id }) => id === managed);
  const content = {
    library: () => panel(copy('Add a sound', '添加声源'), libraryBody(category, state.tracks)),
    scenes: () => panel(copy('Scenes', '场景'), sceneBody(state)),
    settings: () => panel(copy('Audio settings', '声音设置'), settingsBody(state)),
    timer: () => panel(copy('Focus timer', '专注计时'), timerBody(state, !!session)),
    name: () => panel(copy('Name this sound field', '给声场命名'), editNameBody(currentName(), copy('Field name', '声场名称'))),
    'save-scene': () => panel(copy('Save current field', '保存当前声场'), editNameBody(currentName(), copy('Scene name', '场景名称'))),
    'rename-scene': () => panel(copy('Rename saved scene', '重命名已保存场景'), editNameBody(scene.name, copy('Scene name', '场景名称'))),
    manage: () => panel(scene.name, manageBody(scene, false)),
    'delete-scene': () => panel(scene.name, manageBody(scene, true)),
  };
  dialog.innerHTML = content[key]() + '<p class="sf-panel-status" role="status" aria-atomic="true"></p>';
  if (!dialog.open) {
    dialog.showModal();
  } else if (focus) {
    (dialog.querySelector('[autofocus]') || dialog.querySelector('.sf-panel-head button')).focus();
  }
  activity();
}

function pickPosition() {
  for (let i = 0; i < MAX_TRACKS; i++) {
    const angle = 0.9 + (state.tracks.length + i) * 2.399963;
    const radius = 0.48 + 0.15 * (i % 3);
    const point = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    if (state.tracks.every((track) => Math.hypot(point.x - track.x, point.y - track.y) > 0.25)) return point;
  }
  return { x: 0, y: 0 };
}

function addSound(id, options = {}) {
  if (state.tracks.length >= MAX_TRACKS) {
    announce(copy('The field is full. Remove one sound first.', '声场已满，请先移除一个声源。'));
    return null;
  }
  const track = newTrack(id, { ...pickPosition(), ...options });
  state.tracks.push(track);
  updateOrbs();
  audio.sync();
  markFieldEdited();
  void play(true);
  return track;
}

function applyMix(mix, { audition = false } = {}) {
  audioRootsChanged ||= state.tracks.some(track => track.custom) || mix.tracks.some(track => track.custom);
  const unused = [...state.tracks];
  const targetSolo = mix.soloUid;
  let soloUid = null;
  const tracks = mix.tracks.map((track) => {
    const index = unused.findIndex((previous) => previous.soundId === track.soundId && previous.custom === track.custom);
    const id = index >= 0 ? unused.splice(index, 1)[0].uid : uid();
    if (targetSolo === track.uid) soloUid = id;
    return { ...track, uid: id };
  });
  Object.assign(state, mix, { tracks, soloUid });
  if (audition) state.masterMuted = false;
  selectTrack(null);
  updateHeader();
  setMasterControls();
  updatePlayback();
  updateOrbs({ morph: true });
  audio.sync({ morphSeconds: 3 });
  if (audition) void play(true);
  save(true);
}

function applyScene(id, options) {
  const saved = state.savedPresets.find((item) => item.id === id);
  if (saved) return applyMix({ ...saveMix(saved), sceneId: saved.id }, options);
  const preset = PRESETS.find((item) => item.id === id);
  if (preset) applyMix({
    name: '', sceneId: id, soloUid: null,
    tracks: preset.tracks.map(([soundId, x, y], i) => newTrack(soundId, { x, y, volume: i === 0 ? 0.29 : 0.19, density: 0.27 + i * 0.07, motion: i === 1 ? 'sway' : 'still' })),
  }, options);
}

const pick = (items) => items[Math.floor(Math.random() * items.length)];
function randomize() {
  const base = pick(['pink-noise', 'brown-noise', 'green-noise', 'warm-drone']);
  const recipe = pick([
    [['window-rain', 'drizzle', 'forest-rain'], ['breeze', 'fireplace'], ['felt-piano', 'singing-bowl']],
    [['ocean', 'creek'], ['pine-wind', 'bamboo-wind'], ['wind-chime', 'ambient-pad']],
    [['night-train', 'aircraft', 'cafe'], ['traffic', 'vinyl'], ['felt-piano', 'cello']],
    [['spaceship', 'nebula'], ['cyber-rain', 'aurora'], ['ambient-pad', 'singing-bowl']],
  ]);
  const chosen = [base, pick(recipe[0])];
  if (Math.random() < 0.64) chosen.push(pick(recipe[1]));
  if (Math.random() < 0.62) chosen.push(pick(recipe[2]));
  const phase = Math.random() * 2 * Math.PI;
  applyMix({ name: '', sceneId: 'random', soloUid: null, tracks: chosen.map((soundId, i) => {
    const angle = phase + i * 2.399963;
    const radius = i ? 0.44 + i * 0.085 : 0.24;
    return newTrack(soundId, { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, volume: i ? 0.19 : 0.27, tone: 0.51 + Math.random() * 0.17, density: 0.23 + Math.random() * 0.16, motion: i === 1 ? 'sway' : 'still' });
  }) }, { audition: true });
}

function storeScene(name, replaceId = null, mix = saveMix(state)) {
  if (!replaceId && state.savedPresets.length >= MAX_PRESETS) {
    announce(copy('Scene library is full. Delete or replace a scene.', '场景库已满，请删除或覆盖一个场景。'));
    return false;
  }
  const entry = { ...mix, id: replaceId || uid(), name };
  if (replaceId) state.savedPresets = state.savedPresets.map((item) => item.id === replaceId ? entry : item);
  else state.savedPresets.push(entry);
  if (replaceId) audioRootsChanged = true;
  save();
  announce(copy('Scene saved', '场景已保存'));
  return true;
}

async function prepareFile(file) {
  if (!(file.type.startsWith('audio/') || /\.(mp3|wav|ogg|opus|m4a|aac|flac|webm)$/i.test(file.name)) || file.size > 60 * 1024 * 1024 || !file.size) throw new Error('Invalid audio');
  const audioKey = uid();
  await audio.prepareLocal(audioKey, await file.arrayBuffer());
  await storeAudio(audioKey, file);
  return { audioKey, soundId: `local-${audioKey}`, custom: true, en: file.name.slice(0, 120), zh: file.name.slice(0, 120) };
}

async function relinkFile(oldKey, file) {
  if (!file || !oldKey) return;
  try {
    const source = await prepareFile(file);
    for (const mix of [state, ...state.savedPresets]) {
      for (const track of mix.tracks) if (track.custom && track.audioKey === oldKey) Object.assign(track, source);
    }
    for (const track of state.tracks.filter(t => t.audioKey === source.audioKey)) {
      const orb = orbNodes.get(track.uid);
      orb.setAttribute('aria-label', source.en);
      orb.querySelector('small').textContent = source.en;
    }
    selectTrack(selected); audio.sync(); markFieldEdited();
    announce(copy('Local file linked', '已关联本地文件'));
  } catch (error) {
    if (error.code !== 'sample-budget') announce(copy('Could not link that audio file.', '无法关联这份音频文件。'));
  }
}

async function importSounds(files, point) {
  const available = MAX_TRACKS - state.tracks.length - pendingUploads;
  if (available <= 0) { announce(copy('The field is full.', '声场已满。')); return; }
  const accepted = files.slice(0, available);
  pendingUploads += accepted.length;
  let loaded = 0;
  let overBudget = false;
  let failed = files.length > accepted.length;
  for (const file of accepted) {
    try {
      const source = await prepareFile(file);
      if (addSound(source.soundId, { ...source, ...(!loaded && point), drift: false })) loaded++;
      else failed = true;
    } catch (error) {
      console.warn('Spatial Soundfield import:', error);
      overBudget ||= error.code === 'sample-budget';
      failed = true;
    } finally { pendingUploads--; }
  }
  if (overBudget) announce(copy('Audio memory is full. Remove a sound or try a shorter file.', '音频内存已满，请移除部分声源或改用较短的文件。'));
  else if (failed) announce(unsupported ? unsupportedMessage() : copy('Some audio could not be added. Check the format, size (60 MB), and available space.', '部分音频无法添加，请检查格式、大小（60 MB）和可用空间。'));
  else if (loaded) announce(copy('Local audio added', '已添加本地音频'));
}

async function importConfig(file) {
  if (!file) return;
  try {
    if (file.size > 512 * 1024) throw new Error('Too large');
    const { field: mix, presets } = importLibrary(JSON.parse(await file.text()));
    const entries = new Map(state.savedPresets.map((item) => [item.id, item]));
    for (const preset of presets) {
      if (!preset.id || !entries.has(preset.id) && entries.size >= MAX_PRESETS) continue;
      entries.set(preset.id, preset);
    }
    state.savedPresets = [...entries.values()];
    applyMix(mix);
    if (dialog.open) dialog.close();
    announce(copy('Sound field and scenes imported', '已导入声场和场景库'));
  } catch { announce(copy('This JSON is not a sound field.', '这个 JSON 不是有效的声场配置。')); }
}

// Persist after the last in-flight operation installs (or abandons) its keys.
function audioImport(operation) {
  void withAudioImport(operation).finally(() => { audioRootsChanged = true; save(); });
}

function exportConfig() {
  downloadFile(JSON.stringify(exportLibrary(state), null, 2), 'spatial-soundfield.json', 'application/json');
}

function armTimer(seconds) {
  const fade = session.timerMode === 'pomodoro' || session.timerFinish === 'chime' ? 0 : session.timerFade;
  audio.setTimer(seconds, fade, { chime: session.timerFinish !== 'fade', continuePlaying: session.timerMode === 'pomodoro' });
  delete session.remaining;
  updateTimer();
}

function timerPhase(phase) {
  session.phase = phase;
  const sceneId = phase === 'focus' ? session.focusScene : session.breakScene;
  if (session.timerMode === 'pomodoro' && sceneId) applyScene(sceneId);
  armTimer((phase === 'focus' ? session.focusDuration : session.breakDuration) * 60);
}

async function startTimer() {
  if (!await play(true) || !dialog.open || panelName !== 'timer') return;
  session = timerSettings(state);
  timerPhase('focus');
  dialog.close();
  save(true);
}

function finishTimer() {
  if (!session) return;
  if (session.timerMode === 'pomodoro') {
    timerPhase(session.phase === 'focus' ? 'break' : 'focus');
    announce(session.phase === 'break' ? copy('Break started', '开始休息') : copy('Focus started', '开始专注'));
    save();
    return;
  }
  if (session.timerFinish !== 'chime') {
    state.playing = desiredPlaying = false;
    resetRoaming();
    updatePlayback();
  }
  session = null;
  updateTimer();
  announce(copy('Focus time complete', '专注时间结束'));
  save();
}

function updateTimer() {
  if (document.hidden) return;
  const seconds = session ? Math.max(0, Math.ceil(session.remaining ?? audio.timerRemaining() ?? 0)) : null;
  const display = $('.field-timer');
  display.hidden = seconds === null;
  const label = seconds === null ? copy('Focus timer', '专注计时') : `${session.phase === 'break' ? copy('Break', '休息') : copy('Focus', '专注')} ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  if (seconds !== null && display.textContent !== label) {
    display.textContent = label;
    display.dateTime = `PT${seconds}S`;
  }
  if ($('#sf-timer span').textContent !== label) $('#sf-timer span').textContent = label;
}

function toggleMasterMute() {
  state.masterMuted = !state.masterMuted;
  $('[data-action="master-mute"]')?.setAttribute('aria-pressed', String(state.masterMuted));
  audio.sync();
  save();
  announce(state.masterMuted ? copy('All sounds muted', '已全局静音') : copy('All sounds unmuted', '已解除全局静音'));
}

function handleAction(key) {
  switch (key) {
    case 'play': void play(!(state.playing && desiredPlaying)); break;
    case 'theme': state.theme = state.theme === 'day' ? 'dusk' : 'day'; updateHeader(); save(); break;
    case 'share':
      clearTimeout(toastJob);
      if (state.tracks.length && state.tracks.every((track) => track.custom)) {
        share.reset(); announce(copy('Add a built-in sound to share this field. Local audio stays on this device.', '请先添加一个内置声源再分享。本地音频仅保存在此设备。'));
      } else void share.copy(sharedLocation());
      break;
    case 'close-share': share.reset(); $('[data-action="share"]').focus(); break;
    case 'zen': state.zen = !(state.zen || inactiveZen); inactiveZen = false; setZen(); activity(); save(); break;
    case 'name': case 'library': case 'scenes': case 'settings': case 'timer': case 'save-scene': case 'rename-scene': case 'delete-scene': openPanel(key); break;
    case 'close-panel': dialog.close(); break;
    case 'close-inspector': selectTrack(null, false, true); break;
    case 'random': randomize(); break;
    case 'master-mute': toggleMasterMute(); break;
    case 'mute-track': {
      const track = currentTrack();
      if (track) { track.muted = !track.muted; audio.sync(); updateOrbs(); refreshInspectorActions(); markFieldEdited(); }
      break;
    }
    case 'solo':
      state.soloUid = state.soloUid === selected ? null : selected;
      audio.sync(); updateOrbs(); refreshInspectorActions(); markFieldEdited();
      break;
    case 'remove': {
      const track = currentTrack();
      if (!track) break;
      state.tracks = state.tracks.filter(({ uid: id }) => id !== track.uid);
      audioRootsChanged ||= !!track.custom;
      if (state.soloUid === track.uid) state.soloUid = null;
      selectTrack(null);
      updateOrbs(); audio.sync(); markFieldEdited(); updatePlayback();
      (orbNodes.values().next().value || $('[data-action="library"]')).focus();
      break;
    }
    case 'import-audio': $('#sf-audio-file').click(); break;
    case 'relink': relinkKey = currentTrack()?.audioKey; $('#sf-relink-file').click(); break;
    case 'import-config': $('#sf-config-file').click(); break;
    case 'export-config': exportConfig(); break;
    case 'cancel-timer': session = null; audio.cancelTimer(); updateTimer(); save(); dialog.close(); break;
    case 'duplicate-scene': {
      const entry = state.savedPresets.find(({ id }) => id === managed);
      if (storeScene(`${entry.name.slice(0, 53)}${copy(' (copy)', '（副本）')}`, null, saveMix(entry))) openPanel('scenes');
      break;
    }
    case 'overwrite-scene': {
      const entry = state.savedPresets.find(({ id }) => id === managed);
      if (storeScene(entry.name, entry.id)) openPanel('scenes');
      break;
    }
    case 'delete-confirm':
      audioRootsChanged = true;
      state.savedPresets = state.savedPresets.filter(({ id }) => id !== managed);
      if (state.sceneId === managed) { state.sceneId = ''; state.name = ''; updateHeader(); updatePlayback(); }
      for (const key of ['focusScene', 'breakScene']) if (state[key] === managed) state[key] = '';
      save(); openPanel('scenes');
      break;
  }
}

root.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    return;
  }
  if (button?.dataset.action) { handleAction(button.dataset.action); return; }
  if (showResume && !drag && !suppressClick && field.contains(event.target) && !inspector.contains(event.target) && state.tracks.length) void play(true);
  if (button?.dataset.source) {
    const id = button.dataset.source;
    if (suppressClick === id && event.detail) { suppressClick = null; return; }
    selectTrack(selected === id ? null : id, event.detail === 0);
    return;
  }
  if (button?.dataset.category) {
    category = button.dataset.category;
    for (const tab of dialog.querySelectorAll('[data-category]')) tab.setAttribute('aria-pressed', String(tab.dataset.category === category));
    $('.sf-library-items ul').innerHTML = libraryItems(category, state.tracks);
  }
  if (button?.dataset.add && SOUND_BY_ID.has(button.dataset.add)) {
    const track = addSound(button.dataset.add);
    if (track) {
      $('.sf-library-items ul').innerHTML = libraryItems(category, state.tracks);
      dialog.querySelector(`[data-add="${track.soundId}"]`)?.focus({ preventScroll: true });
    }
  }
  if (button?.dataset.scene) { applyScene(button.dataset.scene, { audition: true }); dialog.close(); }
  if (button?.dataset.manage) { managed = button.dataset.manage; openPanel('manage'); }
  if (button?.dataset.minutes) {
    state.focusDuration = Number(button.dataset.minutes);
    $('[data-setting="focusDuration"]').value = state.focusDuration;
    for (const quick of dialog.querySelectorAll('[data-minutes]')) quick.setAttribute('aria-pressed', String(quick === button));
    save();
  }
  if (selected && field.contains(event.target) && !inspector.contains(event.target)) selectTrack(null);
});

document.addEventListener('pointerdown', (event) => {
  if (selected && !inspector.contains(event.target) && !event.target.closest('.source-orb')) selectTrack(null);
}, { passive: true });

root.addEventListener('input', ({ target }) => {
  if (target.dataset.master) {
    state[target.dataset.master] = Number(target.value);
    setMasterControls();
    audio.sync();
    if (target.dataset.master === 'volume') save(); else markFieldEdited();
  } else if (target.dataset.track) {
    const track = currentTrack();
    if (!track) return;
    const key = target.dataset.track;
    const value = target.type === 'checkbox' ? target.checked : target.type === 'range' ? Number(target.value) : target.value;
    if (key === 'x' || key === 'y') { moveTrack(track, key === 'x' ? value : track.x, key === 'y' ? value : track.y); return; }
    track[key] = value;
    if (target.type === 'range') syncRange(target);
    audio.updateTrack(track);
    updateTint(); markFieldEdited();
  }
});

root.addEventListener('change', ({ target }) => {
  if (target.type === 'file') {
    const files = [...target.files];
    const key = relinkKey;
    target.value = '';
    if (!files.length) return;
    if (target.id === 'sf-relink-file') { relinkKey = null; audioImport(() => relinkFile(key, files[0])); }
    if (target.id === 'sf-audio-file') audioImport(() => importSounds(files));
    if (target.id === 'sf-config-file') audioImport(() => importConfig(files[0]));
    return;
  }
  const fieldName = target.dataset.setting;
  if (!fieldName || !target.validity.valid) return;
  state[fieldName] = target.type === 'number' ? Number(target.value) : target.value;
  if (fieldName === 'spatialMode') audio.sync();
  if (fieldName === 'timerMode' || fieldName === 'timerFinish') syncTimerControls(target.form, state);
  if (fieldName === 'focusDuration') for (const button of dialog.querySelectorAll('[data-minutes]')) button.setAttribute('aria-pressed', String(Number(button.dataset.minutes) === state.focusDuration));
  activity(); save();
});

root.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.dataset.form === 'timer') { void startTimer(); return; }
  if (event.target.dataset.form !== 'name') return;
  const name = new FormData(event.target).get('field-name')?.trim();
  if (!name) return;
  if (panelName === 'name') {
    state.sceneId = '';
    state.name = name;
    updateHeader(); updatePlayback(); save(true); dialog.close();
  } else if (panelName === 'save-scene') {
    if (storeScene(name)) openPanel('scenes');
  } else if (panelName === 'rename-scene') {
    const entry = state.savedPresets.find(({ id }) => id === managed);
    if (storeScene(name, managed, saveMix(entry))) {
      if (state.sceneId === managed) { state.name = name; updateHeader(); save(true); }
      openPanel('scenes');
    }
  }
});

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
  const orb = event.target.closest?.('.source-orb');
  const vectors = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  if (orb && vectors[event.key]) {
    const track = state.tracks.find(({ uid: id }) => id === orb.dataset.source);
    if (!track) return;
    event.preventDefault();
    const [x, y] = vectors[event.key];
    const step = event.shiftKey ? 0.16 : 0.05;
    moveTrack(track, track.x + x * step, track.y + y * step, { announceMove: true });
    return;
  }
  if (dialog.open || event.repeat) return;
  if (event.key === 'Escape' && selected) { selectTrack(null, false, true); return; }
  if (event.key === 'Escape' && !$('.sf-share-fallback').hidden) { handleAction('close-share'); return; }
  if (event.key === 'Escape' && (state.zen || inactiveZen)) { handleAction('zen'); return; }
  if (event.target.closest?.('input,select,textarea,[contenteditable]')) return;
  if (event.code === 'Space' && !event.target.closest?.('button,a,summary')) { event.preventDefault(); handleAction('play'); }
  if (event.key.toLowerCase() === 'm') toggleMasterMute();
  if (event.key.toLowerCase() === 'z') handleAction('zen');
  if (event.key.toLowerCase() === 'r') randomize();
});

orbs.addEventListener('pointerdown', pointerDown);
orbs.addEventListener('pointermove', pointerMove);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) orbs.addEventListener(type, pointerEnd);
const dragHasFiles = (event) => event.dataTransfer?.types.includes('Files');
field.addEventListener('dragover', (event) => {
  if (!dragHasFiles(event)) return;
  event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; $('.field-drop').hidden = false;
});
field.addEventListener('dragleave', (event) => { if (!field.contains(event.relatedTarget)) $('.field-drop').hidden = true; });
field.addEventListener('drop', (event) => {
  if (!dragHasFiles(event)) return;
  event.preventDefault(); $('.field-drop').hidden = true;
  const rect = plane.getBoundingClientRect();
  const point = position((event.clientX - rect.left - rect.width / 2) / (rect.width * .47), (rect.top + rect.height / 2 - event.clientY) / (rect.width * .47));
  const files = [...event.dataTransfer.files];
  audioImport(() => importSounds(files, point));
});
dialog.addEventListener('close', activity);
const inspectorLayout = new ResizeObserver(positionInspector);
inspectorLayout.observe(field);
inspectorLayout.observe(inspector);
inspector.addEventListener('toggle', positionInspector, true);
new IntersectionObserver(([entry]) => {
  fieldVisible = entry.isIntersecting;
  field.classList.toggle('is-offscreen', !fieldVisible);
  if (fieldVisible) requestVisuals();
}).observe(field);
window.addEventListener('pagehide', () => flush());
window.addEventListener('hashchange', () => {
  const shared = readShare(location.hash);
  if (!shared) return;
  session = null;
  audio.cancelTimer();
  void play(false);
  showResume = true;
  if (dialog.open) dialog.close();
  applyMix(shared);
  detachShared = false;
  updateTimer();
});
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('is-background', document.hidden);
  if (document.hidden) flush();
  else { updateTimer(); requestVisuals(); }
  activity();
});
for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) document.addEventListener(type, activity, { passive: true });
motionPreference.addEventListener('change', () => {
  if (motionPreference.matches) resetRoaming();
  else requestVisuals();
});
setInterval(updateTimer, 1000);

if ('mediaSession' in navigator) {
  for (const [action, shouldPlay] of [['play', true], ['pause', false], ['stop', false]]) {
    try { navigator.mediaSession.setActionHandler(action, () => { void play(shouldPlay); }); } catch { /* Not implemented by this platform. */ }
  }
}

const language = document.querySelector('[data-tool-language]');
language?.addEventListener('click', () => {
  // Use same-origin storage for the full mix (including local audio). A public
  // link is a fallback only for built-ins when browser storage is unavailable.
  const saved = flush(true);
  language.hash = saved ? '' : shareHash(state);
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('./sw.js', import.meta.url)).catch((error) => console.warn('Soundfield offline cache:', error));

updateHeader(); updatePlayback(); setMasterControls(); setZen(); updateOrbs({ instant: true }); updateTimer();

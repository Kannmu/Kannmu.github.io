import { navigation } from '../shared/navigation.js';
import { liftControls } from './lift-controls.js';
import { cleanSeed } from './seed.js';
import { CastlePerformanceHud } from './performance-hud.js';
import { CastleDebugHud } from './debug-ui.js';
import { createGame } from './sdf-game.js';
import { INSPECTION, inspectionNames, parseInspection } from './sdf-inspection.js';
import { copyText } from '../../tools/shared/runtime.js';
import { installCaptureUi } from './capture-ui.js';

const $ = id => document.getElementById(id);
const root = $('castle'), scene = $('scene'), canvas = $('city'), pauseMenu = $('pause-menu');
const entry = $('enter'), input = $('seed'), form = $('seed-form'), status = $('status'), notice = $('notice');
const altitude = $('altitude'), position = $('position'), mode = $('toggle-mode');
const title = $('title-screen'), panorama = $('panorama');
const inspect = $('inspect');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const words = JSON.parse($('words').textContent);
const language = document.documentElement.lang;
const perf = new CastlePerformanceHud($('performance'), words.performance, language);
const debugHud = new CastleDebugHud(root, words.debug, language);
const coarse = matchMedia('(pointer: coarse)').matches;
const integer = new Intl.NumberFormat(language, { maximumFractionDigits: 0, useGrouping: false });
const params = new URLSearchParams(location.search);
const wellEntry = params.get('vista') === 'well';
const automation = params.get('capture') === '1';
const firstReady = automation ? Promise.withResolvers() : null;
firstReady?.promise.catch(() => {}); // The caller may attach after an early startup failure.
let capturing = false, displayedPose;
let inspection = parseInspection(params.get('inspect'));
let debugOpen = params.get('debug') === '1';
let report, sampling, lastDebugReadout = -Infinity;
const previewInterval = coarse ? 50 : 34;
const listeners = new AbortController();
const listen = (target, type, fn, options) => target.addEventListener(type, fn, { ...options, signal: listeners.signal });
let session = 'title', selected, pending, game, player, gamePaused;
let inPage = true, skipped = false, disposed = false;
let frame, frameTime, previewTimer, previewTime = 0, elapsed = 0, panPaused = false;
let noticeTimer, dragNotice = false, lastReadout = -Infinity;
let submittedFrames = 0, pendingCpuMs = 0;
let intersection;

const onTitle = () => session === 'title' || session === 'loading';
const activePage = () => inPage && !document.hidden && !skipped;
const renderable = () => game && !capturing && activePage() && (onTitle() || session === 'playing');

function state(next) {
  session = root.dataset.session = next;
  entry.disabled = next === 'loading';
  title.inert = next === 'playing' || next === 'paused';
  canvas.tabIndex = next === 'playing' ? 0 : -1;
}

function writeStatus(message) {
  if (status.textContent !== message) status.textContent = message;
}

function clearNotice() {
  clearTimeout(noticeTimer);
  notice.textContent = '';
}

function tell(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  noticeTimer = setTimeout(clearNotice, 2300);
}

function syncSeed(seed) {
  input.value = seed;
  const url = new URL(location.href);
  url.searchParams.set('seed', seed);
  try { history.replaceState(history.state, '', url); } catch { /* URLs on the page still update. */ }
  syncLinks(seed);
}

function syncLinks(seed) {
  for (const link of root.querySelectorAll('[data-site-language], [data-guide-link]')) {
    const target = new URL(link.href);
    if (seed) target.searchParams.set('seed', seed);
    if (wellEntry) target.searchParams.set('vista', 'well');
    if (inspection !== 'lit') target.searchParams.set('inspect', inspection);
    else target.searchParams.delete('inspect');
    if (debugOpen) target.searchParams.set('debug', '1');
    else target.searchParams.delete('debug');
    if (params.has('no-pointer-lock')) target.searchParams.set('no-pointer-lock', params.get('no-pointer-lock'));
    link.href = target.href;
  }
}

function setInspection(next) {
  next = parseInspection(next);
  if (inspection === next) return;
  inspection = next;
  debugHud.setView(next);
  game?.setInspection(INSPECTION[next]);
  const url = new URL(location.href);
  if (next !== 'lit') url.searchParams.set('inspect', next);
  else url.searchParams.delete('inspect');
  try { history.replaceState(history.state, '', url); } catch { /* Keep the current view. */ }
  syncLinks();
}

function setDebugOpen(open) {
  if (debugOpen === open || (capturing && !open)) return;
  debugOpen = open;
  debugHud.setOpen(open);
  if (open) {
    nav.cancel(); // Release native mouse look so the panel can be used without pausing.
    lastDebugReadout = -Infinity;
    wake();
  }
  const url = new URL(location.href);
  if (open) url.searchParams.set('debug', '1');
  else url.searchParams.delete('debug');
  try { history.replaceState(history.state, '', url); } catch { /* The panel still works. */ }
  syncLinks();
}

function clearDebugSample() {
  report = sampling = null;
  debugHud.setSample(null);
  debugHud.setStatus(null);
  lastDebugReadout = -Infinity;
}

async function sampleDebug() {
  if (session !== 'playing' || !game || sampling || capturing) return;
  setDebugOpen(true);
  const active = game, seed = selected.seed;
  const request = sampling = {};
  debugHud.setStatus('sampling');
  try {
    const snapshot = await active.sampleDebug();
    if (sampling !== request) return;
    report = { version: 1, seed, entry: wellEntry ? 'well' : 'default', ...snapshot };
    debugHud.setSample(report);
    debugHud.setStatus(snapshot.model.termination === 'hit' ? 'sampled' : 'miss');
  } catch (error) {
    if (sampling !== request) return;
    console.warn('Infinite Castle probe:', error);
    debugHud.setStatus('unavailable');
  } finally { if (sampling === request) sampling = null; }
}

async function copyDebug() {
  const captured = report;
  if (!captured) return;
  const text = JSON.stringify(captured, null, 2);
  try {
    await copyText(text);
    if (report !== captured) return;
    debugHud.setStatus('copied');
  } catch {
    if (report !== captured) return;
    debugHud.showReport(text);
    debugHud.setStatus('copyFallback');
  }
}

function viewPose({ x, y, z, yaw, pitch }) {
  return { x, y, z, yaw, pitch };
}

function currentCapturePose() {
  if (player && displayedPose) return { ...displayedPose };
  if (player || game) return viewPose(player ?? game.spawn);
}

async function captureViews(options = {}, onFrame, onProgress) {
  if (capturing || !game || sampling) throw Error('Castle is not ready to capture');
  const active = game, seed = selected.seed;
  const pose = options.pose ?? currentCapturePose();
  capturing = true;
  stopFrame();
  nav.enable(false);
  try {
    const batch = await active.captureFrames({ ...options, pose }, onFrame, onProgress);
    return { version: 1, game: 'infinite-castle', seed, entry: wellEntry ? 'well' : 'default',
      runtime: new URL(import.meta.url).searchParams.get('v'), ...batch };
  } finally {
    capturing = false;
    if (session === 'playing' && document.hidden) pause();
    activity();
  }
}

async function captureReady() {
  if (!game) await firstReady.promise;
  if (!game || !selected) throw Error('Castle renderer is unavailable');
  return { seed: selected.seed, entry: wellEntry ? 'well' : 'default', spawn: viewPose(game.spawn) };
}

const lift = liftControls(canvas, $('rise'), $('sink'), () => session === 'playing' && activePage() && player?.fly,
  { wake, signal: listeners.signal });
const nav = navigation(canvas, $('stick'), Object.fromEntries(['jump', 'crouch', 'sprint', 'rise', 'sink'].map(id => [id, $(id)])), {
  wake,
  look(dx, dy) { player?.look(dx, dy); },
  map: toggleMode,
  pause,
  cancel() { lift.clear(); player?.stop(); },
  touch() { root.dataset.touch = 'true'; },
  lock(locked) { root.dataset.locked = String(locked); },
  lockError() {
    if (!dragNotice) { dragNotice = true; tell(words.drag); }
  },
  menu() {
    if (session === 'title' || session === 'error') form.requestSubmit();
    else if (session === 'paused') resume(false);
  },
}, { signal: listeners.signal });

function setMode() {
  root.dataset.mode = player.fly ? 'fly' : 'walk';
  $('mode-label').textContent = player.fly ? words.fly : words.walk;
  mode.setAttribute('aria-pressed', String(player.fly));
}

function toggleMode() {
  if (capturing || session !== 'playing' || !player) return;
  const flying = !player.fly;
  player.setFly(flying);
  if (player.fly !== flying) { tell(words.land); return; }
  setMode();
  lift.clear();
  nav.clear();
  wake();
}

function updatePanorama() {
  const label = panPaused ? words.resume_view : words.pause_view;
  panorama.hidden = motion.matches || !root.dataset.preview;
  panorama.dataset.still = String(panPaused);
  panorama.setAttribute('aria-label', label);
  panorama.title = label;
}

function stopFrame() {
  if (frame !== undefined) cancelAnimationFrame(frame);
  clearTimeout(previewTimer);
  frame = frameTime = previewTimer = undefined;
  submittedFrames = pendingCpuMs = 0;
  perf.reset();
}

function releaseGame() {
  stopFrame();
  nav.enable(false);
  const oldGame = game;
  game = player = gamePaused = displayedPose = undefined;
  oldGame?.dispose();
  previewTime = elapsed = 0;
  delete root.dataset.preview;
  updatePanorama();
  lastReadout = -Infinity;
  clearDebugSample();
  clearNotice();
}

function fail(error) {
  if (disposed || session === 'error') return;
  firstReady?.reject(error);
  const focusEntry = session === 'playing' || session === 'paused' || session === 'loading';
  console.warn('Infinite Castle:', error);
  selected = undefined;
  state('error');
  releaseGame();
  if (pauseMenu.open) pauseMenu.close();
  if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
  const message = error?.code === 'unsupported' ? words.unsupported : error?.code === 'context' ? words.context : words.error;
  writeStatus(message);
  if (focusEntry && activePage()) entry.focus({ preventScroll: true });
}

function setTitle() {
  if (capturing) return;
  state('title');
  if (pauseMenu.open) pauseMenu.close();
  nav.enable(false);
  player = displayedPose = undefined;
  previewTime = 0;
  if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
  writeStatus('');
  clearNotice();
  entry.focus({ preventScroll: true });
  activity();
}

function selectSeed(seed) {
  if (selected?.seed === seed) return;
  selected = { seed };
  releaseGame();
}

async function prepare() {
  if (!selected || pending || game || !activePage() || disposed) return;
  // A canvas has a single context owner. Only the latest selection may keep it.
  const request = pending = selected;
  try {
    const ready = await createGame(canvas, request.seed, {
      coarse, wellEntry, inspection: INSPECTION[inspection],
      onError(error) { if (selected === request && !disposed) fail(error); },
      onWake() { if (selected === request && !disposed) wake(); },
    });
    if (selected !== request || disposed) { ready.dispose(); return; }
    game = ready;
    firstReady?.resolve();
    activity();
  } catch (error) {
    if (selected === request && !disposed) fail(error);
  } finally {
    pending = undefined;
    if (selected && selected !== request) void prepare();
  }
}

function enterWorld(capture) {
  if (!game || !activePage()) return;
  stopFrame();
  player = game.createPlayer({ ...game.spawn });
  displayedPose = undefined;
  lastReadout = -Infinity;
  state('playing');
  writeStatus('');
  setMode();
  nav.enable(true);
  if (root.dataset.preview) canvas.focus({ preventScroll: true });
  if (capture && !debugOpen && !coarse && root.dataset.preview) nav.capture();
  activity();
}

function openCastle(seed) {
  if (capturing || (session !== 'title' && session !== 'error')) return;
  syncSeed(seed);
  selectSeed(seed);
  if (game && activePage()) {
    try { enterWorld(true); } catch (error) { fail(error); }
    return;
  }
  state('loading');
  writeStatus(words.loading);
  void prepare();
}

function pause() {
  if (capturing || session !== 'playing' || !player) return;
  state('paused');
  activity();
  if (session === 'paused') pauseMenu.showModal();
}

function resume(capture) {
  if (capturing || session !== 'paused' || !player) return;
  state('playing');
  if (pauseMenu.open) pauseMenu.close();
  activity();
  canvas.focus({ preventScroll: true });
  if (capture && !debugOpen && !coarse) nav.capture();
}

function readout(now) {
  if (now - lastReadout < 94) return;
  lastReadout = now;
  const y = Math.round(player.y) || 0;
  const x = Math.floor(player.x) || 0, z = Math.floor(player.z) || 0;
  const height = `${integer.format(y)} m`;
  const coordinates = `X ${integer.format(x)} / Z ${integer.format(z)}`;
  if (altitude.textContent !== height) altitude.textContent = height;
  if (position.textContent !== coordinates) position.textContent = coordinates;
}

function wake() {
  if (!renderable() || frame !== undefined || previewTimer !== undefined) return;
  frame = requestAnimationFrame(tick);
}

function schedulePreview(now) {
  previewTimer = setTimeout(() => {
    previewTimer = undefined;
    wake();
  }, Math.max(0, previewInterval - (performance.now() - now)));
}

function drawPreview(now, dt) {
  const turning = !motion.matches && !panPaused;
  if (turning && frameTime !== undefined) previewTime += dt;
  const spawn = game.spawn;
  game.draw({ ...spawn, yaw: spawn.yaw + Math.sin(previewTime * .39) * .16,
    pitch: spawn.pitch + (1 - Math.cos(previewTime * .26)) * .055 }, elapsed);
  if (turning && renderable() && frame === undefined) schedulePreview(now);
}

function tick(now) {
  frame = undefined;
  if (!renderable()) return;
  const dt = frameTime === undefined ? 1 / 60 : Math.min((now - frameTime) * .001, .075);
  elapsed += dt;
  try {
    if (onTitle()) {
      drawPreview(now, dt);
    } else {
      nav.flushLook();
      const axes = nav.axes();
      const previousSubmission = game.stats.frames ?? 0;
      const start = performance.now();
      player.update(dt, { ...axes, vertical: player.fly ? lift.axis() : 0 });
      game.draw(player, elapsed);
      if (session !== 'playing') return;
      const end = performance.now();
      pendingCpuMs += end - start;
      // A busy renderer may skip this draw, but the update still cost CPU time.
      if (game.stats.frames > previousSubmission) {
        displayedPose = viewPose(player);
        perf.record(end, ++submittedFrames, game.stats, pendingCpuMs);
        pendingCpuMs = 0;
      }
      readout(now);
      if (debugOpen && now - lastDebugReadout >= 250) {
        lastDebugReadout = now;
        const { x, y, z, yaw, pitch } = player;
        debugHud.update({ ...game.debugState(), pose: { x, y, z, yaw, pitch } });
      }
      wake();
    }
    if (!renderable()) return;
    frameTime = now;
    if (!root.dataset.preview) {
      root.dataset.preview = 'true';
      updatePanorama();
      if (session === 'playing') canvas.focus({ preventScroll: true });
    }
  } catch (error) { fail(error); }
}

function activity() {
  if (disposed || capturing) return;
  if (game && session === 'loading' && activePage()) { enterWorld(false); return; }
  nav.enable(session === 'playing' && activePage());
  if (!game) {
    if (onTitle() && activePage()) void prepare();
    return;
  }
  const paused = !renderable();
  if (gamePaused !== paused) {
    gamePaused = paused;
    game.setPaused(paused);
  }
  if (paused) stopFrame();
  else wake();
}

const seed = cleanSeed(params.get('seed'));
selected = { seed };
input.value = seed;
if (params.has('seed')) syncSeed(seed);
else syncLinks();
listen(form, 'submit', event => { event.preventDefault(); openCastle(cleanSeed(input.value)); });
function reviseSeed(seed) {
  if (capturing) { input.value = selected?.seed ?? ''; return; }
  syncSeed(seed);
  if (session === 'error') { state('title'); writeStatus(''); }
  selectSeed(seed);
  void prepare();
}
listen(input, 'change', () => reviseSeed(cleanSeed(input.value)));
listen($('shuffle'), 'click', () => {
  const word = crypto.getRandomValues(new Uint32Array(2));
  reviseSeed(`${word[0].toString(36)}-${word[1].toString(36)}`);
});

listen(document, 'keydown', event => {
  if (capturing || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  if (event.code === 'Escape' && session === 'loading' && !event.repeat) {
    event.preventDefault();
    setTitle();
    return;
  }
  if (session !== 'playing' || !['KeyV', 'KeyP', 'KeyB', 'KeyG', 'KeyO'].includes(event.code) ||
      document.activeElement !== canvas && document.pointerLockElement !== canvas) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.code === 'KeyP') perf.details.open = !perf.details.open;
  else if (event.code === 'KeyG') setDebugOpen(!debugOpen);
  else if (event.code === 'KeyO') void sampleDebug();
  else if (event.code === 'KeyB') {
    const length = inspect.length, step = event.shiftKey ? -1 : 1;
    setInspection(inspect.options[(inspect.selectedIndex + length + step) % length].value);
    tell(inspect.selectedOptions[0].textContent.trim());
  }
  else toggleMode();
}, { capture: true });

// Some mobile browsers can skip the compatibility click after a game gesture.
function actionButton(button, run) {
  let finger, lastTouch;
  listen(button, 'pointerdown', event => {
    lastTouch = undefined;
    if (event.pointerType === 'touch' && event.isPrimary) finger = event.pointerId;
  });
  listen(button, 'pointercancel', event => { if (finger === event.pointerId) finger = undefined; });
  listen(button, 'pointerup', event => {
    if (finger !== event.pointerId) return;
    finger = undefined;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
    lastTouch = event.timeStamp;
    run();
  });
  listen(button, 'click', event => {
    if (lastTouch !== undefined && event.detail > 0 && event.timeStamp - lastTouch < 900) return;
    run();
  });
}

function wakePanorama() {
  frameTime = undefined;
  clearTimeout(previewTimer);
  previewTimer = undefined;
  updatePanorama();
  wake();
}
actionButton(panorama, () => { panPaused = !panPaused; wakePanorama(); });
listen(motion, 'change', wakePanorama);
actionButton(mode, () => { toggleMode(); if (session === 'playing') canvas.focus({ preventScroll: true }); });
actionButton($('pause'), pause);
actionButton($('resume'), () => resume(true));
// Keep the dialog in place until the tap's click; otherwise it can land on Start.
listen($('return-title'), 'click', setTitle);
listen(pauseMenu, 'close', () => { if (!pauseMenu.open && session === 'paused') resume(false); });
debugHud.setView(inspection);
debugHud.setOpen(debugOpen);
actionButton($('debug-toggle'), () => setDebugOpen(!debugOpen));
listen($('debug-sample'), 'click', () => void sampleDebug());
listen($('debug-copy'), 'click', () => void copyDebug());
installCaptureUi(root, words.debug.capture, captureViews, { getPose: currentCapturePose, signal: listeners.signal });
if (automation) globalThis.castleCapture = Object.freeze({
  version: 1,
  modes: Object.freeze([...inspectionNames]),
  ready: captureReady,
  async capture(options, onFrame, onProgress) { await captureReady(); return captureViews(options, onFrame, onProgress); },
});
listen(inspect, 'change', () => setInspection(inspect.value));
listen(perf.details, 'toggle', () => perf.refresh());
nav.menu(true);

const full = $('fullscreen');
full.hidden = !document.fullscreenEnabled || !root.requestFullscreen;
listen(full, 'click', async () => {
  try {
    if (document.fullscreenElement === root) await document.exitFullscreen();
    else await root.requestFullscreen();
  } catch { /* Fullscreen can be denied by the browser. */ }
  if (session === 'playing') canvas.focus({ preventScroll: true });
});
listen(document, 'fullscreenchange', () => full.setAttribute('aria-pressed', String(document.fullscreenElement === root)));
listen(canvas, 'pointerdown', event => {
  if (!debugOpen && event.pointerType === 'mouse' && event.button === 0 && !document.pointerLockElement) nav.capture();
});

const resize = new ResizeObserver(wake);
resize.observe(scene);
function onScreen(value) { if (skipped !== value) { skipped = value; activity(); } }
if ('oncontentvisibilityautostatechange' in scene) {
  listen(scene, 'contentvisibilityautostatechange', event => onScreen(event.skipped));
} else if ('IntersectionObserver' in window) {
  intersection = new IntersectionObserver(([event]) => onScreen(!event.isIntersecting), { rootMargin: '200px' });
  intersection.observe(scene);
}
listen(document, 'visibilitychange', () => { if (inPage && document.hidden) pause(); activity(); });
listen(window, 'pagehide', event => {
  inPage = false;
  if (event.persisted) {
    if (session === 'playing') pause();
    activity();
    return;
  }
  disposed = true;
  selected = undefined;
  releaseGame();
  nav.menu(false);
  resize.disconnect();
  intersection?.disconnect();
  listeners.abort();
});
listen(window, 'pageshow', () => { inPage = true; activity(); });
requestAnimationFrame(activity);

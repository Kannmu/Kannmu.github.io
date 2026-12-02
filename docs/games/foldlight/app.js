import { LEVEL, WIDTH, bandAt } from './world-native-grid.js';
import { seedWord } from './world-native-hash.js';
import { EYE, NativeExplorer as Explorer, NativeLand } from './spatial-native.js';
import { NativeStream } from './stream-native.js';
import { navigation } from './navigation.js';
import { PlanMap } from './plan-map.js';
import { Soundscape, sampleSoundscape, soundAvailable } from './soundscape.js';

const $ = id => document.getElementById(id);
const stage = $('game'), canvas = $('city'), seedForm = $('seed-form');
const words = JSON.parse($('words').textContent);
const coarsePointer = matchMedia('(pointer: coarse)'), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const startButton = $('start-game'), pauseMenu = $('pause-menu'), playHud = $('play-hud');
const startScreen = $('start-screen'), coverButton = $('cover-motion');
const atlas = $('stage-atlas'), mapButton = $('toggle-map'), debugOutput = $('game-debug');
const meshInspection = $('inspect-mesh'), soundSwitch = $('soundscape'), sound = new Soundscape();
const normalizeSeed = value => (value || '').trim().slice(0, 48) || '0';
const search = new URLSearchParams(location.search);
const seed = normalizeSeed(search.get('seed'));
const seedViewOffset = ((seedWord(seed) / 0x100000000) - .5) * .9;
const release = new URL(import.meta.url).search;
const localHost = location.protocol === 'file:' || location.hostname === 'localhost' ||
  location.hostname.endsWith('.localhost') || location.hostname === '[::1]' ||
  /^127(?:\.\d{1,3}){3}$/.test(location.hostname);
const nativePointerLock = !localHost && navigator.webdriver !== true && !search.has('no-pointer-lock');
const debug = search.get('debug') === '1';
const land = new NativeLand(), mapLayer = $('map-layer');
const plan = new PlanMap($('map'), words.dirs[0], mapLayer, words.planFollow);
const hint = $('control-hint');
const altitudeLabel = $('altitude'), bearingLabel = $('bearing-value');
const fps = $('render-fps'), triangles = $('render-triangles'), drawCalls = $('render-calls');
const formatCount = new Intl.NumberFormat(document.documentElement.lang || 'en');
const HUD_PERIOD = 85;
const PERF_PERIOD = 250, PERF_IDLE = 600;
const EMPTY_FPS = '\u2013';
const COVER_PERIOD = 1000 / 30;
let view, stream, explorer, start;
let state = 'loading', session = 'title', frame = 0, last = 0, hintTimer = 0;
let hudPending = true, lastHud = -Infinity, hudTimer = 0, lastPointerType = '';
let coverMotion = true, coverAngle = 0, lastCover = 0;
let lastDraw = 0, perfStart = 0, perfFrames = 0, perfPaint = -Infinity, perfTimer = 0;
let graphicsLost = false, closed = false;
let environment, nextEnvironment = 0, waterFrame = 0, waterTimer = 0;
const animateCover = () => session === 'title' && coverMotion && !coarsePointer.matches &&
  !reducedMotion.matches && document.hasFocus();

function wake() {
  if (!frame && !document.hidden && state !== 'error' && !graphicsLost) frame = requestAnimationFrame(tick);
}

function status(next, message = '') {
  state = next;
  stage.dataset.state = next;
  $('status').textContent = message;
  $('retry').hidden = next !== 'error';
  startButton.disabled = next !== 'ready';
  input.menu(next === 'ready' && session !== 'playing');
}

function syncStreamPause() {
  stream?.setPaused(session === 'paused' || document.hidden || graphicsLost);
}

function setSession(next) {
  session = next;
  if (next !== 'playing') {
    sound.pause();
    plan.breakTrail();
    clearTimeout(waterTimer);
    waterTimer = 0;
  }
  stage.dataset.session = next;
  startScreen.inert = next !== 'title';
  playHud.inert = next !== 'playing';
  input.menu(state === 'ready' && next !== 'playing');
  input.enable(next === 'playing');
  syncStreamPause();
  resetPerf();
}

function fail(error, message = words.status.failed) {
  if (state === 'error') return;
  console.error('Strata Courts:', error);
  status('error', message);
  setSession('title');
  if (pauseMenu.open) pauseMenu.close();
  cancelAnimationFrame(frame);
  frame = 0;
  clearTimeout(hudTimer);
  showHint('');
  stream?.dispose();
  sound.close();
  view?.dispose();
}

function showHint(message) {
  clearTimeout(hintTimer);
  hint.textContent = message;
  if (message) hintTimer = setTimeout(() => { hint.textContent = ''; }, 4500);
}

function setMap(open) {
  atlas.hidden = !open;
  mapButton.setAttribute('aria-expanded', String(open));
  refreshHud();
  wake();
}

function play(event, reset = false) {
  if (state !== 'ready' || session === 'playing' || graphicsLost) return;
  if (session === 'title' || reset) {
    // The title camera is the player at the spawn. Take over the last pose as-is.
    if (reset) { explorer.place(start); plan.breakTrail(); }
    mapLayer.value = '';
    setMap(false);
  }
  setSession('playing');
  if (event?.isTrusted && soundSwitch.checked) sound.enable();
  nextEnvironment = 0;
  publishRenderCounts();
  if (pauseMenu.open) pauseMenu.close();
  canvas.focus({ preventScroll: true });
  // Pointer lock relies on the trusted Start/Resume gesture.
  const pointer = event?.detail ? lastPointerType || event.pointerType : event?.pointerType;
  if (nativePointerLock && event?.isTrusted && (pointer === 'mouse' || (!pointer && !coarsePointer.matches))) input.capture();
  else if (event?.isTrusted && !coarsePointer.matches) showHint(words.mouseFallback);
  last = 0;
  refreshHud();
  wake();
}

function pause() {
  if (session !== 'playing') return;
  setSession('paused');
  showHint('');
  plan.layerAt(land, explorer);
  pauseMenu.showModal();
  last = 0;
  clearTimeout(hudTimer);
  hudTimer = 0;
}

function title() {
  setSession('title');
  pauseMenu.close();
  explorer.place(start);
  coverAngle = lastCover = 0;
  startButton.focus({ preventScroll: true });
  wake();
}

const input = navigation(canvas, $('stick'), Object.fromEntries(['jump', 'crouch', 'sprint'].map(id => [id, $(id)])), {
  wake,
  map: () => setMap(atlas.hidden),
  look(dx, dy) { if (session === 'playing') explorer.look(dx, dy); },
  pause,
  menu: () => play(),
  touch: () => { stage.dataset.touch = 'true'; },
  cancel() { explorer?.stop(); },
  lockError() { showHint(words.mouseFallback); },
  lock(value) {
    stage.dataset.locked = String(value);
    if (value) showHint('');
  },
});

function streetPose(chunk) {
  const { y, yaw } = chunk.spawn;
  const x = chunk.cx * WIDTH + chunk.spawn.x, z = chunk.cz * WIDTH + chunk.spawn.z;
  const point = land.landing(x, z, y) || { x, y: y + EYE, z };
  return { ...point, yaw: yaw + seedViewOffset, pitch: chunk.spawn.pitch ?? .025 };
}

function markFirstSubmission() {
  performance.mark('foldlight-first-submit');
}

function refreshHud() {
  hudPending = true;
  lastHud = -Infinity;
}

function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function resetPerf() {
  clearTimeout(perfTimer);
  perfTimer = lastDraw = perfFrames = 0;
  perfPaint = -Infinity;
  text(fps, EMPTY_FPS);
}

function publishRenderCounts() {
  const { calls, triangles: faces } = view.renderStats;
  text(drawCalls, formatCount.format(calls));
  text(triangles, formatCount.format(faces));
}

function samplePerf(now) {
  if (!lastDraw || now - lastDraw >= PERF_IDLE) { perfStart = now; perfFrames = 0; }
  else perfFrames++;
  lastDraw = now;
  if (now - perfPaint < PERF_PERIOD) return;
  perfPaint = now;
  const elapsed = now - perfStart;
  if (elapsed >= PERF_PERIOD) {
    text(fps, formatCount.format(Math.round(1000 * perfFrames / elapsed)));
    perfStart = now;
    perfFrames = 0;
  }
  publishRenderCounts();
}

function settlePerf() {
  const remaining = PERF_IDLE - (performance.now() - lastDraw);
  if (remaining > 0) { perfTimer = setTimeout(settlePerf, remaining + 1); return; }
  publishRenderCounts();
  resetPerf();
}

function hud(now, moving) {
  if (atlas.hidden && !debug) { hudPending = false; return; }
  const wait = HUD_PERIOD - (now - lastHud);
  if (wait > 0) {
    if (!moving && !hudTimer) hudTimer = setTimeout(() => { hudTimer = 0; wake(); }, wait + 1);
    return;
  }
  clearTimeout(hudTimer);
  hudTimer = 0;
  hudPending = false;
  lastHud = now;
  if (!atlas.hidden) {
    const bearing = ((Math.round(-explorer.yaw * 180 / Math.PI) % 360) + 360) % 360;
    const level = Math.round(explorer.footY / LEVEL);
    const heightLabel = level === 0 ? words.levels.street :
      `${level < 0 ? words.levels.below : words.levels.above}${Math.abs(level) > 1 ? ` ${Math.abs(level)}` : ''}`;
    text(altitudeLabel, heightLabel);
    text(bearingLabel, `${words.dirs[Math.round(bearing / 45) % 8]} ${bearing.toString().padStart(3, '0')}\u00b0`);
    plan.draw(land, explorer);
  }
  if (debug) {
    const { x, z, footY } = explorer, cy = bandAt(footY + .0001), chunk = land.at(x, z, footY);
    const solve = chunk?.solve, r = view.renderStats;
    text(debugOutput, `${Math.floor(x / WIDTH)}, ${cy}, ${Math.floor(z / WIDTH)} | ${x.toFixed(2)}, ${footY.toFixed(2)}, ${z.toFixed(2)}\n` +
      `chunks ${land.chunks.size} | jobs ${stream.inFlight.size} | ${r.calls} draws | ${r.triangles.toLocaleString()} tris\n` +
      `WFC ${solve ? `${solve.states} states / ${solve.observations} choices / ${solve.domainIntersections} intersections` : '-'}${explorer.pending ? ' | collision pending' : ''}`);
  }
}

function updateEnvironment(now, playing) {
  if (now >= nextEnvironment) {
    environment = sampleSoundscape(land, explorer, playing);
    nextEnvironment = now + (environment ? 130 : 50);
  }
  if (playing && soundSwitch.checked) sound.update(explorer, environment);
  if (!playing || reducedMotion.matches || (environment?.water ?? 0) < .02 || !view.hasVisibleWater) return;
  const delay = 85 - (now - waterFrame);
  if (delay <= 0) {
    waterFrame = now;
    view.dirty = true;
  }
  if (!waterTimer) waterTimer = setTimeout(() => { waterTimer = 0; wake(); }, Math.max(0, delay) || 85);
}

function streamMotion(axes, extended) {
  const { yaw, vx, vy, vz, footY: y } = explorer;
  const motion = { yaw, vx, vy, vz, y, extended, falling: vy < -2 && !explorer.grounded };
  if (!axes || (!axes.side && !axes.forward)) return motion;
  // Intent leads actual velocity on reversals and when an unloaded edge blocks walking.
  const speed = (axes.run ? 7 : 4) / Math.max(1, Math.hypot(axes.side, axes.forward));
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  motion.vx = (axes.side * cos - axes.forward * sin) * speed;
  motion.vz = (-axes.forward * cos - axes.side * sin) * speed;
  return motion;
}

function tick(now) {
  frame = 0;
  if (!view || !stream || document.hidden || state === 'error' || graphicsLost) return;
  const dt = last ? Math.min(.075, Math.max(0, (now - last) / 1000)) : 1 / 120;
  last = now;
  try {
    const booting = !explorer;
    if (booting) {
      const origin = land.chunks.get(stream.home.key);
      if (!origin?.detail) { last = 0; return; }
      start = streetPose(origin);
      explorer = new Explorer(land, start);
      nextEnvironment = 0;
    }
    const playing = session === 'playing';
    const cover = animateCover();
    if (cover && now - lastCover >= COVER_PERIOD - 1) {
      // Pan from the actual spawn, leaving navigation and collisions unchanged.
      if (lastCover) coverAngle += Math.min(120, now - lastCover) * .0004;
      lastCover = now;
      explorer.yaw = start.yaw + .63 * Math.sin(coverAngle);
    } else if (!cover) lastCover = 0;
    let moving = false, axes;
    if (playing) {
      input.flushLook();
      axes = input.axes();
      explorer.update(dt, axes);
      if (explorer.recovered) { input.clear(); axes = undefined; plan.breakTrail(); nextEnvironment = 0; }
      else {
        moving = Boolean(axes.side || axes.forward || axes.turn || axes.tilt || explorer.moving());
        if (explorer.grounded) plan.record(explorer);
      }
    }
    if (!booting && session !== 'paused') {
      stream.focus(explorer.x, explorer.z, streamMotion(axes, playing));
      const collisionRevision = land.revision;
      stream.pump();
      if (playing && explorer.pending && land.revision !== collisionRevision) wake();
    }
    const { cameraX: x, cameraY: y, cameraZ: z, yaw, pitch } = explorer;
    view.pose({ x, y, z, yaw, pitch });
    updateEnvironment(now, playing);
    hudPending ||= view.dirty;
    if (view.draw(now, playing)) {
      if (stage.dataset.graphics === 'lost') delete stage.dataset.graphics;
      if (state === 'loading') {
        markFirstSubmission();
        status('ready');
      }
      if (playing) samplePerf(now);
    }
    if (playing && hudPending) hud(now, moving);
    if (booting || moving || view.dirty || cover) wake();
    if (!frame) {
      last = 0;
      if (playing && lastDraw && !perfTimer) perfTimer = setTimeout(settlePerf, PERF_IDLE);
    }
  } catch (error) {
    fail(error);
  }
}

export async function boot(core, gpu) {
  status('loading', words.status.loading);
  if (core.status !== 'fulfilled') {
    if (gpu.status === 'fulfilled') gpu.value.prepared.device.destroy();
    fail(core.reason);
    return;
  }
  if (gpu.status !== 'fulfilled') {
    core.value.worker?.terminate();
    fail(gpu.reason, gpu.reason?.unavailable ? words.status.unsupported : words.status.failed);
    return;
  }
  try {
    const { CityView, prepared } = gpu.value;
    view = await CityView.create(canvas, coarsePointer.matches, prepared);
    bindView(view);
    stream = new NativeStream(core.value, land, view, () => { if (session !== 'paused') wake(); }, fail, coarsePointer.matches);
    // The survey already picked a clear, supported eye position. Submit the real
    // tile volume first; derive the CPU plan and collision bins while it draws.
    const home = core.value.chunk, pose = home.spawn;
    view.install(home);
    view.pose({ x: home.cx * WIDTH + pose.x, y: pose.y + EYE, z: home.cz * WIDTH + pose.z,
      yaw: pose.yaw + seedViewOffset, pitch: pose.pitch ?? .025 });
    const submitted = !document.hidden && view.draw(performance.now(), false);
    if (submitted) markFirstSubmission();
    land.install(home);
    if (submitted) {
      start = streetPose(home);
      explorer = new Explorer(land, start);
      status('ready');
    }
    syncStreamPause();
    wake();
  } catch (error) {
    if (!stream) core.value.worker?.terminate();
    fail(error);
  }
}

function bindView(current) {
  if (state === 'loading') current.onFirstGPUFrame = () => performance.mark('foldlight-first-gpu-frame');
  current.onWake = wake;
  current.onError = error => { if (current === view && !closed) fail(error); };
  current.setInspection(meshInspection.checked);
  current.device.lost.then(async info => {
    if (closed || current !== view || state === 'error' || info.reason === 'destroyed') return;
    graphicsLost = true;
    stage.dataset.graphics = 'lost';
    suspend();
    try {
      const { CityView, prepareCityView } = await import(`./city-render.min.js${release}`);
      current.dispose();
      const next = await CityView.create(canvas, coarsePointer.matches, await prepareCityView());
      if (closed) { next.dispose(); return; }
      view = stream.view = next;
      bindView(next);
      for (const chunk of land.chunks.values()) next.install(chunk);
      graphicsLost = false;
      syncStreamPause();
      wake();
    } catch (error) { fail(error, words.status.lost); }
  });
}

function touchLayout() {
  stage.dataset.touch = String(coarsePointer.matches || lastPointerType === 'touch');
}
touchLayout();
if (debug) debugOutput.hidden = false;
coarsePointer.addEventListener('change', touchLayout);
stage.addEventListener('pointerdown', event => { lastPointerType = event.pointerType; touchLayout(); }, true);
startButton.addEventListener('click', play);
soundSwitch.disabled = !soundAvailable;
try { soundSwitch.checked = soundAvailable && localStorage.getItem('strata-courts:sound') !== 'off'; }
catch { soundSwitch.checked = soundAvailable; }
soundSwitch.addEventListener('change', () => {
  try { localStorage.setItem('strata-courts:sound', soundSwitch.checked ? 'on' : 'off'); } catch { /* Optional preference. */ }
  if (!soundSwitch.checked) sound.pause();
});
function unlockSound(event) {
  if (event.isTrusted && session === 'playing' && soundSwitch.checked) sound.enable();
}
stage.addEventListener('pointerdown', unlockSound);
stage.addEventListener('keydown', unlockSound);
coverButton.addEventListener('click', () => {
  coverMotion = !coverMotion;
  lastCover = 0;
  coverButton.setAttribute('aria-pressed', String(coverMotion));
  wake();
});
reducedMotion.addEventListener('change', () => { lastCover = 0; wake(); });
$('resume-game').addEventListener('click', play);
$('reset-position').addEventListener('click', event => play(event, true));
$('return-menu').addEventListener('click', title);
$('pause-game').addEventListener('click', pause);
mapButton.addEventListener('click', event => {
  setMap(atlas.hidden);
  if (event.detail) canvas.focus({ preventScroll: true });
});
mapLayer.addEventListener('change', () => setMap(true));
meshInspection.addEventListener('change', () => { view?.setInspection(meshInspection.checked); wake(); });
pauseMenu.addEventListener('cancel', event => event.preventDefault());
$('retry').addEventListener('click', () => location.reload());
for (const el of document.querySelectorAll('a[data-guide-link], a[data-site-language]')) {
  if (!search.has('seed')) continue;
  const url = new URL(el.href);
  url.searchParams.set('seed', seed);
  el.href = url;
}
$('seed').value = seed;
seedForm.addEventListener('submit', event => {
  event.preventDefault();
  const url = new URL(location.href), next = normalizeSeed($('seed').value);
  if (next === seed) { seedForm.closest('details')?.removeAttribute('open'); return; }
  url.searchParams.set('seed', next);
  location.assign(url);
});

function suspend() {
  if (session === 'playing') pause();
  else input.cancel();
  cancelAnimationFrame(frame);
  frame = last = lastCover = 0;
  syncStreamPause();
  view?.quality.reset();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else { syncStreamPause(); wake(); }
});
window.addEventListener('blur', suspend);
window.addEventListener('focus', wake);
window.addEventListener('pageshow', wake);
window.addEventListener('pagehide', event => {
  suspend();
  if (!event.persisted) { closed = true; sound.close(); stream?.dispose(); view?.dispose(); }
});
function resizeView() {
  if (view && state !== 'error') { view.resize(); wake(); }
}
new ResizeObserver(resizeView).observe(canvas);
function watchDensity() {
  const query = matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`);
  query.addEventListener('change', () => { resizeView(); watchDensity(); }, { once: true });
}
watchDensity();

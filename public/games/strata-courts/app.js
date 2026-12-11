import { WIDTH, bandAt, cellAt } from './world-native-grid.js';
import { EYE, NativeExplorer as Explorer, NativeLand } from './spatial-native.js';
import { NativeStream } from './stream-native.js';
import { navigation } from '../shared/navigation.js';
import { PlanMap } from './plan-map.js';
import { Soundscape, sampleSoundscape, soundAvailable } from './soundscape.js';

const $ = id => document.getElementById(id);
const stage = $('game'), canvas = $('city'), seedForm = $('seed-form');
const words = JSON.parse($('words').textContent);
const coarsePointer = matchMedia('(pointer: coarse)'), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const mobileBudget = () => coarsePointer.matches || navigator.userAgentData?.mobile === true ||
  (navigator.maxTouchPoints > 1 && /iPhone|iPad|Macintosh/.test(navigator.userAgent));
const startButton = $('start-game'), pauseMenu = $('pause-menu'), playHud = $('play-hud');
const startScreen = $('start-screen');
const atlas = $('stage-atlas'), mapButton = $('toggle-map'), debugOutput = $('game-debug');
const sdfInspection = $('inspect-sdf'), soundSwitch = $('soundscape'), sound = new Soundscape();
const debugToggle = $('diagnostics-toggle'), diagnosticsSection = $('game-diagnostics');
const viewOptions = new Map(Array.from(sdfInspection.options, option => [option.value, Number(option.dataset.mode)]));
const viewOrder = [...viewOptions.keys()];
const normalizeSeed = value => (value || '').trim().slice(0, 48) || '0';
const search = new URLSearchParams(location.search);
const seed = normalizeSeed(search.get('seed'));
const captureEnabled = search.get('capture') === '1' && search.get('debug') === '1';
const release = new URL(import.meta.url).search;
const previewHost = location.hostname.replace(/\.$/, '').toLowerCase();
const localHost = location.protocol === 'file:' || previewHost === 'localhost' ||
  previewHost.endsWith('.localhost') || previewHost === '[::1]' ||
  /^127(?:\.\d{1,3}){3}$/.test(previewHost);
const nativePointerLock = !captureEnabled && !localHost && navigator.webdriver !== true && !search.has('no-pointer-lock');
let debug = search.get('debug') === '1';
const requestedInspection = search.get('inspect');
// Older links call the same traversal diagnostic “steps”.
const initialInspection = requestedInspection === 'steps' ? 'traversal' : requestedInspection;
let inspection = viewOptions.has(initialInspection) ? initialInspection : 'lit';
let lastInspection = inspection === 'lit' ? 'geometry' : inspection;
let diagnostics, diagnosticsLoading, captureAPI;
const reproductionLinks = document.querySelectorAll('a[data-guide-link], a[data-site-game-guide], a[data-site-language]');
const land = new NativeLand(), mapLayer = $('map-layer');
const plan = new PlanMap($('map'), words.dirs[0], mapLayer, words.planFollow);
const hint = $('control-hint');
const altitudeLabel = $('altitude'), bearingLabel = $('bearing-value');
const fps = $('render-fps'), modules = $('render-modules'), drawCalls = $('render-calls');
const formatCount = new Intl.NumberFormat(document.documentElement.lang || 'en');
const HUD_PERIOD = 85, RIPPLE_PERIOD = 85, RIPPLE_TAIL = 3500;
const PERF_PERIOD = 250, PERF_IDLE = 600;
const EMPTY_FPS = '\u2013';
let view, stream, explorer;
let state = 'loading', session = 'title', frame = null, last = 0, hintTimer = 0;
let streamQueued = false, streamAxes;
let hudPending = true, lastHud = -Infinity, hudTimer = 0, lastPointerType = '';
let lastDraw = 0, perfStart = 0, perfFrames = 0, perfPaint = -Infinity, perfTimer = 0;
let graphicsLost = false, closed = false, skipped = false, foreground = true, pageActive = true;
let environmentPending = false, nextEnvironment = 0, environmentTimer = 0;
let rippleUntil = 0, nextRipple = 0, rippleTimer = 0;

if (captureEnabled) stage.dataset.capture = 'true';

function unavailable() {
  return closed || !pageActive || !foreground || skipped || document.hidden || graphicsLost;
}

function wake() {
  if (frame === null && view && stream && !unavailable() && state !== 'error') frame = requestAnimationFrame(tick);
}

function stopScheduling() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  last = 0;
  streamAxes = undefined;
  clearTimeout(hudTimer);
  clearTimeout(rippleTimer);
  hudTimer = rippleTimer = 0;
}

function pauseSound() {
  clearTimeout(environmentTimer);
  environmentPending = false;
  environmentTimer = nextEnvironment = 0;
  sound.pause();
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
  stream?.setPaused(captureEnabled && session === 'title' || session === 'paused' || unavailable());
}

function setSession(next) {
  session = next;
  if (next !== 'playing') {
    pauseSound();
    plan.breakTrail();
  }
  stage.dataset.session = next;
  startScreen.inert = next !== 'title';
  playHud.inert = next !== 'playing';
  input.menu(state === 'ready' && next !== 'playing');
  input.enable(next === 'playing');
  syncStreamPause();
  resetPerf();
  if (next !== 'paused') diagnostics?.clear();
  if (next !== 'playing') stopScheduling();
}

function fail(error, message = words.status.failed) {
  if (state === 'error') return;
  console.error('Strata Courts:', error);
  status('error', message);
  setSession('title');
  if (pauseMenu.open) pauseMenu.close();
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
  if (open && !debug) return;
  atlas.hidden = !open;
  mapButton.setAttribute('aria-expanded', String(open));
  refreshHud();
  wake();
}

function inspectionURL(url) {
  if (search.has('seed') || debug || inspection !== 'lit') url.searchParams.set('seed', seed);
  else url.searchParams.delete('seed');
  if (debug) url.searchParams.set('debug', '1');
  else url.searchParams.delete('debug');
  if (inspection === 'lit') url.searchParams.delete('inspect');
  else url.searchParams.set('inspect', inspection);
  if (search.has('no-pointer-lock')) url.searchParams.set('no-pointer-lock', '');
  return url;
}

function syncInspectionUI() {
  pauseMenu.toggleAttribute('data-inspecting', debug || inspection !== 'lit');
  // The site language switch copies missing parameters from the current URL.
  const url = inspectionURL(new URL(location.href));
  if (url.href !== location.href) {
    try { history.replaceState(history.state, '', url); } catch { /* The guide and language links still update. */ }
  }
  for (const link of reproductionLinks) link.href = inspectionURL(new URL(link.href)).href;
}

function setInspection(key) {
  if (!viewOptions.has(key)) key = 'lit';
  inspection = sdfInspection.value = key;
  if (key !== 'lit') lastInspection = key;
  stage.dataset.inspectView = key;
  const legend = $(`legend-${key}`);
  for (const slot of [$('inspect-live'), $('inspect-legend')]) {
    slot.hidden = !legend;
    if (legend) slot.replaceChildren(legend.content.cloneNode(true));
    else slot.replaceChildren();
  }
  view?.setInspection(viewOptions.get(key));
  syncInspectionUI();
  wake();
}

function diagnosticsContext() {
  if (!debug || !pauseMenu.open || session !== 'paused' || state !== 'ready' || !explorer || unavailable()) return null;
  return { view, land, explorer, stream, seed, inspection, inspectionId: viewOptions.get(inspection),
    version: new URLSearchParams(release).get('v'), url: inspectionURL(new URL(location.href)).href };
}

const diagnosticsModule = () => import(new URL('diagnostics.min.js' + release, import.meta.url));

async function exposeCapture(workerURL) {
  try {
    const { createCaptureAPI } = await diagnosticsModule();
    if (closed) return;
    const context = () => {
      if (state !== 'ready' || !explorer || graphicsLost || closed) throw Error('Strata Courts is not ready');
      return { land, stream, explorer, view, session, seed, build: new URLSearchParams(release).get('v'),
        camera: { position: [...view.position], yaw: view.yaw, pitch: view.pitch } };
    };
    const modes = Array.from(sdfInspection.options, option => ({ key: option.value, id: Number(option.dataset.mode), label: option.textContent.trim() }));
    captureAPI = createCaptureAPI({ context, modes, workerURL, rendererURL: new URL('city-render.min.js' + release, import.meta.url) });
    window.strataCourtsDiagnostics = captureAPI;
  } catch (error) {
    stage.dataset.capture = 'error';
    console.error('Strata Courts capture:', error);
  }
}

function loadDiagnostics() {
  if (!diagnosticsContext()) return;
  if (diagnostics) { diagnostics.refresh(); return; }
  if (diagnosticsLoading) return;
  $('diagnostics-status').textContent = '';
  diagnosticsLoading = diagnosticsModule()
    .then(({ mountDiagnostics }) => {
      diagnostics = mountDiagnostics(diagnosticsSection, diagnosticsContext);
      diagnostics.refresh();
    }).catch(() => {
      $('diagnostics-status').textContent = words.diagnostics.loadError;
    }).finally(() => { diagnosticsLoading = null; });
}

function setDebug(enabled) {
  debug = debugToggle.checked = enabled;
  if (debug) stage.dataset.debug = 'true';
  else delete stage.dataset.debug;
  debugOutput.hidden = diagnosticsSection.hidden = !debug;
  view?.setDiagnostics(debug);
  stream?.setDiagnostics(debug);
  if (!debug) { setMap(false); diagnostics?.clear(); }
  else loadDiagnostics();
  syncInspectionUI();
  refreshHud();
  wake();
}

function play(event) {
  if (state !== 'ready' || session === 'playing' || unavailable()) return;
  setSession('playing');
  unlockSound(event);
  requestEnvironment();
  if (debug) publishRenderCounts();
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
  if (debug) plan.layerAt(land, explorer);
  pauseMenu.showModal();
  loadDiagnostics();
}

const input = navigation(canvas, $('stick'), Object.fromEntries(['crouch', 'sprint'].map(id => [id, $(id)])), {
  wake,
  map: () => setMap(atlas.hidden),
  inspect(reverse) { setInspection(viewOrder[(viewOrder.indexOf(inspection) + (reverse ? -1 : 1) + viewOrder.length) % viewOrder.length]); },
  compare() { setInspection(inspection === 'lit' ? lastInspection : 'lit'); },
  look(dx, dy) {
    if (session !== 'playing') return;
    explorer.look(dx, dy);
    requestEnvironment();
  },
  pause,
  menu: () => play(),
  touch: () => { stage.dataset.touch = 'true'; },
  cancel() { explorer?.stop(); },
  lockError() { showHint(words.mouseFallback); },
  lock(value) {
    stage.dataset.locked = String(value);
    if (value) showHint('');
  },
}, { capturePointerEnd: true });

function setupExplorer(pose) {
  const body = new Explorer(land, pose);
  body.onStep = (p, wetness) => {
    if (p.waterY !== undefined) {
      const at = performance.now();
      view.ripple(p.x, p.waterY, p.z, at / 1000);
      if (!rippleUntil) nextRipple = at + RIPPLE_PERIOD;
      rippleUntil = at + RIPPLE_TAIL;
    }
    if (soundSwitch.checked) sound.footstep(p, wetness);
  };
  return body;
}

function streetPose(chunk) {
  const { yaw } = chunk.spawn, y = chunk.cy * WIDTH + chunk.spawn.y;
  const x = chunk.cx * WIDTH + chunk.spawn.x, z = chunk.cz * WIDTH + chunk.spawn.z;
  const point = land.landing(x, z, y) || { x, y: y + EYE, z };
  return { ...point, yaw, pitch: chunk.spawn.pitch ?? .025 };
}

function markFirstSubmission() {
  performance.mark('strata-courts-first-submit');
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
  const { calls, modules: resident } = view.renderStats;
  text(drawCalls, formatCount.format(calls));
  text(modules, formatCount.format(resident));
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
    const level = cellAt(explorer.footY);
    const heightLabel = level === 0 ? words.levels.street :
      `${level < 0 ? words.levels.below : words.levels.above}${Math.abs(level) > 1 ? ` ${Math.abs(level)}` : ''}`;
    text(altitudeLabel, heightLabel);
    text(bearingLabel, `${words.dirs[Math.round(bearing / 45) % 8]} ${bearing.toString().padStart(3, '0')}\u00b0`);
    plan.draw(land, explorer);
  }
  if (debug) {
    const { x, z, footY } = explorer, cy = bandAt(footY + .0001), chunk = land.at(x, z, footY);
    const solve = chunk?.solve, r = view.renderStats;
    text(debugOutput, `${bandAt(x)}, ${cy}, ${bandAt(z)} | ${x.toFixed(2)}, ${footY.toFixed(2)}, ${z.toFixed(2)}\n` +
      `chunks ${land.chunks.size} | jobs ${stream.inFlight.size} | ${formatCount.format(r.modules)} modules | ${r.calls} passes\n` +
      `WFC ${solve ? `${solve.observations} choices / ${solve.propagations} arcs / ${solve.backtracks} backtracks` : '-'}${explorer.pending ? ' | collision pending' : ''}`);
  }
}

function requestEnvironment() {
  if (session === 'playing' && soundSwitch.checked) environmentPending = true;
}

function updateEnvironment(now) {
  if (!environmentPending) return;
  if (now < nextEnvironment) {
    if (!environmentTimer) {
      environmentTimer = setTimeout(() => { environmentTimer = 0; wake(); }, nextEnvironment - now);
    }
    return;
  }
  clearTimeout(environmentTimer);
  environmentTimer = 0;
  environmentPending = false;
  const environment = sampleSoundscape(land, explorer);
  nextEnvironment = now + (environment ? 130 : 50);
  sound.update(environment);
}

function updateRipples(now) {
  if (session !== 'playing') return;
  // Water moves even while the observer rests. Honour reduced motion and
  // let dry pages, paused sessions and hidden tabs sleep as before.
  if (!rippleUntil && !reducedMotion.matches && view.world.wetCount && !view.inspect) {
    if (now >= nextRipple) { nextRipple=now+80; view.dirty=true; }
    if (!rippleTimer) rippleTimer=setTimeout(()=>{rippleTimer=0;wake();},Math.max(1,nextRipple-now));
    return;
  }
  if (!rippleUntil) return;
  if (now >= rippleUntil) {
    rippleUntil = 0;
    clearTimeout(rippleTimer);
    rippleTimer = 0;
    view.dirty = true; // Submit the expired state before sleeping.
    return;
  }
  if (!reducedMotion.matches && now >= nextRipple) {
    nextRipple = now + RIPPLE_PERIOD;
    view.dirty = true;
  }
  if (!rippleTimer) {
    const next = reducedMotion.matches ? rippleUntil : Math.min(rippleUntil, nextRipple);
    rippleTimer = setTimeout(() => { rippleTimer = 0; wake(); }, next - now);
  }
}

function streamMotion(axes, extended) {
  const { yaw, vx, vy, vz, footY: y } = explorer;
  const motion = { yaw, pitch: explorer.pitch, eyeY:explorer.cameraY, vx, vy, vz, y, extended };
  if (!axes || (!axes.side && !axes.forward)) return motion;
  // Intent leads actual velocity on reversals and when an unloaded edge blocks walking.
  const speed = (axes.run ? 3.9 : 2.6) / Math.max(1, Math.hypot(axes.side, axes.forward));
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  motion.vx = (axes.side * cos - axes.forward * sin) * speed;
  motion.vz = (-axes.forward * cos - axes.side * sin) * speed;
  return motion;
}

function queueStream() {
  if (captureEnabled && session === 'title' || streamQueued || state !== 'ready' || session === 'paused') return;
  streamQueued = true;
  const run = () => {
    streamQueued = false;
    if (unavailable() || state !== 'ready' || session === 'paused') return;
    try {
      const playing = session === 'playing';
      const revision = land.revision;
      stream.focus(explorer.x, explorer.z, streamMotion(playing ? streamAxes : undefined, true));
      stream.pump();
      const changed = land.revision !== revision;
      if (playing && changed) requestEnvironment();
      if (view.dirty || (playing && changed)) wake();
    } catch (error) { fail(error); }
  };
  // Keep data maintenance out of the input and rendering callback.
  if (globalThis.scheduler?.postTask) scheduler.postTask(run, { priority: 'background' }).catch(fail);
  else setTimeout(run, 0);
}

function tick(now) {
  frame = null;
  if (unavailable() || state === 'error') return;
  const dt = last ? Math.min(.075, Math.max(0, (now - last) / 1000)) : 1 / 120;
  last = now;
  try {
    if (!explorer) return;
    const playing = session === 'playing';
    let moving = false;
    if (playing) {
      input.flushLook();
      const axes = streamAxes = input.axes();
      explorer.update(dt, axes);
      if (debug) plan.record(explorer);
      moving = Boolean(axes.side || axes.forward || axes.turn || axes.tilt || explorer.moving());
      if (moving) requestEnvironment();
    }
    const { cameraX: x, cameraY: y, cameraZ: z, yaw, pitch } = explorer;
    view.pose({ x, y, z, yaw, pitch });
    updateEnvironment(now);
    updateRipples(now);
    hudPending ||= view.dirty;
    if (view.draw(now, playing)) {
      if (stage.dataset.graphics === 'lost') delete stage.dataset.graphics;
      if (state === 'loading') {
        markFirstSubmission();
        status('ready');
      }
      if (playing && debug) samplePerf(now);
    }
    if (playing && hudPending) hud(now, moving);
    queueStream();
    if (moving || view.dirty) wake();
    if (frame === null) {
      last = 0;
      if (playing && debug && lastDraw && !perfTimer) perfTimer = setTimeout(settlePerf, PERF_IDLE);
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
    if (closed) {
      core.value.worker?.terminate();
      prepared.device.destroy();
      return;
    }
    const current = await CityView.create(canvas, mobileBudget(), prepared);
    if (closed) {
      core.value.worker?.terminate();
      current.dispose();
      return;
    }
    view = current;
    bindView(view);
    stream = new NativeStream(core.value, land, view, () => {
      if (session === 'paused') diagnostics?.refreshWorld();
      else wake();
    }, fail, mobileBudget());
    stream.setDiagnostics(debug);
    // Resolve the collision capsule BEFORE the first submit. The title and
    // Start now use precisely the same interpolated eye, including a surveyed
    // page outside the origin, not a second approximation to the floor.
    const home = core.value.chunk;
    land.install(home);
    view.install(home);
    explorer = setupExplorer(streetPose(home));
    const {cameraX:x,cameraY:y,cameraZ:z,yaw,pitch} = explorer;
    view.pose({x,y,z,yaw,pitch});
    if (!unavailable() && view.draw(performance.now(), false)) {
      markFirstSubmission();
      status('ready');
    }
    syncStreamPause();
    if (captureEnabled) exposeCapture(core.value.workerURL);
    wake();
  } catch (error) {
    if (!stream) core.value.worker?.terminate();
    if (!closed) fail(error);
  }
}

function bindView(current) {
  if (state === 'loading') current.onFirstGPUFrame = () => performance.mark('strata-courts-first-gpu-frame');
  current.onWake = wake;
  current.onDiagnosticsFrame = () => { if (view === current) diagnostics?.refreshRender(); };
  current.onError = error => { if (current === view && !closed) fail(error); };
  current.setInspection(viewOptions.get(inspection));
  current.setDiagnostics(debug);
  current.device.lost.then(async info => {
    if (closed || current !== view || state === 'error' || info.reason === 'destroyed') return;
    graphicsLost = true;
    rippleUntil = 0;
    stage.dataset.graphics = 'lost';
    suspend();
    try {
      const { CityView, prepareCityView } = await import(new URL('city-render.min.js' + release, import.meta.url));
      current.dispose();
      const next = await CityView.create(canvas, mobileBudget(), await prepareCityView());
      if (closed) { next.dispose(); return; }
      view = stream.view = next;
      bindView(next);
      for (const chunk of land.chunks.values()) next.install(chunk);
      graphicsLost = false;
      syncStreamPause();
      wake();
    } catch (error) { if (!closed) fail(error, words.status.lost); }
  });
}

function touchLayout() {
  stage.dataset.touch = String(coarsePointer.matches || lastPointerType === 'touch');
}
touchLayout();
setInspection(inspection);
setDebug(debug);
coarsePointer.addEventListener('change', touchLayout);
stage.addEventListener('pointerdown', event => { lastPointerType = event.pointerType; touchLayout(); }, true);
startButton.addEventListener('click', play);
soundSwitch.disabled = !soundAvailable;
try { soundSwitch.checked = soundAvailable && localStorage.getItem('strata-courts:sound') !== 'off'; }
catch { soundSwitch.checked = soundAvailable; }
soundSwitch.addEventListener('change', event => {
  try { localStorage.setItem('strata-courts:sound', soundSwitch.checked ? 'on' : 'off'); } catch { /* Optional preference. */ }
  if (!soundSwitch.checked) pauseSound();
  else if (session === 'playing') {
    unlockSound(event);
    requestEnvironment();
    wake();
  }
});
function unlockSound(event) {
  if (event?.isTrusted && session === 'playing' && soundSwitch.checked && !unavailable()) sound.enable();
}
stage.addEventListener('pointerdown', unlockSound);
stage.addEventListener('keydown', unlockSound);
$('resume-game').addEventListener('click', play);
$('pause-game').addEventListener('click', pause);
mapButton.addEventListener('click', event => {
  setMap(atlas.hidden);
  if (event.detail) canvas.focus({ preventScroll: true });
});
mapLayer.addEventListener('change', () => setMap(true));
sdfInspection.addEventListener('change', () => setInspection(sdfInspection.value));
debugToggle.addEventListener('change', () => setDebug(debugToggle.checked));
pauseMenu.addEventListener('cancel', event => event.preventDefault());
$('retry').addEventListener('click', () => location.reload());
$('seed').value = seed;
seedForm.addEventListener('submit', event => {
  event.preventDefault();
  const url = inspectionURL(new URL(location.href)), next = normalizeSeed($('seed').value);
  if (next === seed) { seedForm.closest('details')?.removeAttribute('open'); return; }
  url.searchParams.set('seed', next);
  location.assign(url);
});

function suspend() {
  if (session === 'playing') pause();
  else {
    input.cancel();
    pauseSound();
    stopScheduling();
    syncStreamPause();
  }
  view?.quality.reset();
}
function resumeScheduling() {
  syncStreamPause();
  loadDiagnostics();
  wake();
}
// The browser can skip a rendered game in an off-screen embed independently of tab visibility.
stage.addEventListener('contentvisibilityautostatechange', event => {
  skipped = event.skipped;
  if (skipped) suspend();
  else resumeScheduling();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else resumeScheduling();
});
window.addEventListener('blur', () => { foreground = false; suspend(); });
window.addEventListener('focus', () => { foreground = true; resumeScheduling(); });
window.addEventListener('pageshow', event => {
  pageActive = true;
  if (event.persisted) foreground = document.hasFocus();
  resumeScheduling();
});
window.addEventListener('pagehide', event => {
  pageActive = false;
  suspend();
  if (!event.persisted) { closed = true; sound.close(); stream?.dispose(); view?.dispose(); captureAPI?.close(); }
});
reducedMotion.addEventListener('change', () => {
  clearTimeout(rippleTimer);
  rippleTimer = 0;
  if (session === 'playing' && rippleUntil) wake();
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

import { navigation } from '../foldlight/navigation.js';
import { EYE, Explorer, Land } from '../foldlight/spatial.js';
import { BAND_HEIGHT, WIDTH } from '../foldlight/grid.js';
import { overlookAt } from './castle-topology.js';
import { cleanSeed } from './seed.js';
import { PalaceStream, districtAt } from './stream.js';
import { Glider, liftControls } from './flight.js';

const $ = id => document.getElementById(id);
const root = $('castle'), scene = $('scene'), canvas = $('city'), pauseMenu = $('pause-menu');
const entry = $('enter'), input = $('seed'), status = $('status'), notice = $('notice');
const altitude = $('altitude'), position = $('position');
const title = $('title-screen'), panorama = $('panorama');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const words = JSON.parse($('words').textContent);
const coarse = matchMedia('(pointer: coarse)').matches;
const locale = document.documentElement.lang;
const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: false });
const release = new URL(import.meta.url).search;
const wellEntry = new URLSearchParams(location.search).get('vista') === 'well';
let origin, titleDistrict;
const previewInterval = coarse ? 50 : 34;
const walkRules = { recoverFromFall: false };
let session = 'title', player, land, view, stream, frame = 0, last = 0, revision = 0;
let skipped = false, inPage = true, noticeTimer, pressed, dragNotice = false;
let seedInView, previewPose, previewTime = 0, previewTimer = 0, previewLast = 0;
let panPaused = false;
let lastReadout = -Infinity, shownY, shownX, shownZ;

function state(next) {
  session = root.dataset.session = next;
  entry.disabled = next === 'loading';
  title.inert = next === 'playing' || next === 'paused';
}

function writeStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

function tell(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2300);
}

function syncSeed(seed) {
  input.value = seed;
  const url = new URL(location.href);
  url.searchParams.set('seed', seed);
  try { history.replaceState(null, '', url); } catch { /* The game can also run without access to history. */ }
  for (const link of root.querySelectorAll('[data-site-language], [data-guide-link]')) {
    const target = new URL(link.href);
    target.searchParams.set('seed', seed);
    if (wellEntry) target.searchParams.set('vista', 'well');
    link.href = target.href;
  }
}

const lift = liftControls(canvas, $('rise'), $('sink'), () => session === 'playing' && player?.fly, wake);
document.addEventListener('keydown', event => {
  if (event.code !== 'KeyV' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      session !== 'playing' || document.activeElement !== canvas && document.pointerLockElement !== canvas) return;
  event.preventDefault();
  if (!event.repeat) toggleMode();
}, { capture: true });

const nav = navigation(canvas, $('stick'), Object.fromEntries(['jump', 'crouch', 'sprint'].map(id => [id, $(id)])), {
  wake,
  look(dx, dy) { player?.look(dx, dy); wake(); },
  toggle: toggleMode,
  map: toggleMode,
  pause,
  cancel() { lift.clear(); player?.stop(); },
  touch() { root.dataset.touch = 'true'; },
  lock(locked) { root.dataset.locked = String(locked); },
  lockError() {
    if (!dragNotice) { dragNotice = true; tell(words.drag); }
  },
  menu() {
    if (session === 'title' || session === 'error') $('seed-form').requestSubmit();
    else if (session === 'paused') resume(false);
  },
});

function setMode() {
  root.dataset.mode = player.fly ? 'fly' : 'walk';
  $('mode-label').textContent = player.fly ? words.fly : words.walk;
  $('toggle-mode').setAttribute('aria-pressed', String(player.fly));
}

function toggleMode() {
  if (session !== 'playing') return;
  if (player.fly) {
    const { x, y, z, yaw, pitch } = player;
    const pose = land.clear(x, y - EYE, z) ? { x, y, z } : land.landing(x, z, y - EYE);
    if (!pose || Math.abs(pose.y - y) > 3.2) { tell(words.land); return; }
    player = new Explorer(land, { ...pose, fly: false, yaw, pitch }, walkRules);
  } else {
    player = new Glider(player);
  }
  setMode();
  lift.clear();
  nav.clear();
  wake();
}

function stopFrame() {
  cancelAnimationFrame(frame);
  clearTimeout(previewTimer);
  frame = last = previewTimer = previewLast = 0;
}

function showPanorama() {
  const label = panPaused ? words.resume_view : words.pause_view;
  panorama.hidden = motion.matches || !previewPose;
  panorama.dataset.still = String(panPaused);
  panorama.setAttribute('aria-label', label);
  panorama.title = label;
}

function clearWorld(releaseView = true) {
  ++revision;
  stopFrame();
  nav.enable(false);
  stream?.dispose();
  if (releaseView) { view?.dispose(); view = undefined; }
  stream = land = player = seedInView = previewPose = undefined;
  previewTime = 0;
  delete root.dataset.preview;
  showPanorama();
  lastReadout = -Infinity;
  clearTimeout(noticeTimer);
  notice.textContent = '';
}

function fail(message, error) {
  if (error) console.warn('Infinite Castle:', error);
  clearWorld();
  state('error');
  if (pauseMenu.open) pauseMenu.close();
  writeStatus(message);
  entry.focus({ preventScroll: true });
}

function setTitle() {
  state('title');
  if (pauseMenu.open) pauseMenu.close();
  player = previewPose = undefined;
  previewTime = 0;
  stream?.setPreview(true);
  nav.enable(false);
  delete root.dataset.preview;
  showPanorama();
  if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
  writeStatus('');
  entry.focus({ preventScroll: true });
  activity();
}

async function prepare(seed) {
  clearWorld(false);
  seedInView = seed;
  const request = revision;
  const start = wellEntry ? overlookAt(seed) : { cx: 0, cy: 0, cz: 0 };
  origin = { x: (start.cx + .5) * WIDTH, y: start.cy * BAND_HEIGHT, z: (start.cz + .5) * WIDTH, yaw: 0 };
  titleDistrict = districtAt(origin);
  land = new Land();
  stream = new PalaceStream(seed, land, coarse, wake, error => { if (request === revision) fail(words.error, error); }, release);
  stream.setPreview(true);
  stream.focus(origin);
  activity();
  stream.pump();
  if (!view) {
    const rendererURL = new URL('./view.min.js', import.meta.url);
    rendererURL.search = release;
    let PalaceView;
    try { ({ PalaceView } = await import(rendererURL.href)); }
    catch (error) { if (request === revision) fail(words.error, error); return; }
    if (request !== revision) return;
    try { view = new PalaceView(canvas, coarse, wake); }
    catch (error) { fail(words.unsupported, error); return; }
  }
  stream.view = view;
  activity();
}

function enterWorld() {
  stopFrame();
  stream.setPreview(false);
  player = new Explorer(land, { ...previewPose, fly: false }, walkRules);
  state('playing');
  writeStatus('');
  nav.enable(true);
  canvas.focus({ preventScroll: true });
  setMode();
  wake();
}

function openCastle(seed) {
  if (session !== 'title' && session !== 'error') return;
  syncSeed(seed);
  if (stream && seedInView === seed && previewPose) { enterWorld(); return; }
  state('loading');
  writeStatus(words.loading);
  if (seedInView !== seed || !stream) void prepare(seed);
}

function pause() {
  if (session !== 'playing' || !player || !stream) return;
  state('paused');
  nav.enable(false);
  player.stop();
  stream.setPaused(true);
  stopFrame();
  pauseMenu.showModal();
}

function resume(capture) {
  if (session !== 'paused' || !player || !stream) return;
  if (pauseMenu.open) pauseMenu.close();
  state('playing');
  nav.enable(true);
  canvas.focus({ preventScroll: true });
  if (capture && !coarse && root.dataset.touch !== 'true') nav.capture();
  activity();
}

function readout(now, final) {
  if (!final && now - lastReadout < 94) return;
  lastReadout = now;
  const y = Math.round(player.y - EYE) || 0;
  const x = Math.floor(player.x / WIDTH), z = Math.floor(player.z / WIDTH);
  if (y !== shownY) altitude.textContent = `${integer.format(shownY = y)} m`;
  if (x !== shownX || z !== shownZ) {
    shownX = x;
    shownZ = z;
    position.textContent = `X ${integer.format(x)} / Z ${integer.format(z)}`;
  }
}

const onTitle = () => session === 'title' || session === 'loading';
const activePage = () => inPage && !document.hidden && !skipped;

function wake() {
  if (view && stream && !frame && activePage() && (session === 'playing' || onTitle())) {
    if (previewTimer) { clearTimeout(previewTimer); previewTimer = 0; }
    frame = requestAnimationFrame(tick);
  }
}

function schedulePreview(now) {
  if (frame || previewTimer) return;
  previewTimer = setTimeout(() => { previewTimer = 0; wake(); }, Math.max(0, previewInterval - (performance.now() - now)));
}

function titleSpawn() {
  const chunk = land.chunks.get(titleDistrict);
  if (!chunk?.detail) return null;
  const pose = wellEntry && chunk.overlook || chunk.spawn;
  if (!pose) return null;
  return { ...pose, x: pose.x + chunk.cx * WIDTH, y: pose.y + chunk.cy * BAND_HEIGHT,
    z: pose.z + chunk.cz * WIDTH };
}

function drawPreview(now, dt, spawn) {
  if (!spawn) return false;
  const { x, y, z, yaw, pitch } = spawn;
  const turning = !motion.matches && !panPaused;
  if (turning && previewLast && session !== 'loading') previewTime += Math.min(.13, (now - previewLast) * .001);
  previewLast = turning ? now : 0;
  const turn = Math.sin(previewTime * .39) * .16;
  const tilt = (1 - Math.cos(previewTime * .26)) * .055;
  previewPose = { x, y: y + EYE, z, yaw: yaw + turn, pitch: pitch + tilt };
  view.pose(x, y + EYE, z, previewPose.yaw, previewPose.pitch);
  const animating = view.draw(dt, false);
  if (!root.dataset.preview) {
    root.dataset.preview = 'true';
    showPanorama();
  }
  if (session === 'loading') { enterWorld(); return false; }
  return turning || animating;
}

function tick(now) {
  frame = 0;
  if (!view || !stream || !activePage()) { last = previewLast = 0; return; }
  const dt = last ? Math.min((now - last) * .001, .075) : 1 / 60;
  last = now;
  try {
    const spawn = onTitle() ? titleSpawn() : null;
    stream.focus(player ?? (spawn ? { ...spawn, y: spawn.y + EYE } : origin));
    const rest = stream.pump();
    if (onTitle()) {
      const animate = drawPreview(now, dt, spawn);
      if (rest || animate) schedulePreview(now);
      else if (onTitle()) last = 0;
      return;
    }
    if (session !== 'playing') return;
    nav.flushLook();
    const axes = nav.axes();
    const vertical = player.fly ? lift.axis() : 0;
    player.update(dt, { ...axes, vertical });
    if (player.recovered) tell(words.returned);
    view.pose(player.cameraX, player.cameraY, player.cameraZ, player.yaw, player.pitch);
    const moving = player.moving() || axes.side || axes.forward || vertical || axes.turn || axes.tilt;
    const animating = view.draw(dt, moving);
    readout(now, !moving);
    if (rest || moving || animating) wake();
    else last = 0;
  } catch (error) { fail(words.error, error); }
}

function activity() {
  if (activePage() && session === 'title' && !stream) void prepare(cleanSeed(input.value));
  if (!stream) return;
  stream?.setPaused(!activePage() || session === 'paused');
  if (stream?.paused) stopFrame();
  else wake();
}

const seed = cleanSeed(new URLSearchParams(location.search).get('seed'));
input.value = seed;
if (new URLSearchParams(location.search).has('seed')) syncSeed(seed);
$('seed-form').addEventListener('submit', event => { event.preventDefault(); openCastle(cleanSeed(input.value)); });
function reviseSeed(seed) {
  syncSeed(seed);
  if (session === 'title' && seed !== seedInView) void prepare(seed);
}
input.addEventListener('change', () => reviseSeed(cleanSeed(input.value)));
$('shuffle').addEventListener('click', () => {
  const word = crypto.getRandomValues(new Uint32Array(2));
  reviseSeed(`${word[0].toString(36)}-${word[1].toString(36)}`);
});
// Some mobile browsers omit a compatibility click immediately after a game
// drag. Honor an in-bounds touch release and de-duplicate its eventual click.
function actionButton(button, run) {
  let finger, handled;
  button.addEventListener('pointerdown', event => { if (event.pointerType === 'touch' && event.isPrimary) finger = event.pointerId; });
  button.addEventListener('pointercancel', event => { if (finger === event.pointerId) finger = undefined; });
  button.addEventListener('pointerup', event => {
    if (finger !== event.pointerId) return;
    finger = undefined;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
    handled = { id: event.pointerId, time: event.timeStamp };
    run();
  });
  button.addEventListener('click', event => {
    if (event.pointerType === 'touch' && handled?.id === event.pointerId && event.timeStamp - handled.time < 900) return;
    run();
  });
}

actionButton(panorama, () => {
  panPaused = !panPaused;
  previewLast = 0;
  showPanorama();
  wake();
});
motion.addEventListener('change', () => {
  previewLast = 0;
  showPanorama();
  wake();
});
actionButton($('toggle-mode'), () => { toggleMode(); canvas.focus({ preventScroll: true }); });
actionButton($('pause'), pause);
actionButton($('resume'), () => resume(true));
actionButton($('return-title'), setTitle);
pauseMenu.addEventListener('close', () => { if (session === 'paused') resume(false); });
nav.menu(true);

const full = $('fullscreen');
full.hidden = !document.fullscreenEnabled || !root.requestFullscreen;
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement === root) await document.exitFullscreen();
    else await root.requestFullscreen();
  } catch { /* Keep the same edge-to-edge view without fullscreen. */ }
  if (session === 'playing') canvas.focus({ preventScroll: true });
});
document.addEventListener('fullscreenchange', () => full.setAttribute('aria-pressed', String(document.fullscreenElement === root)));
// A tap on the view opts into mouse capture; dragging is always available as a fallback.
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse') pressed = [event.clientX, event.clientY];
});
canvas.addEventListener('click', event => {
  if (pressed && Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) < 4 &&
      event.pointerType !== 'touch' && !document.pointerLockElement && !coarse) nav.capture();
  pressed = undefined;
});
canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); if (view) fail(words.context); });
new ResizeObserver(() => {
  if (!view) return;
  view.resize();
  if (session === 'paused' && !document.hidden && !skipped) view.draw(0, false);
  else wake();
}).observe(scene);
const onScreen = value => { skipped = value; activity(); };
if ('oncontentvisibilityautostatechange' in scene) scene.addEventListener('contentvisibilityautostatechange', event => onScreen(event.skipped));
else if ('IntersectionObserver' in window) new IntersectionObserver(([event]) => onScreen(!event.isIntersecting)).observe(scene);
document.addEventListener('visibilitychange', () => { if (inPage && document.hidden) pause(); activity(); });
window.addEventListener('pagehide', event => {
  inPage = false;
  if (event.persisted) { if (session === 'playing') pause(); activity(); }
  else clearWorld();
});
window.addEventListener('pageshow', () => { inPage = true; activity(); });
requestAnimationFrame(activity);

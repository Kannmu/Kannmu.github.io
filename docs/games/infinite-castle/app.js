import { navigation } from '../foldlight/navigation.js';
import { EYE, Explorer, Land } from '../foldlight/spatial.js';
import { WIDTH } from '../foldlight/grid.js';
import { cleanSeed } from './seed.js';
import { PalaceStream, districtAt } from './stream.js';
import { Glider, liftControls } from './flight.js';

const $ = id => document.getElementById(id);
const root = $('castle'), scene = $('scene'), canvas = $('city'), pauseMenu = $('pause-menu');
const entry = $('enter'), input = $('seed'), status = $('status'), notice = $('notice');
const words = JSON.parse($('words').textContent);
const coarse = matchMedia('(pointer: coarse)').matches;
const locale = document.documentElement.lang;
const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: false });
const start = { x: 36, y: EYE, z: 45.6, yaw: .018, pitch: -.045, fly: false };
const walkRules = { recoverFromFall: false };
let session = 'title', player, land, view, stream, frame = 0, last = 0, revision = 0;
let skipped = false, inPage = true, noticeTimer, pressed, dragNotice = false;

function state(next) {
  session = root.dataset.session = next;
  entry.disabled = next === 'loading';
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
  frame = last = 0;
}

function clearWorld() {
  ++revision;
  stopFrame();
  nav.enable(false);
  stream?.dispose();
  view?.dispose();
  stream = land = view = player = undefined;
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
  clearWorld();
  if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
  writeStatus('');
  entry.focus({ preventScroll: true });
}

async function openCastle(seed) {
  if (session !== 'title' && session !== 'error') return;
  writeStatus(words.loading);
  state('loading');
  syncSeed(seed);
  const request = ++revision;
  let PalaceView;
  try { ({ PalaceView } = await import('./view.js')); }
  catch (error) { if (request === revision) fail(words.error, error); return; }
  if (request !== revision) return;
  try { view = new PalaceView(canvas, coarse, wake); }
  catch (error) { fail(words.unsupported, error); return; }
  land = new Land();
  stream = new PalaceStream(seed, land, view, coarse, wake, error => { if (request === revision) fail(words.error, error); });
  activity();
}

function pause() {
  if (session !== 'playing') return;
  state('paused');
  nav.enable(false);
  player.stop();
  stream.paused = true;
  stopFrame();
  pauseMenu.showModal();
}

function resume(capture) {
  if (session !== 'paused') return;
  if (pauseMenu.open) pauseMenu.close();
  state('playing');
  nav.enable(true);
  canvas.focus({ preventScroll: true });
  if (capture && !coarse && root.dataset.touch !== 'true') nav.capture();
  activity();
}

function readout() {
  const y = integer.format(Math.round(player.y - EYE) || 0);
  const x = integer.format(Math.floor(player.x / WIDTH)), z = integer.format(Math.floor(player.z / WIDTH));
  const height = `${y} m`, position = `X ${x} / Z ${z}`;
  if ($('altitude').textContent !== height) $('altitude').textContent = height;
  if ($('position').textContent !== position) $('position').textContent = position;
}

function wake() {
  if (!frame && !skipped && !document.hidden && inPage && (session === 'playing' || session === 'loading')) {
    frame = requestAnimationFrame(tick);
  }
}

function tick(now) {
  frame = 0;
  if (!stream || skipped || document.hidden || !inPage) { last = 0; return; }
  const dt = last ? Math.min((now - last) * .001, .075) : 1 / 60;
  last = now;
  try {
    stream.focus(player ?? start);
    const rest = stream.pump();
    if (session === 'loading') {
      const center = land.chunks.get(districtAt(start));
      if (!center?.detail || land.chunks.size < 5) { last = 0; if (rest) wake(); return; }
      const { x, y, z } = center.spawn;
      player = new Explorer(land, { ...start, x, y: y + EYE, z }, walkRules);
      view.pose(player.x, player.y, player.z, player.yaw, player.pitch);
      view.draw(dt, false);
      state('playing');
      writeStatus('');
      nav.enable(true);
      canvas.focus({ preventScroll: true });
      setMode();
    }
    if (session !== 'playing') return;
    nav.flushLook();
    const axes = nav.axes();
    const vertical = player.fly ? lift.axis() : 0;
    player.update(dt, { ...axes, vertical });
    if (player.recovered) tell(words.returned);
    view.pose(player.cameraX, player.cameraY, player.cameraZ, player.yaw, player.pitch);
    const moving = player.moving() || axes.side || axes.forward || vertical || axes.turn || axes.tilt;
    view.draw(dt, moving);
    readout();
    if (rest || moving) wake();
    else last = 0;
  } catch (error) { fail(words.error, error); }
}

function activity() {
  if (!stream) return;
  stream.paused = skipped || document.hidden || !inPage || session === 'paused';
  if (stream.paused) stopFrame();
  else wake();
}

const seed = cleanSeed(new URLSearchParams(location.search).get('seed'));
input.value = seed;
if (new URLSearchParams(location.search).has('seed')) syncSeed(seed);
$('seed-form').addEventListener('submit', event => { event.preventDefault(); void openCastle(cleanSeed(input.value)); });
$('shuffle').addEventListener('click', () => {
  const word = crypto.getRandomValues(new Uint32Array(2));
  syncSeed(`${word[0].toString(36)}-${word[1].toString(36)}`);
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
document.addEventListener('visibilitychange', () => { if (document.hidden && session === 'playing') pause(); activity(); });
window.addEventListener('pagehide', event => {
  inPage = false;
  if (event.persisted) { if (session === 'playing') pause(); activity(); }
  else clearWorld();
});
window.addEventListener('pageshow', () => { inPage = true; activity(); });

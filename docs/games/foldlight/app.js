import { DIRECTIONS, LEVEL, SIZE, TILE, WIDTH, bandAt, coord } from './grid.js';
import { EYE, Explorer, Land } from './spatial.js';
import { DistrictStream } from './district-stream.js';
import { navigation } from './navigation.js';
import { PlanMap } from './plan-map.js';

const $ = id => document.getElementById(id);
const stage = $('game'), canvas = $('city'), seedForm = $('seed-form');
const words = JSON.parse($('words').textContent);
const coarsePointer = matchMedia('(pointer: coarse)');
const startButton = $('start-game'), pauseMenu = $('pause-menu'), playHud = $('play-hud');
const toggleView = $('toggle-view');
const walkView = $('pause-view-walk'), flyView = $('pause-view-fly');
const normalizeSeed = value => (value || '').trim().slice(0, 48) || 'sun-court';
const seed = normalizeSeed(new URL(location.href).searchParams.get('seed'));
const land = new Land(), mapLayer = $('map-layer');
const plan = new PlanMap($('map'), words.dirs[0], mapLayer, words.planFollow);
const hint = $('control-hint');
const districtLabel = $('district'), altitudeLabel = $('altitude'), bearingLabel = $('bearing-value');
const HUD_PERIOD = 65;
const ORIGIN = coord(0, 0);
const districtAt = ({ x, y, z }) => coord(Math.floor(x / WIDTH), Math.floor(z / WIDTH), bandAt(y - EYE + .0001));
let view, stream, explorer, start, overlook, walkAnchor, flightOrigin;
let state = 'loading', session = 'title', frame = 0, last = 0, hintTimer = 0;
let hudPending = true, lastHud = -Infinity, hudTimer = 0, lastPointerType = '';

function wake() {
  if (!frame && !document.hidden && state !== 'error') frame = requestAnimationFrame(tick);
}

function status(next, message = '') {
  state = next;
  stage.dataset.state = next;
  $('status').textContent = message;
  $('retry').hidden = next !== 'error';
  startButton.disabled = next !== 'ready';
  input.menu(next === 'ready' && session !== 'playing');
}

function setSession(next) {
  session = next;
  stage.dataset.session = next;
  playHud.inert = next !== 'playing';
  input.menu(state === 'ready' && next !== 'playing');
  input.enable(next === 'playing');
  stream?.setPaused(next === 'paused');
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
  view?.dispose();
  const cover = $('cover');
  if (cover?.dataset.src) cover.src = cover.dataset.src;
}

function mode() {
  const fly = explorer.fly;
  stage.dataset.mode = fly ? 'fly' : 'walk';
  toggleView.setAttribute('aria-pressed', String(fly));
  walkView.checked = !fly;
  flyView.checked = fly;
}

function showHint(message) {
  clearTimeout(hintTimer);
  hint.textContent = message;
  if (message) hintTimer = setTimeout(() => { hint.textContent = ''; }, 4500);
}

function savedWalkPose() {
  if (!walkAnchor) return start;
  const { x, y, z } = walkAnchor;
  if (land.clear(x, y - EYE, z)) return walkAnchor;
  const step = land.insetLanding(x, y - EYE, z);
  return step ? { ...walkAnchor, ...step } : start;
}

function switchMode(fly) {
  if (state !== 'ready' || session === 'title' || explorer.fly === fly) return;
  const { x, y, z, yaw, pitch, footY } = explorer;
  let message = '';
  if (fly) {
    const stand = explorer.grounded && land.clear(x, footY, z);
    walkAnchor = start;
    if (stand) walkAnchor = { x, y: footY + EYE, z, yaw, pitch, fly: false };
    else if (explorer.safeY !== undefined) {
      const safe = land.safeFloor(explorer.safeX, explorer.safeY, explorer.safeZ);
      if (safe !== undefined) walkAnchor = { x: explorer.safeX, y: safe + EYE, z: explorer.safeZ, yaw, pitch, fly: false };
    }
    flightOrigin = { x, y: footY < -LEVEL * 3 ? footY + 1.9 : Math.max(29, footY + 12), z };
    stream.setPins(ORIGIN, districtAt(walkAnchor));
    explorer.place({ ...flightOrigin, yaw, pitch: -1.05, fly: true });
  } else {
    stream.setPins(ORIGIN);
    const sameSpot = flightOrigin && Math.abs(y - flightOrigin.y) < .5 && Math.hypot(x - flightOrigin.x, z - flightOrigin.z) < .5;
    if (sameSpot) explorer.place(savedWalkPose());
    else {
      const landing = land.landing(x, z, y - EYE);
      if (landing) explorer.place({ ...landing, fly: false, pitch: Math.max(-.36, pitch) });
      else { explorer.place(savedWalkPose()); message = words.noLanding; }
    }
  }
  input.clear();
  mode();
  if (session === 'playing') {
    showHint(message);
    canvas.focus({ preventScroll: true });
  } else {
    // Preview the selected pose without closing the modal or reacquiring the mouse.
    $('pause-view-status').textContent = message;
    plan.layerAt(land, explorer);
  }
  refreshHud();
  wake();
}

function play(event, reset = false) {
  if (state !== 'ready' || session === 'playing') return;
  if (session === 'title' || reset) {
    walkAnchor = flightOrigin = undefined;
    stream.setPins(ORIGIN);
    explorer.place(start);
    mapLayer.value = '';
    mode();
  }
  setSession('playing');
  if (pauseMenu.open) pauseMenu.close();
  canvas.focus({ preventScroll: true });
  // Pointer Lock needs the trusted Start/Resume gesture, not a later load or render callback.
  const pointer = event?.detail ? lastPointerType || event.pointerType : event?.pointerType;
  if (event?.isTrusted && (pointer === 'mouse' || (!pointer && !coarsePointer.matches))) input.capture();
  last = 0;
  refreshHud();
  wake();
}

function pause() {
  if (session !== 'playing') return;
  setSession('paused');
  showHint('');
  plan.layerAt(land, explorer);
  $('pause-view-status').textContent = '';
  pauseMenu.showModal();
  last = 0;
  clearTimeout(hudTimer);
  hudTimer = 0;
}

function title() {
  setSession('title');
  pauseMenu.close();
  stream.setPins(ORIGIN);
  explorer.place(overlook);
  mode();
  startButton.focus({ preventScroll: true });
  wake();
}

const input = navigation(canvas, $('stick'), Object.fromEntries(['jump', 'crouch', 'sprint', 'rise', 'sink'].map(id => [id, $(id)])), {
  wake,
  toggle: () => switchMode(!explorer.fly),
  look(dx, dy) { if (session === 'playing') explorer.look(dx, dy); },
  pause,
  menu: () => play(),
  touch: () => { stage.dataset.touch = 'true'; },
  cancel() { explorer?.stop(); },
  lockError() { showHint(words.mouseFallback); },
  lock(value) {
    stage.dataset.locked = String(value);
    syncViewButton();
    if (value) showHint('');
  },
});

function streetPose(chunk) {
  const { y, yaw } = chunk.spawn;
  const x = chunk.cx * WIDTH + chunk.spawn.x, z = chunk.cz * WIDTH + chunk.spawn.z;
  const point = land.landing(x, z, y) || { x, y: y + EYE, z };
  const slots = chunk.map.get(Math.round(y / LEVEL));
  const row = Math.floor(chunk.spawn.z / TILE), column = Math.floor(chunk.spawn.x / TILE);
  let heading = yaw, best = -Infinity;
  for (const [dir, [dx, dz]] of DIRECTIONS.entries()) {
    const facing = -dir * Math.PI / 2;
    let score = .8 * Math.cos(facing - yaw), reach = 0;
    for (let step = 0; step < 5; step++) {
      const u = column + dx * step, v = row + dz * step;
      if (u < 0 || u >= SIZE || v < 0 || v >= SIZE) break;
      const tile = slots?.[v * SIZE + u];
      if (!(tile?.ports & (1 << dir))) break;
      score += tile.kind === 'court' ? 1.4 : 1;
      reach++;
    }
    if (reach && score > best) { best = score; heading = facing; }
  }
  return { ...point, yaw: heading, pitch: .025, fly: false };
}

function initialize(origin) {
  start = streetPose(origin);
  const { x, y, z } = origin.focus ?? { x: 3, y: 1, z: 3 };
  const frameCoordinate = tile => Math.min(WIDTH * .55, Math.max(WIDTH * .34, (tile + .5) * TILE));
  const tx = frameCoordinate(x), tz = frameCoordinate(z), ty = y * LEVEL * .85;
  const px = tx + WIDTH * .38, pz = tz + WIDTH * .40;
  const py = Math.max(32, Math.max(...origin.map.keys()) * LEVEL + 11.5);
  overlook = { x: px, y: py, z: pz, yaw: Math.atan2(px - tx, pz - tz),
    pitch: Math.atan2(ty - py, Math.hypot(px - tx, pz - tz)) - (view.camera.aspect < .8 ? .17 : .04), fly: true };
  explorer = new Explorer(land, overlook);
  mode();
}

function refreshHud() {
  hudPending = true;
  lastHud = -Infinity;
}

function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function hud(now, moving) {
  const wait = HUD_PERIOD - (now - lastHud);
  if (wait > 0) {
    if (!moving && !hudTimer) hudTimer = setTimeout(() => { hudTimer = 0; wake(); }, wait + 1);
    return;
  }
  clearTimeout(hudTimer);
  hudTimer = 0;
  hudPending = false;
  lastHud = now;
  const chunk = land.at(explorer.x, explorer.z, explorer.fly ? explorer.y : explorer.footY), mark = chunk?.landmarkCell;
  const bearing = ((Math.round(-explorer.yaw * 180 / Math.PI) % 360) + 360) % 360;
  const level = Math.round(explorer.footY / LEVEL);
  const near = mark && Math.hypot(explorer.x - (chunk.cx * WIDTH + (mark.x + .5) * TILE),
    explorer.z - (chunk.cz * WIDTH + (mark.z + .5) * TILE)) < 22 && (explorer.fly || Math.abs(mark.y - level) <= 1);
  const locationLabel = (near && words.landmarks[chunk.landmarkId]) ||
    (chunk?.cy ? words.strata[chunk.cy > 0 ? 'high' : 'low'] : words.styles[chunk?.style]) || '';
  const heightLabel = explorer.fly ? `${Math.round(explorer.y)} m` :
    (level === 0 ? words.levels.street : `${level < 0 ? words.levels.below : words.levels.above}${Math.abs(level) > 1 ? ` ${Math.abs(level)}` : ''}`);
  text(districtLabel, locationLabel);
  text(altitudeLabel, heightLabel);
  text(bearingLabel, `${words.dirs[Math.round(bearing / 45) % 8]} ${bearing.toString().padStart(3, '0')}\u00b0`);
  plan.draw(land, explorer);
}

function streamMotion(axes) {
  const { yaw, vx, vy, vz, fly } = explorer;
  // Follow feet in Walk so a landing is retained while the camera crosses its datum.
  const y = fly ? explorer.y : explorer.footY;
  const lift = fly && axes?.vertical ? axes.vertical * (axes.run ? 16 : 8.5) : vy;
  if (!axes || (!axes.side && !axes.forward)) return { yaw, vx, vy: lift, vz, y };
  // Intent leads actual velocity on a reversal or when a district edge blocks walking.
  const speed = (fly ? (axes.run ? 27 : 13) : axes.run ? 7 : 4) / Math.max(1, Math.hypot(axes.side, axes.forward));
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { yaw, y, vy: lift, vx: (axes.side * cos - axes.forward * sin) * speed, vz: (-axes.forward * cos - axes.side * sin) * speed };
}

function tick(now) {
  frame = 0;
  if (!view || !stream || document.hidden || state === 'error') return;
  const dt = last ? Math.min(.075, Math.max(0, (now - last) / 1000)) : 1 / 120;
  last = now;
  try {
    const booting = !explorer;
    if (booting) {
      stream.pump();
      const origin = land.chunks.get(ORIGIN);
      if (!origin?.detail) { last = 0; return; }
      initialize(origin);
    }
    const playing = session === 'playing';
    let moving = false, axes;
    if (playing) {
      input.flushLook();
      axes = input.axes(explorer.fly);
      explorer.update(dt, axes);
      if (explorer.recovered) { input.clear(); axes = undefined; }
      else moving = Boolean(axes.side || axes.forward || axes.vertical || axes.turn || axes.tilt || explorer.moving());
    }
    if (session !== 'paused') {
      stream.focus(explorer.x, explorer.z, streamMotion(axes));
      // Publish against the current pose, not the previous frame or old teleport target.
      if (!booting) {
        const collisionRevision = land.revision;
        stream.pump();
        if (playing && explorer.pending && land.revision !== collisionRevision) wake();
      }
    }
    const { cameraX: x, cameraY: y, cameraZ: z, yaw, pitch } = explorer;
    view.pose({ x, y, z, yaw, pitch });
    hudPending ||= view.dirty;
    view.draw(now);
    if (state === 'loading') status('ready');
    if (playing && hudPending) hud(now, moving);
    if (moving || view.dirty) wake();
    if (!frame) last = 0;
  } catch (error) {
    fail(error);
  }
}

async function boot() {
  status('loading', words.status.loading);
  try {
    const coarse = coarsePointer.matches;
    stream = new DistrictStream(seed, land, null, () => { if (view && session !== 'paused') wake(); }, fail, coarse);
    stream.setPins(ORIGIN);
    stream.focus(WIDTH * .5, WIDTH * .5);
    stream.pump();
    const { CityView } = await import('./city-render.min.js');
    if (state === 'error') return;
    try { view = new CityView(canvas, coarse); }
    catch (error) { fail(error, words.status.unsupported); return; }
    stream.view = view;
    wake();
  } catch (error) {
    fail(error);
  }
}

function syncViewButton() {
  toggleView.disabled = stage.dataset.locked === 'true' && stage.dataset.touch === 'false';
}

function touchLayout() {
  stage.dataset.touch = String(coarsePointer.matches || lastPointerType === 'touch');
  syncViewButton();
}
touchLayout();
coarsePointer.addEventListener('change', touchLayout);
stage.addEventListener('pointerdown', event => { lastPointerType = event.pointerType; touchLayout(); }, true);
startButton.addEventListener('click', play);
$('resume-game').addEventListener('click', play);
$('reset-position').addEventListener('click', event => play(event, true));
$('return-menu').addEventListener('click', title);
$('pause-game').addEventListener('click', pause);
toggleView.addEventListener('click', () => switchMode(!explorer.fly));
walkView.addEventListener('change', () => switchMode(false));
flyView.addEventListener('change', () => switchMode(true));
// Stay paused until Resume supplies the activation needed to recapture the mouse.
pauseMenu.addEventListener('cancel', event => event.preventDefault());
$('retry').addEventListener('click', () => location.reload());
const search = new URLSearchParams(location.search);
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
  frame = last = 0;
}
document.addEventListener('visibilitychange', () => document.hidden ? suspend() : wake());
window.addEventListener('blur', suspend);
window.addEventListener('focus', wake);
window.addEventListener('pageshow', wake);
window.addEventListener('pagehide', event => {
  suspend();
  if (!event.persisted) { stream?.dispose(); view?.dispose(); }
});
const shortcutBar = document.querySelector('.shortcut-bar');
const resizeObserver = new ResizeObserver(entries => {
  for (const { target, borderBoxSize } of entries) {
    if (target === shortcutBar) {
      const height = borderBoxSize?.[0]?.blockSize ?? shortcutBar.offsetHeight;
      stage.style.setProperty('--shortcut-height', `${height}px`);
    } else if (view && state !== 'error') { view.resize(); wake(); }
  }
});
resizeObserver.observe(canvas);
// Match the CSS feature guard; older engines need the measured shortcut height.
if (!CSS.supports('(container-type: size) and (block-size: 1cqb) and (block-size: 1dvh)')) {
  resizeObserver.observe(shortcutBar, { box: 'border-box' });
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  fail(new Error('WebGL context lost'), words.status.lost);
});
// Paint the title controls before importing the renderer and starting world generation.
requestAnimationFrame(() => { setTimeout(boot, 0); });

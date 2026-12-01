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
const atlas = $('stage-atlas'), mapButton = $('toggle-map'), debugOutput = $('game-debug');
const meshInspection = $('inspect-mesh');
const normalizeSeed = value => (value || '').trim().slice(0, 48) || '0';
const search = new URLSearchParams(location.search);
const seed = normalizeSeed(search.get('seed'));
const release = new URL(import.meta.url).search;
const debug = search.get('debug') === '1';
const land = new Land(), mapLayer = $('map-layer');
const plan = new PlanMap($('map'), words.dirs[0], mapLayer, words.planFollow);
const hint = $('control-hint');
const altitudeLabel = $('altitude'), bearingLabel = $('bearing-value');
const HUD_PERIOD = 85;
const ORIGIN = coord(0, 0);
let view, stream, explorer, start;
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
  if (state !== 'ready' || session === 'playing') return;
  if (session === 'title' || reset) {
    explorer.place(start);
    mapLayer.value = '';
    setMap(false);
  }
  setSession('playing');
  if (pauseMenu.open) pauseMenu.close();
  canvas.focus({ preventScroll: true });
  // Pointer lock relies on the trusted Start/Resume gesture.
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
  pauseMenu.showModal();
  last = 0;
  clearTimeout(hudTimer);
  hudTimer = 0;
}

function title() {
  setSession('title');
  pauseMenu.close();
  explorer.place(start);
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
  return { ...point, yaw: heading, pitch: .025 };
}

function refreshHud() {
  hudPending = true;
  lastHud = -Infinity;
}

function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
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
    const solve = chunk?.solve, r = view.renderer.info.render;
    text(debugOutput, `${Math.floor(x / WIDTH)}, ${cy}, ${Math.floor(z / WIDTH)} | ${x.toFixed(2)}, ${footY.toFixed(2)}, ${z.toFixed(2)}\n` +
      `chunks ${land.chunks.size} | jobs ${stream.inFlight.size} | ${r.calls} draws | ${r.triangles.toLocaleString()} tris\n` +
      `WFC ${solve ? `${solve.maxDomain} options / ${solve.observations} choices / ${solve.fallback ?? 'ok'}` : '-'}${explorer.pending ? ' | collision pending' : ''}`);
  }
}

function streamMotion(axes) {
  const { yaw, vx, vy, vz, footY: y } = explorer;
  if (!axes || (!axes.side && !axes.forward)) return { yaw, vx, vy, vz, y };
  // Intent leads actual velocity on reversals and when an unloaded edge blocks walking.
  const speed = (axes.run ? 7 : 4) / Math.max(1, Math.hypot(axes.side, axes.forward));
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { yaw, y, vy, vx: (axes.side * cos - axes.forward * sin) * speed, vz: (-axes.forward * cos - axes.side * sin) * speed };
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
      start = streetPose(origin);
      explorer = new Explorer(land, start);
    }
    const playing = session === 'playing';
    let moving = false, axes;
    if (playing) {
      input.flushLook();
      axes = input.axes();
      explorer.update(dt, axes);
      if (explorer.recovered) { input.clear(); axes = undefined; }
      else moving = Boolean(axes.side || axes.forward || axes.turn || axes.tilt || explorer.moving());
    }
    if (session !== 'paused') {
      stream.focus(explorer.x, explorer.z, streamMotion(axes));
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
    stream = new DistrictStream(seed, land, null, () => { if (view && session !== 'paused') wake(); }, fail, coarse, release);
    stream.setPins(ORIGIN);
    stream.focus(WIDTH * .5, WIDTH * .5);
    stream.pump();
    const { CityView } = await import(`./city-render.min.js${release}`);
    if (state === 'error') return;
    try { view = new CityView(canvas, coarse); }
    catch (error) { fail(error, words.status.unsupported); return; }
    view.setInspection(meshInspection.checked);
    stream.view = view;
    wake();
  } catch (error) {
    fail(error);
  }
}

function touchLayout() {
  stage.dataset.touch = String(coarsePointer.matches || lastPointerType === 'touch');
}
touchLayout();
if (debug) debugOutput.hidden = false;
coarsePointer.addEventListener('change', touchLayout);
stage.addEventListener('pointerdown', event => { lastPointerType = event.pointerType; touchLayout(); }, true);
startButton.addEventListener('click', play);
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
const resizeObserver = new ResizeObserver(() => {
  if (view && state !== 'error') { view.resize(); wake(); }
});
resizeObserver.observe(canvas);
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  fail(new Error('WebGL context lost'), words.status.lost);
});
// Paint title controls before importing WebGL and starting the worker.
requestAnimationFrame(() => { setTimeout(boot, 0); });

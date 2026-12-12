import { navigation } from '../shared/navigation.js';
import { gameStorage } from '../shared/game-storage.mjs';
import { Walker } from './walker.js';
import { PITCH } from './survey.js';
import { Radiance } from './radiance.js';
import shader from './transport.wgsl';
import { Soundscape, soundAvailable } from './soundscape.js';

const $ = id => document.getElementById(id);
const stage = $('game'), canvas = $('city'), menu = $('pause-menu'), start = $('start-game');
const words = JSON.parse($('words').textContent);
const search = new URLSearchParams(location.search);
const seed = search.get('seed')?.trim().slice(0, 48) || '0';
const prefs = gameStorage('strata-courts');
const resolution = $('resolution'), sound = new Soundscape(), footsteps = $('soundscape');
const explorer = new Walker(seed);
const input = navigation(canvas, $('stick'), {}, {
  wake, pause, menu: () => play(),
  look: (dx, dy) => explorer.look(dx * sensitivity, dy * sensitivity),
  lock: active => { stage.dataset.locked = String(active); },
}, { capturePointerEnd: true });
let view, context, worker, waiting = false, nextRegion;
let frame, last = 0, busy = 0, sensitivity, exposure, fov;
let session = 'title', state = 'loading';

$('seed').value = seed;
const guide = new URL($('manual').href);
for (const key of ['seed','no-pointer-lock']) if (search.has(key)) guide.searchParams.set(key,search.get(key));
$('manual').href = guide;
footsteps.checked = soundAvailable && prefs.get('footsteps', false) === true;
footsteps.disabled = !soundAvailable;
footsteps.onchange = () => prefs.set('footsteps', footsteps.checked);
explorer.onStep = soft => { if (footsteps.checked) sound.footstep(soft); };

function slider(id, suffix, update) {
  const control = $(id);
  const saved = prefs.get(id);
  if (Number.isFinite(saved)) control.valueAsNumber = saved;
  function apply() {
    const value = control.valueAsNumber;
    $(id + '-value').value = `${value}${suffix}`;
    update(value);
  }
  control.oninput = () => { apply(); prefs.set(id, control.valueAsNumber); wake(); };
  apply();
}
slider('sensitivity', '%', v => sensitivity = v / 100);
slider('fov', '°', v => fov = v);
slider('exposure', ' EV', v => exposure = .39 * 2 ** v);

// Fixed pixel dimensions at the current aspect ratio. Never depend on FPS,
// camera velocity, device class, or the number of completed light sweeps.
function resize() {
  if (!view) return;
  const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
  const max = view.device.limits.maxTextureDimension2D;
  const chosen = resolution.value || String(prefs.get('resolution', 'native'));
  resolution.replaceChildren();
  for (const key of ['native',360,480,540,640,720,800,900,960,1080,1200,1440,1600,1800,2160,2880,4320]) {
    const ratio = key === 'native' ? devicePixelRatio : key / Math.min(w, h);
    const width = Math.max(1, Math.round(w * ratio)), height = Math.max(1, Math.round(h * ratio));
    if (Math.max(width,height) > max) continue;
    const label = `${width} × ${height}`;
    const option = new Option(key === 'native' ? `${words.native} · ${label}` : label, key);
    option.dataset.width = width;
    option.dataset.height = height;
    option.selected = String(key) === chosen;
    resolution.add(option);
  }
  const {width,height} = resolution.selectedOptions[0].dataset;
  if (view.depth && canvas.width === +width && canvas.height === +height) return;
  canvas.width = +width;
  canvas.height = +height;
  view.resize(+width, +height);
  wake();
}
resolution.onchange = () => { prefs.set('resolution', resolution.value); resize(); };
new ResizeObserver(resize).observe(canvas);
window.addEventListener('resize', resize);
const full = $('fullscreen');
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen({navigationUI:'hide'});
  } catch { full.hidden = true; }
};
document.addEventListener('fullscreenchange', () => {
  full.textContent = document.fullscreenElement ? words.windowed : words.fullscreen;
  resize();
});

function play(event) {
  if (state !== 'ready' || session === 'playing') return;
  if (menu.open) menu.close();
  stage.dataset.session = session = 'playing';
  input.menu(false);
  input.enable(true);
  canvas.focus({preventScroll:true});
  if (event?.isTrusted && (event.pointerType === 'mouse' || (!event.pointerType && matchMedia('(pointer:fine)').matches))) input.capture();
  if (footsteps.checked) sound.enable();
  last = 0;
  wake();
}
function pause() {
  if (session !== 'playing') return;
  stage.dataset.session = session = 'paused';
  input.enable(false);
  input.menu(true);
  sound.pause();
  menu.showModal();
}
start.onclick = $('resume-game').onclick = play;
$('pause-game').onclick = pause;
menu.oncancel = event => { event.preventDefault(); play(event); };
$('retry').onclick = () => location.reload();
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => document.hidden ? pause() : wake());
window.addEventListener('pagehide', event => {
  pause();
  if (!event.persisted) dispose();
});
function dispose() {
  state = 'closed';
  input.enable(false);
  input.menu(false);
  worker?.terminate();
  sound.close();
  view?.device.destroy();
}
function fail(error) {
  if (state === 'closed' || state === 'error') return;
  if (menu.open) menu.close();
  dispose();
  stage.dataset.state = state = 'error';
  stage.dataset.session = session = 'title';
  start.disabled = true;
  $('failure').hidden = false;
  $('status').textContent = error.unavailable ? words.unsupported : words.failed;
  if (!error.unavailable) console.error('Strata Courts', error);
}

function requestRegion(i, j) {
  waiting = true;
  worker.postMessage({seed,i,j});
}
function wake() {
  if (!frame && state === 'ready' && !document.hidden) frame = requestAnimationFrame(tick);
}
function tick(now) {
  frame = null;
  if (state !== 'ready' || document.hidden) return;
  try {
    const dt = last ? Math.min(.1, (now-last)/1000) : 0;
    last = now;
    let moving = false;
    if (session === 'playing') {
      input.flushLook();
      const axes = input.axes();
      axes.turn *= sensitivity;
      axes.tilt *= sensitivity;
      moving = explorer.update(dt, axes);
      if (nextRegion) {
        view.install(nextRegion);
        nextRegion = null;
      }
      const installed = view.commit();
      if (installed) {
        explorer.rebase(installed.i, installed.j);
        waiting = false;
      }
      const shift = v => Math.abs(v) > .72 * PITCH ? Math.round(v/PITCH) : 0;
      const i = shift(explorer.x), j = shift(explorer.z);
      if (!waiting && (i || j)) requestRegion(explorer.i + i, explorer.j + j);
    }
    if (busy >= 2) { wake(); return; }
    const {device} = view;
    const cmd = device.createCommandEncoder();
    const refining = session !== 'paused' && view.advance(cmd);
    view.draw(cmd,context.getCurrentTexture(),{eye:explorer.eye,yaw:explorer.yaw,pitch:explorer.pitch,fov,exposure});
    device.queue.submit([cmd.finish()]);
    busy++;
    device.queue.onSubmittedWorkDone().then(() => busy--, fail);
    if (refining || moving) wake();
  } catch (error) { fail(error); }
}
async function boot() {
  const adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) throw Object.assign(Error('WebGPU'), {unavailable:true});
  worker = new Worker(new URL('district.worker.min.js' + new URL(import.meta.url).search, import.meta.url), {type:'module'});
  const origin = new Promise((resolve, reject) => {
    worker.onerror = worker.onmessageerror = reject;
    worker.onmessage = event => resolve(event.data);
    requestRegion(0,0);
  });
  const [region, device] = await Promise.all([origin, adapter.requestDevice()]);
  device.lost.then(fail);
  device.onuncapturederror = event => fail(event.error);
  const format = navigator.gpu.getPreferredCanvasFormat();
  context = canvas.getContext('webgpu');
  context.configure({device,format,alphaMode:'opaque'});
  view = new Radiance(device,format);
  await view.prepare(shader);
  worker.onerror = worker.onmessageerror = fail;
  worker.onmessage = event => { nextRegion = event.data; wake(); };
  waiting = false;
  resize();
  view.install(region);
  await view.prime();
  if (state !== 'loading') return;
  stage.dataset.state = state = 'ready';
  $('status').textContent = '';
  start.disabled = false;
  input.menu(true);
  wake();
}
boot().catch(fail);

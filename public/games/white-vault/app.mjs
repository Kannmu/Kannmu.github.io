import { navigation } from '../shared/navigation.js';
import { startPoint, walker, look, walk } from './walk.mjs';
import { renderer } from './view.mjs';
import { world, buildWorld } from './world.mjs';
import { acoustics } from './sound.mjs';

const canvas = document.querySelector('#vault');
const menu = document.querySelector('#access');
const volume = menu.querySelector('#volume'),
  sound = menu.querySelector('#sound');
const audio = acoustics(() => {
  menu.querySelector('#silent').hidden = false;
});
let player;
let releasedAt = -Infinity,
  retry;
let paused = false,
  failed = false,
  muted = false;
// The shared two-thumb input accepts a detached stick: no HUD, even on touch.
const stick = document.createElement('div');
stick.append(document.createElement('i'));
const input = navigation(
  canvas,
  stick,
  {},
  {
    wake() {},
    lock(active) {
      clearTimeout(retry);
      releasedAt = active ? -Infinity : performance.now();
    },
    lockError(error) {
      // Chromium rejects even a new click shortly after an Esc release.
      // Keep that gesture's intent for one retry, never a permission denial.
      const wait = releasedAt + 1350 - performance.now();
      if (error?.name !== 'SecurityError' || wait <= 0) return;
      releasedAt = -Infinity;
      retry = setTimeout(() => {
        if (!paused && !failed && document.activeElement === canvas && navigator.userActivation?.isActive)
          input.capture();
      }, wait);
    },
    look(x, y) {
      if (player) look(player, x, y);
    },
    pause,
    menu: resume,
    cancel() {
      clearTimeout(retry);
      if (player) player.vx = player.vz = 0;
    },
  },
  // Request standard lock directly. A rejected raw request also counts
  // towards the browser's limit on how often a page may lock the mouse.
  { unadjustedMovement: false },
);
function fail(error) {
  if (failed) return;
  failed = true;
  input.enable(false);
  input.menu(false);
  audio.pause();
  console.error(error);
  document.documentElement.classList.remove('running');
  document.documentElement.classList.add('failed');
  canvas.blur();
  if (!menu.open) menu.show();
}
function setVolume() {
  const enabled = !muted && Number(volume.value) > 0;
  sound.setAttribute('aria-checked', String(enabled));
  audio.volume(enabled ? Number(volume.value) / 100 : 0);
}
sound.onclick = () => {
  muted = sound.getAttribute('aria-checked') === 'true';
  if (!muted && !Number(volume.value)) volume.value = 65;
  setVolume();
};
volume.oninput = () => {
  muted = false;
  setVolume();
};
setVolume();
function pause() {
  if (paused || failed) return;
  paused = true;
  input.enable(false);
  input.menu(true);
  audio.pause();
  menu.showModal();
  menu.querySelector('#resume').focus({ preventScroll: true });
}
function resume(event) {
  if (failed) return;
  menu.close();
  paused = false;
  input.menu(false);
  input.enable(true);
  canvas.focus({ preventScroll: true });
  if (event?.type === 'click' && event.pointerType !== 'touch' && !event.sourceCapabilities?.firesTouchEvents)
    input.capture();
  audio.start();
}
menu.oncancel = (e) => {
  e.preventDefault();
  resume();
};
menu.querySelector('#resume').onclick = resume;
// Ask during the activating gesture, before drag recognition, audio or any
// await. A denied lock leaves the normal navigation drag handler in charge.
canvas.addEventListener(
  'pointerdown',
  (event) => {
    if (paused || failed) return;
    if (event.button === 0 && event.pointerType === 'mouse') input.capture();
    audio.start();
  },
  { capture: true },
);
canvas.addEventListener(
  'touchend',
  () => {
    if (!paused && !failed) audio.start();
  },
  { passive: true },
);
canvas.addEventListener(
  'touchstart',
  (event) => {
    if (event.touches.length >= 3) {
      event.preventDefault();
      pause();
    }
  },
  { passive: false },
);
canvas.addEventListener('keydown', (event) => {
  if (event.code === 'Tab') {
    event.preventDefault();
    pause();
  } else if (!event.repeat && !paused && !failed) audio.start();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('pagehide', pause);
async function start() {
  menu.close();
  document.documentElement.classList.add('running');
  input.enable(true);
  canvas.focus({ preventScroll: true });
  const ready = renderer(canvas, fail);
  const initial = world(startPoint.x, startPoint.z);
  player = walker(initial);
  const view = await ready;
  let scene = await view.build(initial);
  view.install(scene);
  let baking = false,
    clock = 0,
    last = performance.now();
  async function refresh() {
    baking = true;
    const rows = buildWorld(player.x, player.z);
    let step;
    do {
      await new Promise(requestAnimationFrame);
      if (failed) return;
      step = rows.next();
    } while (!step.done);
    const next = await view.build(step.value);
    if (failed) return;
    view.install(next);
    scene = next;
    baking = false;
  }
  function frame(now) {
    if (failed) return;
    const dt = Math.max(0, Math.min(0.08, (now - last) * 0.001));
    last = now;
    if (!paused) {
      input.flushLook();
      clock += dt;
      const { f } = scene;
      const step = walk(player, f, input.axes(), dt);
      audio.update(player, f, step, dt);
      view.draw(player, clock, dt);
      if (!baking && Math.max(Math.abs(player.x - f.ox), Math.abs(player.z - f.oz)) > 14) refresh().catch(fail);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch(fail);

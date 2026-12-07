import { msg } from './i18n.js';

const dt = 1 / 60;
const tickMs = dt * 1000;
const keyboard = new Map(Object.entries({
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right',
  ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ArrowUp: 'lookUp', ArrowDown: 'lookDown',
  ShiftLeft: 'fast', ShiftRight: 'fast', Space: 'slow',
}));
const clamp = (x, max) => Math.max(-max, Math.min(max, x));

export function humanControls({ canvas, lockButton, crosshair, moveButtons, enabled, wake, advance, command, report }) {
  const keys = new Map();
  const pointers = new Map();
  const pulse = new Map();
  let drag = null;
  let yaw = 0, pitch = 0;
  let previous = null, bank = 0;
  const locked = () => document.pointerLockElement === canvas;
  const running = () => keys.size > 0 || pointers.size > 0 || pulse.size > 0 || Math.abs(yaw) > .0001 || Math.abs(pitch) > .0001;

  function clear({ release = false } = {}) {
    keys.clear(); pointers.clear(); pulse.clear();
    drag = null; yaw = pitch = bank = 0; previous = null;
    if (release && locked()) document.exitPointerLock();
  }
  function hold(target, key, action) {
    if (!running()) { previous = null; bank = 0; }
    target.set(key, action);
    pulse.set(action, 6);
    wake();
  }
  canvas.addEventListener('keydown', event => {
    if (!enabled() || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'KeyB') {
      event.preventDefault();
      if (!event.repeat) command({ type: 'PLACE_BEACON' });
    } else if (keyboard.has(event.code)) {
      event.preventDefault();
      if (!keys.has(event.code)) hold(keys, event.code, keyboard.get(event.code));
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  canvas.addEventListener('blur', () => clear({ release: true }));
  window.addEventListener('blur', () => clear({ release: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear({ release: true }); });

  function look(dx, dy) {
    // dx and dy are CSS pixels; consume bounded deltas over subsequent fixed ticks.
    yaw = clamp(yaw + dx * .15, 75);
    pitch = clamp(pitch - dy * .15, 50);
    wake();
  }
  canvas.addEventListener('pointerdown', event => {
    if (!enabled() || locked() || drag || event.button !== 0) return;
    canvas.focus();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!enabled() || drag?.id !== event.pointerId) return;
    look(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX; drag.y = event.clientY;
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => { if (drag?.id === event.pointerId) drag = null; });
  }
  document.addEventListener('mousemove', event => {
    if (enabled() && locked()) look(event.movementX, event.movementY);
  });
  lockButton.addEventListener('click', async () => {
    if (locked()) { document.exitPointerLock(); return; }
    if (!enabled()) return;
    if (!canvas.requestPointerLock) { report(msg('lockError')); return; }
    canvas.focus();
    try { await canvas.requestPointerLock(); } catch { report(msg('lockError')); }
  });
  document.addEventListener('pointerlockchange', () => {
    clear();
    lockButton.textContent = msg(locked() ? 'unlock' : 'lock');
    crosshair.hidden = !locked();
  });
  document.addEventListener('pointerlockerror', () => report(msg('lockError')));

  for (const button of moveButtons) {
    const action = button.dataset.move;
    button.addEventListener('pointerdown', event => {
      if (!enabled() || event.button !== 0) return;
      // Moving focus away from the viewport clears the former keyboard state.
      button.focus();
      button.setPointerCapture(event.pointerId);
      hold(pointers, event.pointerId, action);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(name, event => pointers.delete(event.pointerId));
    }
    button.addEventListener('click', event => {
      if (enabled() && event.detail === 0) { pulse.set(action, 6); wake(); }
    });
    button.addEventListener('contextmenu', event => event.preventDefault());
  }

  function sample() {
    const active = new Set([...keys.values(), ...pointers.values(), ...pulse.keys()]);
    for (const [action, ticks] of pulse) {
      if (ticks <= 1) pulse.delete(action); else pulse.set(action, ticks - 1);
    }
    const sign = (positive, negative) => Number(active.has(positive)) - Number(active.has(negative));
    const x = sign('right', 'left'), z = sign('forward', 'back');
    const speed = (active.has('slow') ? .8 : active.has('fast') ? 3.8 : 2.2) / Math.max(1, Math.hypot(x, z));
    const turn = clamp(yaw / dt + sign('turnRight', 'turnLeft') * 105, 240);
    const tilt = clamp(pitch / dt + sign('lookUp', 'lookDown') * 90, 180);
    yaw -= clamp(yaw, 240 * dt);
    pitch -= clamp(pitch, 180 * dt);
    return { type: 'VELOCITY', vx: speed * x, vz: speed * z, vyaw: turn, vpitch: tilt, dt };
  }
  // One fixed physics clock even on displays faster than 60 Hz. Never catch up a hidden tab.
  function tick(now) {
    if (!enabled() || !running()) { previous = null; bank = 0; return false; }
    bank += previous === null ? tickMs : Math.max(0, Math.min(4 * tickMs, now - previous));
    previous = now;
    while (bank + .00001 >= tickMs && enabled() && running()) {
      bank -= tickMs;
      const action = sample();
      if (action.vx || action.vz || action.vyaw || action.vpitch) advance(action);
    }
    return running();
  }
  return { tick, clear };
}

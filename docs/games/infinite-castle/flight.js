const upKeys = new Set(['KeyQ', 'Space']);
const downKeys = new Set(['KeyE', 'KeyC']);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (from, to, w) => Math.abs(from - to) < .02 ? to : from + (to - from) * w;

// Floating is a castle-specific mode. The shared Explorer still handles walking,
// ground contact, stairs, jumping and checkpoint recovery.
export class Glider {
  constructor({ x, y, z, yaw, pitch }) {
    Object.assign(this, { x, y, z, yaw, pitch, fly: true });
    this.stop();
  }
  stop() {
    this.vx = this.vy = this.vz = 0;
    this.cameraX = this.x; this.cameraY = this.y; this.cameraZ = this.z;
  }
  look(dx, dy) {
    this.yaw = (this.yaw - dx) % (2 * Math.PI);
    this.pitch = clamp(this.pitch - dy, -1.49, 1.49);
  }
  moving() { return Boolean(this.vx || this.vy || this.vz); }
  update(dt, axes) {
    this.look(axes.turn * dt * 2.45, -axes.tilt * dt * 1.95);
    const speed = (axes.run ? 28 : 13.5) / Math.max(1, Math.hypot(axes.side, axes.forward));
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), blend = 1 - Math.exp(-10 * dt);
    this.vx = smooth(this.vx, (axes.side * c - axes.forward * s) * speed, blend);
    this.vy = smooth(this.vy, axes.vertical * (axes.run ? 21 : 12), blend);
    this.vz = smooth(this.vz, (-axes.forward * c - axes.side * s) * speed, blend);
    this.cameraX = this.x += this.vx * dt;
    this.cameraY = this.y += this.vy * dt;
    this.cameraZ = this.z += this.vz * dt;
  }
}

export function liftControls(canvas, rise, sink, active, wake) {
  const keys = new Map(), touches = new Map();
  const doc = canvas.ownerDocument;
  doc.addEventListener('keydown', event => {
    if (!active() || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        doc.activeElement !== canvas && doc.pointerLockElement !== canvas) return;
    const dir = upKeys.has(event.code) ? 1 : downKeys.has(event.code) ? -1 : 0;
    if (!dir) return;
    event.preventDefault();
    keys.set(event.code, dir);
    wake();
  }, { capture: true });
  doc.addEventListener('keyup', event => { if (keys.delete(event.code)) wake(); });
  for (const [button, dir] of [[rise, 1], [sink, -1]]) {
    button.addEventListener('pointerdown', event => {
      if (!active() || event.button !== 0) return;
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch { /* The global end listener handles cancelled capture. */ }
      touches.set(event.pointerId, dir);
      wake();
    });
    button.addEventListener('lostpointercapture', event => { if (touches.delete(event.pointerId)) wake(); });
    button.addEventListener('keydown', event => {
      if (!active() || !['Space', 'Enter'].includes(event.code)) return;
      event.preventDefault();
      touches.set(button, dir);
      wake();
    });
    for (const name of ['keyup', 'blur']) button.addEventListener(name, () => { if (touches.delete(button)) wake(); });
  }
  for (const name of ['pointerup', 'pointercancel']) doc.addEventListener(name, event => { if (touches.delete(event.pointerId)) wake(); }, true);
  return {
    axis() {
      const directions = [...keys.values(), ...touches.values()];
      return Number(directions.includes(1)) - Number(directions.includes(-1));
    },
    clear() { keys.clear(); touches.clear(); },
  };
}

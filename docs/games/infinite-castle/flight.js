import { sweepLand } from './flight-contact.js';

const upKeys = new Set(['KeyQ', 'Space']);
const downKeys = new Set(['KeyE', 'KeyC']);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (from, to, w) => Math.abs(from - to) < .02 ? to : from + (to - from) * w;
const EPSILON = .00012;
const BODY_RADIUS = .38;

function traceResult(result, vertical = false) {
  if (typeof result === 'number') return { value: result, fraction: vertical ? undefined : result };
  if (!result || typeof result !== 'object') return { value: vertical ? Infinity : 1, fraction: vertical ? undefined : 1 };
  const fraction = result.fraction ?? result.t ?? result.time ?? result.hit;
  const value = result.edge ?? result.height ?? result.y ?? result.value ?? fraction;
  const normal = Array.isArray(result.normal) ? result.normal : result.normal &&
    [result.normal.x, result.normal.y, result.normal.z];
  return { value: value ?? (vertical ? Infinity : 1), fraction: fraction ?? (vertical ? undefined : 1), normal };
}

function isThreeDTrace(land) {
  const trace = land?.trace;
  return Boolean(land?.columns || land?.trace3D || land?.traceCapsule || land?.traceSphere || trace?.threeD ||
    trace?.dimensions >= 3 || trace?.shape === 'capsule');
}

function callTrace(land, x, y, z, dx, dy, dz, low, high, vertical = 0, radius = BODY_RADIUS, halfHeight = radius) {
  if (land?.columns) return sweepLand(land,[x,y,z],[dx,dy,dz],radius,halfHeight);
  const trace = land?.traceCapsule ?? land?.traceSphere ?? (typeof land?.trace3D === 'function' ? land.trace3D : land?.trace);
  if (typeof trace !== 'function') return { value: vertical ? (vertical > 0 ? Infinity : -Infinity) : 1, fraction: vertical ? undefined : 1 };
  if (isThreeDTrace(land)) {
    return traceResult(trace.call(land, x, y, z, dx, dy, dz, {
      type: halfHeight === radius ? 'sphere' : 'capsule', radius, halfHeight,
      low, high, vertical,
    }));
  }
  // The original Land contract is retained. The final metadata argument lets
  // newer Land implementations consume the full 3D sweep without changing the
  // seven positional arguments used by the streamed castle.
  return traceResult(trace.call(land, x, z, dx, dz, low, high, vertical, {
    type: halfHeight === radius ? 'sphere' : 'capsule', radius, halfHeight,
    x, y, z, dx, dy, dz,
  }), vertical !== 0);
}

function normalFor(land, x, y, z, dx, dy, dz, low, high, hit) {
  if (hit.normal?.length === 3) {
    const length = Math.hypot(...hit.normal);
    if (length > 1e-6) return hit.normal.map(value => value / length);
  }
  if (Math.abs(dy) > Math.hypot(dx, dz)) return [0, dy > 0 ? -1 : 1, 0];
  const axis = [];
  if (dx) {
    const probe = callTrace(land, x, y, z, Math.sign(dx) * .06, 0, 0, low, high);
    if (probe.fraction < 1 || probe.value === 0) axis.push([-Math.sign(dx), 0, 0]);
  }
  if (dz) {
    const probe = callTrace(land, x, y, z, 0, 0, Math.sign(dz) * .06, low, high);
    if (probe.fraction < 1 || probe.value === 0) axis.push([0, 0, -Math.sign(dz)]);
  }
  if (axis.length) {
    const nx = axis.reduce((sum, value) => sum + value[0], 0);
    const nz = axis.reduce((sum, value) => sum + value[2], 0);
    const length = Math.hypot(nx, nz) || 1;
    return [nx / length, 0, nz / length];
  }
  const length = Math.hypot(dx, dy, dz) || 1;
  return [-dx / length, -dy / length, -dz / length];
}

export function traceSphere(land, x, y, z, dx, dy, dz, options = {}) {
  const radius = options.radius ?? BODY_RADIUS, halfHeight = options.halfHeight ?? radius;
  const low = Math.min(y, y + dy) - halfHeight;
  const high = Math.max(y, y + dy) + halfHeight;
  const vertical = dy && !dx && !dz ? Math.sign(dy) : 0;
  const hit = callTrace(land, x, y, z, dx, dy, dz, low, high, vertical, radius, halfHeight);
  const legacyFraction = vertical && Number.isFinite(hit.value) ? (hit.value - y - vertical * halfHeight) / dy : 1;
  const fraction = clamp(hit.fraction ?? legacyFraction, 0, 1);
  return { fraction, normal: fraction < 1 ? normalFor(land, x, y, z, dx, dy, dz, low, high, hit) : null, hit: fraction < 1 };
}

function slide(displacement, normal) {
  const dot = displacement[0] * normal[0] + displacement[1] * normal[1] + displacement[2] * normal[2];
  if (dot >= 0) return displacement;
  return displacement.map((value, i) => value - normal[i] * dot);
}

// Floating is a castle-specific mode. The shared Explorer still handles walking,
// ground contact, stairs, jumping and checkpoint recovery.
export class Glider {
  constructor(pose = {}) {
    const source = pose ?? {};
    Object.assign(this, source, { fly: true });
    this.land = source.land ?? source.world?.land;
    this.radius = BODY_RADIUS;
    this.halfHeight = BODY_RADIUS;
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
  update(dt, axes = {}) {
    dt = clamp(dt, 0, .075);
    this.look((axes.turn || 0) * dt * 2.45, -(axes.tilt || 0) * dt * 1.95);
    const side = axes.side || 0, forward = axes.forward || 0;
    const speed = (axes.run ? 28 : 13.5) / Math.max(1, Math.hypot(side, forward));
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), blend = 1 - Math.exp(-10 * dt);
    this.vx = smooth(this.vx, (side * c - forward * s) * speed, blend);
    this.vy = smooth(this.vy, (axes.vertical || 0) * (axes.run ? 21 : 12), blend);
    this.vz = smooth(this.vz, (-forward * c - side * s) * speed, blend);
    this.move(this.vx * dt, this.vy * dt, this.vz * dt);
    this.cameraX = this.x; this.cameraY = this.y; this.cameraZ = this.z;
  }

  move(dx, dy, dz) {
    const land = this.land;
    if (!land?.trace && !isThreeDTrace(land)) {
      this.x += dx; this.y += dy; this.z += dz;
      return;
    }
    if (isThreeDTrace(land)) {
      this.moveThreeD(land, dx, dy, dz);
      return;
    }
    let px = this.x, pz = this.z, horizontal = [dx, 0, dz];
    for (let pass = 0; pass < 3; pass++) {
      const [mx, , mz] = horizontal;
      if (Math.hypot(mx, mz) < EPSILON) break;
      const low = Math.min(this.y, this.y + dy) - this.halfHeight;
      const high = Math.max(this.y, this.y + dy) + this.halfHeight;
      const hit = callTrace(land, px, this.y, pz, mx, 0, mz, low, high);
      const fraction = clamp(hit.fraction ?? 1, 0, 1);
      if (fraction >= 1) { px += mx; pz += mz; break; }
      const length = Math.hypot(mx, mz) || 1;
      const advance = Math.max(0, fraction - EPSILON / length);
      px += mx * advance; pz += mz * advance;
      const normal = normalFor(land, px, this.y, pz, mx, 0, mz, low, high, hit);
      horizontal = slide([mx * (1 - fraction), 0, mz * (1 - fraction)], normal);
    }
    this.x = px; this.z = pz;
    this.moveVertical(land, dy);
  }

  moveThreeD(land, dx, dy, dz) {
    let displacement = [dx, dy, dz];
    for (let pass = 0; pass < 3; pass++) {
      const [mx, my, mz] = displacement;
      if (Math.hypot(mx, my, mz) < EPSILON) break;
      const {fraction, normal} = traceSphere(land,this.x,this.y,this.z,mx,my,mz,{radius:this.radius,halfHeight:this.halfHeight});
      if (fraction >= 1) {
        this.x += mx; this.y += my; this.z += mz;
        break;
      }
      const length = Math.hypot(mx, my, mz) || 1;
      const advance = Math.max(0, fraction - EPSILON / length);
      this.x += mx * advance; this.y += my * advance; this.z += mz * advance;
      [this.vx,this.vy,this.vz] = slide([this.vx,this.vy,this.vz],normal);
      displacement = slide([mx * (1 - fraction), my * (1 - fraction), mz * (1 - fraction)], normal);
    }
  }

  moveVertical(land, dy) {
    if (Math.abs(dy) < EPSILON) return;
    const low = Math.min(this.y, this.y + dy) - this.halfHeight;
    const high = Math.max(this.y, this.y + dy) + this.halfHeight;
    const hit = callTrace(land, this.x, this.y, this.z, 0, dy, 0, low, high, dy > 0 ? 1 : -1);
    const edge = hit.value;
    if (!Number.isFinite(edge)) { this.y += dy; return; }
    if (dy > 0) {
      const target = this.y + dy;
      this.y = edge <= target + this.halfHeight ? edge - this.halfHeight - EPSILON : target;
    } else {
      const target = this.y + dy;
      this.y = edge >= target - this.halfHeight ? edge + this.halfHeight + EPSILON : target;
    }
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

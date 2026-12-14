import { court } from './world.mjs';
import { support, depth, trace } from './field.mjs';

const hall = court(0, 3);
export const startPoint = { x: hall.x, z: hall.z + hall.length + 6.2 };
export function walker(field) {
  const { x, z } = startPoint;
  // Start on a tread, not at an assumed elevation of the adjacent hall.
  const above = hall.level + 2.6;
  const hit = trace(field, [x, above, z], [0, -1, 0], 5, false);
  const y = hit && support(field, x, above - hit.t, z);
  if (y == null) throw Error('Missing footing');
  return { x, y, z, eye: y + 1.58, yaw: 0, pitch: 0.025, vx: 0, vz: 0 };
}
export function look(p, x, y) {
  p.yaw += x;
  p.pitch = Math.min(1.49, Math.max(-1.49, p.pitch - y));
}
function slide(p, f, dx, dz) {
  const y = support(f, p.x + dx, p.y, p.z + dz);
  if (y === null) return false;
  p.x += dx;
  p.z += dz;
  p.y = y;
  return true;
}
export function walk(p, f, axes, dt) {
  look(p, axes.turn * dt * 1.75, -axes.tilt * dt * 1.48);
  const { side, forward, run } = axes;
  const wet = depth(f, p.x, p.y, p.z);
  const speed = (run ? 4.95 : 2.68) / (Math.max(1, Math.hypot(side, forward)) * (1 + 0.96 * wet));
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    ease = 1 - Math.exp(-15 * dt);
  p.vx += ((s * forward + c * side) * speed - p.vx) * ease;
  p.vz += ((s * side - c * forward) * speed - p.vz) * ease;
  const count = Math.ceil((Math.hypot(p.vx, p.vz) * dt) / 0.052),
    x = p.x,
    z = p.z;
  for (let i = 0; i < count; i++) {
    const dx = (p.vx * dt) / count,
      dz = (p.vz * dt) / count;
    if (!slide(p, f, dx, dz)) {
      slide(p, f, dx, 0);
      slide(p, f, 0, dz);
    }
  }
  p.eye += (p.y + 1.58 - p.eye) * (1 - Math.exp(-12 * dt));
  return { distance: Math.hypot(p.x - x, p.z - z), wet: depth(f, p.x, p.y, p.z) };
}

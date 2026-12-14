const { abs, min, max, hypot, sin, cos } = Math;
const radius = 0.19;
export function walker() {
  return { i: 0, j: 0, x: 0, z: 24.5, foot: 0, eye: 1.59, yaw: 0, pitch: 0.095, vx: 0, vz: 0, fall: 0, distance: 0 };
}
export function immersion(room, p) {
  const pool = room.pools.find(({ x, X, z, Z }) => p.x >= x && p.x <= X && p.z >= z && p.z <= Z);
  return pool ? max(0, pool.level - p.foot) : 0;
}
export function look(p, x, y) {
  p.yaw += x;
  p.pitch = max(-1.49, min(1.49, p.pitch - y));
}
// A tile has many thin spandrels and treads, but a particular footfall
// usually overlaps fewer than ten of them. Build bins only on first use.
const bins = new WeakMap();
function nearby(solids, x, z) {
  let map = bins.get(solids);
  if (!map) {
    map = new Map();
    bins.set(solids, map);
    for (const box of solids) {
      const [l, r, , , f, n] = box;
      for (let i = Math.floor(l - radius); i <= r + radius; i++) {
        for (let j = Math.floor(f - radius); j <= n + radius; j++) {
          const k = i * 128 + j;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(box);
        }
      }
    }
  }
  return map.get(Math.floor(x) * 128 + Math.floor(z)) || [];
}
export function support(solids, x, z, foot) {
  let ground = -Infinity,
    ceiling = Infinity;
  for (const box of nearby(solids, x, z)) {
    const [l, r, b, t, f, n, c] = box;
    if (x < l - radius || x > r + radius || z < f - radius || z > n + radius) continue;
    if (c && (x - l - c) ** 2 + (z - f - c) ** 2 > (c + radius) ** 2) continue;
    if (t <= foot + 0.251) ground = max(t, ground);
    else ceiling = min(b, ceiling);
  }
  return ceiling - max(ground, foot) > 1.76 ? ground : -Infinity;
}
export function walk(p, input, seconds, get) {
  const { side, forward, turn, tilt, run } = input;
  look(p, turn * seconds * 2.13, -tilt * seconds * 1.72);
  const scale = (run ? 5.6 : 3.04) / max(1, hypot(side, forward));
  const c = cos(p.yaw),
    s = sin(p.yaw);
  let room = get(p.i, p.j);
  function move(x, z) {
    const i = p.i + Math.floor((x + 32) / 64),
      j = p.j + Math.floor((z + 32) / 64);
    x -= (i - p.i) * 64;
    z -= (j - p.j) * 64;
    const tile = get(i, j);
    if (!tile) return;
    const change = room.base - tile.base;
    const h = support(tile.solids, x, z, p.foot + change);
    if (h === -Infinity) return;
    p.distance += hypot(x - p.x + (i - p.i) * 64, z - p.z + (j - p.j) * 64);
    p.foot += change;
    p.eye += change;
    room = tile;
    p.i = i;
    p.j = j;
    p.x = x;
    p.z = z;
    if (h > p.foot) p.foot = h;
  }
  for (let rem = seconds; rem > 0; rem -= 1 / 90) {
    const dt = min(rem, 1 / 90),
      drag = 1 - Math.exp(-dt * 17);
    const speed = scale * (1 - 0.36 * min(1, immersion(room, p) * 1.4));
    p.vx += ((c * side + s * forward) * speed - p.vx) * drag;
    p.vz += ((s * side - c * forward) * speed - p.vz) * drag;
    if (abs(p.vx) > 0.001) move(p.x + p.vx * dt, p.z);
    if (abs(p.vz) > 0.001) move(p.x, p.z + p.vz * dt);
    const y = support(room.solids, p.x, p.z, p.foot);
    if (!Number.isFinite(y)) continue;
    p.fall += dt * 15;
    p.foot = max(y, p.foot - p.fall * dt);
    if (p.foot <= y) p.fall = 0;
    p.eye += (p.foot + 1.59 - p.eye) * (1 - Math.exp(-dt * 14));
  }
  return room;
}

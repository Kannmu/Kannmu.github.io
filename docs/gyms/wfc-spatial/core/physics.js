export const PLAYER_RADIUS = .22;
export const PLAYER_HEIGHT = 1.65;
export const EYE_HEIGHT = 1.56;
export const MAX_SUBSTEP = .05;
const EPS = 1e-8;
const PAD = 1e-5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const xyz = (x, y, z) => ({ x, y, z });
const sub = (a, b) => xyz(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => xyz(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const param = (a, d, t) => xyz(a.x + t * d.x, a.y + t * d.y, a.z + t * d.z);
const finite = n => Number.isFinite(n) ? n : 0;

function dynamicBox(obj) {
  if (Number.isFinite(obj.minX)) return { ...obj, dynamic: true };
  if (!Number.isFinite(obj.x) || !Number.isFinite(obj.y) || !Number.isFinite(obj.z)) return null;
  const r = Number.isFinite(obj.radius) && obj.radius > 0 ? obj.radius : .12;
  const h = Number.isFinite(obj.height) && obj.height > 0 ? obj.height : .38;
  return { minX: obj.x - r, maxX: obj.x + r, minY: obj.y, maxY: obj.y + h, minZ: obj.z - r, maxZ: obj.z + r,
    semantic: obj.semantic ?? 'beacon', instanceId: obj.instanceId ?? obj.id, cellId: obj.cellId ?? null, dynamic: true };
}

function segmentTriangle(origin, direction, a, b, c) {
  const e1 = sub(b, a), e2 = sub(c, a), p = cross(direction, e2), det = dot(e1, p);
  if (Math.abs(det) < EPS) return null;
  const s = sub(origin, a), u = dot(s, p) / det;
  if (u < -EPS || u > 1 + EPS) return null;
  const q = cross(s, e1), v = dot(direction, q) / det;
  if (v < -EPS || u + v > 1 + EPS) return null;
  const t = dot(e2, q) / det;
  return t > EPS && t <= 1 + EPS ? t : null;
}

const slabAxes = [['x', 'minX', 'maxX'], ['y', 'minY', 'maxY'], ['z', 'minZ', 'maxZ']];
function boxRay(origin, d, box) {
  let enter = -Infinity, exit = Infinity, entryAxis, exitAxis, entrySign, exitSign;
  for (const [axis, minKey, maxKey] of slabAxes) {
    const lo = box[minKey], hi = box[maxKey], v = d[axis], p = origin[axis];
    if (Math.abs(v) < EPS) { if (p < lo - EPS || p > hi + EPS) return null; continue; }
    let t0 = (lo - p) / v, t1 = (hi - p) / v, s = -1;
    if (t0 > t1) { const temp = t0; t0 = t1; t1 = temp; s = 1; }
    if (t0 > enter) { enter = t0; entryAxis = axis; entrySign = s; }
    if (t1 < exit) { exit = t1; exitAxis = axis; exitSign = -s; }
    if (exit < enter) return null;
  }
  const outside = enter > EPS;
  const t = outside ? enter : exit;
  if (!(t > EPS && t <= 1 + EPS)) return null;
  const normal = xyz(0, 0, 0);
  normal[outside ? entryAxis : exitAxis] = outside ? entrySign : exitSign;
  return {t, normal};
}

export function raycast(world, from, to, beacons = []) {
  if (![from?.x, from?.y, from?.z, to?.x, to?.y, to?.z].every(Number.isFinite)) return null;
  const d = sub(to, from), length = Math.hypot(d.x, d.y, d.z);
  if (length < EPS) return null;
  let hit = null;
  function record(t, normal, item) {
    if (t === null || (hit && (t > hit.t + EPS || Math.abs(t - hit.t) <= EPS && String(item.instanceId) >= String(hit.instanceId)))) return;
    hit = { t: Math.min(1, t), point: param(from, d, Math.min(1, t)), distance: Math.min(1, t) * length,
      normal, instanceId: item.instanceId ?? null, cellId: item.cellId ?? null, semantic: item.semantic ?? item.kind };
  }
  const fast = Boolean(world.rayBuckets);
  const indexes = fast ? world.rayBuckets(from, to) : [[0, world.queryGeometry ? world.queryGeometry(from, to) : world.geometry]];
  const minY = Math.min(from.y, to.y), maxY = Math.max(from.y, to.y);
  const minX = Math.min(from.x, to.x), maxX = Math.max(from.x, to.x), minZ = Math.min(from.z, to.z), maxZ = Math.max(from.z, to.z);
  const inside = item => !(item.maxX < minX - EPS || item.minX > maxX + EPS || item.maxZ < minZ - EPS || item.minZ > maxZ + EPS || item.minY > maxY + EPS || item.maxY < minY - EPS);
  for (const [enter, index] of indexes) {
    if (hit && enter > hit.t + EPS) break;
    if (fast) for (const b of index.blockers) if (inside(b)) {
      const result = boxRay(from, d, b);
      if (result) record(result.t, result.normal, b);
    }
    for (const surface of index.surfaces) {
      if (fast && surface.box || !inside(surface)) continue;
      const vertices = surface.vertices;
      for (let i = 1; i < vertices.length - 1; i++) {
        const t = segmentTriangle(from, d, vertices[0], vertices[i], vertices[i + 1]);
        if (t !== null) {
          const n = surface.normal ?? cross(sub(vertices[i], vertices[0]), sub(vertices[i + 1], vertices[0]));
          record(t, dot(n, d) > 0 ? xyz(-n.x, -n.y, -n.z) : n, surface);
        }
      }
    }
  }
  for (const obj of beacons) {
    const b = Number.isFinite(obj.minX) ? obj : dynamicBox(obj);
    if (!b || !inside(b)) continue;
    const result = boxRay(from, d, b);
    if (result) record(result.t, result.normal, b);
  }
  return hit;
}

export function lineOfSight(world, from, to, beacons = []) {
  const hit = raycast(world, from, to, beacons);
  return !hit || hit.t >= 1 - EPS;
}

// Horizontal sweep of the circular chassis against the rounded Minkowski sum of a box.
// Side and corner hits are solved analytically; even a sub-millimeter obstacle cannot be skipped.
function circleSweep(p, dx, dz, box) {
  const r = PLAYER_RADIUS;
  const { minX, maxX, minZ, maxZ } = box;
  let best = null;
  const visit = (t, nx, nz) => {
    if (t < -EPS || t > 1 + EPS || dx * nx + dz * nz >= -EPS || (best && t >= best.t)) return;
    best = { t: clamp(t, 0, 1), nx, nz, box };
  };
  const vx = p.x - clamp(p.x, minX, maxX), vz = p.z - clamp(p.z, minZ, maxZ);
  const overlap = Math.hypot(vx, vz);
  if (overlap < r - EPS) {
    if (overlap > EPS) visit(0, vx / overlap, vz / overlap);
    else {
      const sides = [[p.x - minX, -1, 0], [maxX - p.x, 1, 0], [p.z - minZ, 0, -1], [maxZ - p.z, 0, 1]];
      if (!box.dynamic) { sides.sort((a, b) => a[0] - b[0]); visit(0, sides[0][1], sides[0][2]); }
      // Inside a just-placed dynamic object, any outgoing segment can leave it.
    }
    return best;
  }
  if (Math.abs(dx) > EPS) for (const [edge, normal] of [[minX - r, -1], [maxX + r, 1]]) {
    const t = (edge - p.x) / dx, z = p.z + t * dz;
    if (z >= minZ - EPS && z <= maxZ + EPS) visit(t, normal, 0);
  }
  if (Math.abs(dz) > EPS) for (const [edge, normal] of [[minZ - r, -1], [maxZ + r, 1]]) {
    const t = (edge - p.z) / dz, x = p.x + t * dx;
    if (x >= minX - EPS && x <= maxX + EPS) visit(t, 0, normal);
  }
  const a = dx * dx + dz * dz;
  for (const [x, sx] of [[minX, -1], [maxX, 1]]) for (const [z, sz] of [[minZ, -1], [maxZ, 1]]) {
    const xx = p.x - x, zz = p.z - z, b = 2 * (xx * dx + zz * dz), c = xx * xx + zz * zz - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0 || a < EPS * EPS) continue;
    const t = (-b - Math.sqrt(disc)) / (2 * a), nx = (xx + dx * t) / r, nz = (zz + dz * t) / r;
    if (nx * sx >= -EPS && nz * sz >= -EPS) visit(t, nx, nz);
  }
  return best;
}

function supported(world, p, x, z, maxStep) {
  const support = world.supportAt(x, z, p.y, p.cellId);
  return support && Math.abs(support.y - p.y) <= maxStep * .92 + .005 ? support : null;
}

function edgeHit(world, p, dx, dz, length) {
  if (supported(world, p, p.x + dx, p.z + dz, length)) return null;
  let lo = 0, hi = 1;
  for (let i = 0; i < 17; i++) {
    const t = (lo + hi) / 2;
    if (supported(world, p, p.x + t * dx, p.z + t * dz, t * length)) lo = t;
    else hi = t;
  }
  const x = p.x + hi * dx, z = p.z + hi * dz;
  const xStill = supported(world, p, x - Math.sign(dx) * .001, z, length);
  const zStill = supported(world, p, x, z - Math.sign(dz) * .001, length);
  const nx = xStill && !zStill ? -Math.sign(dx) : zStill && !xStill ? 0 : -dx / length;
  const nz = zStill && !xStill ? -Math.sign(dz) : xStill && !zStill ? 0 : -dz / length;
  return { t: lo, nx, nz, box: null };
}

export function move(world, pose, { distance = 0, strafe = 0, slide = false, beacons = [], onSample } = {}) {
  const yaw = finite(pose.yaw) * Math.PI / 180;
  const forward = finite(distance), lateral = finite(strafe), requested = Math.hypot(forward, lateral);
  let dx = Math.sin(yaw) * forward + Math.cos(yaw) * lateral;
  let dz = -Math.cos(yaw) * forward + Math.sin(yaw) * lateral;
  world.ensureAround(pose);
  const start = world.supportAt(pose.x, pose.z, pose.y);
  let p = { x: pose.x, y: start?.y ?? pose.y, z: pose.z, floor: start?.floor ?? pose.floor, cellId: start?.cellId ?? null };
  const kinematics = { requested_dist: requested, actual_dist: 0, collided: false, collision_normal: null, collision_point: null,
    floor_changed: false, entered_cells: [] };
  const dynamic = Array.from(beacons, dynamicBox).filter(Boolean);
  let travel3d = 0, contacts = 0;
  const blockers = world.queryGeometry(p, { x: p.x + dx, z: p.z + dz }, PLAYER_RADIUS + PAD).blockers.concat(dynamic);
  // Steps only establish the current supporting plane and height. Collidable objects use the exact
  // continuous sweep within each interval, not endpoint sampling or ray marching through walls.
  while (Math.hypot(dx, dz) > PAD && start && contacts < 6) {
    const length = Math.hypot(dx, dz), step = Math.min(MAX_SUBSTEP, length), ux = dx * (step / length), uz = dz * (step / length);
    let hit = edgeHit(world, p, ux, uz, step);
    for (const block of blockers) {
      if (block.maxY <= p.y - step * .92 || block.minY >= p.y + PLAYER_HEIGHT + step * .92 ||
          block.maxX + PLAYER_RADIUS < Math.min(p.x, p.x + ux) || block.minX - PLAYER_RADIUS > Math.max(p.x, p.x + ux) ||
          block.maxZ + PLAYER_RADIUS < Math.min(p.z, p.z + uz) || block.minZ - PLAYER_RADIUS > Math.max(p.z, p.z + uz)) continue;
      const candidate = circleSweep(p, ux, uz, block);
      if (!candidate || hit && candidate.t >= hit.t - EPS) continue;
      const at = world.supportAt(p.x + ux * candidate.t, p.z + uz * candidate.t, p.y, p.cellId);
      const y = at && Math.abs(at.y - p.y) <= step + .01 ? at.y : p.y;
      if (block.maxY > y + PAD && block.minY < y + PLAYER_HEIGHT - PAD) hit = candidate;
    }
    const t = hit ? Math.max(0, hit.t - PAD / step) : 1;
    if (t > EPS) {
      const x = p.x + ux * t, z = p.z + uz * t;
      const support = supported(world, p, x, z, step * t);
      if (support) {
        kinematics.actual_dist += Math.hypot(x - p.x, z - p.z);
        travel3d += Math.hypot(x - p.x, support.y - p.y, z - p.z);
        if (support.cellId !== p.cellId) kinematics.entered_cells.push(support.cellId);
        if (support.floor !== p.floor) kinematics.floor_changed = true;
        p = { x, y: support.y, z, floor: support.floor, cellId: support.cellId };
        onSample?.(p, travel3d);
      }
    }
    dx -= ux * t; dz -= uz * t;
    if (!hit) continue;
    if (!kinematics.collided) {
      kinematics.collided = true;
      kinematics.collision_normal = xyz(hit.nx, 0, hit.nz);
      const b = hit.box;
      kinematics.collision_point = b ? xyz(clamp(p.x - hit.nx * PLAYER_RADIUS, b.minX, b.maxX),
        clamp(p.y + Math.min(.5, PLAYER_HEIGHT / 2), b.minY, b.maxY), clamp(p.z - hit.nz * PLAYER_RADIUS, b.minZ, b.maxZ)) : xyz(p.x, p.y, p.z);
    }
    if (!slide) break;
    const inward = Math.min(0, dx * hit.nx + dz * hit.nz);
    if (inward > -EPS) break;
    dx -= inward * hit.nx; dz -= inward * hit.nz;
    contacts++;
  }
  if (!start && requested > 0) kinematics.collided = true;
  world.ensureAround(p);
  kinematics.actual_dist = Math.min(requested, kinematics.actual_dist);
  return { pose: { x: p.x, y: p.y, z: p.z, floor: p.floor, yaw: finite(pose.yaw), pitch: finite(pose.pitch) }, kinematics, travel3d };
}

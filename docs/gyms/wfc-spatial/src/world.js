// WFC-Spatial 2.0 geometry and deterministic topology.
// The topology generator remains the frozen v1 implementation; this module only
// wraps its pure helpers so old traces continue to use v1/world.js.
import * as base from '../v1/world.js';

export const {DIR, PITCH, LEVEL, ROOM, LANE, key, rounded, hash, random, metric,
  shortest, pathTo, nodeType} = base;

export const TASKS = ['nav_goal', 'path_integration', 'map_recon', 'perspective_qa', 'vertical_nav', 'sensor_degraded'];
export const NAV_TASKS = ['nav_goal', 'vertical_nav', 'sensor_degraded'];
export const round = rounded;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const wrap = angle => round((angle % 360 + 360) % 360);
export const center = n => [round(n.x * PITCH), round(n.y * LEVEL), round(n.z * PITCH)];
export const vector = (a, b) => [0, 1, 2].map(i => round(a[i] - b[i]));
export const length = v => round(Math.hypot(...v));

/** Return the cardinal socket for an exactly cardinal yaw, or -1. */
export function cardinal(yaw, tolerance = 1e-7) {
  const wrapped = wrap(yaw);
  const q = Math.round(wrapped / 90) % 4;
  return Math.abs(wrap(wrapped - q * 90 + 180) - 180) <= tolerance ? q : -1;
}

/**
 * v2 worlds expose feature explicitly. The renderer uses a truthy feature as a
 * monochrome landmark; ordinary v2 landmarks still use the v1 mark/label fields.
 */
export function world(config) {
  const w = base.world(config);
  const decorate = node => {
    node.feature = config.difficulty === 'hard' && config.task === 'map_recon' && hash(`${config.seed}|feature|${node.id}`) % 13 === 0
      ? 1 + hash(`${node.id}|shape`) % 3 : null;
    if (config.difficulty === 'hard') node.mark = false;
    else if (config.difficulty === 'standard') node.mark = node.variant % 11 === 0;
    return node;
  };
  for (const node of w.nodes.values()) decorate(node);
  const ensure = w.ensure;
  w.ensure = id => {
    // Existing rooms may already carry task-specific checkpoint decorations.
    if (w.nodes.has(id)) return w.nodes.get(id);
    const node = ensure(id);
    if (!node) return node;
    const [width, depth, floors] = config.grid;
    const x0 = Math.floor(node.x / width) * width, z0 = Math.floor(node.z / depth) * depth;
    for (let y = 0; y < floors; y++) for (let z = z0; z < z0 + depth; z++) for (let x = x0; x < x0 + width; x++) {
      decorate(w.nodes.get(key(x, y, z)));
    }
    return node;
  };
  return w;
}

// Segment/radius collision helper shared by continuous motion and truth. The
// room and portal dimensions are the same as v1, but unlike v1 slide this never
// moves along a second axis after a failed candidate.
export function localPoint(n, x, z, radius = .14) {
  const dx = x - n.x * PITCH, dz = z - n.z * PITCH;
  const ax = Math.abs(dx), az = Math.abs(dz);
  if (ax <= ROOM - radius && az <= ROOM - radius) {
    // North-west light well/opening; keep the room's non-navigable pocket out.
    if (dx < -ROOM + .75 + radius && dz < -ROOM + .75 + radius) return null;
    // Decorative column from the frozen geometry.
    if (n.variant % 5 === 0 && Math.abs(dx - 1.16) < .21 + radius && Math.abs(dz + 1.18) < .21 + radius) return null;
    // Semantic marker or v2 feature posts are solid geometry, not a goal snap.
    if (n.mark && Math.abs(dx + 1.13) < .46 + radius && Math.abs(dz - 1.13) < .46 + radius) return null;
    if (n.feature && Math.abs(dx + 1.13) < .46 + radius && Math.abs(dz - 1.13) < .46 + radius) return null;
    return round(n.y * LEVEL);
  }
  const dir = ax > az ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
  const edge = n.links[dir];
  if (!edge || Math.min(ax, az) > LANE - radius || Math.max(ax, az) > PITCH / 2 + 1e-5) return null;
  const nextY = Number(edge.split(',')[1]);
  const rise = (nextY - n.y) * LEVEL;
  return round(n.y * LEVEL + rise * Math.max(0, Math.max(ax, az) - ROOM) / (PITCH - 2 * ROOM));
}

/**
 * Try one continuous candidate. A failed candidate is a collision and leaves
 * the pose untouched; there is deliberately no v1-style axis slide/snap.
 */
export function continuousCandidate(w, pose, x, z, radius = .14) {
  let n = w.nodes.get(pose.node);
  if (!n) return null;
  const dx = x - n.x * PITCH, dz = z - n.z * PITCH;
  if (Math.max(Math.abs(dx), Math.abs(dz)) > PITCH / 2) {
    const dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
    const id = n.links[dir];
    if (!id) return null;
    n = w.ensure(id);
    if (!n) return null;
  }
  const y = localPoint(n, x, z, radius);
  if (y === null) return null;
  return {node: n.id, x: round(x), y, z: round(z)};
}

export function edgeDirection(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  return DIR.findIndex(([x, z]) => x === dx && z === dz);
}

/** Number of exact fixed-angle turns for a route from a starting yaw. */
export function routeTurns(routeNodes, nodes, startYaw, turn = 90, backward = true) {
  const step = turn === 45 ? 45 : 90;
  let yaw = wrap(startYaw), count = 0;
  const actions = target => {
    const delta = wrap(target - yaw);
    return Math.round(Math.min(delta, 360 - delta) / step);
  };
  for (let i = 1; i < routeNodes.length; i++) {
    const a = nodes.get(routeNodes[i - 1]), b = nodes.get(routeNodes[i]);
    const dir = edgeDirection(a, b);
    if (dir < 0) continue;
    const forward = dir * 90, reverse = (dir ^ 2) * 90;
    const forwardCost = actions(forward), reverseCost = backward ? actions(reverse) : Infinity;
    if (reverseCost < forwardCost) { count += reverseCost; yaw = reverse; }
    else { count += forwardCost; yaw = forward; }
  }
  return count;
}

export function routeActionCount(routeNodes, nodes, startYaw, turn = 90, backward = true) {
  return Math.max(0, routeNodes.length - 1) + routeTurns(routeNodes, nodes, startYaw, turn, backward);
}

export function routeLength(routeNodes, nodes) {
  let out = 0;
  for (let i = 1; i < routeNodes.length; i++) out += metric(nodes.get(routeNodes[i - 1]), nodes.get(routeNodes[i]));
  return round(out);
}

// In a graph with loops, multiple equal-distance paths can have different
// turn counts. Propagate facing states only along distance-optimal edges.
export function minimumTurns(nodes, from, to, startYaw, turn, backward) {
  const {dist} = shortest(nodes, from);
  const states = new Map([[from, new Map([[startYaw, 0]])]]);
  const ids = [...dist].filter(([, distance]) => distance <= dist.get(to)).sort((a, b) => a[1] - b[1]);
  for (const [id, walked] of ids) {
    if (id === to) break;
    const source = states.get(id);
    if (!source) continue;
    const node = nodes.get(id);
    for (const [dir, nextID] of node.links.entries()) {
      const next = nodes.get(nextID);
      if (!next || Math.abs(walked + metric(node, next) - (dist.get(nextID) ?? Infinity)) > 1e-5) continue;
      if (!states.has(nextID)) states.set(nextID, new Map());
      const target = states.get(nextID);
      for (const facing of backward ? [dir * 90, (dir ^ 2) * 90] : [dir * 90]) {
        for (const [yaw, count] of source) {
          const delta = Math.abs(yaw - facing);
          const total = count + Math.round(Math.min(delta, 360 - delta) / turn);
          target.set(facing, Math.min(total, target.get(facing) ?? Infinity));
        }
      }
    }
  }
  return Math.min(...(states.get(to)?.values() ?? []));
}

export {clamp};

export default world;

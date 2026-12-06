import {ROOM, DIR, center, shortest, metric} from './world.js';

// A continuous pose attaches to the nearest point of its incident passage
// centrelines (flat approach, ramp if any, flat exit). Use the cheaper of the
// two endpoints after projection; routes with loops need both endpoints.
// This models graph geodesic distance, not a free-space mesh shortest path.
export function geodesicDistance(world, pose, goal) {
  const node = world.nodes.get(pose.node);
  const point = [pose.x, pose.y, pose.z];
  const {dist} = shortest(world.nodes, goal.id);
  const a = center(node);
  const start = dist.get(node.id) ?? Infinity;
  if (a.every((value, i) => value === point[i])) return start;
  let nearest = Infinity, best = Infinity;
  for (const [dir, nextID] of node.links.entries()) {
    const next = world.nodes.get(nextID);
    if (!next) continue;
    const b = center(next), [dx, dz] = DIR[dir];
    const points = [a, [a[0] + dx * ROOM, a[1], a[2] + dz * ROOM], [b[0] - dx * ROOM, b[1], b[2] - dz * ROOM], b];
    const total = metric(node, next), end = dist.get(nextID) ?? Infinity;
    let walked = 0;
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], v = points[i].map((value, j) => value - p[j]);
      const segmentLength = Math.hypot(...v);
      if (!segmentLength) continue;
      const along = Math.max(0, Math.min(1, v.reduce((sum, value, j) => sum + value * (point[j] - p[j]), 0) / (segmentLength ** 2)));
      const distance = Math.hypot(...point.map((value, j) => value - p[j] - along * v[j]));
      const s = walked + along * segmentLength;
      const cost = distance + Math.min(s + start, Math.max(0, total - s) + end);
      if (distance < nearest - 1e-6) { nearest = distance; best = cost; }
      else if (distance <= nearest + 1e-6) best = Math.min(best, cost);
      walked += segmentLength;
    }
  }
  return Number.isFinite(best) ? best : start + Math.hypot(...point.map((value, i) => value - a[i]));
}

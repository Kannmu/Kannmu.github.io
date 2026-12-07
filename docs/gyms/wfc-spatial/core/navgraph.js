import { PLAYER_HEIGHT, PLAYER_RADIUS } from './physics.js';

const EPS = 1e-8;
const PAD = PLAYER_RADIUS + .002;
const distance3 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
const internalObstacle = b => ['pillar', 'landmark', 'partition'].includes(b.kind);

function intersects(a, b, box) {
  const dx = b.x - a.x, dz = b.z - a.z;
  let t0 = 0, t1 = 1;
  for (const [v, d, lo, hi] of [[a.x, dx, box.minX - PLAYER_RADIUS, box.maxX + PLAYER_RADIUS], [a.z, dz, box.minZ - PLAYER_RADIUS, box.maxZ + PLAYER_RADIUS]]) {
    if (Math.abs(d) < EPS) { if (v <= lo + EPS || v >= hi - EPS) return false; continue; }
    let t = (lo - v) / d, u = (hi - v) / d;
    if (t > u) [t, u] = [u, t];
    t0 = Math.max(t0, t); t1 = Math.min(t1, u);
    if (t1 - t0 <= EPS) return false;
  }
  const minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
  return box.maxY > minY + EPS && box.minY < maxY + PLAYER_HEIGHT - EPS;
}

function slopeDistance(world, cell, a, b) {
  const horizontal = Math.hypot(b.x - a.x, b.z - a.z);
  if (horizontal < EPS) return distance3(a, b) < EPS ? 0 : Infinity;
  // Split at all projected triangle/quad boundaries instead of flattening a 3D slope into a chord.
  const ts = [0, 1], dx = b.x - a.x, dz = b.z - a.z;
  const faces = cell.rampLink ? world.queryGeometry(a, b).walks : cell.walk;
  for (const f of faces) for (let i = 0; i < f.vertices.length; i++) {
    const p = f.vertices[i], q = f.vertices[(i + 1) % f.vertices.length], ex = q.x - p.x, ez = q.z - p.z;
    const det = dx * ez - dz * ex;
    if (Math.abs(det) < EPS) continue;
    const x = p.x - a.x, z = p.z - a.z;
    const t = (x * ez - z * ex) / det, u = (x * dz - z * dx) / det;
    if (t > EPS && t < 1 - EPS && u >= -EPS && u <= 1 + EPS) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  let sum = 0, t0 = 0, y0 = a.y;
  for (const t of ts.slice(1)) {
    if (t - t0 < EPS) continue;
    const u = (t + t0) / 2, slope = .92 * horizontal;
    const mid = world.supportAt(a.x + dx * u, a.z + dz * u, y0, cell.id);
    if (!mid || Math.abs(mid.y - y0) > slope * (u - t0) + .008) return Infinity;
    const end = world.supportAt(a.x + dx * t, a.z + dz * t, mid.y, cell.id);
    if (!end || Math.abs(end.y - mid.y) > slope * (t - u) + .008 || t === 1 && Math.abs(end.y - b.y) > .02) return Infinity;
    sum += Math.hypot(horizontal * (t - t0), end.y - y0);
    t0 = t; y0 = end.y;
  }
  return sum;
}

class Heap {
  constructor() { this.items = []; }
  push(id, d) {
    const arr = this.items, item = [id, d];
    let i = arr.length;
    arr.push(item);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (arr[p][1] <= d) break;
      arr[i] = arr[p]; i = p;
    }
    arr[i] = item;
  }
  pop() {
    const arr = this.items;
    if (!arr.length) return null;
    const first = arr[0], last = arr.pop();
    if (!arr.length) return first;
    let i = 0;
    while (i * 2 + 1 < arr.length) {
      let child = i * 2 + 1;
      if (child + 1 < arr.length && arr[child + 1][1] < arr[child][1]) child++;
      if (arr[child][1] >= last[1]) break;
      arr[i] = arr[child]; i = child;
    }
    arr[i] = last;
    return first;
  }
}

export function createNavGraph(world) {
  let seenRevision = -1, graph = new Map(), nodes = [], areas = new Map(), cache = new Map();
  function localDistance(cell, a, b) {
    const complex = cell.rampLink || cell.kind === 'skybridge' || cell.kind === 'split_level' || cell.kind === 'mezzanine';
    for (const obstacle of cell.blockers) {
      if (!internalObstacle(obstacle) && !cell.rampLink && obstacle.kind !== 'rail') continue;
      if (intersects(a, b, obstacle)) return Infinity;
    }
    if (cell.rampLink) {
      const other = world.getCell(cell.rampLink.a === cell.id ? cell.rampLink.b : cell.rampLink.a);
      for (const obstacle of other.blockers) if (intersects(a, b, obstacle)) return Infinity;
    }
    return complex ? slopeDistance(world, cell, a, b) : distance3(a, b);
  }
  function node(area, p) {
    const id = nodes.length;
    nodes.push({ point: { ...p, cellId: area.cell.id }, edges: new Map() });
    area.nodes.push(id);
    return id;
  }
  function connect(a, b, length) {
    if (!Number.isFinite(length)) return;
    nodes[a].edges.set(b, Math.min(length, nodes[a].edges.get(b) ?? Infinity));
    nodes[b].edges.set(a, Math.min(length, nodes[b].edges.get(a) ?? Infinity));
  }
  function rebuild() {
    if (seenRevision === world.revision) return;
    seenRevision = world.revision; graph = new Map(); nodes = []; areas = new Map(); cache = new Map();
    for (const cell of [...world.cells.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
      const area = { cell, nodes: [], center: -1, portals: new Map(), costs: null };
      areas.set(cell.id, area); graph.set(cell.id, new Map());
      area.center = node(area, cell.center);
      for (const id of cell.neighbors) if (cell.portals.has(id)) area.portals.set(id, node(area, cell.portals.get(id)));
      const { bounds: b } = cell;
      const obstacles = cell.blockers.filter(internalObstacle);
      for (const obstacle of obstacles) for (const x of [obstacle.minX - PAD, obstacle.maxX + PAD]) for (const z of [obstacle.minZ - PAD, obstacle.maxZ + PAD]) {
        if (x <= b.minX + PAD || x >= b.maxX - PAD || z <= b.minZ + PAD || z >= b.maxZ - PAD) continue;
        if (obstacles.some(o => o.maxY > cell.y && o.minY < cell.y + PLAYER_HEIGHT && x > o.minX - PLAYER_RADIUS && x < o.maxX + PLAYER_RADIUS && z > o.minZ - PLAYER_RADIUS && z < o.maxZ + PLAYER_RADIUS)) continue;
        if (area.nodes.some(id => Math.hypot(nodes[id].point.x - x, nodes[id].point.z - z) < EPS)) continue;
        node(area, { x, y: cell.y, z, floor: cell.floor });
      }
    }
    for (const link of world.rampLinks) {
      const a = areas.get(link.a), b = areas.get(link.b);
      let prev = a.center;
      for (const p of link.waypoints.slice(1, -1)) {
        const next = node(p.cellId === link.a ? a : b, p);
        connect(prev, next, distance3(nodes[prev].point, p)); prev = next;
      }
      connect(prev, b.center, distance3(nodes[prev].point, nodes[b.center].point));
      const total = link.waypoints.slice(1).reduce((sum, p, i) => sum + distance3(link.waypoints[i], p), 0);
      graph.get(link.a).set(link.b, total); graph.get(link.b).set(link.a, total);
    }
    for (const area of areas.values()) {
      const { cell, nodes: local } = area;
      for (let i = 0; i < local.length; i++) for (let j = i + 1; j < local.length; j++) {
        const a = local[i], b = local[j];
        connect(a, b, localDistance(cell, nodes[a].point, nodes[b].point));
      }
      if (!area.portals.size) continue;
      // Do not include edges through another room when pricing a local doorway.
      const costs = new Map([[area.center, 0]]), queue = new Heap(), whitelist = new Set(local);
      queue.push(area.center, 0);
      for (let item; (item = queue.pop());) {
        const [id, d] = item;
        if (d !== costs.get(id)) continue;
        for (const [other, w] of nodes[id].edges) if (whitelist.has(other) && d + w < (costs.get(other) ?? Infinity)) {
          costs.set(other, d + w); queue.push(other, d + w);
        }
      }
      area.costs = costs;
    }
    for (const area of areas.values()) for (const [id, a] of area.portals) {
      const other = areas.get(id), b = other?.portals.get(area.cell.id);
      if (b === undefined || a > b) continue;
      const across = distance3(nodes[a].point, nodes[b].point);
      connect(a, b, across);
      const cost = (area.costs.get(a) ?? Infinity) + across + (other.costs.get(b) ?? Infinity);
      if (Number.isFinite(cost)) { graph.get(area.cell.id).set(id, cost); graph.get(id).set(area.cell.id, cost); }
    }
  }
  function location(item) {
    if (item == null) return null;
    if (item.pose || item.position) return location(item.pose ?? item.position);
    const specified = typeof item === 'string' ? item : item.cellId ?? item.id;
    let area = areas.get(specified);
    if (area && (typeof item === 'string' || item === area.cell || !Number.isFinite(item.x) || !Number.isFinite(item.z)))
      return { area, p: nodes[area.center].point, center: true };
    if (!Number.isFinite(item.x) || !Number.isFinite(item.z)) return null;
    const sup = world.supportAt(item.x, item.z, item.y ?? (Number.isFinite(item.floor) ? item.floor * world.floorHeight : undefined), specified);
    if (!sup || Number.isFinite(item.y) && Math.abs(sup.y - item.y) >= world.floorHeight / 2 + .01) return null;
    area = areas.get(sup.cellId);
    const p = { x: sup.x, y: sup.y, z: sup.z, floor: sup.floor, cellId: sup.cellId };
    return area ? { area, p, center: distance3(p, nodes[area.center].point) < EPS } : null;
  }
  function links(loc) {
    if (loc.center) return [[loc.area.center, 0]];
    const options = loc.area.nodes.map(id => [id, localDistance(loc.area.cell, loc.p, nodes[id].point)]).filter(([, length]) => Number.isFinite(length));
    return options;
  }
  function dijkstra(start) {
    const key = `${start.p.cellId}/${start.p.x}/${start.p.y}/${start.p.z}`;
    if (cache.has(key)) return cache.get(key);
    const distances = new Float64Array(nodes.length).fill(Infinity), previous = new Int32Array(nodes.length).fill(-1), heap = new Heap();
    for (const [id, d] of links(start)) { distances[id] = d; heap.push(id, d); }
    for (let item; (item = heap.pop());) {
      const [id, d] = item;
      if (d !== distances[id]) continue;
      for (const [n, w] of nodes[id].edges) if (d + w + EPS < distances[n]) {
        distances[n] = d + w; previous[n] = id; heap.push(n, d + w);
      }
    }
    const data = { distances, previous };
    cache.set(key, data);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    return data;
  }
  function route(from, targets) {
    rebuild();
    const start = location(from);
    const empty = { distance: Infinity, waypoints: [], cells: [] };
    if (!start) return empty;
    const requested = typeof targets !== 'string' && targets?.[Symbol.iterator] ? targets : [targets];
    const goals = [...requested].map(location).filter(Boolean);
    if (!goals.length) return empty;
    const { distances, previous } = dijkstra(start);
    let winner = null, last = -1, best = Infinity;
    for (const goal of goals) {
      if (goal.area === start.area) {
        const direct = localDistance(start.area.cell, start.p, goal.p);
        if (direct + EPS < best) { best = direct; winner = goal; last = -1; }
      }
      for (const [id, tail] of links(goal)) if (distances[id] + tail + EPS < best) {
        best = distances[id] + tail; winner = goal; last = id;
      }
    }
    if (!winner) return empty;
    const sequence = [];
    for (let n = last; n >= 0; n = previous[n]) sequence.push(nodes[n].point);
    sequence.reverse(); sequence.unshift(start.p); sequence.push(winner.p);
    const waypoints = [], cells = [];
    for (const p of sequence) {
      if (cells.at(-1) !== p.cellId) cells.push(p.cellId);
      if (!waypoints.length || distance3(waypoints.at(-1), p) > EPS) waypoints.push({ ...p });
    }
    return { distance: best, waypoints, cells };
  }
  function distance(from, targets) {
    rebuild();
    const start = location(from);
    if (!start) return Infinity;
    const requested = typeof targets !== 'string' && targets?.[Symbol.iterator] ? targets : [targets];
    let best = Infinity;
    for (const item of requested) {
      const goal = location(item);
      if (!goal) continue;
      if (goal.area === start.area) best = Math.min(best, localDistance(start.area.cell, start.p, goal.p));
      const { distances } = dijkstra(goal);
      for (const [id, tail] of links(start)) {
        const candidate = distances[id] + tail;
        if (candidate < best) best = candidate;
      }
    }
    return best;
  }
  const path = (from, targets) => route(from, targets).cells;
  function distancesFrom(from) {
    rebuild();
    const start = location(from);
    if (!start) return new Map();
    const { distances } = dijkstra(start);
    return new Map([...areas].map(([id, a]) => [id, distances[a.center]]));
  }
  return { route, distance, path, distancesFrom, get adjacency() { rebuild(); return graph; }, get revision() { rebuild(); return seenRevision; } };
}

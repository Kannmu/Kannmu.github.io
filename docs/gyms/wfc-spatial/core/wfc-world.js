import { createRng, hash32 } from './rng.js';

export const TILE_SIZE = 6;
export const FLOOR_HEIGHT = 3.6;
const S = TILE_SIZE, H = FLOOR_HEIGHT, EPS = 1e-8;
const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const opposite = d => (d + 2) % 4;
const maskCount = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const domains = Array.from({ length: 16 }, (_, d) => Array.from({ length: 16 }, (_, m) => m).filter(m => (m & d) === d).reduce((a, m) => a | (1 << m), 0));
const openDomains = DIR.map((_, d) => domains[1 << d]);
const chunkKey = (x, z) => `${x},${z}`;
const cellKey = (x, z, floor) => `${x},${z},${floor}`;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const point = (x, y, z) => ({ x, y, z });
const coord = (x, z) => [Math.floor(x / S), Math.floor(z / S)];
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
const fraction = (n, fallback, hi = 1) => clamp(finite(n, fallback), 0, hi);

function settings(config = {}) {
  const [w, d, h] = config.grid ?? [7, 7, 3];
  const topology = config.topology ?? {}, geometry = config.geometry ?? {}, visual = config.visual ?? {};
  return {
    width: clamp(Math.trunc(finite(w, 7)), 3, 24), depth: clamp(Math.trunc(finite(d, 7)), 3, 24), floors: clamp(Math.trunc(finite(h, 3)), 1, 8),
    extent: config.extent === 'unbounded' ? 'unbounded' : 'bounded',
    loop: fraction(topology.loop_ratio, .32), deadEnds: fraction(topology.dead_end_ratio, .28),
    atrium: fraction(topology.atrium_ratio, .16, .4), vertical: fraction(topology.vertical_connectivity, .45),
    occlusion: fraction(geometry.occlusion_density, .28), partition: fraction(geometry.partition_density, .23),
    aliasing: fraction(visual.aliasing, .25), landmarks: fraction(visual.landmark_density, .18),
  };
}

function portalDirection(x, z, d, c) {
  return c.extent === 'unbounded' && (d === 0 && x === c.width - 1 && z === c.depth >> 1 ||
    d === 2 && x === 0 && z === c.depth >> 1 || d === 1 && z === c.depth - 1 && x === c.width >> 1 ||
    d === 3 && z === 0 && x === c.width >> 1);
}

function planChunk(seed, cx, cz, c) {
  const rng = createRng(seed, 'chunk', cx, cz), { width, depth, floors } = c;
  const size = width * depth, slots = [];
  const local = (x, z, f) => x >= 0 && x < width && z >= 0 && z < depth && f >= 0 && f < floors ? slots[f * size + z * width + x] : null;
  for (let f = 0; f < floors; f++) for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) {
    let seam = 0;
    if (c.extent === 'unbounded') for (let d = 0; d < 4; d++) if (portalDirection(x, z, d, c)) seam |= 1 << d;
    slots.push({ i: slots.length, x, z, f, seam, allow: 15, mandatory: seam });
  }
  const near = (a, d) => local(a.x + DIR[d][0], a.z + DIR[d][1], a.f);
  const adjacent = (a, d) => { const b = near(a, d); return b && a.allow & (1 << d) && b.allow & (1 << opposite(d)) ? b : null; };
  function connected(f) {
    const layer = slots.slice(f * size, (f + 1) * size).filter(a => a.allow);
    if (!layer.length || layer.some(a => a.kind === 'skybridge' && DIR.filter((_, d) => adjacent(a, d)).length !== 2)) return false;
    const seen = new Set([layer[0]]), queue = [layer[0]];
    for (let i = 0; i < queue.length; i++) for (let d = 0; d < 4; d++) {
      const b = adjacent(queue[i], d);
      if (b && !seen.has(b)) { seen.add(b); queue.push(b); }
    }
    return seen.size === layer.length;
  }
  function reserve(changes) {
    const backup = changes.map(([a]) => [a, a.allow, a.kind, a.feature]);
    for (const [a, allow, kind, feature] of changes) Object.assign(a, { allow, kind, feature });
    if ([...new Set(changes.map(([a]) => a.f))].every(connected)) return true;
    for (const [a, allow, kind, feature] of backup) Object.assign(a, { allow, kind, feature });
    return false;
  }
  const candidates = Array.from({ length: size }, (_, i) => [i % width, Math.floor(i / width)]);
  // Reserve paired sockets first, rejecting placements that cut a storey or strand a seam.
  for (let f = 0; f + 1 < floors && c.vertical > 0; f++) {
    const goal = 1 + Math.floor(size * c.vertical / 38);
    let placed = 0;
    for (const [x, z] of rng.shuffle(candidates)) {
      if (placed >= goal) break;
      const lower = local(x, z, f), upper = local(x, z, f + 1);
      if (lower.feature || upper.feature || lower.seam || upper.seam) continue;
      for (const lowDir of rng.shuffle([0, 1, 2, 3])) {
        const switchback = rng.next() < .39;
        const highDir = switchback ? lowDir : opposite(lowDir);
        if (!near(lower, lowDir)?.allow || !near(upper, highDir)?.allow) continue;
        const kind = switchback ? 'ramp_switchback' : 'ramp_straight';
        const feature = { type: 'ramp', lower, upper, lowDir, highDir, switchback };
        if (reserve([[lower, 1 << lowDir, kind, feature], [upper, 1 << highDir, kind, feature]])) { placed++; break; }
      }
    }
    // Dense candidates in a 3×3 storey must not cap every column needed by the next pair.
    if (!placed) throw new Error('No compatible vertical ramp socket');
  }
  if (floors > 1 && c.atrium > 0) {
    const goal = Math.max(1, Math.round(size * c.atrium));
    let placed = 0;
    for (const [x, z] of rng.shuffle(candidates.filter(([x, z]) => x > 0 && x < width - 1 && z > 0 && z < depth - 1))) {
      if (placed >= goal) break;
      const base = rng.int(floors - 1);
      const span = placed === 0 && floors > 2 ? Math.min(floors - 1, 3) : rng.pick([1, 1, 2, 3]);
      const start = span > 1 && floors > 2 && placed === 0 ? 0 : base;
      const levels = Array.from({ length: Math.min(span + 1, floors - start) }, (_, i) => local(x, z, start + i));
      if (levels.some(a => a.feature || a.seam)) continue;
      const kind = levels.length > 2 ? 'atrium_shaft' : 'atrium_2f';
      const feature = { type: 'atrium', levels };
      const changes = levels.map((a, i) => [a, i === 0 ? 15 : 0, i === 0 ? kind : null, feature]);
      // A bridge retains a narrow walkable strip, not a reinstated slab.
      if (levels.length > 2 && (placed === 0 || rng.next() < .38)) {
        const axis = rng.int(2);
        changes.at(-1)[1] = axis === 0 ? 5 : 10;
        changes.at(-1)[2] = 'skybridge';
      }
      if (reserve(changes)) placed++;
    }
  }

  const possibleEdges = [];
  slots.forEach(a => { if (a.allow) for (let d = 0; d < 2; d++) {
    const b = adjacent(a, d);
    if (b) possibleEdges.push([a, b, d]);
  } });
  const weights = new Uint8Array(slots.length), parent = slots.map(a => a.i);
  function root(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
  function requireEdge(a, b, d) {
    a.mandatory |= 1 << d;
    b.mandatory |= 1 << opposite(d);
    weights[a.i]++; weights[b.i]++;
  }
  // Both ends of a skybridge are structural constraints, not just candidate openings.
  for (const [a, b, d] of possibleEdges) if (a.kind === 'skybridge' || b.kind === 'skybridge') {
    parent[root(b.i)] = root(a.i);
    requireEdge(a, b, d);
  }
  // A connected spanning skeleton is a global constraint; optional sockets remain in the wave.
  for (const [a, b, d] of rng.shuffle(possibleEdges)) {
    const ra = root(a.i), rb = root(b.i);
    if (ra !== rb) { parent[rb] = ra; requireEdge(a, b, d); }
  }
  if (c.loop > 0) {
    const available = possibleEdges.filter(([a, , d]) => !(a.mandatory & (1 << d)));
    if (available.length) requireEdge(...rng.pick(available));
  }
  for (const a of slots) {
    let possible = a.seam;
    for (let d = 0; d < 4; d++) if (adjacent(a, d)) possible |= 1 << d;
    a.domain = domains[a.mandatory] & ~DIR.reduce((m, _, d) => m | (possible & (1 << d) ? 0 : openDomains[d]), 0);
  }
  const buckets = Array.from({ length: 17 }, () => new Set());
  for (const a of slots) buckets[maskCount(a.domain)].add(a);
  function update(a, domain) {
    if (!domain) throw new Error('Incompatible tile wave');
    if (domain === a.domain) return;
    buckets[maskCount(a.domain)].delete(a);
    a.domain = domain;
    buckets[maskCount(domain)].add(a);
  }
  // Exact socket compatibility by propagation in ascending entropy. Domains are factored:
  // all permitted socket subsets have a physical tile variant at each non-special slot.
  while (true) {
    const entropy = buckets.findIndex((group, i) => i > 1 && group.size);
    if (entropy < 0) break;
    const a = buckets[entropy].values().next().value;
    const masks = [], scores = [];
    for (let m = 0; m < 16; m++) if (a.domain & (1 << m)) {
      let score = 1;
      for (let d = 0; d < 4; d++) if ((a.domain & openDomains[d]) && (a.domain & ~openDomains[d])) {
        const b = adjacent(a, d);
        const preferred = weights[a.i] <= 1 || weights[b?.i] <= 1 ? .99 - .97 * c.deadEnds : .52 + .38 * c.deadEnds;
        const p = c.loop * preferred;
        score *= m & (1 << d) ? p : 1 - p;
      }
      masks.push(m); scores.push(score);
    }
    let sample = rng.next() * scores.reduce((sum, score) => sum + score, 0);
    const chosen = masks[scores.findIndex(score => (sample -= score) < 0)] ?? masks.at(-1);
    update(a, 1 << chosen);
    const queue = [a];
    for (let i = 0; i < queue.length; i++) for (let d = 0; d < 4; d++) {
      const slot = queue[i], b = adjacent(slot, d);
      if (!b) continue;
      const open = openDomains[d], back = openDomains[opposite(d)];
      const allowed = !(slot.domain & open) ? ~back : !(slot.domain & ~open) ? back : 0xffff;
      if ((b.domain & allowed) !== b.domain) { update(b, b.domain & allowed); queue.push(b); }
    }
  }
  for (const a of slots) {
    a.mask = 31 - Math.clz32(a.domain);
    if (!a.allow || a.kind) continue;
    const r = rng.next(), degree = maskCount(a.mask);
    a.kind = r < c.partition * .4 ? 'partition_room' : r < c.partition * .4 + c.occlusion * .42 ? 'pillar_hall' :
      r > .91 ? 'split_level' : r > .84 && a.f > 0 ? 'mezzanine' : degree <= 2 && r < .64 ? 'corridor' : 'standard_room';
  }
  return { slots, local, rng };
}

function spiral(x, z) {
  const r = Math.max(Math.abs(x), Math.abs(z));
  if (!r) return 0;
  const start = (2 * r - 1) ** 2;
  if (x === r && z < r) return start + z + r - 1;
  if (z === r && x <= r) return start + 2 * r + r - x;
  if (x === -r && z < r) return start + 4 * r + r - 1 - z;
  return start + 6 * r + x + r - 1;
}

function surface(vertices, semantic, instanceId, cellId, color, walk) {
  const a = vertices[0], b = vertices[1], c = vertices[2];
  const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
  const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
  const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const length = Math.hypot(nx, ny, nz) || 1;
  return { vertices, material: semantic, semantic, instanceId, cellId, color, walk,
    normal: point(nx / length, ny / length, nz / length),
    minX: Math.min(...vertices.map(v => v.x)), maxX: Math.max(...vertices.map(v => v.x)),
    minY: Math.min(...vertices.map(v => v.y)), maxY: Math.max(...vertices.map(v => v.y)),
    minZ: Math.min(...vertices.map(v => v.z)), maxZ: Math.max(...vertices.map(v => v.z)) };
}

function rect(x0, x1, z0, z1, heights, upward = true) {
  const [a, b, c, d] = typeof heights === 'number' ? Array(4).fill(heights) : heights;
  const vertices = [point(x0, a, z0), point(x0, b, z1), point(x1, c, z1), point(x1, d, z0)];
  return upward ? vertices : vertices.reverse();
}

function boxFaces(a) {
  const { minX: x, maxX: X, minY: y, maxY: Y, minZ: z, maxZ: Z } = a;
  return [rect(x, X, z, Z, Y), rect(x, X, z, Z, y, false),
    [point(x, y, z), point(x, Y, z), point(X, Y, z), point(X, y, z)],
    [point(X, y, Z), point(X, Y, Z), point(x, Y, Z), point(x, y, Z)],
    [point(x, y, Z), point(x, Y, Z), point(x, Y, z), point(x, y, z)],
    [point(X, y, z), point(X, Y, z), point(X, Y, Z), point(X, y, Z)]];
}

function walkHeight(face, x, z) {
  if (x < face.minX - EPS || x > face.maxX + EPS || z < face.minZ - EPS || z > face.maxZ + EPS) return null;
  let signs = 0;
  for (let i = 0; i < face.vertices.length; i++) {
    const a = face.vertices[i], b = face.vertices[(i + 1) % face.vertices.length];
    const cross = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);
    if (Math.abs(cross) > EPS) { const sign = Math.sign(cross); if (signs && sign !== signs) return null; signs = sign; }
  }
  const a = face.vertices[0], n = face.normal;
  return a.y - ((x - a.x) * n.x + (z - a.z) * n.z) / n.y;
}

function chunkGeometry(seed, plan, cx, cz, c, chunkId, instanceBase) {
  const cells = [], landmarks = [], surfaces = [], blockers = [], buckets = new Map(), rampLinks = [];
  const { width, depth } = c, { slots, local, rng } = plan;
  function bucket(x, z) {
    const key = chunkKey(x, z);
    if (!buckets.has(key)) buckets.set(key, { surfaces: [], blockers: [], walks: [] });
    return buckets.get(key);
  }
  function coordinates(a) { return [a.x + cx * width, a.z + cz * depth]; }
  for (const a of slots) if (a.allow) {
    const [gx, gz] = coordinates(a), x = gx * S, y = a.f * H, z = gz * S, id = cellKey(gx, gz, a.f);
    a.cell = { id, chunkId, gx, gz, x: x + S / 2, y, z: z + S / 2, floor: a.f, kind: a.kind,
      bounds: { minX: x, maxX: x + S, minZ: z, maxZ: z + S }, neighbors: [], portals: new Map(), walk: [], blockers: [],
      socketMask: a.mask, center: { x: x + S / 2, y, z: z + S / 2, floor: a.f, cellId: id }, instanceId: instanceBase + a.i * 7 };
    cells.push(a.cell);
  }
  const metadata = (a, slot) => a.cell.instanceId + slot;
  function face(a, vertices, semantic, slot, color = null, walk = false, feature = null) {
    const f = surface(vertices, semantic, metadata(a, slot), a.cell.id, color, walk);
    if (feature) f.ramp = { lowerId: feature.lower.cell.id, upperId: feature.upper.cell.id, threshold: feature.upper.f * H - H / 2 };
    surfaces.push(f);
    const index = bucket(a.cell.gx, a.cell.gz);
    index.surfaces.push(f);
    if (walk) { index.walks.push(f); a.cell.walk.push(f); }
    return f;
  }
  function box(a, minX, maxX, minY, maxY, minZ, maxZ, kind, slot, color = null) {
    if (maxX - minX < EPS || maxY - minY < EPS || maxZ - minZ < EPS) return null;
    const item = { minX, maxX, minY, maxY, minZ, maxZ, kind, semantic: kind, instanceId: metadata(a, slot), cellId: a.cell.id };
    blockers.push(item); bucket(a.cell.gx, a.cell.gz).blockers.push(item); a.cell.blockers.push(item);
    for (const vertices of boxFaces(item)) face(a, vertices, kind, slot, color).box = true;
    return item;
  }
  const tiles = [[.82, .79, .69], [.68, .75, .77], [.72, .71, .8], [.79, .69, .62], [.70, .77, .70]];
  const colors = ['red', 'amber', 'cyan', 'violet', 'green', 'blue'];
  const shapes = ['column', 'cube', 'obelisk'];
  function edge(a, d, lo, hi, y0, y1, kind, slot = 2, thickness = .12, color = null) {
    const x = a.cell.bounds.minX, z = a.cell.bounds.minZ;
    if (d === 0) return box(a, x + S - thickness, x + S, y0, y1, z + lo, z + hi, kind, slot, color);
    if (d === 2) return box(a, x, x + thickness, y0, y1, z + lo, z + hi, kind, slot, color);
    if (d === 1) return box(a, x + lo, x + hi, y0, y1, z + S - thickness, z + S, kind, slot, color);
    return box(a, x + lo, x + hi, y0, y1, z, z + thickness, kind, slot, color);
  }
  function portal(a, d, offset) {
    const { bounds: b, y, floor } = a.cell;
    return { x: d === 0 ? b.maxX : d === 2 ? b.minX : b.minX + offset, y,
      z: d === 1 ? b.maxZ : d === 3 ? b.minZ : b.minZ + offset, floor };
  }
  function track(a, d, inset, offset, y) {
    const p = portal(a, d, offset);
    return { x: p.x - DIR[d][0] * inset, y, z: p.z - DIR[d][1] * inset, floor: a.f, cellId: a.cell.id };
  }
  for (const a of slots) if (a.cell) {
    const cell = a.cell, { minX: x, minZ: z } = cell.bounds, X = x + S, Z = z + S, y = cell.y;
    const above = local(a.x, a.z, a.f + 1), ramp = a.feature?.type === 'ramp' ? a.feature : null;
    const bridge = a.kind === 'skybridge';
    const alias = rng.next() < c.aliasing ? 0 : rng.int(tiles.length);
    const tint = tiles[alias];
    let limitX0 = x, limitX1 = X, limitZ0 = z, limitZ1 = Z;
    if (bridge) {
      if (a.allow === 5) { limitZ0 += 1.77; limitZ1 -= 1.77; }
      else { limitX0 += 1.77; limitX1 -= 1.77; }
    }
    if (!ramp) {
      if (a.kind === 'split_level' || a.kind === 'mezzanine') {
        const rise = a.kind === 'mezzanine' ? .92 : .49;
        const height = y + rise, margin = 1.05, inner = 2.15;
        face(a, rect(x + inner, X - inner, z + inner, Z - inner, height), 'floor', 0, tint, true);
        face(a, rect(x, X, z, z + margin, y), 'floor', 0, tint, true);
        face(a, rect(x, X, Z - margin, Z, y), 'floor', 0, tint, true);
        face(a, rect(x, x + margin, z + margin, Z - margin, y), 'floor', 0, tint, true);
        face(a, rect(X - margin, X, z + margin, Z - margin, y), 'floor', 0, tint, true);
        const ring = (l, h) => [point(x + l, h, z + l), point(x + l, h, Z - l), point(X - l, h, Z - l), point(X - l, h, z + l)];
        const low = ring(margin, y), high = ring(inner, height);
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(a, [low[i], low[j], high[j], high[i]], 'ramp', 0, tint, true); }
        cell.center.y = height;
      } else {
        face(a, rect(limitX0, limitX1, limitZ0, limitZ1, y), bridge ? 'skybridge' : 'floor', 0, tint, true);
      }
      if (bridge) {
        face(a, rect(limitX0, limitX1, limitZ0, limitZ1, y - .17, false), 'ceiling', 1);
        if (a.allow === 5) {
          box(a, x, X, y, y + .98, limitZ0, limitZ0 + .11, 'rail', 5);
          box(a, x, X, y, y + .98, limitZ1 - .11, limitZ1, 'rail', 5);
        } else {
          box(a, limitX0, limitX0 + .11, y, y + .98, z, Z, 'rail', 5);
          box(a, limitX1 - .11, limitX1, y, y + .98, z, Z, 'rail', 5);
        }
      }
    }
    if (!above || above.allow && above.kind !== 'skybridge' && above.feature?.type !== 'ramp') {
      face(a, rect(x, X, z, Z, y + H - .18, false), 'ceiling', 1);
    }
    const openingOffset = (slot, d) => {
      const ramp = slot?.feature;
      if (!ramp?.switchback) return S / 2;
      return (slot === ramp.lower ? ramp.lowDir : ramp.highDir) === d ? (slot === ramp.lower ? 1.5 : 4.5) : S / 2;
    };
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIR[d], b = local(a.x + dx, a.z + dz, a.f);
      const open = a.mask & (1 << d), skySide = bridge && !(a.allow & (1 << d));
      // Opposite sides of an offset doorway must share the same translated opening.
      const offset = ramp?.switchback ? openingOffset(a, d) : openingOffset(b, opposite(d));
      if (open) {
        const lo = offset - 1.1, hi = offset + 1.1;
        if (!bridge) {
          edge(a, d, 0, lo, y, y + H, 'wall', 2, .12, tint);
          edge(a, d, hi, S, y, y + H, 'wall', 2, .12, tint);
        }
        edge(a, d, lo, hi, y + 2.65, y + H, 'wall', 2, .12, tint);
        const neighbor = cellKey(cell.gx + dx, cell.gz + dz, a.f);
        cell.portals.set(neighbor, { ...portal(a, d, offset), cellId: cell.id });
      } else if (!skySide) {
        const overlook = b?.feature?.type === 'atrium' && (!b.allow || b.kind === 'skybridge');
        edge(a, d, 0, S, y, y + (overlook ? .98 : H), overlook ? 'rail' : 'wall', overlook ? 5 : 2, .12, tint);
      }
    }
    if (a.kind === 'pillar_hall') {
      const side = rng.next() < .5 ? 1 : -1;
      const px = x + 3 + side * 1.35;
      box(a, px - .41, px + .41, y, y + H - .18, z + 2.51, z + 3.49, 'pillar', 3);
      if (c.occlusion > .55) box(a, x + 3 - side * 1.72, x + 3 - side * 1.22, y, y + 1.95, z + .89, z + 1.68, 'pillar', 3);
    } else if (a.kind === 'partition_room') {
      const half = rng.next() < .5;
      const px = x + (rng.next() < .5 ? 1.7 : 4.3);
      if (half) box(a, px - .10, px + .10, y, y + 1.04, z + 1.15, Z - 1.15, 'partition', 4);
      else {
        box(a, px - .10, px + .10, y, y + H - .18, z + 1.15, z + 2.12, 'partition', 4);
        box(a, px - .10, px + .10, y, y + H - .18, z + 3.88, Z - 1.15, 'partition', 4);
        box(a, px - .10, px + .10, y, y + .72, z + 2.12, z + 3.88, 'partition', 4);
        box(a, px - .10, px + .10, y + 2.22, y + H - .18, z + 2.12, z + 3.88, 'partition', 4);
      }
    }
    if (!ramp && !bridge && !cell.walk.some(w => w.semantic === 'ramp') && rng.next() < c.landmarks) {
      const shape = shapes[rng.int(shapes.length)], color = colors[rng.int(colors.length)];
      const radius = shape === 'column' ? .33 : shape === 'cube' ? .43 : .28;
      const height = shape === 'column' ? 1.66 : shape === 'cube' ? .86 : 1.97;
      const lx = x + (rng.next() < .5 ? 1.05 : 4.95), lz = z + (rng.next() < .5 ? 1.02 : 4.98);
      const item = box(a, lx - radius, lx + radius, y, y + height, lz - radius, lz + radius, 'landmark', 6, color);
      const landmark = { id: `landmark:${cell.id}`, instanceId: item.instanceId, cellId: cell.id, shape, color, x: lx, y, z: lz, floor: a.f, radius, height, bounds: item };
      landmarks.push(landmark); cell.landmark = landmark;
    }
    if (!ramp || ramp.lower !== a) continue;
    const d = ramp.lowDir, upper = ramp.upper, h = y + H;
    const transform = (u, v, height) => track(a, d, u, v, height);
    function strip(lo, hi, v0, v1, y0, y1, owner, semantic = 'ramp') {
      let verts = [transform(lo, v0, y0), transform(hi, v0, y1), transform(hi, v1, y1), transform(lo, v1, y0)];
      if (surface(verts, semantic).normal.y < 0) verts = verts.reverse();
      face(owner, verts, semantic, 0, tint, true, ramp);
      // The slab underside is a real optical occluder, not an invisible nav-only separator.
      face(owner, verts.slice().reverse().map(v => point(v.x, v.y - .16, v.z)), 'ceiling', 1);
    }
    let route;
    if (ramp.switchback) {
      strip(0, .66, 0, 2.96, y, y, a, 'floor');
      strip(.66, 4.76, 0, 2.96, y, y + H / 2, a);
      strip(4.76, S, 0, S, y + H / 2, y + H / 2, a, 'floor');
      strip(.66, 4.76, 3.04, S, h, y + H / 2, upper);
      strip(0, .66, 3.04, S, h, h, upper, 'floor');
      const aa = transform(0, 2.96, y), bb = transform(4.76, 3.04, y);
      box(a, Math.min(aa.x, bb.x), Math.max(aa.x, bb.x), y, h + 1.15, Math.min(aa.z, bb.z), Math.max(aa.z, bb.z), 'wall', 5);
      // Close the inactive landing lane at its doorway plane (including the high side above head height).
      edge(a, d, 2.96, S, y, y + H, 'wall', 5);
      edge(upper, d, 0, 3.04, h, h + H, 'wall', 5);
      route = [transform(.48, 1.5, y), transform(.66, 1.5, y), transform(4.76, 1.5, y + H / 2),
        transform(5.15, 1.5, y + H / 2), transform(5.15, 4.5, y + H / 2), transform(4.76, 4.5, y + H / 2),
        transform(.66, 4.5, h), transform(.48, 4.5, h)];
    } else {
      strip(0, .70, 0, S, y, y, a, 'floor');
      strip(.70, 3, 0, S, y, y + H / 2, a);
      strip(3, S - .70, 0, S, y + H / 2, h, upper);
      strip(S - .70, S, 0, S, h, h, upper, 'floor');
      route = [transform(.48, 3, y), transform(.70, 3, y), transform(3, 3, y + H / 2), transform(S - .70, 3, h), transform(S - .48, 3, h)];
    }
    for (const p of route) { p.floor = p.y < y + H / 2 ? a.f : upper.f; p.cellId = p.floor === a.f ? cell.id : upper.cell.id; }
    cell.center = route[0]; upper.cell.center = route.at(-1);
    const link = { a: cell.id, b: upper.cell.id, waypoints: route };
    cell.rampLink = link; upper.cell.rampLink = link; rampLinks.push(link);
  }
  // Ensure requested positive density creates a navigable landmark in a small chunk even by chance.
  if (!landmarks.length && c.landmarks > 0) {
    const a = slots.find(a => a.cell && ['standard_room', 'corridor', 'atrium_2f', 'atrium_shaft'].includes(a.kind));
    if (a) {
      const { cell } = a, x = cell.bounds.minX + 1, z = cell.bounds.minZ + 1, y = cell.y;
      const item = box(a, x - .35, x + .35, y, y + 1.5, z - .35, z + .35, 'landmark', 6, 'cyan');
      cell.landmark = { id: `landmark:${cell.id}`, instanceId: item.instanceId, cellId: cell.id, shape: 'column', color: 'cyan', x, y, z, floor: a.f, radius: .35, height: 1.5, bounds: item };
      landmarks.push(cell.landmark);
    }
  }
  return { id: chunkId, cx, cz, slots, cells, surfaces, blockers, buckets, landmarks, rampLinks, edge };
}

export function createWorld(seed, curriculum = {}, generatedChunkIds = []) {
  const config = settings(curriculum), { width, depth, floors } = config;
  const chunks = new Map(), buckets = new Map(), frontiers = new Map();
  const cells = new Map();
  const stride = width * depth * floors * 7;
  // The direct-address section makes IDs independent of generation order within the playable local radius.
  // Reserve an isolated overflow section for remote coordinates; allocation is only a rendering concern.
  const capacity = Math.floor(0xdfffff / stride), direct = Math.floor(capacity * .77);
  const initial = chunkKey(0, 0);
  const world = { seed, curriculum, config, cellSize: S, floorHeight: H, cells, chunks,
    geometry: { surfaces: [], blockers: [] }, landmarks: [], revision: 0, generatedChunkIds: [], spawns: [], spawn: null,
    getCell: id => cells.get(id) ?? null, cellAt, supportAt, queryGeometry, rayBuckets, ensureAround, ensureChunks, rampLinks: [] };
  function instanceBase(cx, cz, id) {
    const n = spiral(cx, cz);
    let i;
    if (n >= 0 && n < direct) i = n;
    else if (capacity > direct) i = direct + hash32(seed, cx, cz, 'instance') % (capacity - direct);
    else i = 0;
    // The direct section is injective for the normal local expansion radius. Beyond the finite
    // 24-bit namespace, hash classes remain stable for replay even though a remote collision is possible.
    return 1 + i * stride;
  }
  function build(id) {
    if (chunks.has(id)) return false;
    const match = /^(-?\d+),(-?\d+)$/.exec(id);
    if (!match) throw new TypeError(`Invalid chunk ID: ${id}`);
    const cx = Number(match[1]), cz = Number(match[2]);
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cz) || chunkKey(cx, cz) !== id || Math.max(Math.abs(cx), Math.abs(cz)) > Number.MAX_SAFE_INTEGER / (S * 25)) throw new RangeError(`Unsupported chunk coordinates: ${id}`);
    if (config.extent !== 'unbounded' && id !== initial) return false;
    const chunk = chunkGeometry(seed, planChunk(seed, cx, cz, config), cx, cz, config, id, instanceBase(cx, cz, id));
    chunks.set(id, chunk);
    for (const cell of chunk.cells) cells.set(cell.id, cell);
    for (const [key, index] of chunk.buckets) buckets.set(key, index);
    return true;
  }
  function refresh() {
    world.generatedChunkIds = [...chunks.keys()].sort();
    world.geometry.surfaces = []; world.geometry.blockers = [];
    world.landmarks = []; world.rampLinks = []; world.spawns = [];
    frontiers.clear();
    // Push per record (not spread) so a maximum-size chunk cannot hit the JS argument limit.
    for (const id of world.generatedChunkIds) {
      const chunk = chunks.get(id);
      for (const f of chunk.surfaces) world.geometry.surfaces.push(f);
      for (const b of chunk.blockers) world.geometry.blockers.push(b);
      world.landmarks.push(...chunk.landmarks); world.rampLinks.push(...chunk.rampLinks);
      for (const cell of chunk.cells) {
        cell.neighbors = [...cell.portals.keys()].filter(next => cells.has(next));
        if (cell.rampLink) cell.neighbors.push(cell.rampLink.a === cell.id ? cell.rampLink.b : cell.rampLink.a);
        else if (cell.kind !== 'skybridge') world.spawns.push({ ...cell.center, yaw: 0, pitch: 0 });
      }
      for (const a of chunk.slots) if (a.seam) for (let d = 0; d < 4; d++) if (a.seam & (1 << d)) {
        const [dx, dz] = DIR[d];
        if (chunks.has(chunkKey(chunk.cx + dx, chunk.cz + dz))) continue;
        const { bounds: b, id, instanceId } = a.cell, p = a.cell.portals.get(cellKey(a.cell.gx + dx, a.cell.gz + dz, a.cell.floor));
        const minX = d % 2 ? p.x - 1.1 : p.x - (d === 0 ? .08 : 0), maxX = d % 2 ? p.x + 1.1 : p.x + (d === 2 ? .08 : 0);
        const minZ = d % 2 ? p.z - (d === 1 ? .08 : 0) : p.z - 1.1, maxZ = d % 2 ? p.z + (d === 3 ? .08 : 0) : p.z + 1.1;
        const blocker = { minX, maxX, minY: a.cell.y, maxY: a.cell.y + 2.65, minZ, maxZ, kind: 'frontier', semantic: 'wall', instanceId: instanceId + 2, cellId: id };
        const key = chunkKey(Math.floor(b.minX / S), Math.floor(b.minZ / S));
        if (!frontiers.has(key)) frontiers.set(key, { surfaces: [], blockers: [] });
        const item = frontiers.get(key);
        item.blockers.push(blocker); world.geometry.blockers.push(blocker);
        for (const vertices of boxFaces(blocker)) {
          const f = surface(vertices, 'wall', blocker.instanceId, id, null, false);
          f.box = true; item.surfaces.push(f); world.geometry.surfaces.push(f);
        }
      }
    }
    if (!world.spawn) {
      const start = chunks.get(initial).cells.filter(cell => cell.floor === 0 && !cell.rampLink && cell.kind !== 'skybridge');
      const selected = start[hash32(seed, 'spawn') % start.length];
      world.spawn = { ...selected.center, yaw: 0, pitch: 0 };
    }
    world.revision++;
  }
  function ensureChunks(ids) {
    let changed = false;
    for (const id of [...new Set(typeof ids === 'string' ? [ids] : ids)].sort()) if (build(id)) changed = true;
    if (changed) refresh();
    return world.revision;
  }
  function ensureAround(pose) {
    if (config.extent !== 'unbounded' || !Number.isFinite(pose?.x) || !Number.isFinite(pose?.z)) return world.revision;
    const x = pose.x / (width * S), z = pose.z / (depth * S), cx = Math.floor(x), cz = Math.floor(z);
    const out = [chunkKey(cx, cz)];
    const predict = 7;
    if ((x - cx) * width * S < predict) out.push(chunkKey(cx - 1, cz));
    if ((cx + 1 - x) * width * S < predict) out.push(chunkKey(cx + 1, cz));
    if ((z - cz) * depth * S < predict) out.push(chunkKey(cx, cz - 1));
    if ((cz + 1 - z) * depth * S < predict) out.push(chunkKey(cx, cz + 1));
    return ensureChunks(out);
  }
  function supportAt(x, z, y, preferredCell = null) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const [gx, gz] = coord(x, z);
    const xs = Math.abs(x - gx * S) < EPS ? [gx, gx - 1] : [gx];
    const zs = Math.abs(z - gz * S) < EPS ? [gz, gz - 1] : [gz];
    let best = null, bestScore = Infinity;
    for (const ix of xs) for (const iz of zs) for (const f of buckets.get(chunkKey(ix, iz))?.walks ?? []) {
      const height = walkHeight(f, x, z);
      if (height === null) continue;
      let id = f.cellId;
      if (f.ramp) id = height + EPS < f.ramp.threshold ? f.ramp.lowerId : f.ramp.upperId;
      const score = Number.isFinite(y) ? Math.abs(height - y) : height;
      if (score < bestScore - EPS || Math.abs(score - bestScore) <= EPS && id === preferredCell) {
        const cell = cells.get(id);
        bestScore = score; best = { x, y: height, z, floor: cell.floor, cell, cellId: id, face: f };
      }
    }
    return best;
  }
  function cellAt(pose) {
    if (!pose) return null;
    const y = Number.isFinite(pose.y) ? pose.y : Number.isFinite(pose.floor) ? pose.floor * H : undefined;
    const support = supportAt(pose.x, pose.z, y);
    return support && (!Number.isFinite(y) || Math.abs(support.y - y) < H / 2 + .01) ? support.cell : null;
  }
  function queryGeometry(from, to = from, padding = 0) {
    const [x0, z0] = coord(Math.min(from.x, to.x) - padding - EPS, Math.min(from.z, to.z) - padding - EPS);
    const [x1, z1] = coord(Math.max(from.x, to.x) + padding + EPS, Math.max(from.z, to.z) + padding + EPS);
    const out = { surfaces: [], blockers: [], walks: [] };
    const read = index => { if (index) for (const type of Object.keys(out)) if (index[type]) for (const item of index[type]) out[type].push(item); };
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > buckets.size * 3) {
      for (const [id, index] of buckets) {
        const [x, z] = id.split(',').map(Number);
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1) { read(index); read(frontiers.get(id)); }
      }
    } else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const id = chunkKey(x, z); read(buckets.get(id)); read(frontiers.get(id));
    }
    return out;
  }
  function* rayBuckets(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, sx = Math.sign(dx), sz = Math.sign(dz);
    let [x, z] = coord(from.x, from.z), [targetX, targetZ] = coord(to.x, to.z);
    if (Math.abs(targetX - x) + Math.abs(targetZ - z) > Math.max(100, buckets.size * 3)) {
      yield [0, queryGeometry(from, to)];
      return;
    }
    let tx = sx ? ((sx > 0 ? x + 1 : x) * S - from.x) / dx : Infinity;
    let tz = sz ? ((sz > 0 ? z + 1 : z) * S - from.z) / dz : Infinity;
    const dtx = sx ? Math.abs(S / dx) : Infinity, dtz = sz ? Math.abs(S / dz) : Infinity;
    const bothX = !sx && Math.abs(from.x - x * S) < EPS, bothZ = !sz && Math.abs(from.z - z * S) < EPS;
    function* bucket(ix, iz, enter) {
      const id = chunkKey(ix, iz), staticIndex = buckets.get(id), frontier = frontiers.get(id);
      if (staticIndex) yield [enter, staticIndex];
      if (frontier) yield [enter, frontier];
    }
    let enter = 0;
    while (enter <= 1 + EPS) {
      yield* bucket(x, z, enter);
      if (bothX) yield* bucket(x - 1, z, enter);
      if (bothZ) yield* bucket(x, z - 1, enter);
      if (bothX && bothZ) yield* bucket(x - 1, z - 1, enter);
      enter = Math.min(tx, tz);
      if (enter > 1 + EPS) break;
      if (Math.abs(tx - tz) < EPS) {
        yield* bucket(x + sx, z, enter); yield* bucket(x, z + sz, enter);
        x += sx; z += sz; tx += dtx; tz += dtz;
      } else if (tx < tz) { x += sx; tx += dtx; }
      else { z += sz; tz += dtz; }
    }
  }
  ensureChunks([initial, ...(generatedChunkIds ?? [])]);
  return world;
}

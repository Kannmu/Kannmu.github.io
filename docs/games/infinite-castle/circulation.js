import { DIRECTIONS, LEVEL, TILE } from '../foldlight/grid.js';
import { K, MIN_Y, MAX_Y, SIZE, VOLUME, adjacent, bit, coordinates, index, opposite } from '../foldlight/world-grid.js';

const AIR = Object.freeze({ kind: K.air, dir: 0, ports: 0, weight: 1 });
const sides = [0, 1, 2, 3];
const floor = (ports = 0, data = {}) => ({ kind: K.deck, dir: 0, ports, weight: 1, ...data });
const flight = dir => ({ kind: K.stair, dir, ports: bit(opposite(dir)), form: 'flight', weight: 1 });
const head = dir => ({ kind: K.landing, dir, ports: bit(dir), weight: 1 });
export const gateIndex = (lane, y, d) => index(d === 1 ? SIZE - 1 : d === 3 ? 0 : lane, y,
  d === 0 ? 0 : d === 2 ? SIZE - 1 : lane);

// First fit the sparse, load-order-independent 24-72 m contracts. Ordinary
// deck tiles always remain upright: a sideways shrine never rotates a stair.
function backbone({ gates, gateVoids, approaches, shafts, bottom, top, corners, bridges, word }) {
  const modules = new Array(VOLUME).fill(AIR), protectedAir = new Set();
  function deck(i, data) {
    if (modules[i] === AIR) modules[i] = floor();
    Object.assign(modules[i], data);
    return modules[i];
  }
  function link(i, dir, j = adjacent(i, dir)) {
    deck(i).ports |= bit(dir); deck(j).ports |= bit(opposite(dir));
  }
  function span(i, dir, dy) {
    const m = adjacent(i, dir), n = adjacent(m, dir);
    if (!dy) { link(i, dir, m); link(m, dir, n); return; }
    const up = dy > 0, lo = up ? m : adjacent(m, 5), hi = adjacent(lo, 4), heading = up ? dir : opposite(dir);
    modules[lo] = flight(heading); modules[hi] = head(heading);
    deck(i).ports |= bit(dir); deck(adjacent(n, up ? 4 : 5)).ports |= bit(opposite(dir));
  }
  const centers = [];
  for (const d of sides) {
    const socket = approaches[d], dir = opposite(d), end = gateIndex(socket.lane, socket.y, d);
    if (gates[d].length) {
      deck(end, { contract: socket, role: socket.style === 'hall' ? 'hall-boundary' : 'boundary' }).ports |= bit(d);
      link(end, dir);
    } else if (gateVoids[d]) {
      const ledge = gateIndex(4, socket.y, d);
      deck(ledge, { role: 'overlook', outlook: d }); link(ledge, dir);
    }
    const mid = adjacent(gateIndex(4, socket.y, d), dir), tangent = (d + 1) & 3;
    centers.push(mid);
    link(mid, tangent); link(mid, opposite(tangent));
  }
  for (const bridge of bridges) {
    const ends = [bridge.from, bridge.to];
    const direction = (u, v) => DIRECTIONS.findIndex(([dx, dz]) => dx === v[0] - u[0] && dz === v[1] - u[1]);
    for (const [k, pos] of ends.entries()) {
      const [x, z] = [Math.floor(pos[0] / TILE), Math.floor(pos[2] / TILE)], h = Math.round(pos[1] / LEVEL);
      const a = bridge.aprons[k], elbow = bridge.elbows[k];
      link(index(a[0], h, a[1]), direction(a, elbow)); link(index(elbow[0], h, elbow[1]), direction(elbow, [x, z]));
      deck(index(x, h, z), { role: 'bridgehead', platformHalf: bridge.platformHalf, ...(k === 0 && { bridgeSpan: bridge }) });
    }
    // Whole voxels touched by the walking ribbon, parapet and suspension ropes
    // are unavailable to generated ramps, load paths and the architectural wave.
    for (let n = 0; n <= 64; n++) {
      const p = ends[0].map((v, k) => v + n / 64 * (ends[1][k] - v));
      for (const ox of [-2.4, 0, 2.4]) for (const oz of [-2.4, 0, 2.4]) {
        const x = Math.floor((p[0] + ox) / TILE), z = Math.floor((p[2] + oz) / TILE);
        for (let y = Math.floor((p[1] - .65) / LEVEL); y <= Math.floor((p[1] + 5.2) / LEVEL); y++) {
          if (y >= MIN_Y && y <= MAX_Y) protectedAir.add(index(x, y, z));
        }
      }
    }
  }
  for (const [d, corner] of corners.entries()) if (corner.open) {
    const i = index(corner.x, corner.y, corner.z);
    for (const side of [d, (d + 1) & 3]) {
      const { x, z } = coordinates[centers[side]];
      const dir = x === corner.x ? (z > corner.z ? 2 : 0) : (x > corner.x ? 1 : 3);
      span(i, dir, approaches[side].y - corner.y);
    }
  }
  let spawn = centers[word & 3], launch = ((word & 3) + 1) & 3;
  if (!(modules[adjacent(spawn, launch)].ports & bit(launch))) launch = opposite(launch);
  for (const [n, shaft] of shafts.entries()) {
    const { x, z, dir } = shaft, y = approaches[dir].y;
    const cap = !top.some(s => s.axisId === shaft.axisId);
    const base = !bottom.some(s => s.axisId === shaft.axisId);
    for (let h = MIN_Y; h <= MAX_Y; h++) modules[index(x, h, z)] = {
      kind: K.core, dir, ports: 0, contract: shaft, weight: 1,
      ...(h === MAX_Y && cap && { cap }), ...(h === MIN_Y && base && { shaftBottom: true }) };
    const connect = h => {
      const src = index(x, h, z), entry = adjacent(src, dir);
      modules[src].ports = bit(dir); deck(entry).ports |= bit(opposite(dir));
      return entry;
    };
    const entry = connect(y);
    if (n) continue;
    let i = entry;
    while (i !== centers[dir]) { link(i, dir); i = adjacent(i, dir); }
    spawn = entry; launch = dir;
    // Not every tower has a launch. A drop uses a two-cell runway only on the
    // receiving course and reserves the actual swept volume, not its column.
    if ((word >>> 4) % 3 !== 0) continue;
    launch = (dir + (word & 16 ? 1 : 3)) & 3;
    const low = connect(y - 2), catchAt = adjacent(low, launch), runout = adjacent(catchAt, launch);
    link(low, launch); link(catchAt, launch);
    deck(entry, { role: 'drop', drop: { dir: launch, opening: true } });
    deck(catchAt, { role: 'catch', runway: bit(launch) });
    deck(runout, { role: 'catch', runway: bit(opposite(launch)) });
    for (const tile of [catchAt, runout]) {
      const above = adjacent(tile, 4); protectedAir.add(above); protectedAir.add(adjacent(above, 4));
    }
  }
  return { modules, spawn, launch, protectedAir };
}

// A 2x3 room is one architectural motif. Its actual seven internal joins are
// pinned before the wave, not inferred from six coincident floor decorations.
function growHall(modules, field, protectedAir, topology) {
  if (topology.field.hall < .42 || topology.field.abyss > .5) return;
  let best, highest = -Infinity;
  for (const [width, depth] of [[2, 3], [3, 2]]) for (let y = -1; y <= 3; y++) {
    for (let z = 1; z + depth < SIZE; z++) for (let x = 1; x + width < SIZE; x++) {
      const members = [], basin = field[index(x, y, z)].basin;
      let overlap = 0, score = 0, ok = true;
      for (let v = 0; ok && v < depth; v++) for (let u = 0; u < width; u++) {
        const i = index(x + u, y, z + v), m = modules[i], f = field[i];
        if (f.basin !== basin || f.hall < .35 || f.abyss > .52 || protectedAir.has(i) ||
            [4,5].some(d => modules[adjacent(i,d)] !== AIR || protectedAir.has(adjacent(i,d))) ||
            m !== AIR && (m.kind !== K.deck || m.role)) { ok = false; break; }
        overlap += Number(m !== AIR); members.push(i);
        score += f.hall + f.density + .1 * Math.abs(f.axis[width > depth ? 0 : 2]);
      }
      if (!ok || !overlap) continue;
      score += overlap * .24;
      if (score > highest) { highest = score; best = { members, x, y, z, width, depth, basin }; }
    }
  }
  if (!best) return;
  const { members, x, y, z, width, depth, basin } = best, set = new Set(members), ridgeAxis = Number(width > depth);
  const hall = { id: `great:${topology.word}:${basin}:${x},${y},${z}`, ridgeAxis,
    palette: Math.min(2, Math.floor(field[members[0]].mood * 3)) };
  const hallCanopy = { center: [(x + width / 2) * TILE, (z + depth / 2) * TILE],
    half: [width * TILE / 2 - .27, depth * TILE / 2 - .27], ridgeAxis, kind: 'hip' };
  for (const i of members) {
    let ports = modules[i].ports;
    for (const d of sides) if (set.has(adjacent(i, d))) ports |= bit(d);
    modules[i] = floor(ports, { role: 'great-hall', hall, ...(i === members[0] && { hallCanopy }) });
  }
}

// Compile a branching volume wave, not per-deck door masks. Each optional
// ramp, its landing and both horizontal sockets must agree in the shared
// six-face solve. A missing parent makes all of its descendants collapse to air.
export function* circulationDomains(topology, field, random) {
  const { modules: witness, spawn, launch, protectedAir } = backbone(topology);
  growHall(witness, field, protectedAir, topology);
  const candidates = witness.slice(), children = new Uint8Array(VOLUME), roots = [];
  const interior = i => i >= 0 && coordinates[i].x > 0 && coordinates[i].x < SIZE - 1 &&
    coordinates[i].z > 0 && coordinates[i].z < SIZE - 1;
  const empty = i => i >= 0 && !protectedAir.has(i) && candidates[i] === AIR;
  const free = i => interior(i) && coordinates[i].y < MAX_Y && field[i].abyss < .77 && empty(i) && [4, 5].every(d => {
    const j = adjacent(i, d); return j < 0 || empty(j);
  });
  for (let i = 0; i < VOLUME; i++) if (candidates[i].kind === K.deck && !candidates[i].role) roots.push(i);
  for (let i = roots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1)); [roots[i], roots[j]] = [roots[j], roots[i]];
  }
  for (let k = 0; k < roots.length; k++) {
    const i = roots[k], f = field[i];
    const options = sides.filter(d => !(candidates[i].ports & bit(d))).map(d => {
      const [dx, dz] = DIRECTIONS[d];
      return { d, score: random() + .55 * Math.abs(f.axis[0] * dx + f.axis[2] * dz) };
    }).sort((a, b) => b.score - a.score);
    let added = 0;
    for (const { d } of options) {
      const m = adjacent(i, d);
      if (!free(m)) continue;
      const preferred = random() < .5 + .21 * f.axis[1] ? 1 : -1;
      const rises = random() < .68 ? [preferred, -preferred, 0] : [0, preferred, -preferred];
      for (const dy of rises) {
        let dest = m;
        if (dy) {
          const v = dy > 0 ? 4 : 5, h = adjacent(m, v), far = h < 0 ? -1 : adjacent(h, d);
          if (!free(h) || !free(far)) continue;
          const heading = dy > 0 ? d : opposite(d);
          candidates[dy > 0 ? m : h] = flight(heading); candidates[dy > 0 ? h : m] = head(heading);
          dest = far;
        }
        candidates[dest] = floor(bit(opposite(d)));
        children[i] |= bit(d); roots.push(dest); added++; break;
      }
      if (added >= (f.density > .55 ? 2 : 1)) break;
    }
    if ((k & 15) === 15) yield;
  }
  const slots = candidates.map((m, i) => {
    if (m === AIR) return [AIR];
    const optional = m !== witness[i], f = field[i];
    const domain = optional ? [AIR] : [witness[i]];
    const odds = .22 + 4.8 * f.density ** 2;
    if (optional) domain.push({ ...m, weight: odds });
    for (let mask = children[i]; mask; mask = (mask - 1) & children[i]) {
      domain.push({ ...m, ports: m.ports | mask, weight: odds });
    }
    return domain;
  });
  return { slots, witness, spawn, launch, protectedAir };
}

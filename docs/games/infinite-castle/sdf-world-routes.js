import { ATRIUM, HALL, TIMBER, WALK, horizontal, labels, states } from './sdf-lattice.js';

const foot = [], head = [];
for (let s = 0; s < states.length; s++) {
  const { family, ports } = states[s];
  if (family === 'stair-foot') foot[horizontal.find(f => ports[f] === WALK)] = s;
  if (family === 'stair-head') head[horizontal.find(f => ports[f] === WALK)] = s;
}

// A stair always has the same single WALK approach on both storeys.
export function* stairPairs({ links }) {
  for (let lower = 0; lower < links.length; lower++) {
    const up = links[lower].find(([f]) => f === 2);
    if (!up) continue;
    for (const [f, lowLanding] of links[lower]) {
      if (foot[f] === undefined) continue;
      const upper = up[1];
      const [, highLanding, back] = links[upper].find(([g]) => f === g);
      yield { lower, upper, lowLanding, highLanding, f, back, foot: foot[f], head: head[f] };
    }
  }
}

const ordinary = row => !row[2] && !row[3];
const walkable = row => row !== labels[0] && (row[2] !== TIMBER || horizontal.some(f => row[f] === WALK || row[f] === HALL));
const walkEdge = (label, f) => f === 2 || f === 3 ? label !== 0 && label !== ATRIUM && label !== TIMBER : label === WALK || label === HALL;
const carveDensity = -.12;
const maxNewCells = 4;

export function planWalkable(layout, stairs, picks, density, locks) {
  const { links } = layout;
  const ports = Array.from(picks, s => labels[s]);
  const parent = new Int16Array(picks.length).fill(-1);
  function root(i) {
    while (parent[i] >= 0) {
      if (parent[parent[i]] >= 0) parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  function join(a, b) {
    a = root(a); b = root(b);
    if (a === b) return;
    if (parent[a] > parent[b]) [a, b] = [b, a];
    parent[a] += parent[b];
    parent[b] = a;
  }
  function addWalk(i, f) {
    if (ports[i][f]) return;
    const row = ports[i].slice();
    row[f] = WALK;
    ports[i] = row;
  }
  function open(i, f, j, back) {
    addWalk(i, f);
    addWalk(j, back);
    join(i, j);
  }
  const locked = (i, f) => !!(locks[i] & (1 << f));

  const queue = [];
  const owner = new Int16Array(picks.length).fill(-1);
  const previous = new Int16Array(picks.length).fill(-1);
  const toward = new Uint8Array(picks.length);
  const depth = new Uint8Array(picks.length);
  for (let i = 0; i < ports.length; i++) {
    if (!walkable(ports[i])) continue;
    for (const [f, j, back] of links[i]) {
      const label = ports[i][f];
      if (walkEdge(label, f) && label === ports[j][back]) join(i, j);
    }
    if (!ordinary(ports[i])) continue;
    owner[i] = i;
    queue.push(i);
  }

  function openPath(i) {
    while (previous[i] >= 0) {
      const from = previous[i], f = toward[i];
      open(i, f, from, f ^ 1);
      previous[i] = -1;
      i = from;
    }
  }

  // Open only short paths between existing components, leaving deep void and
  // the sockets on existing stairs, pillars and atria untouched.
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (const [f, j, back] of links[i]) {
      if (f === 2 || f === 3 || !ordinary(ports[j]) || locked(i, f) || locked(j, back)) continue;
      if (owner[j] < 0) {
        if (depth[i] >= maxNewCells || density[j] < carveDensity) continue;
        owner[j] = owner[i];
        previous[j] = i;
        toward[j] = back;
        depth[j] = depth[i] + 1;
        queue.push(j);
      } else if (depth[i] + depth[j] <= maxNewCells && root(owner[i]) !== root(owner[j])) {
        openPath(i);
        openPath(j);
        open(i, f, j, back);
      }
    }
  }

  // The catalogue has no landing with extra ports on the stair itself. Only
  // fit new stairs in unoccupied pairs, joining two already walkable landings.
  for (const pair of stairs) {
    const { lower, upper, lowLanding, highLanding, f, back, foot, head } = pair;
    if (ports[lower] !== labels[0] || ports[upper] !== labels[0]) continue;
    if (!walkable(ports[lowLanding]) || !walkable(ports[highLanding])) continue;
    if (!ordinary(ports[lowLanding]) || !ordinary(ports[highLanding])) continue;
    if (root(lowLanding) === root(highLanding)) continue;
    if (density[lower] < carveDensity || density[upper] < carveDensity) continue;
    if (locked(lower, 2) || locked(upper, 3) || locked(lower, f) || locked(upper, f) ||
        locked(lowLanding, back) || locked(highLanding, back)) continue;
    ports[lower] = labels[foot];
    ports[upper] = labels[head];
    open(lower, f, lowLanding, back);
    open(upper, f, highLanding, back);
    join(lower, upper);
  }
  return ports;
}

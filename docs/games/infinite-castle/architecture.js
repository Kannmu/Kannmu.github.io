import { AREA, K, MAX_Y, MIN_Y, SIZE, VOLUME, adjacent, coordinates, hashAt, index,
  randomFrom } from '../foldlight/world-grid.js';
import { DECKS, DRESSING, FINISHES, KEEPS, SOFFITS } from './palace-catalog.js';
import { castleFieldAt } from './castle-field.js';
import { assembleStructure } from './castle-structure.js';
import { LEVEL, TILE } from '../foldlight/grid.js';

const bit = n => 1 << n;
const pick = mask => 31 - Math.clz32(mask & -mask);
const multiple = mask => (mask & (mask - 1)) !== 0;
const maskOf = (options, allow) => options.reduce((mask, option, n) => mask | (allow(option, n) ? bit(n) : 0), 0);
const finishMask = maskOf(FINISHES, () => true);
const soffitMask = maskOf(SOFFITS, () => true);
const commonLamp = ({ type }) => type === 'pair' || type === 'lantern';
const litRoles = new Set(['boundary', 'stair-gate', 'stair-porch', 'catch']);
const shallowRoles = new Set(['drop', 'catch', 'boundary', 'open-boundary']);

function relation(a, b, allowed) {
  const forward = new Uint32Array(a.length), backward = new Uint32Array(b.length);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (allowed(a[i], b[j], i, j)) {
    forward[i] |= bit(j);
    backward[j] |= bit(i);
  }
  return [forward, backward];
}

const deckDressing = relation(DECKS, DRESSING, (form, { type }) => {
  if (type === 'none') return true;
  if (form.frame === 'unrailed') return false;
  if (!form.half) return commonLamp({ type });
  if (type === 'eaves' || type === 'bell') return form.roof !== 'none' || !!form.portal;
  if (type === 'brazier' || type === 'store' || type === 'standard') return form.half >= 2.45;
  if (type === 'tatami') return form.roof !== 'none';
  return true;
});
const deckFinish = relation(DECKS, FINISHES, (form, finish) => {
  // Bare timber posts and paper panels can be dark; stone and lacquer forecourts need contrast.
  return finish.paper !== 'dim' || !(form.crown || form.frame === 'stone' || form.lintel);
});
const finishDressing = relation(FINISHES, DRESSING,
  (finish, dressing) => finish.paper !== 'bright' || dressing.type !== 'eaves');
const DECK_NEAR = relation(DECKS, DECKS, (a, b) => !(a.crown && b.crown));
const DECK_UP = relation(DECKS, DECKS, (lower, upper) => !lower.crown &&
  (!lower.name.endsWith('flight') || !upper.roof || upper.roof === 'none'));
const DECK_SOFFIT = relation(DECKS, SOFFITS,
  (form, soffit) => !soffit.mirror || (form.half && !form.launch && !form.crown && form.frame !== 'unrailed'));
const BELOW_SOFFIT = relation(DECKS, SOFFITS, (lower, soffit) => !soffit.mirror || !lower.crown);
const TONES_NEAR = relation(FINISHES, FINISHES, (_a, _b, i, j) => Math.abs(i - j) <= 1);
const DRESSING_NEAR = [1, 2].map(d => relation(DRESSING, DRESSING, (a, b) => {
  if (!a.group || a.group !== b.group) return true;
  if (a.group === 'sound' || a.group === 'fire') return false;
  // Single fixtures may light both sides of a crossing; avoid opposing double eaves.
  return a.type !== 'eaves' || b.type !== 'eaves' || !(a.exits & bit(d) && b.exits & bit((d + 2) & 3));
}));
const KEEP_NEAR = relation(KEEPS, KEEPS, (a, b) => !(a.big && b.big));
const KEEP_UP = relation(KEEPS, KEEPS, (below, above) => below.upper === above.lower);
const FACES = [0, 1, 2, 3, 4, 5];
const UPRIGHT = 4, allFaces = (1 << FACES.length) - 1;
const KEEP_FACE = relation(KEEPS, FACES, (form, face) => face === UPRIGHT ||
  (form.hx && !form.lower && !form.upper && !form.flip));
const FACE_CLEARANCE = relation(FACES, KEEPS, (face, neighbor) => face === UPRIGHT || !neighbor.hx);
const FACE_SOFFIT = relation(FACES, SOFFITS, (face, soffit) => face === UPRIGHT || !soffit.mirror);
const KEEP_FINISH = relation(KEEPS, FINISHES, (form, finish) => form.name !== 'air' || finish.paper === 'warm');
const KEEP_DECK = relation(KEEPS, DECKS, (keep, deck) => !(keep.big && deck.crown));
const KEEP_SOFFIT = relation(KEEPS, SOFFITS,
  (form, soffit) => !soffit.mirror || (form.hx && !form.lower && !form.upper && !form.flip));
const KEEP_BELOW_SOFFIT = relation(KEEPS, SOFFITS, (below, soffit) => !soffit.mirror || !below.hx);
const KEEP_DRESSING = relation(KEEPS, DRESSING, (form, dressing) =>
  !form.hx ? dressing.type === 'none' : dressing.type === 'none' || commonLamp(dressing));
const keepPropMask = maskOf(DRESSING, dressing => dressing.type === 'none' || commonLamp(dressing));

const WEIGHTS = new Map([DECKS, DRESSING, FINISHES, KEEPS, SOFFITS].map(options => {
  const weight = Float64Array.from(options, option => option.weight);
  // Observe mass and air first. Surface choices can propagate in both directions,
  // but must not build structures simply to give an ornament somewhere to go.
  const phase = options === DECKS || options === KEEPS ? 0 : 4;
  return [options, { weight, phase, log: weight.map(w => w * Math.log(w)) }];
}));

function formDomain({ kind, role, ports, y }, hasAbove) {
  return maskOf(DECKS, form => {
    if (kind === 'core') return form.name.endsWith('shaft');
    if (kind === 'stair') return form.name.endsWith('flight');
    if (!form.half || form.crown && (y === MAX_Y || hasAbove)) return false;
    const remaining = ports & (ports - 1);
    if (form.straight && ports !== 5 && ports !== 10 || form.cross && !multiple(remaining)) return false;
    switch (role) {
      case 'drop': return !!form.launch;
      case 'catch': return form.name.startsWith('catch-');
      case 'stair-porch': return form.name === 'stair-porch' || form.name === 'stair-hall';
      case 'stair-gate': return form.name === 'stair-gate' || form.name === 'stair-pavilion';
      case 'open-boundary': return form.name === 'open-bridge';
      case 'boundary': return form.name === 'bridge' || form.name === 'stone-walk';
      case 'great-hall': case 'hall-boundary': return form.name === 'shoji-gallery';
      case 'overlook': case 'bridgehead': return form.name === 'court';
      default: return !form.launch && !form.name.startsWith('stair-') && !form.name.startsWith('catch-');
    }
  });
}

function dressingDomain({ kind, role, drop, ports, runway = 0 }) {
  return maskOf(DRESSING, dressing => {
    const { type, dir, exits } = dressing;
    if (role === 'bridgehead' || role === 'overlook' || role === 'great-hall') return type === 'none';
    if (kind !== 'deck') return commonLamp(dressing);
    if (role === 'drop') return type === 'pair' && dir === (drop.dir & 1);
    if (litRoles.has(role)) return commonLamp(dressing) && !(exits & runway);
    if (type === 'none') return true;
    if (role === 'open-boundary') return false;
    return type !== 'eaves' || !!(ports & exits);
  });
}

const SUPPORT = (support, mask) => {
  let result = 0;
  for (; mask; mask &= mask - 1) result |= support[pick(mask)];
  return result;
};

// Indexed heap: an updated domain has one entry rather than a stream of stale
// candidates. Entropy is Shannon entropy of the remaining option weights.
function entropyOrder(domains, weights, jitter) {
  const heap = new Int16Array(domains.length), positions = heap.slice(), score = new Float64Array(domains.length);
  positions.fill(-1);
  let count = 0;
  const less = (a, b) => score[heap[a]] < score[heap[b]];
  function swap(a, b) {
    const from = heap[a], to = heap[b];
    positions[from] = b; positions[to] = a; heap[a] = to; heap[b] = from;
  }
  function up(i) {
    while (i > 0) {
      const p = (i - 1) >>> 1;
      if (!less(i, p)) break;
      swap(i, p); i = p;
    }
    return i;
  }
  function down(i) {
    for (let child = i * 2 + 1; child < count; child = i * 2 + 1) {
      if (child + 1 < count && less(child + 1, child)) child++;
      if (!less(child, i)) break;
      swap(i, child); i = child;
    }
  }
  function change(n) {
    const domain = domains[n], pos = positions[n];
    if (!multiple(domain)) {
      if (pos < 0) return;
      swap(pos, --count);
      positions[n] = -1;
      if (pos < count) down(up(pos));
      return;
    }
    const { weight, log, phase } = weights[n];
    let total = 0, weightedLog = 0;
    for (let set = domain; set; set &= set - 1) {
      const i = pick(set);
      total += weight[i]; weightedLog += log[i];
    }
    score[n] = phase + Math.log(total) - weightedLog / total + jitter[n];
    if (pos >= 0) down(up(pos));
    else { heap[count] = n; positions[n] = count; up(count++); }
  }
  return { change, first: () => count ? heap[0] : -1 };
}

function observe(mask, weights, random) {
  let total = 0;
  for (let set = mask; set; set &= set - 1) total += weights[pick(set)];
  let ticket = random() * total;
  for (let set = mask; set; set &= set - 1) {
    const variant = pick(set);
    ticket -= weights[variant];
    if (ticket < 0) return bit(variant);
  }
  return mask & -mask;
}

function* solve(initial, arcs, weights, seed) {
  // A retry changes the observations, never the legal set of modules.
  for (let attempt = 0; attempt < 3; attempt++) {
    const domains = Uint32Array.from(initial);
    const random = randomFrom((seed + attempt) >>> 0);
    const jitter = Float64Array.from(domains, () => random() * 1e-8);
    const { change, first } = entropyOrder(domains, weights, jitter);
    const q = new Uint16Array(domains.length + 1), pending = new Uint8Array(domains.length);
    let head = 0, tail = 0;
    function enqueue(i) {
      if (pending[i]) return;
      q[tail] = i; pending[i] = 1; tail = (tail + 1) % q.length;
    }
    function* propagate(trail) {
      let work = 0;
      while (head !== tail) {
        const node = q[head]; head = (head + 1) % q.length; pending[node] = 0;
        const from = domains[node];
        if (!from) return false;
        for (const [other, support] of arcs[node]) {
          const before = domains[other], after = before & SUPPORT(support, from);
          if (before === after) continue;
          if (trail) trail.push(other, before);
          domains[other] = after;
          change(other);
          if (!after) return false;
          enqueue(other);
        }
        if ((++work & 63) === 0) yield;
      }
      return true;
    }
    for (let i = 0; i < domains.length; i++) {
      enqueue(i); change(i);
      if ((i & 127) === 127) yield;
    }
    if (!(yield* propagate())) continue;
    const trail = [], frames = [];
    let backtracks = 0, steps = 0;
    while (true) {
      const node = first();
      if (node < 0) return domains;
      const chosen = observe(domains[node], weights[node].weight, random);
      frames.push({ node, left: domains[node] ^ chosen, marker: trail.length });
      trail.push(node, domains[node]); domains[node] = chosen; change(node); enqueue(node);
      let consistent = yield* propagate(trail);
      while (!consistent && frames.length && backtracks++ < 512) {
        head = tail = 0; pending.fill(0);
        const frame = frames.at(-1);
        while (trail.length > frame.marker) {
          const before = trail.pop(), i = trail.pop();
          domains[i] = before; change(i);
        }
        if (!frame.left) { frames.pop(); continue; }
        const next = observe(frame.left, weights[frame.node].weight, random);
        frame.left ^= next;
        trail.push(frame.node, domains[frame.node]); domains[frame.node] = next;
        change(frame.node); enqueue(frame.node);
        consistent = yield* propagate(trail);
        if ((backtracks & 15) === 0) yield;
      }
      if (!consistent) break;
      if ((++steps & 31) === 0) yield;
    }
  }
  throw new Error('No consistent architecture for this palace district');
}

/** Complete the visual WFC without mutating stage one's circulation cells. */
export function* collapseArchitecture(cells, seed, cx, cz, cy, reserved = new Set(), modules, fields, keeps) {
  const inTile = new Array(VOLUME);
  fields ??= coordinates.map(({ x, y, z }) => castleFieldAt(seed, (cx * SIZE + x + .5) * TILE,
    (cy * (MAX_Y - MIN_Y + 1) + y + .5) * LEVEL, (cz * SIZE + z + .5) * TILE));
  for (const cell of cells) {
    const i = index(cell.x, cell.y, cell.z);
    inTile[i] = cell;
  }
  const joins = new Map(), run = keeps?.run;
  const setJoin = (i, socket, form) => {
    if (inTile[i] || reserved.has(i)) throw new Error(`Protected pagoda socket: ${socket.id}`);
    joins.set(i, { socket, form });
  };
  if (run) {
    for (let y = MIN_Y; y <= MAX_Y; y++) {
      const form = cy === run.first && y === MIN_Y ? 'pagoda-base' :
        cy === run.last && y === MAX_Y ? 'pagoda-cap' : 'pagoda-stage';
      setJoin(index(run.x,y,run.z), run, form);
    }
  } else {
    for (const [face, sockets] of Object.entries(keeps ?? {})) {
      if (face === 'run') continue;
      const bottom = face === 'bottom';
      for (const socket of sockets) setJoin(index(socket.x, bottom ? MIN_Y : MAX_Y, socket.z), socket,
        bottom ? 'pagoda-cap' : 'pagoda-base');
    }
  }
  const structure = new Int16Array(VOLUME).fill(-1), tone = structure.slice(), prop = structure.slice(), soffit = structure.slice();
  const orientation = structure.slice();
  const initial = [], arcs = [], weights = [];
  // Quantize only the weight table cache, never coordinates or field inputs.
  const massTables = Array.from({ length: 10 }, (_, bin) => {
    const weight = Float64Array.from(KEEPS, f => f.weight * (f.hx ? .12 + (bin / 9) ** 2 * 3.2 : 1));
    return { weight, phase: 0, log: weight.map(w => w * Math.log(w)) };
  });
  const toneTables = FINISHES.map((_, preferred) => {
    const weight = Float64Array.from(FINISHES, (f, n) => f.weight * (n === preferred ? 3.2 : .7));
    return { weight, phase: 4, log: weight.map(w => w * Math.log(w)) };
  });
  const massAllowed = i => i >= 0 && (joins.has(i) || coordinates[i].y > MIN_Y && !inTile[i] && !reserved.has(i) &&
    fields[i].density > .22 && fields[i].abyss < .76);
  function node(mask, options, distribution = WEIGHTS.get(options)) {
    const id = initial.length;
    initial.push(mask); arcs.push([]); weights.push(distribution);
    return id;
  }
  function connect(a, b, pair) {
    arcs[a].push([b, pair[0]]); arcs[b].push([a, pair[1]]);
  }
  for (let i = 0; i < VOLUME; i++) {
    const cell = inTile[i], join = joins.get(i);
    const shade = cell?.contract?.palette ?? cell?.hall?.palette ?? join?.socket.palette ?? Math.min(2, Math.floor(fields[i].mood * 3));
    if (cell) {
      structure[i] = node(formDomain(cell, !!inTile[adjacent(i, 4)]), DECKS);
      tone[i] = node(cell.contract || cell.hall ? bit(shade) : finishMask, FINISHES, toneTables[shade]);
      prop[i] = node(dressingDomain(cell), DRESSING);
      connect(structure[i], tone[i], deckFinish);
      connect(structure[i], prop[i], deckDressing);
      connect(tone[i], prop[i], finishDressing);
      const below = adjacent(i, 5);
      if (cell.kind === 'deck' && below >= 0 && !inTile[below] && (!modules || modules[below].kind === K.air) &&
          !reserved.has(below) && !shallowRoles.has(cell.role)) {
        soffit[i] = node(soffitMask, SOFFITS);
        connect(structure[i], soffit[i], DECK_SOFFIT);
      }
    } else if (massAllowed(i)) {
      const vertical = [adjacent(i, 5), adjacent(i, 4)];
      const [lower, upper] = vertical.map(massAllowed);
      const valid = maskOf(KEEPS, f => join ? f.name === join.form : (lower || !f.lower) && (upper || !f.upper));
      structure[i] = node(valid, KEEPS, massTables[Math.min(9, Math.floor(fields[i].density * 10))]);
      tone[i] = node(join ? bit(shade) : finishMask, FINISHES, toneTables[shade]);
      prop[i] = node(keepPropMask, DRESSING);
      soffit[i] = node(soffitMask, SOFFITS);
      // A rotated roof projects into the two neighboring courses. Keep its
      // orientation inside the same wave as the two occupancy choices.
      if (!join && vertical.every(j => j >= 0 && !inTile[j] && !reserved.has(j))) {
        const [x,y,z] = fields[i].axis, field = [-z,x,z,-x,y,-y];
        const weight = Float64Array.from(field, (force,d) => (d === UPRIGHT ? .8 : .13) + 6 * Math.max(0,force) ** 4);
        orientation[i] = node(allFaces, FACES, { weight, phase: 2, log: weight.map(w => w * Math.log(w)) });
        connect(structure[i], orientation[i], KEEP_FACE);
        connect(orientation[i], soffit[i], FACE_SOFFIT);
      }
      connect(structure[i], tone[i], KEEP_FINISH);
      connect(structure[i], prop[i], KEEP_DRESSING);
      connect(structure[i], soffit[i], KEEP_SOFFIT);
    }
    if (i % AREA === AREA - 1) yield;
  }
  for (let i = 0; i < VOLUME; i++) {
    if (structure[i] >= 0) for (const d of [1, 2, 4]) {
      const j = adjacent(i, d);
      if (j < 0 || structure[j] < 0) continue;
      if (inTile[i] && inTile[j]) {
        connect(structure[i], structure[j], d === 4 ? DECK_UP : DECK_NEAR);
        if (!inTile[i].contract && !inTile[j].contract) connect(tone[i], tone[j], TONES_NEAR);
        if (d !== 4) connect(prop[i], prop[j], DRESSING_NEAR[d - 1]);
      } else if (!inTile[i] && !inTile[j]) {
        connect(structure[i], structure[j], d === 4 ? KEEP_UP : KEEP_NEAR);
        connect(tone[i], tone[j], TONES_NEAR);
        if (d === 4) {
          connect(structure[i], soffit[j], KEEP_BELOW_SOFFIT);
          if (orientation[i] >= 0) connect(orientation[i], structure[j], FACE_CLEARANCE);
          if (orientation[j] >= 0) connect(orientation[j], structure[i], FACE_CLEARANCE);
        }
      } else if (d !== 4) {
        const keep = inTile[i] ? j : i, deck = inTile[i] ? i : j;
        connect(structure[keep], structure[deck], KEEP_DECK);
      }
    }
    // At a two-course gap, an ordinary roof and its reflection fit, but the
    // taller upper tier on a crowned roof would meet the underside above it.
    const below = i - 2 * AREA;
    if (inTile[i] && soffit[i] >= 0 && inTile[below]) connect(structure[below], soffit[i], BELOW_SOFFIT);
    if (i % AREA === AREA - 1) yield;
  }

  const domains = yield* solve(initial, arcs, weights, hashAt(hashAt(seed, cy, 0, 0xcb4f42c5), cx, cz, 0xf81d45d7));
  const undersideAt = i => soffit[i] < 0 ? SOFFITS[0].name : SOFFITS[pick(domains[soffit[i]])].name;
  const dress = (cell, form, finish, dressing, underside) => {
    const { type, dir, exits } = dressing;
    return { ...cell,
      form: form.name, variation: finish.shade, underside,
      lighting: { paper: finish.paper, exits: dressing.group === 'light' ? exits : 0 },
      fixture: { type, dir }, ...(cell.drop && { drop: { ...cell.drop, style: form.launch } }) };
  };
  const result = cells.map(cell => {
    const i = index(cell.x, cell.y, cell.z), form = DECKS[pick(domains[structure[i]])];
    const finish = FINISHES[pick(domains[tone[i]])], dressing = DRESSING[pick(domains[prop[i]])];
    return dress(cell, form, finish, dressing, undersideAt(i));
  });
  for (let i = 0; i < VOLUME; i++) {
    if (structure[i] < 0 || inTile[i]) continue;
    const form = KEEPS[pick(domains[structure[i]])];
    if (!form.hx) continue;
    const finish = FINISHES[pick(domains[tone[i]])];
    const dressing = DRESSING[pick(domains[prop[i]])];
    result.push({ ...coordinates[i], kind: 'keep',
      form: form.name, variation: finish.shade, underside: undersideAt(i),
      orientation: orientation[i] < 0 ? UPRIGHT : pick(domains[orientation[i]]),
      ...(joins.has(i) && { keepSocket: joins.get(i).socket }),
      lighting: { paper: finish.paper, exits: dressing.exits } });
  }
  return assembleStructure(result, fields, reserved, cy);
}

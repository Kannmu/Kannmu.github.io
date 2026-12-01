import { SIZE, AREA, VOLUME, MAX_Y, K, bit, opposite, coordinates, index, adjacent,
  edgeSockets, fieldAt, hashAt, reliefAt, isEnclosed, isWalkable, LOW_GATE_Y } from './world-grid.js';
import { ARCH, LINTEL, LOGGIA, ROOFS, SCAFFOLDS } from './world-grammar.js';

const LAST = SIZE - 1;
const ground = index(0, 0, 0);
const groundIDs = Array.from({ length: AREA }, (_, i) => i + ground);
const axis = (from, to) => {
  for (let d = 0; d < 4; d++) if (adjacent(from, d) === to) return d;
  throw new Error('Strata plan: nonadjacent floors');
};
const publicFloor = (kind) => kind === K.street || kind === K.court;
const flat = (kind) => isWalkable(kind) && kind !== K.stair;
const inside = ({ x, z }) => x > 0 && x < LAST && z > 0 && z < LAST;

export function planVolume(seed, cx, cz, random, style, reserveCore = false) {
  const slots = Array.from({ length: VOLUME }, () => ({ kind: K.air, ports: 0, dir: 0 }));
  const marked = new Uint8Array(VOLUME);
  const gateCells = [], skyGates = [], buriedGates = [];
  const sample = (n) => Math.floor(random() * n);
  const turn = sample(4), mirror = sample(2);
  const shape = SCAFFOLDS[style];
  const relief = reliefAt(seed, cx, cz);
  let landmarkId = ['fountain', 'basin', 'vault', 'belfry'][style];

  function loc(x, y, z) {
    if (mirror) x = LAST - x;
    for (let t = 0; t < turn; t++) [x, z] = [LAST - z, x];
    return index(x, y, z);
  }
  const point = ([x, z], y) => loc(x, y, z);
  const kindAt = (i) => slots[i]?.kind;
  const free = (i) => i >= 0 && kindAt(i) === K.air && !marked[i] && !slots[i].modules && !slots[i].annex && !slots[i].alternates &&
    !(reserveCore && coordinates[i].y !== 0 && coordinates[i].x === 0 && coordinates[i].z === 0);
  function put(i, kind) {
    slots[i].kind = kind;
    return i;
  }
  function link(a, b) {
    const d = axis(a, b);
    slots[a].ports |= bit(d);
    slots[b].ports |= bit(opposite(d));
  }
  function stairs(low, step, top) {
    const head = adjacent(step, 4), d = axis(low, step);
    if (adjacent(head, d) !== top) throw new Error('Strata plan: detached stair top');
    put(step, K.stair);
    put(head, K.landing);
    slots[step].dir = slots[head].dir = d;
    link(low, step);
    link(head, top);
  }
  function scaffoldStair([x, z, dx, dz], y, topKind) {
    const low = loc(x, y, z), step = loc(x + dx, y, z + dz);
    const top = loc(x + 2 * dx, y + 1, z + 2 * dz);
    if (kindAt(low) === K.air) put(low, K.court);
    put(top, topKind);
    stairs(low, step, top);
    footing(step);
    footing(top);
    return top;
  }
  // Bare volumes may carry a pier; a plaza, stair head, canal or well may not.
  function canBuild(i, lintel = false) {
    if (!free(i)) return false;
    if (coordinates[i].y <= 0) return true;
    const below = adjacent(i, 5), kind = kindAt(below);
    return isEnclosed(kind) || kind === K.solid || canBuild(below, lintel) ||
      (lintel && coordinates[i].y === 1 && publicFloor(kind));
  }
  function footing(i, lintel = false) {
    if (coordinates[i].y <= 0) return;
    const below = adjacent(i, 5);
    if (isEnclosed(kindAt(below)) || kindAt(below) === K.solid) return;
    if (!canBuild(below, lintel)) {
      const { x, y, z } = coordinates[i];
      throw new Error(`Strata plan: no footing under ${shape.name} ${x},${y},${z} (${kindAt(below)})`);
    }
    const crossing = lintel && coordinates[below].y === 1 && publicFloor(kindAt(adjacent(below, 5)));
    if (!crossing) footing(below, lintel);
    put(below, coordinates[below].y === 0 ? K.gallery : K.solid);
    if (crossing) slots[below].lintel = true;
  }
  function platform(i, kind, lintel = false) {
    if (kindAt(i) === K.air) put(i, kind);
    if (kind !== K.bridge) footing(i, lintel);
    return i;
  }
  function line(a, b) {
    const { x, z } = coordinates[a], to = coordinates[b];
    const dx = Math.sign(to.x - x), dz = Math.sign(to.z - z);
    return dx ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
  }

  // Model the courtyard or excavated light well before routing, so the two
  // levels can see one another and neither street nor roof fills the opening.
  if (style === 2) for (let z = 3; z <= 5; z++) for (let x = 3; x <= 5; x++) {
    marked[loc(x, 0, z)] = 1;
    marked[loc(x, 1, z)] = 1;
    marked[loc(x, 2, z)] = 1;
  }
  for (const [x0, x1, z0, z1] of shape.plazas) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (style === 0 && (x === 2 || x === 6)) continue;
    if (style === 1 && z === 6 && (x === 3 || x === 4)) continue;
    if (style === 3 && x === 5 && z === 5) continue;
    put(loc(x, 0, z), K.court);
  }
  if (style === 1) for (let z = 1 + sample(2); z <= 5; z++) put(loc(4, 0, z), K.canal);
  let landmark = shape.landmark ? point(shape.landmark, 0) : -1;
  const center = put(point(shape.center, 0), K.court);
  const spawn = put(point(shape.spawn, 0), K.court);
  for (const lower of shape.lower) scaffoldStair(lower, 0, K.gallery);
  for (const path of shape.galleries) {
    if (path[2] === 'bridge') {
      let from = point(path[0], 1);
      const to = point(path[1], 1), d = line(from, to);
      for (let next; from !== to; from = next) {
        next = adjacent(from, d);
        if (next !== to) {
          put(next, K.bridge);
          slots[next].dir = d;
        }
        link(from, next);
      }
    } else for (let k = 0; k < path.length; k++) {
      const i = platform(point(path[k], 1), K.gallery);
      if (k) link(point(path[k - 1], 1), i);
    }
  }
  const hub = scaffoldStair(shape.ascent, 1, K.terrace);

  if (style === 2) {
    scaffoldStair([3, 4, 0, 1], -1, K.court);
    const a = put(loc(3, -1, 4), K.court);
    const b = put(loc(4, -1, 4), K.court);
    const c = put(loc(4, -1, 3), K.court);
    link(a, b);
    link(b, c);
    link(c, put(loc(5, -1, 3), K.court));
    // A perpendicular descent turns the bottom of the open well into a cellar.
    const d = put(loc(3, -2, 4), K.gallery);
    stairs(d, loc(3, -2, 3), put(loc(3, -1, 2), K.gallery));
    link(c, put(loc(4, -1, 2), K.gallery));
    link(loc(4, -1, 2), loc(3, -1, 2));
    landmark = put(loc(4, -2, 4), K.gallery);
    link(d, landmark);
    link(landmark, put(loc(5, -2, 4), K.room));
  } else if (style === 1 || relief === 2) {
    // A compact side crypt uses a separate excavation from the raised streets.
    let made = false;
    for (const x of [1, 7]) for (const z of [2, 4, 6]) {
      if (made || !free(loc(x, 0, z))) continue;
      const sign = z === 6 ? -1 : 1;
      const top = loc(x, 0, z + sign);
      if (!free(top) && !publicFloor(kindAt(top))) continue;
      scaffoldStair([x, z - sign, 0, sign], -1, K.court);
      const hall = put(loc(x === 1 ? 2 : 6, -1, z - sign), K.gallery);
      link(loc(x, -1, z - sign), hall);
      link(hall, put(loc(x === 1 ? 3 : 5, -1, z - sign), K.room));
      made = true;
    }
  }

  for (let dir = 0; dir < 4; dir++) for (const { lane, y } of edgeSockets(seed, cx, cz, dir)) {
    const i = index(dir === 1 ? LAST : dir === 3 ? 0 : lane, y, dir === 0 ? 0 : dir === 2 ? LAST : lane);
    if (y === 0) {
      put(i, K.street);
      gateCells.push(i);
    } else if (y === LOW_GATE_Y) {
      put(i, K.gallery);
      buriedGates.push(i);
    } else skyGates.push(i);
    slots[i].ports |= bit(dir);
  }

  const costs = Float32Array.from(groundIDs, () => 1 + random() * 1.8);
  function route(y, start, goals, stepCost, paint) {
    const offset = index(0, y, 0);
    const prev = new Int16Array(AREA).fill(-1);
    const dist = new Float32Array(AREA).fill(Infinity);
    const used = new Uint8Array(AREA);
    dist[start - offset] = 0;
    let left = goals.length;
    const target = new Set(goals);
    while (left) {
      let n = -1, best = Infinity;
      for (let j = 0; j < AREA; j++) if (!used[j] && dist[j] < best) {
        n = j;
        best = dist[j];
      }
      if (n < 0) throw new Error(`Strata plan: ${shape.name} could not route level ${y} at ${cx},${cz}`);
      used[n] = 1;
      const i = n + offset;
      if (target.has(i)) left--;
      for (let d = 0; d < 4; d++) {
        const j = adjacent(i, d), m = j - offset;
        if (j < 0 || used[m]) continue;
        const next = best + costs[m] * stepCost(j);
        if (next < dist[m]) {
          dist[m] = next;
          prev[m] = i;
        }
      }
    }
    for (const goal of goals) for (let i = goal; i !== start;) {
      paint(i);
      const next = prev[i - offset];
      link(i, next);
      i = next;
    }
  }

  if (buriedGates.length) {
    let hub = slots.findIndex(({kind}, i) => coordinates[i].y === LOW_GATE_Y && inside(coordinates[i]) && isEnclosed(kind));
    if (hub < 0) {
      // Carve one approach from grade inside the site. Edge cells are reserved
      // for independently agreed cross-district connections, not stair shafts.
      const start = index(0, LOW_GATE_Y, 0), offset = sample(AREA);
      for (let n = 0; hub < 0 && n < AREA; n++) {
        const low = start + (offset + n) % AREA;
        if (!inside(coordinates[low]) || !free(low)) continue;
        for (let d = 0; d < 4; d++) {
          const step = adjacent(low, d);
          if (!free(step) || !inside(coordinates[step])) continue;
          const head = adjacent(step, 4), top = adjacent(head, d);
          if (!free(head) || top < 0 || !inside(coordinates[top]) || (!free(top) && !publicFloor(kindAt(top)))) continue;
          put(low, K.gallery);
          if (free(top)) put(top, K.court);
          stairs(low, step, top);
          hub = low;
          break;
        }
      }
      if (hub < 0) throw new Error('Strata plan: no approach to the buried network');
    }
    route(LOW_GATE_Y, hub, buriedGates, i => {
      if (flat(kindAt(i))) return .65;
      return free(i) ? (inside(coordinates[i]) ? 1 : 3.8) : Infinity;
    }, i => { if (free(i)) put(i, K.gallery); });
  }

  route(2, hub, skyGates, (i) => {
    if (kindAt(i) === K.terrace) return 0.6;
    if (!canBuild(i, true)) return Infinity;
    const below = adjacent(i, 5);
    if (kindAt(below) !== K.air) return 0.8;
    if (publicFloor(kindAt(adjacent(below, 5)))) return 9;
    return inside(coordinates[i]) ? 1.6 : 2.6;
  }, (i) => platform(i, K.terrace, true));

  function riseFrom(y, roots, kind) {
    if (!roots.length) return -1;
    for (let offset = sample(roots.length), n = 0; n < roots.length; n++) {
      const low = roots[(offset + n) % roots.length];
      for (let d0 = sample(4), nDir = 0; nDir < 4; nDir++) {
        const d = (d0 + nDir) & 3;
        const step = adjacent(low, d);
        if (!canBuild(step) || !inside(coordinates[step])) continue;
        const head = adjacent(step, 4), top = adjacent(head, d);
        if (!free(head) || !canBuild(top) || !inside(coordinates[top])) continue;
        platform(step, K.stair);
        platform(top, kind);
        stairs(low, step, top);
        return top;
      }
    }
    return -1;
  }
  const roots = (y, test) => slots.flatMap((s, i) => coordinates[i].y === y && test(s.kind) ? [i] : []);
  const crest = style === 3 || relief > 0 ? riseFrom(2, roots(2, flat), K.terrace) : -1;
  if (crest >= 0) {
    if (style === 3) {
      let crown = relief > 0 ? riseFrom(3, [crest], K.terrace) : -1;
      if (crown < 0 && relief > 0) {
        // A side deck can support a second approach when a straight ascent is blocked.
        for (let d = 0; d < 4; d++) {
          const side = adjacent(crest, d);
          if (!canBuild(side) || !inside(coordinates[side])) continue;
          platform(side, K.terrace);
          link(crest, side);
          crown = riseFrom(3, [side], K.terrace);
          break;
        }
      }
      const summit = crown >= 0 ? crown : crest;
      for (let offset = sample(4), n = 0; n < 4; n++) {
        const i = adjacent(summit, (offset + n) & 3);
        if (!canBuild(i) || !inside(coordinates[i])) continue;
        platform(i, K.tower);
        link(summit, i);
        landmark = i;
        break;
      }
      if (landmark < 0) landmark = put(summit, K.tower);
    }
  }
  if (landmark < 0) {
    // The highest guaranteed observation deck is still a landmark if its
    // skyline has no room for a third ascent.
    landmark = put(hub, K.tower);
  }

  // An optional whole stair carves its head and a higher deck only when both
  // horizontal routes and the vertical socket agree. No orphan floors exist.
  let optionalRises = 0;
  const rootsOne = roots(1, (k) => isEnclosed(k));
  for (const low of rootsOne) {
    if (optionalRises >= 2) break;
    for (let turn = sample(4), n = 0; n < 4; n++) {
      const dir = (turn + n) & 3, step = adjacent(low, dir);
      if (!canBuild(step) || !inside(coordinates[step])) continue;
      const head = adjacent(step, 4), top = adjacent(head, dir);
      if (!free(head) || !canBuild(top) || !inside(coordinates[top])) continue;
      const mod = (kind, ports, weight) => ({ kind, dir, ports, weight });
      footing(step);
      footing(top);
      slots[low].extra = (slots[low].extra ?? 0) | bit(dir);
      slots[step].modules = [mod(K.air, 0, 1.1), mod(K.stair, bit(opposite(dir)), 1.6)];
      slots[head].modules = [mod(K.air, 0, 1), mod(K.landing, bit(dir), 1.2)];
      slots[top].modules = [mod(K.air, 0, 1), mod(K.terrace, bit(opposite(dir)), 1.35)];
      optionalRises++;
      break;
    }
  }

  // Optional arms are small, rooted street graphs: an occupied tile must
  // open to its parent, may grow another tile, and must agree on frontage.
  let branches = 0;
  const anchors = [...roots(2, (k) => flat(k) && k !== K.bridge), ...rootsOne];
  for (const anchor of anchors) {
    if (branches >= 8) break;
    if (sample(4) === 0) continue;
    let current = anchor;
    for (let len = 0, target = 2 + sample(2); len < target; len++) {
      let next = -1, dir = 0;
      for (let offset = sample(4), n = 0; n < 4; n++) {
        dir = (offset + n) & 3;
        const candidate = adjacent(current, dir);
        if (!canBuild(candidate) || !inside(coordinates[candidate]) || slots[candidate].annex) continue;
        next = candidate;
        break;
      }
      if (next < 0) break;
      footing(next);
      slots[current].extra = (slots[current].extra ?? 0) | bit(dir);
      slots[next].annex = true;
      slots[next].parent = bit(opposite(dir));
      if (len > 0) {
        slots[current].typed |= bit(dir);
        slots[next].typed = bit(opposite(dir));
      }
      if (len === 0) branches++;
      current = next;
    }
  }

  route(0, center, gateCells, (i) => {
    const k = kindAt(i);
    if (publicFloor(k)) return 0.57;
    if (flat(k)) return 8;
    return free(i) ? 1 : Infinity;
  }, (i) => { if (kindAt(i) === K.air) put(i, K.street); });

  for (const i of groundIDs) if (free(i)) {
    const { x, z } = coordinates[i];
    const wx = cx * SIZE + x, wz = cz * SIZE + z;
    const green = fieldAt(seed, wx, wz, 11, 0x9b437805) * .73 + fieldAt(seed, wx, wz, 3, 0x174833c7) * .27;
    const court = green > (style === 3 ? .73 : .62), room = green < .44;
    put(i, court ? K.court : room ? K.room : K.gallery);
    if (!court) slots[i].alternates = [room ? K.gallery : K.room, K.street];
  }
  const seen = new Uint8Array(VOLUME);
  seen[center] = 1;
  const queue = [center];
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    for (let from = sample(4), r = 0; r < 4; r++) {
      const j = adjacent(i, (from + r) & 3);
      if (!flat(kindAt(j))) continue;
      if (!seen[j]) {
        seen[j] = 1;
        queue.push(j);
        link(i, j);
      } else if (publicFloor(kindAt(i)) && publicFloor(kindAt(j)) || random() < 0.14) link(i, j);
    }
  }

  // The primary crypt and stair are fixed circulation. Let WFC decide whether
  // to leave earth untouched, excavate a side room, or continue into a gallery.
  const crypt = [...roots(-1, isEnclosed), ...roots(-2, isEnclosed)];
  if (crypt.length) {
    const word = hashAt(seed, cx, cz, 0x83d5a193);
    for (let n = 0, branches = 0; n < crypt.length && branches < 2; n++) {
      const anchor = crypt[(word + n) % crypt.length];
      if (anchor === landmark || !inside(coordinates[anchor])) continue;
      let current = anchor;
      for (let length = 0; length < 2; length++) {
        let next = -1, dir = 0;
        for (let turn = 0; turn < 4; turn++) {
          dir = ((word >>> (n & 15)) + turn + length) & 3;
          const candidate = adjacent(current, dir);
          if (!free(candidate) || !inside(coordinates[candidate]) || marked[adjacent(candidate, 4)]) continue;
          next = candidate;
          break;
        }
        if (next < 0) break;
        slots[current].extra = (slots[current].extra ?? 0) | bit(dir);
        slots[next].annex = 'crypt';
        slots[next].parent = bit(opposite(dir));
        if (length) {
          slots[current].typed = bit(dir);
          slots[next].typed = bit(opposite(dir));
        } else branches++;
        current = next;
      }
    }
  }

  // Roofs are optional but only sit on compatible enclosure/support. A
  // discrete regional relief changes roof massing without changing any edge.
  for (let i = ground; i < VOLUME - AREA; i++) {
    if (!isEnclosed(kindAt(i)) && !slots[i].annex) continue;
    if (i === landmark && kindAt(i) === K.tower && coordinates[i].y < MAX_Y - 1) continue;
    const above = adjacent(i, 4);
    if (!free(above) || slots[above].annex) continue;
    const choices = [K.roof];
    const { x, y, z } = coordinates[i];
    if (y === 0 && relief !== 0 && Math.min(x, z, LAST - x, LAST - z) <= 1 && sample(7) < relief) {
      choices.push(K.solid);
      const higher = adjacent(above, 4);
      if (free(higher) && !slots[higher].annex) slots[higher].alternates = [K.roof];
    }
    slots[above].alternates = choices;
  }
  const focus = point(shape.focus, 1);
  return { slots, spawn, center, focus, landmark, landmarkId, openSky: marked,
    gateCells: [...gateCells, ...skyGates, ...buriedGates], skeleton: shape.name, relief };
}

export function moduleOptions(slots) {
  return slots.map(({ kind, ports, dir, modules, annex, alternates, lintel = false, parent = 0, extra = 0, typed = 0, portal = 0 }) => {
    if (modules) return modules;
    const base = { kind, ports, dir, lintel, weight: annex ? 1.65 : 1 };
    if (portal) { base.typed = portal; base.frontage = ARCH; }
    const options = [base];
    const annexModels = annex === 'crypt' ? [K.gallery, K.room] : [K.gallery, K.terrace, K.room];
    const models = annex ? annexModels : [kind, ...(alternates ?? [])];
    for (const model of models) {
      const required = ports | (isWalkable(model) ? parent : 0);
      const optional = isWalkable(model) ? extra : 0;
      for (let flags = optional; ; flags = (flags - 1) & optional) {
        if (model !== kind || flags || required !== ports) {
          const module = { kind: model, ports: required | flags, dir, typed: typed | portal,
            frontage: portal ? ARCH : model === K.terrace ? LOGGIA : ARCH };
          if (model === K.roof) {
            for (const [form, weight] of ROOFS) options.push({ ...module, form, weight });
          } else {
            const lintelPortal = annex && model === K.room && typed & module.ports;
            options.push({ ...module, weight: model === K.gallery ? 1.4 : lintelPortal ? .63 : 1 });
            if (lintelPortal) options.push({ ...module, frontage: LINTEL, weight: .37 });
          }
        }
        if (flags === 0) break;
      }
    }
    return options;
  });
}

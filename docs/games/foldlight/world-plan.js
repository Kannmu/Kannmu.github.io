import { SIZE, AREA, VOLUME, MAX_Y, K, bit, opposite, coordinates, index, adjacent,
  edgeSockets, fieldAt, reliefAt, isEnclosed, isWalkable, LOW_GATE_Y } from './world-grid.js';
import { ARCH, LINTEL, LOGGIA, ROOFS, DISTRICT_FAMILIES } from './world-grammar.js';
import { interior } from './world-folds.js';

const LAST = SIZE - 1;
const ground = index(0, 0, 0);
const groundIDs = Array.from({ length: AREA }, (_, i) => ground + i);
const levelIDs = y => groundIDs.map(i => i + y * AREA);
const publicFloor = kind => kind === K.street || kind === K.court;
const flat = kind => isWalkable(kind) && kind !== K.stair;
const masonry = kind => isEnclosed(kind) || kind === K.solid;
const distance = (a, b) => Math.abs(coordinates[a].x - coordinates[b].x) + Math.abs(coordinates[a].z - coordinates[b].z);

// A macro domain contains all translations and turns that fit this district.
// A weighted observation reserves one footprint before the next domain is built.
function observe(candidates, random) {
  let ticket = random() * candidates.reduce((sum, c) => sum + c.weight, 0);
  return candidates.find(c => (ticket -= c.weight) < 0) ?? candidates.at(-1);
}

export function planVolume(seed, cx, cz, random, style, reserveCore = false) {
  const slots = Array.from({ length: VOLUME }, () => ({ kind: K.air, ports: 0, dir: 0 }));
  const marked = new Uint8Array(VOLUME), openSky = new Uint8Array(VOLUME);
  const gateCells = [], skyGates = [], buriedGates = [];
  const family = DISTRICT_FAMILIES[style];
  const relief = reliefAt(seed, cx, cz);
  const sample = n => Math.floor(random() * n);
  const kindAt = i => slots[i]?.kind;
  const coreCorner = i => reserveCore && coordinates[i].x === 0 && coordinates[i].z === 0;
  const coreApproach = i => reserveCore && coordinates[i].x <= 1 && coordinates[i].z <= 1;
  const free = i => i >= 0 && kindAt(i) === K.air && !marked[i] && !slots[i].modules &&
    !slots[i].annex && !slots[i].alternates && !(coordinates[i].y !== 0 && coreCorner(i));
  let landmarkSlots = [];
  const roots = (y, test) => levelIDs(y).filter(i => test(kindAt(i)));
  const put = (i, kind) => (slots[i].kind = kind, i);
  function link(a, b) {
    for (let d = 0; d < 4; d++) if (adjacent(a, d) === b) {
      slots[a].ports |= bit(d);
      slots[b].ports |= bit(opposite(d));
      return;
    }
    throw new Error('WFC composition: non-adjacent ports');
  }
  function flight(low, dir) {
    const step = adjacent(low, dir), head = adjacent(step, 4), top = adjacent(head, dir);
    return { low, step, head, top, dir };
  }
  function stairs({ low, step, head, top, dir }, topKind) {
    if (kindAt(top) === K.air) put(top, topKind);
    put(step, K.stair);
    put(head, K.landing);
    slots[step].dir = slots[head].dir = dir;
    link(low, step);
    link(head, top);
    footing(step);
    footing(top);
    return top;
  }
  // Bare volumes may carry a pier. A plaza can stay open beneath a raised
  // arcade, but cannot carry a normal pier or a stair through its walking space.
  function canBuild(i, arcade = false) {
    if (!free(i)) return false;
    if (coordinates[i].y <= 0) return true;
    const below = adjacent(i, 5), kind = kindAt(below);
    return masonry(kind) || canBuild(below, arcade) ||
      (arcade && coordinates[i].y === 2 && free(below) && publicFloor(kindAt(adjacent(below, 5))));
  }
  function footing(i, arcade = false) {
    if (coordinates[i].y <= 0) return;
    const below = adjacent(i, 5);
    if (masonry(kindAt(below))) return;
    const crossing = arcade && coordinates[below].y === 1 && publicFloor(kindAt(adjacent(below, 5)));
    if (!(free(below) && (crossing || canBuild(below, arcade)))) {
      const { x, y, z } = coordinates[i];
      throw new Error(`WFC composition: no footing under ${x},${y},${z} (${kindAt(below)})`);
    }
    if (!crossing) footing(below, arcade);
    put(below, coordinates[below].y === 0 ? K.gallery : K.solid);
    if (crossing) slots[below].lintel = true;
  }
  function rises(lows, allowed) {
    const domain = [];
    for (const low of lows) for (let dir = 0; dir < 4; dir++) {
      const f = flight(low, dir);
      if (interior(f.step) && interior(f.top) && allowed(f)) domain.push(f);
    }
    return domain;
  }
  function riseFrom(lows, kind) {
    const domain = rises(lows, ({ step, head, top }) => canBuild(step) && free(head) && canBuild(top));
    if (!domain.length) return -1;
    for (const f of domain) f.weight = 1 + .2 * slots[f.low].ports;
    return stairs(observe(domain, random), kind);
  }

  // Twin stair bays + a bounded span. No motif owns a world-space coordinate;
  // handedness, span, location and approach direction are all observations.
  const bridges = [];
  const atGrade = i => adjacent(i, 5);
  const keepsApproach = ({ low, step, top }) => interior(low) && interior(step) && interior(top) &&
    ![low, step, atGrade(top)].some(coreApproach);
  for (const a of rises(groundIDs.filter(interior), keepsApproach)) {
    for (const side of [(a.dir + 1) & 3, (a.dir + 3) & 3]) {
      let low = a.low;
      const span = [];
      for (let pad = a.top, length = 1; length <= 4; length++) {
        low = adjacent(low, side);
        pad = adjacent(pad, side);
        if (!interior(low) || !interior(pad) || coreApproach(atGrade(pad))) break;
        const b = flight(low, a.dir);
        if (length >= family.span && keepsApproach(b)) {
          const mid = atGrade(span[span.length >> 1]);
          const centering = distance(mid, groundIDs[AREA >> 1]);
          bridges.push({ a, b, side, span: span.slice(), weight: (1 + length * .13) / (1 + centering * .32) });
        }
        span.push(pad);
      }
    }
  }
  const { a, b, side, span } = observe(bridges, random);
  const focus = span[span.length >> 1];
  const belowSpan = span.map(atGrade), axis = a.dir & 1;
  if (family.water) {
    // Observe the length and start of a water run crossing the elevated bay.
    const plot = coordinates[atGrade(focus)], lane = axis ? plot.z : plot.x, across = axis ? plot.x : plot.z;
    const channels = [];
    for (let length = 4; length <= 5; length++) for (let start = 1; start + length <= LAST; start++) {
      if (across < start || across >= start + length) continue;
      const cells = Array.from({ length }, (_, i) => axis ? index(start + i, 0, lane) : index(lane, 0, start + i));
      if (!cells.some(coreApproach)) channels.push({ cells, weight: length === 4 ? 1 : .65 });
    }
    for (const i of observe(channels, random).cells) put(i, K.canal);
    landmarkSlots = belowSpan.filter(i => kindAt(i) === K.canal);
  } else if (family.well) {
    for (const i of belowSpan) marked[i] = 1;
  }
  for (const i of belowSpan) if (free(i)) put(i, K.court);
  put(a.low, K.court);
  put(b.low, K.court);
  stairs(a, K.gallery);
  stairs(b, K.gallery);
  let end = a.top;
  for (const i of span) {
    put(i, K.bridge);
    slots[i].dir = side;
    link(end, i);
    end = i;
  }
  link(end, b.top);

  let hub = riseFrom([a.top, b.top], K.terrace);
  if (hub < 0) {
    const extensions = [];
    for (const low of [a.top, b.top]) for (let d = 0; d < 4; d++) {
      const wing = adjacent(low, d);
      if (!interior(wing) || !canBuild(wing)) continue;
      for (const f of rises([wing], ({ step, head, top }) => step !== low && canBuild(step) && free(head) && canBuild(top))) {
        extensions.push({ ...f, anchor: low, weight: 1 });
      }
    }
    const f = observe(extensions, random);
    if (!f) throw new Error('WFC composition: no upper approach');
    put(f.low, K.gallery);
    footing(f.low);
    link(f.anchor, f.low);
    hub = stairs(f, K.terrace);
  }

  // Grow an irregular public room off the connected stair approaches. It
  // inherits the bay's position; neither the plaza nor spawn has fixed cells.
  const center = random() < .5 ? a.low : b.low;
  const plaza = [center], inPlaza = new Set(plaza);
  while (plaza.length < family.plaza) {
    const domain = [], visited = new Set();
    for (const root of plaza) for (let d = 0; d < 4; d++) {
      const i = adjacent(root, d);
      if (!interior(i) || coreApproach(i) || inPlaza.has(i) || visited.has(i) || !(free(i) || kindAt(i) === K.court)) continue;
      visited.add(i);
      const faces = [0, 1, 2, 3].reduce((n, d) => n + Number(inPlaza.has(adjacent(i, d))), 0);
      domain.push({ i, weight: (1 + faces * 2) / (1 + distance(i, center)) });
    }
    if (!domain.length) break;
    const { i } = observe(domain, random);
    put(i, K.court);
    inPlaza.add(i);
    plaza.push(i);
  }
  const spawn = plaza.find((i, n) => n > 0 && distance(i, center) === 1 && adjacent(i, 4) !== focus) ?? center;
  if (family.landmark === 'fountain') {
    landmarkSlots = plaza.filter(i => i !== spawn && ![a.low, b.low].includes(i) && free(adjacent(i, 4)));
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
    const offset = index(0, y, 0), target = new Set(goals);
    const prev = new Int16Array(AREA).fill(-1), dist = new Float32Array(AREA).fill(Infinity);
    const used = new Uint8Array(AREA);
    dist[start - offset] = 0;
    while (target.size) {
      let n = -1, best = Infinity;
      for (let j = 0; j < AREA; j++) if (!used[j] && dist[j] < best) { n = j; best = dist[j]; }
      if (n < 0) throw new Error(`WFC composition: ${family.name} could not route level ${y} at ${cx},${cz}`);
      used[n] = 1;
      const i = n + offset;
      target.delete(i);
      for (let d = 0; d < 4; d++) {
        const j = adjacent(i, d), m = j - offset;
        if (j < 0 || used[m]) continue;
        const next = best + costs[m] * stepCost(j);
        if (next < dist[m]) { dist[m] = next; prev[m] = i; }
      }
    }
    for (const goal of goals) for (let i = goal; i !== start;) {
      paint(i);
      const next = prev[i - offset];
      link(i, next);
      i = next;
    }
  }

  if (family.well || family.water || relief === 2 || buriedGates.length) {
    let domain = rises(levelIDs(-1).filter(interior), ({ low, step, head, top }) => free(low) && free(step) &&
      (free(head) || marked[head]) && !coreApproach(head) && kindAt(adjacent(head, 4)) === K.air &&
      (free(top) || publicFloor(kindAt(top))));
    if (family.well) {
      const belowOpening = domain.filter(f => marked[adjacent(f.low, 4)]);
      if (belowOpening.length) domain = belowOpening;
    }
    for (const f of domain) f.weight = 1 + 3 / (1 + distance(f.top, center));
    const descent = observe(domain, random);
    if (!descent) throw new Error('WFC composition: no approach to the buried network');
    const low = put(descent.low, family.well ? K.court : K.gallery);
    stairs(descent, K.court);
    const under = [];
    if (family.well) for (const i of belowSpan) {
      const j = adjacent(i, 5);
      if (kindAt(j) === K.air) { put(j, K.court); under.push(j); }
      if (flat(kindAt(j))) openSky[j] = 1;
    }
    route(-1, low, [...under, ...buriedGates], i => flat(kindAt(i)) ? .65 : free(i) ? (interior(i) ? 1 : 3.8) : Infinity,
      i => { if (free(i)) put(i, K.gallery); });
    if (family.well) {
      const deep = rises(levelIDs(-2).filter(interior), ({ low, step, head, top }) => free(low) && free(step) && free(head) &&
        flat(kindAt(top)) && interior(top));
      const f = observe(deep.map(f => ({ ...f, weight: 1 })), random);
      if (!f) throw new Error('WFC composition: no deeper gallery');
      const low = put(f.low, K.gallery);
      stairs(f, K.gallery);
    }
    if (family.well) landmarkSlots = roots(-2, kind => kind === K.gallery).filter(interior);
  }

  route(2, hub, skyGates, i => {
    if (kindAt(i) === K.terrace) return .6;
    if (!canBuild(i, true)) return Infinity;
    const below = adjacent(i, 5);
    if (masonry(kindAt(below))) return .8;
    if (publicFloor(kindAt(adjacent(below, 5)))) return i === spawn + AREA * 2 ? 18 : 8;
    return interior(i) ? 1.6 : 2.6;
  }, i => { if (free(i)) { put(i, K.terrace); footing(i, true); } });

  const crest = family.crown || relief > 0 ? riseFrom(roots(2, flat), K.terrace) : -1;
  if (family.crown) {
    let summit = crest >= 0 ? crest : hub;
    if (crest >= 0 && relief) {
      const crown = riseFrom([crest], K.terrace);
      if (crown >= 0) summit = crown;
    }
    const sites = [0, 1, 2, 3].map(d => adjacent(summit, d)).filter(i => interior(i) && canBuild(i));
    landmarkSlots = sites.length ? sites : [summit];
    for (const site of landmarkSlots) {
      if (site !== summit) {
        put(site, K.terrace);
        footing(site);
        link(summit, site);
      }
      slots[site].alternates = [...(slots[site].alternates ?? []), K.tower];
    }
  }

  // The planner only defines semantic candidates. The feature itself is a
  // module option and is collapsed together with the structural wave.
  if (!landmarkSlots.length && family.landmark) {
    landmarkSlots = groundIDs.filter(i => kindAt(i) === (family.water ? K.canal : K.court));
  }
  const landmarkId = family.landmark;
  for (const i of landmarkSlots) if (i >= 0) slots[i].landmarkRole = landmarkId;

  // Grow/retract whole stair assemblies in the volume wave, including the
  // landing and its continuation. The two endpoints alone cannot match air.
  const rootsOne = roots(1, isEnclosed);
  for (let n = 0; n < 2; n++) {
    const domain = rises(rootsOne, ({ step, head, top }) => canBuild(step) && free(head) && canBuild(top));
    if (!domain.length) break;
    const { low, step, head, top, dir } = observe(domain.map(f => ({ ...f, weight: 1 })), random);
    const mod = (kind, ports, weight) => ({ kind, dir, ports, weight });
    footing(step);
    footing(top);
    slots[low].extra = (slots[low].extra ?? 0) | bit(dir);
    slots[step].modules = [mod(K.air, 0, 1.1), mod(K.stair, bit(opposite(dir)), 1.6)];
    slots[head].modules = [mod(K.air, 0, 1), mod(K.landing, bit(dir), 1.2)];
    slots[top].modules = [mod(K.air, 0, 1), mod(K.terrace, bit(opposite(dir)), 1.35)];
  }
  function annexes(anchors, type, limit) {
    for (let branches = 0; anchors.length && branches < limit;) {
      const anchor = anchors.splice(sample(anchors.length), 1)[0];
      let current = anchor;
      for (let len = 0, target = 2 + sample(2); len < target; len++) {
        let next = -1, dir = 0;
        for (let offset = sample(4), n = 0; n < 4; n++) {
          dir = (offset + n) & 3;
          const i = adjacent(current, dir);
          if (!interior(i) || !canBuild(i) || marked[adjacent(i, 4)]) continue;
          next = i;
          break;
        }
        if (next < 0) break;
        footing(next);
        slots[current].extra = (slots[current].extra ?? 0) | bit(dir);
        slots[next].annex = type;
        slots[next].parent = bit(opposite(dir));
        if (len) {
          slots[current].typed |= bit(dir);
          slots[next].typed = bit(opposite(dir));
        } else branches++;
        current = next;
      }
    }
  }
  annexes([...roots(2, flat), ...rootsOne], 'upper', 7);
  const landmarkSet = new Set(landmarkSlots);
  annexes([...roots(-1, isEnclosed), ...roots(-2, isEnclosed)].filter(i => !landmarkSet.has(i) && interior(i)), 'crypt', 2);

  route(0, center, [...gateCells, ...roots(0, flat)], i => {
    const k = kindAt(i);
    if (publicFloor(k)) return .57;
    if (flat(k)) return 4;
    return free(i) ? 1 : Infinity;
  }, i => { if (free(i)) put(i, K.street); });

  // Choose room/court/street variants after connectivity. Optional graph
  // loops are reciprocal socket choices, not openings punched after collapse.
  for (const i of groundIDs) if (free(i)) {
    const { x, z } = coordinates[i], wx = cx * SIZE + x, wz = cz * SIZE + z;
    const green = fieldAt(seed, wx, wz, 11, 0x9b437805) * .73 + fieldAt(seed, wx, wz, 3, 0x174833c7) * .27;
    const kind = green > family.green ? K.court : green < .44 ? K.room : K.gallery;
    put(i, kind);
    slots[i].alternates = kind === K.court ? [K.street, K.gallery] : [kind === K.room ? K.gallery : K.room, K.street];
  }
  const seen = new Uint8Array(VOLUME), queue = [center];
  seen[center] = 1;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    for (let start = sample(4), k = 0; k < 4; k++) {
      const d = (start + k) & 3, j = adjacent(i, d);
      if (!flat(kindAt(j))) continue;
      if (!seen[j]) { seen[j] = 1; queue.push(j); link(i, j); }
      else if (publicFloor(kindAt(i)) && publicFloor(kindAt(j))) link(i, j);
    }
  }
  for (const i of groundIDs) {
    if (!seen[i] && flat(kindAt(i))) { put(i, K.solid); delete slots[i].alternates; }
    if (!seen[i] || coreApproach(i)) continue;
    for (const d of [1, 2]) {
      const j = adjacent(i, d);
      if (!seen[j] || coreApproach(j) || slots[i].ports & bit(d) || slots[i].extra || slots[j].extra || random() > .29) continue;
      slots[i].extra = bit(d);
      slots[j].extra = bit(opposite(d));
    }
  }

  for (let i = ground; i < VOLUME - AREA; i++) {
    if (!isEnclosed(kindAt(i)) && !slots[i].alternates?.some(isEnclosed) && !slots[i].annex) continue;
    const above = adjacent(i, 4);
    if (!free(above)) continue;
    if (landmarkSet.has(i) && kindAt(i) === K.tower && coordinates[i].y < MAX_Y - 1) continue;
    slots[above].alternates = [K.roof];
  }
  return { slots, spawn, center, focus, landmarkId, landmarkCandidates: landmarkSlots, openSky,
    gateCells: [...gateCells, ...skyGates, ...buriedGates], skeleton: family.name, relief };
}

export function moduleOptions(slots) {
  const featureKind = Object.freeze({ fountain: K.court, basin: K.canal, vault: K.gallery, belfry: K.tower });
  const addFeature = (module, role) => featureKind[role] === module.kind ? [{ ...module, feature: role }] : [module];
  return slots.map(({ kind, ports, dir, modules, annex, alternates, lintel = false, parent = 0, extra = 0,
    typed = 0, portal = 0, landmarkRole }) => {
    if (modules) return modules.flatMap(module => addFeature(module, landmarkRole));
    const base = { kind, ports, dir, lintel, weight: annex ? 1.65 : kind === K.court ? 3.1 : 1 };
    if (portal) { base.typed = portal; base.frontage = ARCH; }
    const options = addFeature(base, landmarkRole);
    const models = annex ? (annex === 'crypt' ? [K.gallery, K.room] : [K.gallery, K.terrace, K.room]) : [kind, ...(alternates ?? [])];
    for (const model of models) {
      const required = ports | (isWalkable(model) ? parent : 0);
      const optional = isWalkable(model) ? extra : 0;
      for (let flags = optional; ; flags = (flags - 1) & optional) {
        if (model !== kind || flags || required !== ports) {
          const module = { kind: model, ports: required | flags, dir, typed: typed | portal,
            frontage: portal ? ARCH : model === K.terrace ? LOGGIA : ARCH };
          if (model === K.roof) {
            for (const [form, weight] of ROOFS) options.push(...addFeature({ ...module, form, weight }, landmarkRole));
          } else {
            const lintelPortal = annex && model === K.room && typed & module.ports;
            options.push(...addFeature({ ...module, weight: model === K.gallery ? 1.4 : lintelPortal ? .63 : 1 }, landmarkRole));
            if (lintelPortal) options.push(...addFeature({ ...module, frontage: LINTEL, weight: .37 }, landmarkRole));
          }
        }
        if (!flags) break;
      }
    }
    return options;
  });
}

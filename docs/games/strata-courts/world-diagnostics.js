import { KIT_MODULES, SOCKET } from './kit-catalog.js';
import { modules, ops, primitives } from './sdf-kit.js';
import { latticePiers, nearbyColumns, scanColumns } from './column-audit.js';
import { FACE, OPPOSITE, LEVEL, SIZE, TILE, WIDTH, bandAt, cellIndex, coord, tileId, tileMicro, tileTurn } from './world-native-grid.js';
import { STATES, fits, socketFits, stateForAsset } from './world-native-rules.js';
import { MACRO_COMPAT, MACRO_NAMES } from './world-native-macro.js';
import { walkPorts } from './world-native-spawn.js';
import { GEOMETRY_EPSILON, HEAD, RADIUS, RADIUS_SQUARED, SWEEP_EPSILON, distanceSquared } from './walking.js';

const DIRECTIONS = ['north', 'east', 'south', 'west', 'up', 'down'];
const SOCKET_NAMES = Object.keys(SOCKET).map(name => name.toLowerCase().replaceAll('_', '-'));
const PRIMITIVE_NAMES = ['box', 'arch-x', 'arch-z', 'turned-pier', 'steps', 'dome', 'oculus', 'water', 'luminaire',
  'slab', 'quarter-vault', 'corbel', 'lattice-pier', 'chamfered-cap', 'stair-soffit', 'ring-beam', 'window-x',
  'window-z', 'stair-cheek', 'groin-vault'];
const VOLUME = SIZE ** 3;
const POSITIVE_FACES = [1, 2, 4];
const ROUTE_BITS = Uint8Array.from(STATES, walkPorts);
const CAPACITY = 3;
const FNV_OFFSET = 0x811c9dc5;
const hashByte = (hash, byte) => Math.imul(hash ^ byte, 0x01000193);
const hashWord = (hash, word) => hashByte(hashByte(hash, word & 255), word >>> 8);
const checksum = hash => (hash >>> 0).toString(16).padStart(8, '0');
const primitiveBits = new Uint32Array(primitives.buffer, primitives.byteOffset, primitives.length);

function stateOf(word) {
  if (word === 0) return STATES[stateForAsset(0, 0)];
  const id = tileId(word);
  return word > 0 && id > 0 && id < KIT_MODULES.length ? STATES[stateForAsset(id, tileTurn(word))] : null;
}

const wordStatus = (word, state) => word === null ? 'missing' : !state ? 'invalid' : word === 0 ? 'air' : 'occupied';
const worldCell = ({ x, footY, z }) => ({ x: Math.floor(x / TILE), y: Math.floor((footY + GEOMETRY_EPSILON) / LEVEL), z: Math.floor(z / TILE) });
const position = (cx, cy, cz) => ({ key: coord(cx, cz, cy), cx, cy, cz });
const districtAt = ({ x, y, z }) => position(Math.floor(x / SIZE), Math.floor(y / SIZE), Math.floor(z / SIZE));
const localAt = ({ x, y, z }, { cx, cy, cz }) => ({ x: x - cx * SIZE, y: y - cy * SIZE, z: z - cz * SIZE });
const offset = ({ x, y, z }, d) => ({ x: x + FACE[d][0], y: y + FACE[d][1], z: z + FACE[d][2] });
const localIndex = ({ x, y, z }) => cellIndex(x, y, z);
const inside = ({ x, y, z }) => x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE;

function lookup(land, cell, district = districtAt(cell), local = localAt(cell, district)) {
  const word = land.chunks.get(district.key)?.tiles[localIndex(local)] ?? null;
  const state = stateOf(word);
  return { cell, district, local, word, state, status: wordStatus(word, state) };
}

function primitiveProfile(asset, word) {
  const header = asset.id * 4;
  const first = modules[header], count = modules[header + 1];
  const counts = new Uint8Array(PRIMITIVE_NAMES.length), unique = new Set();
  const cornerPiers = latticePiers(word).map(({ worldCorner: [x, z], radius }) => ({ x, z, radius }));
  let hash = FNV_OFFSET, trimInstructions = 0;
  for (let n = first; n < first + count; n++) {
    const op = ops[n], p = op * 8, type = primitives[p + 3], arg = primitives[p + 7];
    unique.add(op);
    // Hash the actual unrotated f32 recipe, independent of global interning order.
    for (let k = p; k < p + 8; k++) {
      const bits = primitiveBits[k];
      hash = hashWord(hashWord(hash, bits & 0xffff), bits >>> 16);
    }
    counts[type]++;
    if ((type === 1 || type === 2) && arg < 0) trimInstructions++;
  }
  return { signature: checksum(hash), instructionCount: count, uniqueInstructions: unique.size,
    solidInstructions: count - counts[7], waterInstructions: counts[7], luminaire: Boolean(modules[header + 2]),
    kindCounts: Object.fromEntries(PRIMITIVE_NAMES.flatMap((name, i) => counts[i] ? [[name, counts[i]]] : [])),
    cornerPiers, trimInstructions };
}

const hasRoute = (s, d) => Boolean(ROUTE_BITS[s.id] & (1 << d));
function connection(a, b, d) {
  const back = OPPOSITE[d];
  if (hasRoute(a, d) && hasRoute(b, back)) return 'walk';
  if (d >= 4) return null;
  const first = a.faces[d], second = b.faces[back];
  if (first === SOCKET.CANAL && second === SOCKET.CANAL) return 'water';
  return first === SOCKET.WADE || second === SOCKET.WADE ? 'wade' : null;
}

const socketAt = (s, d) => !s ? null : d < 4 ? SOCKET_NAMES[s.faces[d]] : d === 4 ? s.up : s.down;

function modelSnapshot(land, cell) {
  const here = lookup(land, cell), { state, status, word, district, local } = here;
  const neighbors = FACE.map((_, d) => lookup(land, offset(cell, d)));
  const faces = neighbors.map((neighbor, d) => {
    const there = neighbor.state, back = OPPOSITE[d];
    const verdict = !state ? 'unavailable' : neighbor.status === 'missing' ? 'unverified' : !there ? 'unavailable' :
      fits(state.id, there.id, d) ? 'compatible' : 'mismatch';
    return { direction: DIRECTIONS[d], socket: socketAt(state, d), neighborSocket: socketAt(there, back),
      neighborStatus: neighbor.status, neighborRole: there?.role ?? null, crossDistrict: district.key !== neighbor.district.key,
      status: verdict, connection: verdict === 'compatible' ? connection(state, there, d) : null,
      sideProfileFits: d < 4 && state && there ? socketFits(state.faces[d], there.faces[back]) : null };
  });
  const base = { cell, district, local, status, packedWord: word, asset: null, primitive: null, faces, paths: null, support: null };
  if (status !== 'occupied') return base;
  const asset = KIT_MODULES[tileId(word)], turn = tileTurn(word), micro = tileMicro(word);
  const declared = DIRECTIONS.filter((_, d) => hasRoute(state, d));
  const verified = faces.filter(f => f.connection === 'walk').map(f => f.direction);
  const unverified = faces.filter((f, d) => f.status === 'unverified' && hasRoute(state, d)).map(f => f.direction);
  const oppositePairs = [0, 1, 4].filter(d => faces[d].connection === 'walk' && faces[OPPOSITE[d]].connection === 'walk')
    .map(d => [DIRECTIONS[d], DIRECTIONS[OPPOSITE[d]]]);
  const below = neighbors[5].state;
  const anchors = state.down === 'span' ? faces.filter((_, d) => d < 4 &&
    (state.anchor === d || state.role === 'bridge' && Boolean(state.ports & (1 << d)))) : [];
  const loadFace = state.down === 'load' ? [faces[5]] : anchors;
  const supportStatus = !loadFace.length ? 'not-required' : loadFace.some(f => f.status === 'mismatch') ? 'mismatch' :
    loadFace.some(f => f.status === 'unavailable') ? 'unavailable' : loadFace.some(f => f.status === 'unverified') ? 'unverified' : 'matched';
  const bearingPatch = below?.contactTop ?? null;
  return { ...base, asset: { id: asset.id, name: asset.name, role: asset.role, style: asset.style, form: asset.form ?? null,
    hand: asset.hand, turn, rotationDegrees: turn * 90, profile: asset.support, micro, cornerMask: micro & 15, trimVariant: micro >>> 4 },
    primitive: primitiveProfile(asset, word), paths: { declared, verified, unverified, oppositePairs },
    support: { profile: asset.support, mode: state.down, status: supportStatus, requiredPatch: state.loadFoot, bearingPatch,
      missingPatch: bearingPatch === null ? null : state.loadFoot & ~bearingPatch,
      anchorFaces: anchors.map(f => ({ direction: f.direction, status: f.status })) } };
}

const edgeCounts = () => ({ total: 0, compatible: 0, mismatches: 0, unverified: 0, invalid: 0,
  walk: 0, water: 0, wade: 0, unverifiedPortFaces: 0, loadMismatches: 0, unverifiedLoads: 0 });

function recordEdge(tally, a, b, d, missingPage = false) {
  tally.total++;
  if (missingPage) {
    tally.unverified++;
    if (a && hasRoute(a, d)) tally.unverifiedPortFaces++;
    if (a && d === 5 && a.down === 'load') tally.unverifiedLoads++;
  } else if (!a || !b) tally.invalid++;
  else if (!fits(a.id, b.id, d)) {
    tally.mismatches++;
    if (d === 4 && b.down === 'load' || d === 5 && a.down === 'load') tally.loadMismatches++;
  } else {
    tally.compatible++;
    const kind = connection(a, b, d);
    if (kind) tally[kind]++;
    return kind;
  }
  return null;
}

function districtCore(tiles) {
  const states = new Array(VOLUME), assets = new Set(), profiles = new Set(), orientations = new Set();
  const byRole = {}, byLayer = [], internal = edgeCounts();
  const assembly = { distinctAssets: 0, distinctProfiles: 0, distinctOrientations: 0, primitiveInstructions: 0,
    waterInstructions: 0, emissiveCells: 0, bearingCells: 0, loadCells: 0, spanCells: 0 };
  const occupancy = { total: VOLUME, occupied: 0, air: 0, invalid: 0, fraction: 0, byLayer, byRole };
  const degree = new Uint8Array(VOLUME), parent = new Int16Array(VOLUME).fill(-1), areas = new Uint16Array(VOLUME);
  const routes = { cells: 0, links: 0, components: 0, largest: 0, isolated: 0 };
  let hash = FNV_OFFSET;
  for (let y = 0; y < SIZE; y++) {
    const layer = { y, occupied: 0, air: 0, invalid: 0, routeCells: 0 };
    byLayer.push(layer);
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
      const i = cellIndex(x, y, z), word = tiles[i], s = states[i] = stateOf(word);
      hash = hashWord(hash, word);
      const status = wordStatus(word, s);
      occupancy[status]++;
      layer[status]++;
      if (status !== 'occupied') continue;
      const id = tileId(word), asset = KIT_MODULES[id], h = id * 4;
      byRole[asset.role] = (byRole[asset.role] ?? 0) + 1;
      assets.add(id);
      profiles.add(asset.support);
      orientations.add(word & 1023);
      if (s.up === 'bearing') assembly.bearingCells++;
      if (s.down === 'load') assembly.loadCells++;
      if (s.down === 'span') assembly.spanCells++;
      assembly.primitiveInstructions += modules[h + 1];
      assembly.emissiveCells += Number(Boolean(modules[h + 2]));
      if (asset.role === 'water') for (let n = modules[h], end = n + modules[h + 1]; n < end; n++) {
        if (primitives[ops[n] * 8 + 3] === 7) assembly.waterInstructions++;
      }
      if (ROUTE_BITS[s.id]) {
        routes.cells++;
        layer.routeCells++;
        parent[i] = i;
      }
    }
  }
  const root = i => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  for (let y = 0; y < SIZE; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = cellIndex(x, y, z);
    for (const d of POSITIVE_FACES) {
      const neighbor = offset({ x, y, z }, d);
      if (!inside(neighbor)) continue;
      const j = localIndex(neighbor);
      if (recordEdge(internal, states[i], states[j], d) !== 'walk') continue;
      degree[i]++;
      degree[j]++;
      parent[root(i)] = root(j);
    }
  }
  routes.links = internal.walk;
  for (let i = 0; i < VOLUME; i++) if (parent[i] >= 0) {
    const group = root(i);
    if (!areas[group]) routes.components++;
    routes.largest = Math.max(routes.largest, ++areas[group]);
    if (!degree[i]) routes.isolated++;
  }
  occupancy.fraction = occupancy.occupied / VOLUME;
  assembly.distinctAssets = assets.size;
  assembly.distinctProfiles = profiles.size;
  assembly.distinctOrientations = orientations.size;
  return { states, checksum: checksum(hash), occupancy, assembly, internal, routes };
}

function boundarySnapshot(core, neighbors, macro) {
  const boundary = edgeCounts(), theme = MACRO_NAMES.indexOf(macro);
  const byDirection = neighbors.map((chunk, d) => {
    const edges = edgeCounts(), tiles = chunk?.tiles;
    const side = d === 0 || d === 3 || d === 5 ? 0 : SIZE - 1;
    const other = SIZE - 1 - side;
    for (let v = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++) {
      const [x, y, z] = d === 0 || d === 2 ? [u, v, side] : d < 4 ? [side, v, u] : [u, side, v];
      const j = d === 0 || d === 2 ? cellIndex(u, v, other) : d < 4 ? cellIndex(other, v, u) : cellIndex(u, other, v);
      recordEdge(edges, core.states[cellIndex(x, y, z)], tiles ? stateOf(tiles[j]) : null, d, !tiles);
    }
    for (const name of Object.keys(boundary)) boundary[name] += edges[name];
    const otherTheme = MACRO_NAMES.indexOf(chunk?.macro);
    const macroStatus = !chunk ? 'unverified' : theme < 0 || otherTheme < 0 ? 'unavailable' :
      MACRO_COMPAT[d][theme] & (1 << otherTheme) ? 'compatible' : 'mismatch';
    return { direction: DIRECTIONS[d], resident: Boolean(chunk), neighborMacro: chunk?.macro ?? null, macroStatus, ...edges };
  });
  return { boundary, byDirection };
}

const optionalMetric = n => Number.isFinite(n) ? n : null;
const TIMING_PHASES = ['setup', 'tiles', 'spawn', 'themeLookup', 'summary', 'total'];
const generationTiming = timing => timing ? Object.fromEntries(TIMING_PHASES.map(phase => [phase, optionalMetric(timing[phase])])) : null;
const blankDistrict = place => ({ ...place, status: 'missing', macro: null, checksum: null,
  occupancy: null, assembly: null, interfaces: null, routes: null, quality: null, generation: null });

function districtSnapshot(place, chunk, core, { boundary, byDirection }) {
  const { internal } = core, solve = chunk.solve;
  return { ...place, status: chunk.detail ? 'detail' : chunk.skyline ? 'skyline' : 'outline', macro: chunk.macro ?? null,
    checksum: core.checksum, occupancy: core.occupancy, assembly: core.assembly,
    interfaces: { internal, boundary, byDirection },
    routes: { ...core.routes, verifiedExits: boundary.walk, unverifiedExits: boundary.unverifiedPortFaces },
    quality: { invalidWords: core.occupancy.invalid, localSocketMismatches: internal.mismatches,
      crossDistrictSocketMismatches: boundary.mismatches, unverifiedInterfaces: boundary.unverified,
      unverifiedPortFaces: boundary.unverifiedPortFaces, loadMismatches: internal.loadMismatches + boundary.loadMismatches,
      unverifiedLoads: boundary.unverifiedLoads },
    // These are actual generator-job deltas, not timings or a measure of output complexity.
    generation: solve || chunk.generationTimings ? { variantSelections: optionalMetric(solve?.detailObservations),
      macroCacheMisses: optionalMetric(solve?.macroObservations), solverCacheHits: optionalMetric(solve?.boundaryHits),
      timingMs: generationTiming(chunk.generationTimings) } : null };
}

function streamingSnapshot(land, stream) {
  if (!stream) return null;
  const ready = new Set();
  for (let i = stream.readyHead; i < stream.ready.length; i++) ready.add(stream.ready[i].job.key);
  const counts = { wantedResident: 0, queuedForInstall: 0, generating: 0, waitingToStart: 0 };
  const priorities = { detail: { ...counts }, outline: { ...counts }, skyline: { ...counts } };
  const result = { ...counts, priorities, mode: stream.localOnly ? 'local' : 'worker', paused: Boolean(stream.paused),
    reconciling: Boolean(stream.pendingReconcile), residentUnwanted: land.chunks.size, activeWorkers: 0,
    idleWorkers: 0, localGenerating: Boolean(stream.local), waitingForDetail: 0, obsoleteQueued: 0, obsoleteGenerating: 0 };
  for (const [key, request] of stream.wanted) {
    const resident = land.chunks.get(key);
    const stage = resident ? 'wantedResident' : ready.has(key) ? 'queuedForInstall' : stream.inFlight.has(key) ? 'generating' : 'waitingToStart';
    if (resident) {
      result.residentUnwanted--;
      if (request.detail && !resident.detail) result.waitingForDetail++;
    }
    result[stage]++;
    priorities[request.skyline ? 'skyline' : request.detail ? 'detail' : 'outline'][stage]++;
  }
  for (const key of ready) if (!stream.wanted.has(key)) result.obsoleteQueued++;
  for (const key of stream.inFlight.keys()) if (!stream.wanted.has(key) && !ready.has(key)) result.obsoleteGenerating++;
  for (const slot of stream.workers) result[slot.job ? 'activeWorkers' : 'idleWorkers']++;
  return result;
}

function collisionSnapshot(land, explorer) {
  const { x, z, footY } = explorer, height = explorer.collisionHeight ?? HEAD;
  const waitingBand = Number.isSafeInteger(explorer.waitingForBand) ? explorer.waitingForBand : null;
  const bands = new Set();
  for (let cy = bandAt(footY + GEOMETRY_EPSILON); cy <= bandAt(footY + height - GEOMETRY_EPSILON); cy++) bands.add(cy);
  if (waitingBand !== null) bands.add(waitingBand);
  const result = { pending: Boolean(explorer.pending), grounded: Boolean(explorer.grounded), waitingBand,
    required: 0, ready: 0, missing: 0, outlineOnly: 0, missingPages: [] };
  // Match WalkingLand.hasCollision's strict capsule-footprint intersection; the
  // waiting band may be outside the current foot-to-head span while falling.
  for (const cy of bands) for (let cz = Math.floor((z - RADIUS) / WIDTH); cz <= Math.floor((z + RADIUS) / WIDTH); cz++) {
    for (let cx = Math.floor((x - RADIUS) / WIDTH); cx <= Math.floor((x + RADIUS) / WIDTH); cx++) {
      if (distanceSquared(x - cx * WIDTH, z - cz * WIDTH, 0, 0, WIDTH, WIDTH) >= RADIUS_SQUARED - SWEEP_EPSILON) continue;
      const page = position(cx, cy, cz), loaded = land.chunks.get(page.key);
      result.required++;
      if (loaded?.detail) { result.ready++; continue; }
      result[loaded ? 'outlineOnly' : 'missing']++;
      result.missingPages.push({ ...page, status: loaded ? 'outline' : 'missing' });
    }
  }
  return result;
}

// A district has 512 words and six 8x8 interfaces. Scan only those pages;
// installed tile arrays never change in place. Keep a few recent summaries so
// streaming changes or stepping back across the last edge need not rescan them.
export function createWorldDiagnostics() {
  const cores = new Map();
  let lastBoundary, lastColumnScan;
  return { sample(land, explorer, stream, { cell, vertex, position: hitPosition, focusDistrict = false } = {}) {
    const feet = worldCell(explorer);
    const point = Array.isArray(cell) ? { x: cell[0], y: cell[1], z: cell[2] } : cell;
    const focused = point && [point.x, point.y, point.z].every(Number.isSafeInteger) ? { x: point.x, y: point.y, z: point.z } : feet;
    const place = districtAt(focusDistrict ? focused : feet), chunk = land.chunks.get(place.key);
    let district = blankDistrict(place);
    if (chunk) {
      const { tiles } = chunk;
      let core = cores.get(tiles);
      if (!core) core = districtCore(tiles);
      cores.delete(tiles);
      cores.set(tiles, core);
      if (cores.size > CAPACITY) cores.delete(cores.keys().next().value);
      const neighbors = FACE.map(([dx, dy, dz]) => land.chunks.get(coord(place.cx + dx, place.cz + dz, place.cy + dy)));
      if (lastBoundary?.core !== core || lastBoundary.macro !== chunk.macro ||
          neighbors.some((page, d) => page?.tiles !== lastBoundary.tiles[d] || page?.macro !== lastBoundary.themes[d])) {
        lastBoundary = { core, macro: chunk.macro, tiles: neighbors.map(page => page?.tiles), themes: neighbors.map(page => page?.macro),
          snapshot: boundarySnapshot(core, neighbors, chunk.macro) };
      }
      district = districtSnapshot(place, chunk, core, lastBoundary.snapshot);
    }
    // A vertex at a district edge can depend on the diagonal page as well.
    const halo = [-1, 0, 1].flatMap(dz => [-1, 0, 1].map(dx => land.chunks.get(coord(place.cx + dx, place.cz + dz, place.cy))));
    if (lastColumnScan?.key !== place.key || halo.some((page, i) => page !== lastColumnScan.halo[i])) {
      lastColumnScan = { key: place.key, halo, snapshot: scanColumns(land, place) };
    }
    const columns = { ...nearbyColumns(land, [focused.x, focused.y, focused.z], { vertex, position: hitPosition }),
      district: lastColumnScan.snapshot };
    return { model: modelSnapshot(land, focused), columns,
      world: { district, streaming: streamingSnapshot(land, stream), collision: collisionSnapshot(land, explorer) } };
  } };
}

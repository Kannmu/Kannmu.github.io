import { FNV32_OFFSET, fnv32Step } from '../shared/world-hash.mjs';
import { KIT_MODULES, socketName, WATER_BANK } from './kit-catalog.js';
import { modules, ops, primitives, PRIMITIVE_NAMES } from './sdf-kit.js';
import { nearbyColumns, scanColumns } from './column-audit.js';
import { FACE, OPPOSITE, SIZE, WIDTH, bandAt, bandBase, cellAt, cellIndex, coord, tileId, tileMirror, tileMicro, tileTurn } from './world-native-grid.js';
import { STATES, fits, stateForAsset } from './world-native-rules.js';
import { auditCorners, neighborPages } from './dual-audit.js';
import { walkPorts, walkGraph, walkJoin, faceLane } from './walk-graph.js';
import { GEOMETRY_EPSILON, HEAD, RADIUS, RADIUS_SQUARED, SWEEP_EPSILON, distanceSquared } from './walking.js';

const DIRECTIONS = ['north', 'east', 'south', 'west', 'up', 'down'];
const VOLUME = SIZE ** 3;
const POSITIVE_FACES = [1, 2, 4];
const ROUTE_BITS = Uint8Array.from(STATES, walkPorts);
const CAPACITY = 3;
const hashWord = (hash, word) => fnv32Step(fnv32Step(hash, word & 255), word >>> 8);
const checksum = hash => (hash >>> 0).toString(16).padStart(8, '0');
const primitiveBits = new Uint32Array(primitives.buffer, primitives.byteOffset, primitives.length);

function stateOf(word) {
  if (word === 0) return STATES[stateForAsset(0, 0)];
  const id = tileId(word);
  return word > 0 && id > 0 && id < KIT_MODULES.length ? STATES[stateForAsset(id, tileTurn(word), tileMirror(word))] : null;
}

const wordStatus = (word, state) => word === null ? 'missing' : !state ? 'invalid' : word === 0 ? 'air' : 'occupied';
const worldCell = ({ x, footY, z }) => ({ x: cellAt(x), y: cellAt(footY + GEOMETRY_EPSILON), z: cellAt(z) });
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

function primitiveProfile(asset) {
  const header = asset.id * 4;
  const first = modules[header], count = modules[header + 1];
  const counts = new Uint8Array(PRIMITIVE_NAMES.length), unique = new Set();
  let hash = FNV32_OFFSET;
  for (let n = first; n < first + count; n++) {
    const op = ops[n], p = op * 8, type = primitives[p + 3];
    unique.add(op);
    // Hash the actual unrotated f32 recipe, independent of global interning order.
    for (let k = p; k < p + 8; k++) {
      const bits = primitiveBits[k];
      hash = hashWord(hashWord(hash, bits & 0xffff), bits >>> 16);
    }
    counts[type]++;
  }
  return { signature: checksum(hash), instructionCount: count, uniqueInstructions: unique.size,
    solidInstructions: count - counts[7], waterInstructions: counts[7],
    // Program size, not a fictional per-ray hit count: actual work depends on
    // the ray and its early exit, and cannot be inferred from a tile word.
    candidateBounds:count, solidCandidates:count-counts[7], waterCandidates:counts[7],
    program:{boundsMasks:!!(modules[header+2]>>>31),closedFaceMask:modules[header+2]&63,fullMass:!!(modules[header+2]&64)},
    kindCounts: Object.fromEntries(PRIMITIVE_NAMES.flatMap((name, i) => counts[i] ? [[name, counts[i]]] : [])) };
}

const hasRoute = (s, d) => Boolean(ROUTE_BITS[s.id] & (1 << d));
function connection(a, b, d) {
  const back = OPPOSITE[d];
  if (walkJoin(a,b,d))return a.faces[d]===WATER_BANK||b.faces[back]===WATER_BANK?'wade':'walk';
  if (d >= 4) return null;
  return faceLane(a.wetMask,d) & faceLane(b.wetMask,back) ? 'water' : null;
}

const socketAt=(s,d)=>s?socketName(s.faces[d]):null;

function modelSnapshot(land, cell) {
  const here = lookup(land, cell), { state, status, word, district, local } = here;
  const neighbors = FACE.map((_, d) => lookup(land, offset(cell, d)));
  const faces = neighbors.map((neighbor, d) => {
    const there = neighbor.state, back = OPPOSITE[d];
    const verdict = !state ? 'unavailable' : neighbor.status === 'missing' ? 'unverified' : !there ? 'unavailable' :
      fits(state.id, there.id, d) ? 'compatible' : 'mismatch';
    return { direction: DIRECTIONS[d], socket: socketAt(state, d), neighborSocket: socketAt(there, back),
      neighborStatus: neighbor.status, neighborRole: there?.role ?? null, crossDistrict: district.key !== neighbor.district.key,
      status: verdict, connection: verdict === 'compatible' ? connection(state, there, d) : null };
  });
  const base = { cell, district, local, status, packedWord: word, asset: null, primitive: null, faces, paths: null, support: null };
  if (status !== 'occupied') return base;
  const asset = KIT_MODULES[tileId(word)], turn = tileTurn(word), micro = tileMicro(word);
  const declared = DIRECTIONS.filter((_, d) => hasRoute(state, d));
  const verified = faces.filter(f => f.connection === 'walk'||f.connection==='wade').map(f => f.direction);
  const unverified = faces.filter((f, d) => f.status === 'unverified' && hasRoute(state, d)).map(f => f.direction);
  const oppositePairs = [0, 1, 4].filter(d => faces[d].connection === 'walk' && faces[OPPOSITE[d]].connection === 'walk')
    .map(d => [DIRECTIONS[d], DIRECTIONS[OPPOSITE[d]]]);
  const below = neighbors[5].state;
  const anchors = state.anchorMask ? faces.filter((_,d)=>d<4 && state.anchorMask&1<<d) : [];
  const loadFace = state.loadFoot ? [faces[5]] : anchors;
  const supportStatus = !loadFace.length ? 'not-required' : (below && (state.loadFoot & ~below.contactTop)) || loadFace.some(f => f.status === 'mismatch') ? 'mismatch' :
    loadFace.some(f => f.status === 'unavailable') ? 'unavailable' : loadFace.some(f => f.status === 'unverified') ? 'unverified' : 'matched';
  const bearingPatch = below?.contactTop ?? null;
  return { ...base, asset: { id: asset.id, name: asset.name, role: asset.role, style: asset.style, form: asset.form ?? null,
    mirror: Boolean(tileMirror(word)), turn, rotationDegrees: turn * 90, profile: asset.support, micro, volume:state.volume, section:state.section,flight:state.flight,pier:state.pier,faces: DIRECTIONS.map((_,d)=>socketAt(state,d)) },
    primitive: primitiveProfile(asset), paths: { declared, verified, unverified, oppositePairs },
    support: { profile: asset.support, mode: state.down, status: supportStatus, requiredPatch: state.loadFoot, bearingPatch,
      missingPatch: bearingPatch === null ? null : state.loadFoot & ~bearingPatch,
      roofSpan:state.roofSpan,bearingPads:state.bearingPads,anchorFaces: anchors.map(f => ({ direction: f.direction, status: f.status })) } };
}

const edgeCounts = () => ({ total: 0, compatible: 0, mismatches: 0, unverified: 0, invalid: 0,
  walk: 0, water: 0, wade: 0, unverifiedPortFaces: 0, loadMismatches: 0, unverifiedLoads: 0 });

function recordEdge(tally, a, b, d, missingPage = false) {
  tally.total++;
  if (missingPage) {
    tally.unverified++;
    if (a && hasRoute(a, d)) tally.unverifiedPortFaces++;
    if (a && d === 5 && a.loadFoot) tally.unverifiedLoads++;
  } else if (!a || !b) tally.invalid++;
  else if (!fits(a.id, b.id, d)) {
    tally.mismatches++;
    if (d === 4 && b.loadFoot || d === 5 && a.loadFoot) tally.loadMismatches++;
  } else {
    if(d===4&&(b.loadFoot&~a.contactTop)||d===5&&(a.loadFoot&~b.contactTop))tally.loadMismatches++;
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
    waterInstructions: 0, candidateBounds:0, solidCandidates:0, waterCandidates:0,certifiedSolidFaces:0,fullMassCells:0,boundsPrograms:0,bearingCells: 0, loadCells: 0, spanCells: 0 };
  const occupancy = { total: VOLUME, occupied: 0, air: 0, invalid: 0, fraction: 0, byLayer, byRole };
  let hash = FNV32_OFFSET;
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
      orientations.add((id*4+tileTurn(word))*2+tileMirror(word));
      if (s.contactTop) assembly.bearingCells++;
      if (s.loadFoot) assembly.loadCells++;
      if (s.anchorMask) assembly.spanCells++;
      assembly.primitiveInstructions += modules[h + 1];
      assembly.candidateBounds += modules[h+1];const flags=modules[h+2];
      assembly.boundsPrograms+=flags>>>31;assembly.fullMassCells+=Number(!!(flags&64));
      for(let bits=flags&63;bits;bits&=bits-1)assembly.certifiedSolidFaces++;
      if (modules[h+3]) for (let n = modules[h], end = n + modules[h + 1]; n < end; n++) {
        if (primitives[ops[n] * 8 + 3] === 7) assembly.waterInstructions++;
      }
      if (ROUTE_BITS[s.id]) {
        layer.routeCells++;
      }
    }
  }
  for (let y = 0; y < SIZE; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = cellIndex(x, y, z);
    for (const d of POSITIVE_FACES) {
      const neighbor = offset({ x, y, z }, d);
      if (!inside(neighbor)) continue;
      const j = localIndex(neighbor);
      recordEdge(internal, states[i], states[j], d);
    }
  }
  const routes=walkGraph(states,fits).census;
  occupancy.fraction = occupancy.occupied / VOLUME;
  assembly.waterCandidates=assembly.waterInstructions;
  assembly.solidCandidates=assembly.candidateBounds-assembly.waterCandidates;
  assembly.distinctAssets = assets.size;
  assembly.distinctProfiles = profiles.size;
  assembly.distinctOrientations = orientations.size;
  return { states, checksum: checksum(hash), occupancy, assembly, internal, routes };
}

function boundarySnapshot(core, neighbors, halo) {
  const boundary = edgeCounts();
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
    return { direction: DIRECTIONS[d], resident: Boolean(chunk), neighborMacro: chunk?.macro ?? null, ...edges };
  });
  return { boundary, byDirection, topology: auditCorners(core.states,halo,stateOf) };
}

const optionalMetric = n => Number.isFinite(n) ? n : null;
const TIMING_PHASES = ['setup', 'tiles', 'spawn', 'themeLookup', 'summary', 'total'];
const generationTiming = timing => timing ? Object.fromEntries(TIMING_PHASES.map(phase => [phase, optionalMetric(timing[phase])])) : null;
const blankDistrict = place => ({ ...place, status: 'missing', macro: null, checksum: null,
  occupancy: null, assembly: null, interfaces: null, routes: null, quality: null, generation: null });

function districtSnapshot(place, chunk, core, { boundary, byDirection, topology }) {
  const { internal } = core, solve = chunk.solve;
  return { ...place, status: chunk.detail ? 'detail' : chunk.skyline ? 'skyline' : 'outline', macro: chunk.macro ?? null,
    checksum: core.checksum, occupancy: core.occupancy, assembly: core.assembly,
    interfaces: { internal, boundary, byDirection, topology },
    routes: { ...core.routes, verifiedExits: boundary.walk, unverifiedExits: boundary.unverifiedPortFaces },
    quality: { invalidWords: core.occupancy.invalid, localSocketMismatches: internal.mismatches,
      crossDistrictSocketMismatches: boundary.mismatches, unverifiedInterfaces: boundary.unverified,
      unverifiedPortFaces: boundary.unverifiedPortFaces, loadMismatches: internal.loadMismatches + boundary.loadMismatches,
      unverifiedLoads: boundary.unverifiedLoads,
       bridgeAnchorMismatches:topology.local.bridgeAnchors.mismatches+topology.boundary.bridgeAnchors.mismatches,
       stairMismatches:topology.local.stairPairs.mismatches+topology.boundary.stairPairs.mismatches,
       tallMismatches:topology.local.tallPairs.mismatches+topology.boundary.tallPairs.mismatches,
       bearingMismatches:topology.local.bearing.mismatches+topology.boundary.bearing.mismatches,
       unguardedLedges:topology.local.ledgeGuards.mismatches+topology.boundary.ledgeGuards.mismatches },
    // These are actual generator-job deltas, not timings or a measure of output complexity.
    generation: solve || chunk.generationTimings ? { observations: optionalMetric(solve?.observations),
      propagations: optionalMetric(solve?.propagations), backtracks: optionalMetric(solve?.backtracks), restarts: optionalMetric(solve?.restarts),
      certifiedCompletions: optionalMetric(solve?.completions), regionsByDimension: solve?.stages ? Array.from(solve.stages) : null,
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
  for (const cy of bands) for (let cz = bandAt(z - RADIUS); cz <= bandAt(z + RADIUS); cz++) {
    for (let cx = bandAt(x - RADIUS); cx <= bandAt(x + RADIUS); cx++) {
      if (distanceSquared(x - bandBase(cx), z - bandBase(cz), 0, 0, WIDTH, WIDTH) >= RADIUS_SQUARED - SWEEP_EPSILON) continue;
      const page = position(cx, cy, cz), loaded = land.chunks.get(page.key);
      result.required++;
      if (loaded?.detail) { result.ready++; continue; }
      result[loaded ? 'outlineOnly' : 'missing']++;
      result.missingPages.push({ ...page, status: loaded ? 'outline' : 'missing' });
    }
  }
  return result;
}

// Tile arrays are immutable; cache each local summary independently of the
// 26-page halo used by the face, edge and corner comparisons.
export function createWorldDiagnostics() {
  const cores = new Map();
  let lastBoundary, lastColumnScan;
  return { sample(land, explorer, stream, { cell, vertex, position: hitPosition, focusDistrict = false } = {}) {
    const feet = worldCell(explorer);
    const point = Array.isArray(cell) ? { x: cell[0], y: cell[1], z: cell[2] } : cell;
    const focused = point && [point.x, point.y, point.z].every(Number.isSafeInteger) ? { x: point.x, y: point.y, z: point.z } : feet;
    const place = districtAt(focusDistrict ? focused : feet), chunk = land.chunks.get(place.key);
    if(chunk?.heads){
      const district={...place,status:chunk.detail?'detail':'outline',macro:'metric court',timingMs:chunk.generationTimings??null,solidReferences:chunk.rows.length/8,wetCells:chunk.wetCells.length};
      const d=districtAt(focused),local=localAt(focused,d),c=land.chunks.get(d.key),i=localIndex(local),word=c?.tiles[i]??null;
      const model={cell:focused,district:d,local,status:word===null?'missing':word?'occupied':'air',packedWord:word,faces:[],solids:[]};
      if(c?.heads){for(let op=c.heads[4*i],end=op+c.heads[4*i+1];op<end;op++)model.solids.push(Array.from(c.rows.subarray(op*8,op*8+8)));}
      return {model,columns:{nearby:[],district:{status:'unmeasured',examples:[]}},world:{district,streaming:streamingSnapshot(land,stream),collision:collisionSnapshot(land,explorer)}};
    }
    let district = blankDistrict(place);
    if (chunk) {
      const { tiles } = chunk;
      let core = cores.get(tiles);
      if (!core) core = districtCore(tiles);
      cores.delete(tiles);
      cores.set(tiles, core);
      if (cores.size > CAPACITY) cores.delete(cores.keys().next().value);
      const neighbors = FACE.map(([dx, dy, dz]) => land.chunks.get(coord(place.cx + dx, place.cz + dz, place.cy + dy)));
      const halo=neighborPages(land.chunks,place.cx,place.cy,place.cz,coord);
      if (lastBoundary?.core !== core || halo.some((page,i)=>page!==lastBoundary.halo[i])) {
        lastBoundary = { core, halo, snapshot: boundarySnapshot(core, neighbors, halo) };
      }
      district = districtSnapshot(place, chunk, core, lastBoundary.snapshot);
    }
    if (lastColumnScan?.key !== place.key || lastColumnScan.tiles!==chunk?.tiles) {
      lastColumnScan = { key: place.key, tiles:chunk?.tiles, snapshot: scanColumns(land, place) };
    }
    const columns = { ...nearbyColumns(land, [focused.x, focused.y, focused.z], { vertex, position: hitPosition }),
      district: lastColumnScan.snapshot };
    return { model: modelSnapshot(land, focused), columns,
      world: { district, streaming: streamingSnapshot(land, stream), collision: collisionSnapshot(land, explorer) } };
  } };
}

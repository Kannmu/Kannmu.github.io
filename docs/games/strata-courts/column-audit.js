import { ARCH_SPRING, KIT_MODULES, WINDOW_SILL } from './kit-catalog.js';
import { modules, ops, pierRadius, primitives } from './sdf-kit.js';
import { LEVEL, SIZE, TILE, cellIndex, coord, tileId, tileMicro, tileTurn } from './world-native-grid.js';
import { fits, stateForAsset } from './world-native-rules.js';

const LATTICE = 12;
const EPSILON = .00001;
const QUARTERS = ['nw', 'ne', 'sw', 'se']; // Physical +X is east; +Z is south.
const FACES = [[0, 1, 1], [0, 2, 2], [1, 3, 2], [2, 3, 1]];
const STATUSES = ['open-three-quarter', 'profile-mismatch', 'unverified', 'partial', 'wall-substitution', 'complete'];
const rank = status => STATUSES.indexOf(status);
const compareVertex = (a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0];
const districtOf = ({ cx, cy = 0, cz }) => [cx, cy, cz];
const pageAt = (land, [cx, cy, cz]) => land.chunks.get(coord(cx, cz, cy));
const exactGridPoint = point => Array.isArray(point) && point.length === 3 && point.every(n =>
  Number.isSafeInteger(n) && Math.abs(n) <= Math.floor((Number.MAX_SAFE_INTEGER - TILE * SIZE) / TILE));

// The shader turn maps world-local to recipe-local. This is its inverse.
function worldCorner(x, z, turn) {
  return turn === 1 ? [TILE - z, x] : turn === 2 ? [TILE - x, TILE - z] : turn === 3 ? [z, TILE - x] : [x, z];
}
const cornerIndex = (x, z) => Number(x === TILE) + 2 * Number(z === TILE);
const wallKind = kind => kind === 0 || kind === 9 || kind === 1 || kind === 2 || kind === 16 || kind === 17 || kind === 19;
const recipes = KIT_MODULES.map(({ id }) => {
  const start = modules[id * 4], end = start + modules[id * 4 + 1];
  const piers = [], byCorner = [], walls = [];
  for (let i = start; i < end; i++) {
    const op = ops[i], p = op * 8, kind = primitives[p + 3];
    if (kind === LATTICE) {
      piers.push(op);
      byCorner[cornerIndex(primitives[p], primitives[p + 2])] = op;
    } else if (wallKind(kind)) walls.push(op);
  }
  return { piers, byCorner, walls };
});

function pierProfile(op, word) {
  const p = op * 8, x = primitives[p], z = primitives[p + 2], y = primitives[p + 1], half = primitives[p + 5];
  const microBit = (tileMicro(word) >>> cornerIndex(x, z)) & 1;
  return { op, recipeCorner: [x, z], microBit, radius: Math.fround(pierRadius(x, z, primitives[p + 7], word)),
    base: Math.fround(y - half), top: Math.fround(y + half) };
}

export function latticePiers(word) {
  return (recipes[tileId(word)]?.piers ?? []).map(op => {
    const profile = pierProfile(op, word);
    return { ...profile, worldCorner: worldCorner(...profile.recipeCorner, tileTurn(word)) };
  });
}

function readQuarter(land, [vx, gy, vz], i) {
  const sx = i & 1, sz = i >> 1;
  const cell = [vx - 1 + sx, gy, vz - 1 + sz], chunk = cell.map(n => Math.floor(n / SIZE));
  const page = pageAt(land, chunk), local = cell.map((n, d) => n - chunk[d] * SIZE);
  const word = page?.tiles[cellIndex(...local)] ?? null;
  const id = tileId(word), asset = word > 0 && word <= 0xffff && id > 0 ? KIT_MODULES[id] : null;
  // Inverse turn reverses the orientation of worldCorner, matching WGSL turn.
  const recipeCorner = worldCorner(sx ? 0 : TILE, sz ? 0 : TILE, (4 - tileTurn(word)) & 3);
  const op = asset ? recipes[id].byCorner[cornerIndex(...recipeCorner)] : undefined;
  return { key: QUARTERS[i], cell, chunk, residency: !page ? 'missing' : page.detail ? 'detail' : page.skyline ? 'skyline' : 'outline',
    packedWord: word, asset: asset ? { id, name: asset.name, role: asset.role, turn: tileTurn(word), micro: tileMicro(word) } : null,
    status: word === null ? 'missing' : word === 0 ? 'air' : !asset ? 'invalid' : op === undefined ? 'non-participating' : 'lattice',
    recipeCorner, profile: op === undefined ? null : pierProfile(op, word), substitution: null };
}

// A wall is only a substitute if one solid covers the entire shaft throughout
// the sampled profiles' combined span. The corner square bounds the quarter
// disk; a parapet, deck at one end, or an opening cannot count as a full wall.
// This proof is deliberately conservative, and measures the shaft, not rings.
function findSubstitution({ asset, recipeCorner: [x, z], packedWord }, { radius, base, top }) {
  const near = [Math.min(x, x === 0 ? radius : TILE - radius), base, Math.min(z, z === 0 ? radius : TILE - radius)];
  const far = [Math.max(x, x === 0 ? radius : TILE - radius), top, Math.max(z, z === 0 ? radius : TILE - radius)];
  for (const op of recipes[asset.id].walls) {
    const p = op * 8, kind = primitives[p + 3];
    if (near.some((n, i) => n < primitives[p + i] - primitives[p + 4 + i] - EPSILON ||
      far[i] > primitives[p + i] + primitives[p + 4 + i] + EPSILON)) continue;
    const window = kind === 16 || kind === 17;
    if (kind !== 0 && kind !== 9 && (!window || top > WINDOW_SILL)) {
      const minCross = i => Math.max(near[i] - primitives[p + i], primitives[p + i] - far[i], 0);
      const cross = kind === 19 ? Math.min(minCross(0), minCross(2)) : minCross(kind === 2 || kind === 17 ? 2 : 0);
      const arg = primitives[p + 7];
      const opening = Math.abs(arg) + (arg < 0 && (kind === 1 || kind === 2) ? .024 * (packedWord >>> 14) : 0);
      // The hole is widest at/below the spring; above it the opening narrows.
      const bottomOfOpening = window ? Math.max(base, WINDOW_SILL) : base;
      if (Math.hypot(cross, Math.max(bottomOfOpening - ARCH_SPRING, 0)) < opening + EPSILON) continue;
    }
    return { op, kind, reason: asset.role === 'gallery' ? 'gallery-wall' : 'solid-shaft-coverage' };
  }
  return null;
}

function columnFaces(quarters) {
  const states = quarters.map(q => q.asset ? stateForAsset(q.asset.id, q.asset.turn) :
    q.status === 'air' ? stateForAsset(0, 0) : null);
  return FACES.map(([a, b, d]) => ({ from: QUARTERS[a], to: QUARTERS[b], direction: d === 1 ? 'east' : 'south',
    status: quarters[a].status === 'missing' || quarters[b].status === 'missing' ? 'unverified' :
      states[a] === null || states[b] === null ? 'invalid' : fits(states[a], states[b], d) ? 'compatible' : 'mismatch' }));
}

// [vx, gy, vz] is an XZ grid vertex at the bottom of tile layer gy, not metres.
// This compares the installed render words only; it never asks WFC to stream or solve.
export function auditColumn(land, vertex) {
  if (!exactGridPoint(vertex)) throw new RangeError('Expected an exact column vertex [vx,gy,vz] in tile units');
  const quarters = QUARTERS.map((_, i) => readQuarter(land, vertex, i));
  const profiles = quarters.flatMap(q => q.profile ? [q.profile] : []);
  const counts = { lattice: profiles.length, wallSubstitution: 0, nonParticipating: 0, air: 0, missing: 0, invalid: 0 };
  const range = key => ({ min: Math.min(...profiles.map(p => p[key])), max: Math.max(...profiles.map(p => p[key])) });
  const profileRange = profiles.length ? { radius: range('radius'), base: range('base'), top: range('top') } : null;
  const differs = key => Boolean(profileRange && profileRange[key].max - profileRange[key].min > EPSILON);
  const profileMismatch = { radius: differs('radius'), vertical: differs('base') || differs('top') };
  const shaft = profileRange && { radius: profileRange.radius.max, base: profileRange.base.min, top: profileRange.top.max };
  for (const quarter of quarters) {
    if (quarter.status === 'non-participating') {
      quarter.substitution = shaft ? findSubstitution(quarter, shaft) : null;
      if (quarter.substitution) quarter.status = 'wall-substitution';
      counts[quarter.substitution ? 'wallSubstitution' : 'nonParticipating']++;
    } else if (quarter.status !== 'lattice') counts[quarter.status]++;
  }
  const unresolved = counts.missing + counts.invalid, open = counts.air + counts.nonParticipating;
  const status = unresolved ? 'unverified' : !counts.lattice ? 'no-column' :
    counts.lattice === 3 && open === 1 ? 'open-three-quarter' :
    profileMismatch.radius || profileMismatch.vertical ? 'profile-mismatch' : counts.lattice === 4 ? 'complete' :
    !open ? 'wall-substitution' : 'partial';
  return { vertex: [...vertex], world: [vertex[0] * TILE, vertex[1] * LEVEL, vertex[2] * TILE], status,
    coverage: unresolved ? 'unknown' : 'verified', counts, profileMismatch, profileRange, quarters, faces: columnFaces(quarters) };
}

export function nearbyColumns(land, cell, { vertex, position, limit = 8 } = {}) {
  const exact = exactGridPoint(vertex) ? auditColumn(land, vertex) : null;
  if (!exactGridPoint(cell)) return { selected: exact, nearby: [] };
  const [gx, gy, gz] = cell;
  const hasPosition = Array.isArray(position) && position.length === 3 && position.every(Number.isFinite);
  const x = hasPosition ? position[0] / TILE : gx + .5, z = hasPosition ? position[2] / TILE : gz + .5;
  const candidates = [];
  // All four corners touching the selected tile and a one-cell halo. This also
  // finds a column when the hit is on its fourth, non-participating module.
  for (let vz = gz - 1; vz <= gz + 2; vz++) for (let vx = gx - 1; vx <= gx + 2; vx++) {
    const candidate = [vx, gy, vz];
    if (!exactGridPoint(candidate)) continue;
    const result = auditColumn(land, candidate);
    if (result.counts.lattice) candidates.push({ result, dist: (vx - x) ** 2 + (vz - z) ** 2 });
  }
  candidates.sort((a, b) => a.dist - b.dist || rank(a.result.status) - rank(b.result.status) || compareVertex(a.result.vertex, b.result.vertex));
  const nearby = candidates.slice(0, Math.min(16, Math.max(0, limit))).map(c => c.result);
  return { selected: exact ?? candidates[0]?.result ?? null, nearby };
}

// Scan vertices anchored by at least one lattice part in this district. A
// shared boundary vertex is counted once in this district, including its peers.
export function scanColumns(land, district, { limit = 8 } = {}) {
  const [cx, cy, cz] = Array.isArray(district) ? district : districtOf(district);
  const page = pageAt(land, [cx, cy, cz]);
  const byStatus = Object.fromEntries(STATUSES.map(status => [status, 0]));
  const result = { district: [cx, cy, cz], status: page ? 'resident' : 'missing', total: 0, byStatus, examples: [] };
  if (!page) return result;
  const found = new Set(), examples = [];
  for (let y = 0; y < SIZE; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const word = page.tiles[cellIndex(x, y, z)];
    if (!word) continue;
    for (const op of recipes[tileId(word)]?.piers ?? []) {
      const [dx, dz] = worldCorner(primitives[op * 8], primitives[op * 8 + 2], tileTurn(word));
      const vertex = [cx * SIZE + x + dx / TILE, cy * SIZE + y, cz * SIZE + z + dz / TILE];
      const key = vertex.join(',');
      if (found.has(key)) continue;
      found.add(key);
      const { status, counts, profileMismatch, quarters } = auditColumn(land, vertex);
      byStatus[status]++;
      examples.push({ vertex, status, counts, profileMismatch, assetIds: quarters.map(q => q.asset?.id ?? (q.status === 'air' ? 0 : null)) });
    }
  }
  result.total = found.size;
  examples.sort((a, b) => rank(a.status) - rank(b.status) || compareVertex(a.vertex, b.vertex));
  result.examples = examples.slice(0, Math.min(24, Math.max(0, limit)));
  return result;
}

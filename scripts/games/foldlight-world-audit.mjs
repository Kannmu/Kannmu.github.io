import { pathToFileURL } from 'node:url';
import { BAND_HEIGHT, DIRECTIONS, LEVEL, TILE, WIDTH } from '../../docs/games/foldlight/grid.js';
import { buildGeometry, geometryFootingSites } from '../../docs/games/foldlight/kit.js';
import { INSTANCE_TRANSFORM_STRIDE, MeshWriter, POSITION_SCALE } from '../../docs/games/foldlight/kit-mesh.js';
import { emitInstanceShape } from '../../docs/games/foldlight/kit-architecture.js';
import { EYE, Explorer, Land } from '../../docs/games/foldlight/spatial.js';
import { generateDistrict, skyBandPresent, TOP_BAND } from '../../docs/games/foldlight/world.js';

const SCAN_BIN = TILE / 2 * POSITION_SCALE;
const ENCLOSED = new Set(['room', 'gallery', 'tower']);

const EPS = .00001;
const spans = [0.09, 0.29, 0.5, 0.71, 0.91];
const approach = .58, beyond = .68, maxFall = .8;
const idle = { side: 0, forward: 0, turn: 0, tilt: 0, run: false };
const lerp = (a, b, t) => a + (b - a) * t;

const templates = new Map();
export function auditInstances(mesh) {
  if (!mesh.instances?.length) return mesh;
  const positions = Array.from(mesh.position), indices = Array.from(mesh.index);
  for (const { id, transform, fade } of mesh.instances) {
    if (fade) continue; // Only the structural kit can own a footing or wall.
    if (!templates.has(id)) {
      const writer = new MeshWriter(false, false, 1);
      emitInstanceShape(writer, id);
      templates.set(id, writer.finish());
    }
    const shape = templates.get(id);
    for (let i = 0; i < transform.length; i += INSTANCE_TRANSFORM_STRIDE) {
      const [x,y,z,turn,sx,sy,sz] = transform.subarray(i,i+7), sin = Math.sin(turn), cos = Math.cos(turn);
      const base = positions.length / 3;
      for (let n = 0; n < shape.position.length; n += 3) {
        const px = shape.position[n] * sx, pz = shape.position[n + 2] * sz;
        positions.push(Math.round((x + px*cos + pz*sin)*POSITION_SCALE),
          Math.round((y + shape.position[n+1]*sy)*POSITION_SCALE), Math.round((z - px*sin + pz*cos)*POSITION_SCALE));
      }
      for (const j of shape.index) indices.push(base+j);
    }
  }
  return { ...mesh, position: Int16Array.from(positions), index: Uint32Array.from(indices), instances: [] };
}

// Offline, axis-projected ray index over the actual GPU packet. It works in
// block-local lattice units so the same test can inspect deeply buried bands.
export class PackedSurface {
  constructor({ position, index }) {
    this.position = position;
    this.index = index;
    this.planes = [];
  }

  plane(axis) {
    if (this.planes[axis]) return this.planes[axis];
    const { position: p, index } = this, u = (axis + 1) % 3, v = (axis + 2) % 3;
    const bins = new Map();
    for (let i = 0; i < index.length; i += 3) {
      const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
      const au = p[a + u], bu = p[b + u], cu = p[c + u];
      const av = p[a + v], bv = p[b + v], cv = p[c + v];
      const area = (bu - au) * (cv - av) - (bv - av) * (cu - au);
      if (!area) continue;
      const x0 = Math.floor(Math.min(au, bu, cu) / SCAN_BIN), x1 = Math.floor(Math.max(au, bu, cu) / SCAN_BIN);
      const y0 = Math.floor(Math.min(av, bv, cv) / SCAN_BIN), y1 = Math.floor(Math.max(av, bv, cv) / SCAN_BIN);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const key = x * 65536 + y;
        let bucket = bins.get(key);
        if (!bucket) bins.set(key, bucket = []);
        bucket.push(a, b, c, area);
      }
    }
    return this.planes[axis] = bins;
  }

  hit(axis, u, v, low, high, sign) {
    const { position: p } = this;
    const i = (axis + 1) % 3, j = (axis + 2) % 3;
    u *= POSITION_SCALE; v *= POSITION_SCALE;
    low *= POSITION_SCALE; high *= POSITION_SCALE;
    const bucket = this.plane(axis).get(Math.floor(u / SCAN_BIN) * 65536 + Math.floor(v / SCAN_BIN));
    if (!bucket) return undefined;
    let nearest;
    for (let n = 0; n < bucket.length; n += 4) {
      const a = bucket[n], b = bucket[n + 1], c = bucket[n + 2], area = bucket[n + 3];
      if (sign * area < 0) continue;
      const q = u - p[a + i], r = v - p[a + j];
      const s = (q * (p[c + j] - p[a + j]) - r * (p[c + i] - p[a + i])) / area;
      if (s < -EPS || s > 1 + EPS) continue;
      const t = ((p[b + i] - p[a + i]) * r - (p[b + j] - p[a + j]) * q) / area;
      if (t < -EPS || s + t > 1 + EPS) continue;
      const h = p[a + axis] + (p[b + axis] - p[a + axis]) * s + (p[c + axis] - p[a + axis]) * t;
      if (h >= low && h <= high && (nearest === undefined || sign * h > sign * nearest)) nearest = h;
    }
    return nearest === undefined ? undefined : nearest / POSITION_SCALE;
  }
}

function supportHeight(f, i, x, z) {
  const from = f[i + 4], to = f[i + 5], dir = f[i + 6];
  if (from === to) return from;
  const axis = dir & 1 ? 0 : 1;
  const t = ((axis === 0 ? x : z) - f[i + axis]) / (f[i + axis + 2] - f[i + axis]);
  return lerp(from, to, dir === 0 || dir === 3 ? 1 - t : t);
}

function summarizeMesh(block, detail, mesh, report) {
  const { position: p, index, normal } = mesh;
  report.counts.triangles += index.length / 3;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    if (!(x * normal[a] + y * normal[a + 1] + z * normal[a + 2] > 0)) {
      report.issue('invalid-triangle', block, [p[a] / POSITION_SCALE, p[a + 1] / POSITION_SCALE, p[a + 2] / POSITION_SCALE],
        { triangle: i / 3, detail });
    }
  }
}

function examineWalls(block, land, skins, report) {
  const { cx, cz, cy } = block;
  const ox = cx * WIDTH, oz = cz * WIDTH, oy = cy * BAND_HEIGHT;
  for (const cell of block.cells) {
    if (!ENCLOSED.has(cell.kind)) continue;
    const y = cell.y * LEVEL;
    for (const [dir, [dx, dz]] of DIRECTIONS.entries()) {
      if (cell.ports & (1 << dir) || cell.kind === 'gallery' && (cell.rails & (1 << dir))) continue;
      // Closed wall shoulders must have an outward-facing skin seen from the
      // room. Knee height probes stay below intentionally open window sills.
      const axis = dx ? 0 : 2, sign = -(dx || dz);
      for (const cross of [.19, .46, .71]) {
        const x = (cell.x + (dx ? (dx > 0 ? 1 : 0) : cross)) * TILE;
        const z = (cell.z + (dz ? (dz > 0 ? 1 : 0) : cross)) * TILE;
        const fromX = x - dx * .91, fromZ = z - dz * .91;
        if (!land.clear(ox + fromX, oy + y, oz + fromZ)) continue;
        const plane = dx ? x : z, height = y + .62;
        report.counts.walls++;
        for (const [detail, skin] of skins) if (skin && skin.hit(axis, dx ? height : x,
          dx ? z : height, plane - .81, plane + .81, sign) === undefined) {
          report.issue('missing-wall-skin', block, [x, height, z], { dir, detail, kind: cell.kind });
        }
      }
    }
  }
}

// Sample just above the structural base as well as over the full visible leg.
// A floor hit alone mistakes a water plane (or an empty roof) for support.
export function examineFootings(block, skins, report) {
  for (const { type, cell, x, z, base, probes } of geometryFootingSites(block)) {
    for (const [detail, skin] of skins) {
      if (!skin) continue;
      report.counts.footings++;
      const addIssue = (y, reason) => report.issue(type, block, [x, y, z],
        { cell: [cell.x, cell.y, cell.z], detail, reason });
      if (skin.hit(1, z, x, base - .008, base + .008, 1) === undefined) {
        addIssue(base, 'missing-base');
        continue;
      }
      for (const [y, min, max] of probes) {
        if (skin.hit(0, y, z, x - max, x - min, -1) === undefined ||
            skin.hit(0, y, z, x + min, x + max, 1) === undefined) {
          addIssue(y, 'missing-support-skin');
          break;
        }
      }
    }
  }
}

function examineFloors(block, land, mesh, farMesh, report, { perimeter = true, jump = true } = {}) {
  const { cx, cz, cy } = block;
  const ox = cx * WIDTH, oz = cz * WIDTH, oy = cy * BAND_HEIGHT;
  const near = new PackedSurface(auditInstances(mesh)), far = farMesh && new PackedSurface(auditInstances(farMesh)), f = mesh.floors;
  const skins = [[true, near], [false, far]];
  examineWalls(block, land, skins, report);
  examineFootings(block, skins, report);
  for (let i = 0; i < f.length; i += 7) {
    const x0 = f[i], z0 = f[i + 1], x1 = f[i + 2], z1 = f[i + 3];
    const sample = (x, z) => supportHeight(f, i, x, z);
    for (const [u, v] of [[.13,.37], [.43,.51], [.83,.63], [.28,.87], [.67,.11]]) {
      const x = lerp(x0, x1, u), z = lerp(z0, z1, v), y = sample(x, z);
      if (!land.clear(ox + x, oy + y, oz + z)) continue;
      report.counts.floors++;
      const error = f[i + 4] === f[i + 5] ? .025 : .13;
      for (const [detail, skin] of skins) if (skin &&
          skin.hit(1, z, x, y - error, y + error, 1) === undefined) {
        report.issue('missing-floor-skin', block, [x, y, z], { detail });
      }
    }
    if (!perimeter) continue;
    for (let dir = 0; dir < 4; dir++) {
      const [dx, dz] = DIRECTIONS[dir], axis = dir & 1;
      if ((axis ? x1 - x0 : z1 - z0) < approach + .04) continue;
      const from = axis ? z0 : x0, to = axis ? z1 : x1;
      for (const t of spans) {
        const along = lerp(from, to, t);
        const edgeX = axis ? (dx < 0 ? x0 : x1) : along, edgeZ = axis ? along : (dz < 0 ? z0 : z1);
        const x = edgeX - dx * approach, z = edgeZ - dz * approach, y = sample(x, z);
        const tx = edgeX + dx * beyond, tz = edgeZ + dz * beyond;
        const wx = ox + x, wy = oy + y, wz = oz + z, endX = ox + tx, endZ = oz + tz;
        if (!land.clear(wx, wy, wz) || Math.abs((land.floor(wx, wz, wy + .025) ?? Infinity) - wy) > .025) continue;
        if (land.floor(endX, endZ, wy + .31, 0, wy - maxFall) !== undefined) continue;
        report.counts.edges++;
        const delta = approach + beyond;
        if (land.trace(wx, wz, dx * delta, dz * delta, wy, wy + 1.8) === 1) {
          report.issue('unguarded-drop', block, [x, y, z], { dir, floor: i / 7 });
        } else if (jump && (t === .09 || t === .5 || t === .91) &&
            // Low and descending guard edges can be defeated by a jumping
            // body even where the standing sweep correctly hits something.
            land.trace(wx, wz, dx * delta, dz * delta, wy + .78, wy + 2.58) === 1) {
          const user = new Explorer(land, { x: wx, y: wy + EYE, z: wz, yaw: -dir * Math.PI / 2, pitch: 0 });
          if (!user.grounded) continue;
          report.counts.jumps++;
          for (let j = 0; j < 72; j++) {
            user.update(1 / 120, { ...idle, forward: 1, run: j > 7, jump: j === 8 });
            if (user.footY < wy - maxFall || user.recovered) {
              report.issue('jump-past-edge', block, [x, y, z], { dir, floor: i / 7 });
              break;
            }
            const travel = (user.x - wx) * dx + (user.z - wz) * dz;
            if (travel > delta && user.grounded) break;
          }
        }
      }
    }
  }
}

export function scanWorld(seed, centers, { far = true, perimeter = true, jump = true } = {}) {
  const counts = { blocks: 0, triangles: 0, floors: 0, walls: 0, footings: 0, edges: 0, jumps: 0 };
  const issues = [], totals = {};
  const report = { counts, issues, totals, issue(type, { cx, cz, cy }, point, extra = {}) {
    totals[type] = (totals[type] ?? 0) + 1;
    if (issues.length < 60) issues.push({ type, seed, block: [cx, cy, cz], local: point.map(v => +v.toFixed(4)), ...extra });
  } };
  for (const [cx, cy, cz] of centers) {
    const land = new Land(), block = generateDistrict(seed, cx, cz, cy);
    const make = d => buildGeometry(d, { packed: true, detail: true });
    const mesh = make(block);
    land.put({ ...block, detail: true, geometry: mesh });
    if (perimeter) {
      // Detailed immediate horizontal neighbors prevent streaming barriers from
      // being mistaken for real walls. Adjacent bands at the center provide
      // the actual support/headroom of a switchback below and above the datum.
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const d = generateDistrict(seed, cx + dx, cz + dz, cy);
        land.put({ ...d, detail: true, geometry: make(d) });
      }
      for (const by of [cy - 1, cy + 1]) if (by <= TOP_BAND) {
        const d = generateDistrict(seed, cx, cz, by);
        land.put({ ...d, detail: true, geometry: make(d) });
      }
    }
    const outline = far ? buildGeometry(block, { packed: true, detail: false }) : null;
    summarizeMesh(block, true, mesh, report);
    if (outline) summarizeMesh(block, false, outline, report);
    examineFloors(block, land, mesh, outline, report, { perimeter, jump });
    counts.blocks++;
  }
  return { counts, totals, issues };
}

export function auditMatrix() {
  return [['sun-court', [[0,0,0], [3,0,-3], [-1,0,-1], [0,-1,0], [0,-37,0], [24,-72,-23]]],
    ['stone bridge 214', [[0,0,0], [-4,0,5], [4,-15,-3]]],
    ['strata-regression/edge', [[-11,0,12], [-11,-1,12], [65536,-16384,-65536]]]];
}

// Replay the collapsed socket, rooted bearing and graph audits without building a mesh.
// Failing seeds and coordinates can be passed directly to the full geometry audit.
function scanSupport(count) {
  const issues = [];
  let failures = 0, retries = 0, blocks = 0;
  for (let n = 0; n < count; n++) {
    const seed = `plots:${n}`, cx = n % 451 - 225, cz = n * 17 - 41107;
    for (const cy of [0, -1 - n % 83, ...(skyBandPresent(seed,cx,cz) ? [TOP_BAND] : [])]) {
      blocks++;
      try {
        const district = generateDistrict(seed, cx, cz, cy, { audit: true });
        retries += district.solve.attempts - 1;
        if (district.audit.faults.length) throw new Error(JSON.stringify(district.audit.faults[0]));
      }
      catch (error) {
        failures++;
        if (issues.length < 60) issues.push({ seed, block: [cx, cy, cz], error: error.message });
      }
    }
  }
  return { blocks, retries, failures, issues };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args[0] === '--support-sample' && args.length === 2 && /^\d+$/.test(args[1]) && +args[1] > 0 && +args[1] <= 100000) {
    const result = scanSupport(+args[1]);
    console.log(JSON.stringify(result, null, 2));
    if (result.failures) process.exitCode = 1;
  } else if (args.length && (args[0] === '--support-sample' || args.length !== 4 ||
      !args.slice(1).every(n => Number.isSafeInteger(Number(n))) || Number(args[2]) > TOP_BAND)) {
    console.error('Usage: node scripts/games/foldlight-world-audit.mjs [SEED CX CY CZ | --support-sample COUNT]');
    process.exitCode = 2;
  } else {
    const matrix = args.length ? [[args[0], [args.slice(1).map(Number)]]] : auditMatrix();
    for (const [seed, blocks] of matrix) {
      const result = scanWorld(seed, blocks);
      console.log(JSON.stringify({ seed, ...result }, null, 2));
      if (result.issues.length) process.exitCode = 1;
    }
  }
}

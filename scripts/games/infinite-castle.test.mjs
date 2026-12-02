import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { Worker as NodeWorker } from 'node:worker_threads';
import { PalaceStream } from '../../docs/games/infinite-castle/stream.js';
import { PalaceView } from '../../docs/games/infinite-castle/view.js';
import { BAND_HEIGHT, DIRECTIONS, LEVEL, SIZE, TILE, WIDTH, bandBase, coord } from '../../docs/games/foldlight/grid.js';
import { K, MIN_Y, MAX_Y, adjacent, bit, coordinates, index, oppositeFace, seedHash } from '../../docs/games/foldlight/world-grid.js';
import { EYE, Explorer, Land, prepareChunkSteps } from '../../docs/games/foldlight/spatial.js';
import { POSITION_SCALE } from '../../docs/games/foldlight/kit-mesh.js';
import { buildCastleSteps, connectivity, overlookAt, sockets } from '../../docs/games/infinite-castle/world.js';
import { Glider, traceSphere } from '../../docs/games/infinite-castle/flight.js';
import { buildPalaceMesh } from '../../docs/games/infinite-castle/palace-mesh.js';
import { buildVistaPacket, VISTA_STRIDE } from '../../docs/games/infinite-castle/vista-proxy.js';
import { wellAt } from '../../docs/games/infinite-castle/castle-field.js';
import { PalaceFixtures, unpackFixtures } from '../../docs/games/infinite-castle/fixtures.js';
import { Matrix4, Scene, ShaderMaterial, Vector3 } from '../../docs/assets/vendor/three/three.module.js';
import { DECK_BY_NAME, KEEP_BY_NAME } from '../../docs/games/infinite-castle/palace-catalog.js';
import { voxelHeightOffset } from '../../docs/games/infinite-castle/district-light.js';
import { keepSockets } from '../../docs/games/infinite-castle/castle-topology.js';

const scope = { messages: [], postMessage(message, transfer = []) {
  const arrays = message.vistaPackets ?? [...Object.values(message.chunk ?? {}), ...Object.values(message.geometry ?? {})];
  const expected = new Set(arrays.filter(ArrayBuffer.isView).map(a => a.buffer));
  assert.deepEqual(new Set(transfer), expected, 'Worker must transfer every packet buffer');
  assert.equal(transfer.length, expected.size, 'aliased buffers may only be transferred once');
  this.messages.push(structuredClone(message, { transfer }));
} };
class WorkerGlobalScope {}
Object.setPrototypeOf(scope, WorkerGlobalScope.prototype);
const priorSelf = globalThis.self, priorWorkerScope = globalThis.WorkerGlobalScope;
globalThis.self = scope;
globalThis.WorkerGlobalScope = WorkerGlobalScope;
const { buildDistrict } = await import('../../docs/games/infinite-castle/district.js?worker-test');
if (priorSelf === undefined) delete globalThis.self;
else globalThis.self = priorSelf;
if (priorWorkerScope === undefined) delete globalThis.WorkerGlobalScope;
else globalThis.WorkerGlobalScope = priorWorkerScope;

function finish(steps) {
  let result;
  do result = steps.next(); while (!result.done);
  return result.value;
}
const solve = job => finish(buildDistrict(job));

const sameArray = (a, b) => assert.deepEqual(a, b);

test('shared castle gates and shafts agree across all six district faces', () => {
  const seed = seedHash('ember-terrace'), cx = -7, cz = 12, cy = 3;
  const neighbors = [[0, -1, 0, 0, 2], [1, 0, 0, 1, 3], [0, 1, 0, 2, 0], [-1, 0, 0, 3, 1],
    [0, 0, 1, 4, 5], [0, 0, -1, 5, 4]];
  for (const [dx, dz, dy, face, reciprocal] of neighbors) {
    sameArray(sockets(seed, cx, cz, cy, face), sockets(seed, cx + dx, cz + dz, cy + dy, reciprocal));
  }
});

test('a density-driven closed face keeps the other three edges of the square open', () => {
  const name = 'lantern-court', seed = seedHash(name), cx = 4, cz = -5, cy = -8;
  assert.deepEqual(sockets(seed,cx,cz,cy,2), []);
  assert.deepEqual(sockets(seed,cx,cz+1,cy,0), []);
  assert.ok(!plan(name,cx,cz,cy).cells.some(c => c.role === 'overlook'));
  const x = cx - ((cx - (seed & 1)) & 1), z = cz - ((cz - (seed >>> 1 & 1)) & 1);
  const edges = [[x,z,1],[x,z+1,1],[x,z,2],[x+1,z,2]];
  for (const [a,b,d] of edges) {
    const [dx,dz] = DIRECTIONS[d], link = sockets(seed,a,b,cy,d);
    assert.deepEqual(link,sockets(seed,a+dx,b+dz,cy,oppositeFace[d]));
    assert.equal(link.length, Number(a !== cx || b !== cz || d !== 2));
  }
});

const near = (a, b, tolerance = .0001) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b} (+/-${tolerance})`);
const plan = (seed, cx, cz, cy) => finish(buildCastleSteps(seed, cx, cz, cy));
const addr = c => index(c.x, c.y, c.z);
const tileCentre = n => (n + .5) * TILE;

// Exercise the emitted floor strips and collision boxes via the same queries as walking.
function installCells(land, p, cells = p.cells) {
  const geometry = finish(buildPalaceMesh(cells, true));
  const chunk = finish(prepareChunkSteps({ ...p, detail: true, cells: [], geometry }));
  Object.assign(chunk, { flightFaces: geometry.flightFaces, flightBins: geometry.flightBins, flightSkip: geometry.flightSkip });
  land.install(chunk);
  return geometry;
}
function footing(land, x, z, y) {
  const floor = land.floor(x, z, y + .24, 0, y - .24);
  near(floor, y, .08);
  assert.ok(land.clear(x, floor + .04, z, floor + 1.8), `blocked walker at ${x},${floor},${z}`);
}

test('all six district joins carry a continuous physical path, including tower switchbacks', () => {
  const seed = 'ember-well', p = plan(seed, 0, 0, 0), land = new Land();
  installCells(land, p);
  const styles = new Set();
  for (const [d, [dx, dz]] of DIRECTIONS.entries()) {
    const other = plan(seed, dx, dz, 0);
    installCells(land, other);
    for (const g of p.topology.gates[d]) {
      assert.deepEqual(g, other.topology.gates[oppositeFace[d]].find(s => s.lane === g.lane));
      styles.add(g.style);
      const x = dx ? dx > 0 ? WIDTH : 0 : tileCentre(g.lane);
      const z = dz ? dz > 0 ? WIDTH : 0 : tileCentre(g.lane);
      const y = g.y * LEVEL;
      for (let t = -TILE / 2; t <= TILE / 2; t += .25) footing(land, x + t * dx, z + t * dz, y);
      assert.equal(land.trace(x - dx * 4, z - dz * 4, dx * 8, dz * 8, y + .08, y + 1.8), 1);
      for (const [side, f] of [[p, d], [other, oppositeFace[d]]]) {
        const c = side.cells.find(c => c.contract?.lane === g.lane && c.y === g.y &&
          (f === 0 ? c.z === 0 : f === 2 ? c.z === SIZE - 1 : f === 1 ? c.x === SIZE - 1 : c.x === 0));
        assert.ok(c && c.ports & bit(f));
        assert.deepEqual(c.contract, g);
        if (g.style === 'hall') {
          assert.equal(c.hallId, g.hallId);
          assert.equal(c.ridgeAxis, g.ridgeAxis);
          for (const mask of [c.hallMask, c.roofMask, c.railMask]) assert.ok(mask & bit(f));
        }
      }
    }
  }
  assert.deepEqual(styles, new Set(['hall', 'bridge']));
  for (const cy of [-1, 1]) installCells(land, plan(seed, 0, 0, cy));
  assert.ok(p.topology.shafts.length);
  for (const { x, z, dir } of p.topology.shafts) {
    const [dx, dz] = DIRECTIONS[dir];
    const at = (u, depth) => [tileCentre(x) + dx * (4 - depth) - dz * u, tileCentre(z) + dz * (4 - depth) + dx * u];
    // Trace the two actual lanes instead of treating a shaft as an elevator.
    for (let level = MIN_Y - 1; level <= MAX_Y; level++) {
      for (const [u, rising] of [[-1.6, false], [1.6, true]]) {
        let last;
        for (let j = 0; j <= 32; j++) {
          const depth = 1.6 + j * 5 / 32, [wx, wz] = at(u, depth);
          const base = (level + Number(rising) / 2) * LEVEL;
          const t = Math.max(0, Math.min(1, (depth - 2.4) / 3.65));
          const y = base + (rising ? 1 - t : t) * LEVEL / 2;
          footing(land, wx, wz, y);
          if (last !== undefined) assert.ok(Math.abs(y - last) < .31);
          last = y;
        }
      }
    }
  }
});

test('terminal stair towers close and decorative pagoda tiers share a different band contract', () => {
  const name = 'lantern-court', seed = seedHash(name);
  const p = plan(name, -3, -3, -2);
  const terminal = p.cells.find(c => c.kind === 'core' && c.shaftTop);
  assert.ok(terminal && terminal.y === MAX_Y);
  assert.ok(!sockets(seed, p.cx, p.cz, p.cy, 4).some(s => s.axisId === terminal.contract.axisId));
  const land = new Land();
  installCells(land, p, [terminal]);
  const { x, y, z, dir } = terminal, [dx, dz] = DIRECTIONS[dir];
  const point = (u, depth) => [p.cx*WIDTH + tileCentre(x) + dx*(4-depth) - dz*u,
    p.cz*WIDTH + tileCentre(z) + dz*(4-depth) + dx*u];
  const base = y*LEVEL + p.cy*BAND_HEIGHT;
  footing(land, ...point(-1.6, 6.7), base + LEVEL/2);
  const [ax, az] = point(1.6, 3.3);
  assert.equal(land.floor(ax, az, base+LEVEL, 0, base+1.6), undefined);

  const cx = -6, cz = -4, cy = -18;
  const socket = keepSockets(seed,cx,cz,cy,4)[0];
  assert.ok(socket);
  assert.deepEqual(keepSockets(seed,cx,cz,cy+1,5), [socket]);
  const lower = plan(name,cx,cz,cy), upper = plan(name,cx,cz,cy+1);
  const a = lower.cells.find(c => c.keepSocket?.id === socket.id);
  const b = upper.cells.find(c => c.keepSocket?.id === socket.id);
  assert.equal(a?.form, 'pagoda-base');
  assert.equal(b?.form, 'pagoda-cap');
  assert.equal(a.variation, b.variation);
  assert.equal(b.supportSocket, socket.id);
  for (const [plan, cell] of [[lower,a],[upper,b]]) installCells(land,plan,[cell]);
  const px = cx*WIDTH + tileCentre(a.x), pz = cz*WIDTH + tileCentre(a.z), seam = bandBase(cy+1);
  for (const y of [seam-.25,seam-.215,seam-.12]) {
    assert.ok(traceSphere(land,px-3.85,y,pz,3.85,0,0,{radius:.008}).hit, `open pagoda drum at ${y}`);
  }
});

test('a 400m pagoda shares its structural axis, material and support across every band', () => {
  const name = 'lantern-court', seed = seedHash(name), cx = -10, cz = -7;
  const run = keepSockets(seed,cx,cz,-15,4)[0];
  assert.ok(run?.first === -15 && run.last === -2);
  assert.ok((run.last - run.first + 1) * BAND_HEIGHT > 400);
  assert.deepEqual(keepSockets(seed,cx,cz,run.first,5), []);
  assert.deepEqual(keepSockets(seed,cx,cz,run.last,4), []);
  let finish;
  for (let cy = run.first; cy <= run.last; cy++) {
    const p = plan(name,cx,cz,cy), cells = p.cells.filter(c => c.keepSocket?.id === run.id);
    assert.equal(cells.length, MAX_Y - MIN_Y + 1);
    const variants = new Set(cells.map(c => c.form));
    const last = cy === run.last;
    assert.deepEqual(variants, cy === run.first ? new Set(['pagoda-base','pagoda-stage']) :
      last ? new Set(['pagoda-stage','pagoda-cap']) : new Set(['pagoda-stage']));
    finish ??= cells[0].variation;
    for (const c of cells) {
      assert.deepEqual([c.x,c.z,c.variation,c.ridgeAxis],[run.x,run.z,finish,run.ridgeAxis]);
      if (c.y === MIN_Y && cy !== run.first) assert.equal(c.supportSocket, run.id);
    }
    if (!last) sameArray(keepSockets(seed,cx,cz,cy,4), keepSockets(seed,cx,cz,cy+1,5));
  }
});

test('solved route graph reaches each gate, ramp, landing and tower across bands', () => {
  const shaftCounts = new Set(), floorCounts = new Set();
  for (const name of ['lantern-court', 'ember-well', 'night-bridge']) {
    const nodes = new Map(), seed = seedHash(name);
    const key = (x, y, z) => `${x},${y},${z}`;
    for (const cy of [-1, 0, 1]) for (const cx of [0, 1]) for (const cz of [0, 1]) {
      const { modules, topology } = finish(connectivity(seed, cx, cz, cy));
      const levels = new Set();
      shaftCounts.add(topology.shafts.length);
      for (const [i, m] of modules.entries()) {
        if (m.kind === K.air) continue;
        const c = coordinates[i], x = cx * SIZE + c.x, y = cy * (MAX_Y - MIN_Y + 1) + c.y, z = cz * SIZE + c.z;
        nodes.set(key(x, y, z), { x, y, z, m });
        if (m.kind === K.deck) levels.add(c.y);
      }
      floorCounts.add(levels.size);
      for (const axis of topology.shafts) for (let h = MIN_Y; h <= MAX_Y; h++) {
        const m = modules[index(axis.x, h, axis.z)];
        assert.equal(m.kind, K.core);
        assert.equal(m.contract.axisId, axis.axisId);
        assert.equal(m.dir, axis.dir);
      }
    }
    const seen = new Set(), queue = [nodes.values().next().value];
    for (const n of queue) {
      if (seen.has(n)) continue;
      seen.add(n);
      const { x, y, z, m } = n;
      for (const [d, [dx, dz]] of DIRECTIONS.entries()) if (m.ports & bit(d)) {
        const other = nodes.get(key(x + dx, y, z + dz));
        if (x + dx >= 0 && x + dx < 2 * SIZE && z + dz >= 0 && z + dz < 2 * SIZE) {
          assert.ok(other, `opening onto air at ${x},${y},${z} face ${d}`);
        }
        if (other) { assert.ok(other.m.ports & bit(oppositeFace[d])); queue.push(other); }
      }
      for (const dy of [-1, 1]) {
        const other = nodes.get(key(x, y + dy, z));
        if (!other) continue;
        const sameTower = m.kind === K.core && other.m.kind === K.core && other.m.contract.axisId === m.contract.axisId;
        const [low, high] = dy > 0 ? [m, other.m] : [other.m, m];
        const flight = low.kind === K.stair && high.kind === K.landing && low.dir === high.dir;
        if (sameTower || flight) queue.push(other);
      }
    }
    assert.equal(seen.size, nodes.size, `${name}: disconnected route voxels`);
  }
  assert.ok(shaftCounts.has(0) && shaftCounts.has(1) && shaftCounts.has(2));
  assert.ok(floorCounts.size > 1 && Math.max(...floorCounts) >= 5, `level counts: ${[...floorCounts]}`);
});

test('mirrors and load paths leave walkways, headroom and launch volumes clear', () => {
  let mirrors = 0, piers = 0, braces = 0, drops = 0;
  const mounts = new Set();
  for (const seed of ['lantern-court', 'ember-well', 'night-bridge']) for (const cy of [-1, 0, 1]) {
    const { cells, reserved } = plan(seed, 0, 0, cy);
    const placed = new Map(cells.map(c => [addr(c), c])), keepOut = new Set(reserved);
    for (const c of cells) {
      if (c.kind === 'keep') mounts.add(c.orientation);
      if (c.orientation !== 4) {
        assert.equal(c.kind, 'keep');
        for (const face of [4, 5]) {
          const i = adjacent(addr(c), face);
          assert.ok(i >= 0 && !placed.has(i) && !keepOut.has(i), 'rotated keep intrudes on occupied course');
        }
      }
      if (c.role === 'drop') { drops++; assert.equal(c.fixture.type, 'pair'); }
      if (c.kind === 'stair') assert.match(c.fixture.type, /^(lantern|pair)$/);
      if (c.underside === 'mirror') {
        mirrors++;
        const below = adjacent(addr(c), 5);
        assert.ok(below >= 0 && !placed.has(below) && !keepOut.has(below));
        assert.equal(c.orientation, 4);
        if (c.kind === 'keep') {
          const { lower, upper, flip } = KEEP_BY_NAME[c.form];
          assert.ok(!lower && !upper && !flip);
        } else assert.ok(c.kind === 'deck' && !DECK_BY_NAME[c.form].crown);
      }
      for (const s of [...c.supports, ...c.struts]) {
        const anchor = placed.get(s.anchor);
        assert.ok(anchor && anchor !== c, 'dangling support');
        if (s.depth > 0) { piers++; assert.equal(c.y - anchor.y, s.depth); assert.equal(anchor.kind, 'keep'); }
        else braces++;
        const length = Math.hypot(...s.to.map((v, k) => v - s.from[k])), count = Math.ceil(length / .14);
        for (let j = 0; j <= count; j++) {
          const [x, y, z] = s.from.map((v, k) => v + (s.to[k] - v) * j / count);
          const i = index(c.x + Math.floor(.5 + x / TILE), c.y + Math.floor(y / LEVEL), c.z + Math.floor(.5 + z / TILE));
          if (i !== addr(c) && i !== s.anchor) assert.ok(!placed.has(i) && !keepOut.has(i), `support crosses voxel ${i}`);
        }
      }
    }
  }
  assert.ok(mirrors > 10 && piers > 0 && braces > 0 && drops > 0, 'unexercised architecture case');
  assert.deepEqual(mounts, new Set([0, 1, 2, 3, 4, 5]));
});

test('a giant well has no fake spawn, silhouette, geometry or collision, and walkable routes surround it', () => {
  const name = 'lantern-court', seed = seedHash(name), w = wellAt(seed, -4.5 * WIDTH, 0, 4.5 * WIDTH), land = new Land();
  assert.ok(w.top - w.bottom > 1000);
  const wx = (w.cx + .5) * WIDTH, wz = (w.cz + .5) * WIDTH;
  for (let cy = w.low; cy < w.high; cy++) {
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      const cx = w.cx + dx, cz = w.cz + dz, p = plan(name, cx, cz, cy);
      assert.equal(p.spawn, null);
      assert.equal(p.cells.length, 0);
      assert.equal(p.topology.gates.flat().length + p.topology.shafts.length, 0);
      const proxy = buildVistaPacket({ seed, lod: 2, ix: cx, iy: cy, iz: cz,
        worldX: (cx + .5) * WIDTH, worldY: (cy + .5) * BAND_HEIGHT, worldZ: (cz + .5) * WIDTH });
      assert.equal(proxy.length, 0);
    }
    for (const detail of [false, true]) {
      const { chunk, geometry } = solve({ seed: name, cx: w.cx, cz: w.cz, cy, detail, rayScene: true });
      assert.equal(chunk.spawn, null);
      assert.ok(geometry.bounds.every(Number.isFinite));
      assert.ok(['position','index','palette','lamps','fixtures','lightVoxels'].every(k => !geometry[k].length));
      if (detail) {
        assert.ok(['floors','boxes','flightFaces'].every(k => !chunk[k].length));
        land.install(chunk);
      }
    }
  }
  for (const cy of [w.low - 1, w.high]) assert.ok(plan(name, w.cx, w.cz, cy).cells.length, 'well must have bounded height');
  assert.equal(land.floor(wx, wz), undefined);
  assert.equal(traceSphere(land, wx, w.bottom + 1, wz, 0, w.top - w.bottom - 2, 0).hit, false);

  // Traverse around the hole through the fitted gates of the real solved rim;
  // never infer an edge merely from adjacent district coordinates.
  const rim = new Map(), reached = new Set();
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    const cx = w.cx + dx, cz = w.cz + dz, p = plan(name, cx, cz, 0);
    if (p.spawn) rim.set(coord(cx, cz), p);
  }
  let closedFaces = 0;
  const stack = [rim.values().next().value];
  for (const p of stack) {
    if (reached.has(p)) continue;
    reached.add(p);
    for (const [d, [dx, dz]] of DIRECTIONS.entries()) {
      const other = rim.get(coord(p.cx + dx, p.cz + dz));
      const crossing = c => (c.ports & bit(d)) && (dx === -1 ? c.x === 0 : dx === 1 ? c.x === SIZE-1 : dz === -1 ? c.z === 0 : c.z === SIZE-1);
      const outward = p.cells.filter(crossing);
      assert.equal(outward.length, p.topology.gates[d].length);
      if (!outward.length) { closedFaces++; continue; }
      if (!other) continue;
      assert.deepEqual(p.topology.gates[d], other.topology.gates[oppositeFace[d]]);
      stack.push(other);
    }
  }
  assert.ok(closedFaces >= 12);
  assert.equal(reached.size, rim.size);
  const start = overlookAt(name), packet = solve({ seed: name, ...start, detail: true });
  const overlook = packet.chunk.overlook;
  assert.ok(overlook);
  land.install(packet.chunk);
  const x = start.cx * WIDTH + overlook.x, z = start.cz * WIDTH + overlook.z;
  footing(land, x, z, overlook.y + start.cy * BAND_HEIGHT);
  assert.ok(wellAt(seed, x - Math.sin(overlook.yaw) * WIDTH, 0, z - Math.cos(overlook.yaw) * WIDTH).inside,
    'overlook must face the real well');
});

test('one continuous six-bay hall has an unobstructed floor beneath its shared canopy', () => {
  const seed = 'castle-volume-0', cx = -8, cz = -5, cy = -4;
  const p = plan(seed, cx, cz, cy), hall = p.cells.filter(c => c.role === 'great-hall');
  const byCell = new Map(hall.map(c => [addr(c), c]));
  assert.equal(hall.length, 6);
  assert.equal(new Set(hall.map(c => c.hallId)).size, 1);
  assert.equal(new Set(hall.map(c => c.ridgeAxis)).size, 1);
  assert.equal(hall.filter(c => c.hallCanopy).length, 1);
  const land = new Land();
  land.install(solve({ seed, cx, cz, cy, detail: true }).chunk);
  let joins = 0;
  for (const c of hall) for (const d of [1, 2]) {
    const neighbor = byCell.get(adjacent(addr(c), d));
    if (!neighbor) continue;
    joins++;
    for (const [member, face] of [[c, d], [neighbor, oppositeFace[d]]]) {
      assert.ok([member.ports, member.hallMask, member.roofMask, member.railMask].every(mask => mask & bit(face)));
      assert.equal(member.hallRoof, false, 'no independent tile roofs inside a shared hall');
    }
    const [dx, dz] = DIRECTIONS[d], y = cy * BAND_HEIGHT + c.y * LEVEL;
    for (const across of [-2, 0, 2]) {
      const x = cx * WIDTH + tileCentre(c.x) - dz * across, z = cz * WIDTH + tileCentre(c.z) + dx * across;
      assert.equal(land.trace(x, z, dx * TILE, dz * TILE, y + .02, y + 2.2), 1);
      for (const along of [0, TILE / 2, TILE]) {
        const px = x + dx * along, pz = z + dz * along;
        footing(land, px, pz, y);
        const roof = traceSphere(land, px, y + 2.3, pz, 0, 2, 0, { radius: .04 });
        assert.ok(roof.hit && roof.normal[1] < -.9 && roof.fraction > .15, 'canopy missing or too low');
      }
    }
  }
  assert.equal(joins, 7);
});

test('a corner hall joins floor and roof across districts without covering its open court', () => {
  const land = new Land(), template = { y: 0, kind: 'deck', form: 'shoji-gallery', variation: 4,
    fixture: { type: 'none' }, lighting: { paper: 'warm' }, hallId: 'joined', hallRoof: false, underside: 'coffer' };
  const member = (x,z,mask) => ({...template,x,z,hallMask:mask,ports:mask,roofMask:mask,railMask:mask});
  installCells(land,{cx:0,cy:0,cz:0},[member(8,4,2)]);
  installCells(land,{cx:1,cy:0,cz:0},[member(0,4,12),member(0,5,1)]);
  const inside = [[WIDTH-1,36],[WIDTH,36],[WIDTH+1,36],[WIDTH+4,40],[WIDTH+4,41]];
  for (const [x,z] of inside) {
    footing(land,x,z,0);
    const ceiling = traceSphere(land,x,2.2,z,0,1.5,0,{radius:.025});
    assert.ok(ceiling.hit && ceiling.normal[1] < -.96);
    near(2.2 + 1.5 * ceiling.fraction, 2.79 - .18 - .025, .009);
  }
  assert.equal(traceSphere(land, WIDTH+12, 2.2, 44, 0,1.5,0,{radius:.025}).hit,false);
});

test('a sliding shoji moves its visible leaf, local light and collider together', () => {
  const land = new Land(), p = { cx: 0, cz: 0, cy: 0, cells: [{ x: 2, z: 2, y: 0, kind: 'deck',
    form: 'shoji-gallery', ports: 5, variation: 5, fixture: { type: 'none' }, lighting: { paper: 'warm', exits: 0 } }] };
  const geo = installCells(land, p), chunk = land.at(tileCentre(2), tileCentre(2));
  chunk.view = { pos: new Vector3(), minD: 0, fixtures: unpackFixtures(geo.fixtures) };
  const door = chunk.view.fixtures.find(i => i.kind === 2);
  assert.ok(door);
  const box = chunk.boxes.subarray(door.boxIndex * 6, door.boxIndex * 6 + 6);
  const previous = globalThis.matchMedia, material = new ShaderMaterial();
  globalThis.matchMedia = () => ({ matches: false });
  let fixtures;
  try {
    fixtures = new PalaceFixtures(new Scene(), material, false);
    const pose = x => new Vector3(x, door.y + 1, door.z);
    const aim = () => traceSphere(land, door.x, door.y + 1, door.z + .2, 0, 0, -.4, { radius: .04 }).hit;
    const check = () => {
      const matrix = new Matrix4();
      fixtures.batches[2].mesh.getMatrixAt(0, matrix);
      const center = [0, 1, 2].map(k => (box[k] + box[k + 3]) / 2);
      const lights = [];
      fixtures.lights((x, y, z) => lights.push([x, y, z]));
      assert.equal(lights.length, 1);
      for (let k = 0; k < 3; k++) near(lights[0][k], center[k]);
      near(matrix.elements[12], center[0]); near(matrix.elements[14], center[2]);
      return center[0];
    };
    fixtures.sample([chunk], pose(door.x + 12)); fixtures.update(.1, true);
    const closed = check(); assert.ok(aim());
    fixtures.sample([chunk], pose(door.x)); fixtures.update(.1, true);
    assert.ok(check() > closed + .5); assert.equal(aim(), false);
    fixtures.sample([chunk], pose(door.x + 12));
    for (let i = 0; i < 50; i++) fixtures.update(.05, !i);
    near(check(), closed); assert.ok(aim());
  } finally {
    fixtures?.dispose(); material.dispose();
    if (previous === undefined) delete globalThis.matchMedia; else globalThis.matchMedia = previous;
  }
});

test('a walker crosses flat and sloped diagonal bridges in both directions without phantom flooring', () => {
  for (const [seed, cx, cz, sloped] of [['lantern-court', 1, -2, true], ['ember-well', -1, -2, false]]) {
    const p = plan(seed, cx, cz, 0), land = new Land(), [bridge] = p.topology.bridges;
    assert.ok(bridge);
    const heads = p.cells.filter(c => c.role === 'bridgehead');
    assert.equal(heads.length, 2);
    assert.equal(heads.filter(c => c.bridgeSpan?.id === bridge.id).length, 1);
    const { from, to } = bridge;
    const dx = to[0] - from[0], dz = to[2] - from[2], run = Math.hypot(dx, dz);
    assert.ok(Math.min(Math.abs(dx), Math.abs(dz)) > 2 * TILE);
    assert.equal(Math.abs(to[1] - from[1]) >= LEVEL - .001, sloped);
    land.install(solve({ seed, cx, cz, cy: 0, detail: true }).chunk);
    const mx = cx * WIDTH + (from[0] + to[0]) / 2, mz = cz * WIDTH + (from[2] + to[2]) / 2;
    const my = (from[1] + to[1]) / 2;
    for (const lane of [-.6, 0, .6]) {
      const x = mx - lane * dz / run, z = mz + lane * dx / run;
      footing(land, x, z, my);
      const hit = traceSphere(land, x, my + 1, z, 0, -2, 0, { radius: .05 });
      assert.ok(hit.hit && hit.normal[1] > .95);
      near(my + 1 - hit.fraction * 2, my + .05 / hit.normal[1], .016);
    }
    for (const side of [-1, 1]) {
      const x = mx - side * 3 * dz / run, z = mz + side * 3 * dx / run;
      assert.equal(land.floor(x, z, my + .18, 0, my - .18), undefined);
      assert.equal(traceSphere(land, x, my + .5, z, 0, -1, 0, { radius: .05 }).hit, false);
    }
    for (const [a, b] of [[from, to], [to, from]]) {
      const tx = cx * WIDTH + b[0], tz = cz * WIDTH + b[2];
      const walker = new Explorer(land, { x: cx * WIDTH + a[0], y: a[1] + EYE, z: cz * WIDTH + a[2],
        yaw: Math.atan2(a[0] - b[0], a[2] - b[2]), pitch: 0 }, { recoverFromFall: false });
      for (let frame = 0; frame < 600 && Math.hypot(tx - walker.x, tz - walker.z) > .28; frame++) {
        walker.update(1 / 60, { side: 0, forward: 1, turn: 0, tilt: 0, run: true });
        assert.ok(!walker.recovered && !walker.pending && walker.footY >= Math.min(a[1], b[1]) - .09);
      }
      assert.ok(walker.grounded && Math.hypot(tx - walker.x, tz - walker.z) <= .28, `${seed}: stopped at ${walker.x}, ${walker.z}`);
      near(walker.footY, b[1], .08);
    }
  }
});

test('preview streaming keeps a compact neighborhood and expands when play begins', () => {
  const stream = new PalaceStream('lantern-court', { chunks: new Map(), drop() {} }, false, () => {}, () => {}, '');
  const pose = { x: WIDTH / 2, y: 0, z: WIDTH / 2, yaw: 0 };
  stream.setPreview(true);
  stream.focus(pose);
  const preview = stream.wanted.size;
  stream.setPreview(false);
  stream.focus(pose);
  const playing = stream.wanted.size;
  assert.ok(preview > 0 && preview <= 12, `preview requested ${preview} districts`);
  assert.ok(playing > preview && playing <= 46, `play requested ${playing} districts`);
  stream.dispose();
});

test('looking up favors the upper outline without evicting detailed districts', () => {
  const stream = new PalaceStream('lantern-court', { chunks: new Map() }, false, () => {}, () => {}, '');
  stream.setPreview(true);
  const pose = { x: WIDTH / 2, y: 0, z: WIDTH / 2, yaw: 0 };
  const detail = () => [...stream.wanted.values()].filter(job => job.detail).map(job => job.key);
  const above = () => [...stream.wanted.values()].filter(job => job.cy > 0).length;
  stream.focus(pose);
  const before = above(), required = detail();
  stream.focus({ ...pose, pitch: 1.3 });
  assert.deepEqual(detail(), required);
  assert.ok(above() > before);
  assert.equal(stream.wanted.size, 12);
  stream.dispose();
});

test('four LODs preserve eight collision neighbors, middle depth bands and the distant horizon', () => {
  for (const coarse of [false, true]) {
    const stream = new PalaceStream('ember-well', new Land(), coarse, () => {}, assert.fail, '');
    try {
      const pose = { x: WIDTH, y: bandBase(1), z: 0, yaw: .4, pitch: .6, fly: true };
      const reserve = [];
      for (const cx of [0, 1]) for (const cz of [-1, 0]) for (const cy of [0, 1]) reserve.push(coord(cx, cz, cy));
      for (const tier of [0, 3]) for (const yaw of [.4, .4 + Math.PI]) {
        stream.view = { tier };
        stream.focus({ ...pose, yaw });
        for (const key of reserve) assert.ok(stream.wanted.get(key)?.detail, `lost collision at ${key}`);
        const all = [...stream.wanted.values(), ...stream.vistaWanted.values()];
        assert.deepEqual(new Set(all.map(j => j.lod)), new Set([0, 1, 2, 3]));
        assert.ok(stream.wanted.size <= (coarse ? 26 : 40));
        const byLod = lod => all.filter(j => j.lod === lod);
        assert.ok(byLod(0).length <= 9 && byLod(0).every(j => j.detail && !j.proxy));
        assert.ok(byLod(1).every(j => !j.detail && !j.proxy && j.distance <= 220));
        assert.ok(byLod(1).some(j => j.distance > 146));
        for (const [lod, count, lo, hi] of [[2, coarse ? 156 : 228, 200, 632], [3, coarse ? 54 : 102, 564, 1600]]) {
          const jobs = byLod(lod);
          assert.ok(jobs.length <= count && jobs.every(j => j.proxy && !j.detail && j.distance >= lo && j.distance <= hi));
          assert.ok(jobs.some(j => j.distance > hi * .9), `LOD${lod} horizon lost`);
          assert.ok(jobs.some(j => j.worldY > pose.y + 2 * BAND_HEIGHT), 'vertical visibility lost');
          if (lod === 3) assert.ok(jobs.some(j => j.distance > 1500 && buildVistaPacket({ ...j, seed: stream.seedWord }).length), 'no actual horizon instances');
        }
      }
    } finally { stream.dispose(); }
  }
});

test('completed and in-flight proxy packets share a cap; stale results are discarded', () => {
  const s = new PalaceStream('night-bridge', new Land(), false, () => {}, assert.fail, '');
  try {
    s.view = {};
    s.focus({ x: 0, y: 1, z: 0 });
    const batches = [s.takeVista(), s.takeVista(), s.takeVista()];
    assert.ok(batches.every(b => b.vistaBatch.length === 8));
    const first = batches[0].vistaBatch;
    assert.deepEqual(new Set(first.map(job => job.lod)), new Set([2, 3]));
    assert.ok(first.some(job => job.lod === 3 && job.distance > 1266));
    assert.equal(new Set(batches.flatMap(b => b.vistaBatch.map(j => j.key))).size, 24);
    const response = b => ({ vistaPackets: b.vistaBatch.map(buildVistaPacket) });
    s.receive(batches[0], response(batches[0]));
    assert.equal(s.vistaReady.size, 8);
    assert.equal(s.takeVista(), undefined);
    s.focus({ x: -4200, y: 900, z: 1300 });
    for (const b of batches.slice(1)) s.receive(b, response(b));
    assert.equal(s.vistaActive.size, 0);
    assert.equal(s.vistaReady.size, 0);
    assert.equal(s.takeVista().vistaBatch.length, 8);
  } finally { s.dispose(); }
});

test('in-flight middle packets cannot overflow the byte budget or block a required collision upgrade', () => {
  const s = new PalaceStream('night-bridge', new Land(), false, () => {}, assert.fail, '');
  try {
    s.view = { install() {}, drop() {} };
    s.local = true; // Drive arrivals explicitly, without launching a fallback job.
    s.byteBudget = 100;
    const jobs = [0, 1].map(cx => ({ key: coord(cx, 0, 0), cx, cy: 0, cz: 0, detail: false, lod: 1 }));
    for (const job of jobs) s.wanted.set(job.key, job);
    const packet = (job, size) => ({ chunk: { cx: job.cx, cy: 0, cz: 0, detail: job.detail }, geometry: { data: new Uint8Array(size) } });
    const a = s.take(), b = s.take();
    s.receive(a, packet(a, 64)); s.receive(b, packet(b, 61));
    while (s.ready.length) s.pump();
    assert.equal(s.land.chunks.size, 1);
    assert.equal(s.residentBytes, 64);
    assert.equal(s.take(), undefined, 'do not repeatedly request a known over-budget parcel');
    const upgrade = { ...a, detail: true, lod: 0 };
    s.wanted.set(a.key, upgrade);
    const next = s.take();
    assert.ok(next.detail);
    s.receive(next, packet(next, 120));
    s.pump();
    assert.equal(s.residentBytes, 120);
    const retry = s.take();
    assert.equal(retry.key, b.key);
    s.receive(retry, packet(retry, 61)); s.pump();
    assert.equal(s.land.chunks.size, 2);
    assert.equal(s.residentBytes, 181);
  } finally { s.dispose(); }
  assert.equal(s.residentBytes, 0);
});

test('stream dispatch counts earlier slots before filling the bounded package queue', () => {
  const priorWorker = globalThis.Worker;
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const posted = [];
  class FakeWorker {
    constructor() {}
    postMessage(job) { posted.push(job); }
    terminate() {}
  }
  globalThis.Worker = FakeWorker;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 8 } });
  let stream;
  try {
    stream = new PalaceStream('lantern-court', { chunks: new Map(), drop() {} }, false, () => {}, () => {}, '');
    stream.focus({ x: WIDTH / 2, y: 0, z: WIDTH / 2, yaw: 0 });
    const readyJob = stream.wanted.values().next().value;
    stream.ready.push({ job: readyJob, chunk: {}, geometry: {} });
    stream.active.add(readyJob.key);
    stream.pump();
    assert.equal(stream.workers.length, 4);
    assert.equal(posted.length, 1, JSON.stringify(posted.map(job => [job.id, job.key])));
    assert.ok(posted.every(job => job.detail), 'collision reserves must dispatch before scenery');
    stream.scheduled = true;
    stream.pump();
    assert.equal(posted.length, 1, 'pre-view packages in flight plus ready must stay <= 2');
  } finally {
    stream?.dispose();
    if (priorWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = priorWorker;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete globalThis.navigator;
  }
});

test('pausing the stream cooperatively cancels every active worker job', () => {
  const priorWorker = globalThis.Worker;
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const sent = [];
  class FakeWorker {
    postMessage(message) { sent.push(message); }
    terminate() {}
  }
  globalThis.Worker = FakeWorker;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 8 } });
  let stream;
  try {
    stream = new PalaceStream('lantern-court', { chunks: new Map(), drop() {} }, false, () => {}, () => {}, '');
    stream.focus({ x: WIDTH / 2, y: 0, z: WIDTH / 2, yaw: 0 });
    stream.pump();
    const active = stream.workers.map(slot => slot.job).filter(Boolean);
    assert.ok(active.length > 0);
    stream.setPaused(true);
    assert.ok(active.every(job => job.cancelled));
    assert.ok(sent.some(message => message.cancel === active[0].id));
    stream.setPaused(false);
  } finally {
    stream?.dispose();
    if (priorWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = priorWorker;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete globalThis.navigator;
  }
});

test('renderer queues layout changes and resizes before drawing in the same callback', () => {
  const events = [];
  const canvas = { width: 300, height: 150, clientWidth: 800, clientHeight: 450 };
  const camera = { aspect: 1, fov: 52, far: 0, position: { x: 0, y: 0, z: 0 },
    updateProjectionMatrix() {} };
  const view = Object.assign(Object.create(PalaceView.prototype), {
    canvas, camera, coarse: false, range: 176, tier: 0, qualityDelay: 0,
    fogRange: { value: 0 }, glowRange: 86, glow: { uniforms: { uPixels: { value: 0 }, uGlowRange: { value: 0 } } },
    sky: { material: { uniforms: { uLens: { value: { set() {} } } } } },
    renderer: { setDrawingBufferSize(w, h) { events.push('resize'); canvas.width = w; canvas.height = h; },
      render() { events.push('render'); } },
    scene: {}, localDirty: true, dirty: true, sampleCamera: { distanceToSquared: () => 0 },
    fixtures: { update: () => false }, sample() {}, light() {}, adapt() {},
  });
  view.resize();
  assert.deepEqual(events, []);
  view.draw(1, false);
  assert.deepEqual(events, ['resize', 'render']);
});

test('worker cancellation yields to new messages and never publishes obsolete geometry', async () => {
  const priorPixelRatio = globalThis.devicePixelRatio;
  globalThis.self = scope;
  globalThis.WorkerGlobalScope = WorkerGlobalScope;
  globalThis.devicePixelRatio = 1;
  try {
    const job = { id: 912, seed: 'lantern-court', cx: 0, cz: 0, cy: 0, detail: true };
    const before = scope.messages.length;
    const running = scope.onmessage({ data: job });
    setTimeout(() => { void scope.onmessage({ data: { cancel: job.id } }); }, 0);
    await running;
    const message = scope.messages.slice(before).find(item => item.id === job.id);
    assert.deepEqual(message, { id: job.id, cancelled: true });
  } finally {
    if (priorSelf === undefined) delete globalThis.self;
    else globalThis.self = priorSelf;
    if (priorWorkerScope === undefined) delete globalThis.WorkerGlobalScope;
    else globalThis.WorkerGlobalScope = priorWorkerScope;
    if (priorPixelRatio === undefined) delete globalThis.devicePixelRatio;
    else globalThis.devicePixelRatio = priorPixelRatio;
  }
});

test('sphere CCD has rounded edges, handles fast diagonal motion and slides on real normals', () => {
  const land = new Land(), radius = .38;
  land.install({ cx: 0, cz: 0, cy: 0, detail: true, boxes: Float32Array.of(32, 0, 27, 32.04, 4, 33) });
  const glider = new Glider({ x: 10, y: 1, z: 28, land });
  glider.move(40, 2, 4);
  near(glider.x, 32 - radius, .001); near(glider.y, 3, .001); near(glider.z, 32, .001);
  const skim = traceSphere(land, 10, 4.30, 33.30, 44, 0, 0);
  assert.equal(skim.hit, false, 'a box inflated on each axis would falsely stop this sphere');
  const edge = traceSphere(land, 10, 4.2, 33.2, 44, 0, 0);
  assert.ok(edge.hit);
  const offset = Math.sqrt(radius ** 2 - 2 * .2 ** 2);
  near(edge.fraction, (32 - offset - 10) / 44);
  [-offset, .2, .2].forEach((v, k) => near(edge.normal[k], v / radius));
  const stop = traceSphere(land, WIDTH - 2, 12, 30, 10, 0, 0);
  near(stop.fraction, (2 - radius) / 10);
  land.install({ cx: 1, cz: 0, cy: 0, detail: false });
  near(traceSphere(land, WIDTH - 2, 12, 30, 10, 0, 0).fraction, stop.fraction);
  land.install({ cx: 1, cz: 0, cy: 0, detail: true });
  assert.equal(traceSphere(land, WIDTH - 2, 12, 30, 10, 0, 0).hit, false);
});

test('rail gaps remain open to a flying sweep without opening the walking barrier', () => {
  const land = new Land();
  const cell = { x: 4, y: 0, z: 4, kind: 'deck', form: 'court', ports: 0,
    fixture: { type: 'none' }, variation: 5, underside: 'coffer' };
  installCells(land, { cx: 0, cy: 0, cz: 0, cells: [cell] });
  const probe = y => traceSphere(land, 35.6, y, 31, 0, 0, 4, { radius: .05 });
  assert.equal(probe(.68).hit, false);
  assert.equal(probe(1).hit, true);
  assert.ok(land.trace(35.6, 31, 0, 4, .10, 1.66) < 1);
});

test('visible roof slopes agree with flight contacts, walking heights and mirrored undersides', () => {
  const land = new Land();
  const cell = { kind: 'keep', form: 'kura', orientation: 4, underside: 'mirror', lighting: { paper: 'warm' },
    variation: 4, x: 4, z: 4, y: 0, ridgeAxis: 1 };
  const g = installCells(land, { cx: 0, cy: 0, cz: 0, cells: [cell] });
  const seen = new Set();
  for (let i = 0; i < g.index.length; i += 3) {
    const ids = [...g.index.subarray(i, i + 3)], id = ids[0];
    if ((g.palette[id] >> 3) !== 3) continue;
    const n = [...g.normal.subarray(3 * id, 3 * id + 3)].map(v => v / 127);
    if (Math.abs(n[1]) < .48 || Math.abs(n[1]) > .99) continue;
    const pts = ids.map(j => [...g.position.subarray(j * 3, j * 3 + 3)].map(v => v / POSITION_SCALE));
    const [x, y, z] = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / 3);
    // Sample the large roof panels, not the small ridge fittings.
    if (Math.abs(z - tileCentre(4)) < .85 || Math.abs(x - tileCentre(4)) > 1.65) continue;
    const sign = Math.sign(y), radius = .025;
    if (Math.sign(n[1]) !== sign) continue;
    const hit = traceSphere(land, x, y + sign * 2, z, 0, -sign * 4, 0, { radius });
    assert.ok(hit.hit);
    near(y + sign * (2 - 4 * hit.fraction), y + radius / n[1], .016);
    assert.ok(hit.normal.reduce((s, v, k) => s + v * n[k], 0) > .98);
    if (sign > 0) near(land.floor(x, z, y + .18, 0, y - .18), y, .12);
    seen.add(`${sign}:${Math.sign(z - tileCentre(4))}`);
  }
  assert.equal(seen.size, 4, 'both slopes of both roofs must have been probed');
});

test('packed geometry stays within original wire and drawn triangle budgets; lamps have actual sources', () => {
  const job = { seed: 'night-bridge', cx: -1, cz: 1, cy: 1, detail: false };
  const first = solve(job), second = solve(job);
  assert.deepEqual(first.chunk.spawn, second.chunk.spawn);
  for (const key of ['position', 'normal', 'palette', 'index', 'lamps', 'fixtures']) {
    assert.ok(ArrayBuffer.isView(first.geometry[key]), `${key} must be transferable`);
    sameArray(first.geometry[key], second.geometry[key]);
  }
  assert.ok(first.geometry.position instanceof Int16Array);
  const IndexArray = first.geometry.position.length / 3 <= 65_536 ? Uint16Array : Uint32Array;
  assert.ok(first.geometry.index instanceof IndexArray);
  assert.ok(first.geometry.timberInstances.length > 0);
  assert.equal(first.geometry.timberInstances.length % 7, 0);
  const instanceTriangles = first.geometry.timberInstances.length / 7 * 12;
  assert.ok(first.geometry.index.length / 3 + instanceTriangles < 45_000);
  assert.ok(Object.values(first.geometry).reduce((bytes, value) => bytes + value.byteLength, 0) < 1_500_000);
  const near = solve({ ...job, detail: true });
  sameArray(first.geometry.lamps, near.geometry.lamps);
  const { position, palette, lamps, lightVoxels } = near.geometry;
  assert.ok(lamps.length && lamps.length % 4 === 0);
  const flames = new Map(), lit = new Set(), shift = voxelHeightOffset(job.cy);
  for (let i = 0; i < lightVoxels.length; i += 4) {
    if (lightVoxels[i + 3] & 4) lit.add(lightVoxels.subarray(i, i + 3).join());
  }
  for (let i = 0; i < palette.length; i++) if ((palette[i] >>> 3) === 6) {
    const vertex = [...position.subarray(i * 3, i * 3 + 3)].map(v => v / POSITION_SCALE);
    const key = vertex.map(Math.floor).join();
    if (!flames.has(key)) flames.set(key, []);
    flames.get(key).push(vertex);
  }
  for (let i = 0; i < lamps.length; i += 4) {
    const p = [...lamps.subarray(i, i + 3)], key = p.map(Math.floor).join();
    const voxelKey = [Math.floor(p[0]), Math.floor(p[1] + shift), Math.floor(p[2])].join();
    assert.ok(lit.has(voxelKey), `lamp ${p} missing from lighting voxels`);
    assert.ok(flames.get(key)?.some(v => Math.hypot(...v.map((n, k) => n - p[k])) < .5), `no emissive lantern at ${p}`);
  }
});

test('cold Worker transfers reproducible render, collision, light and silhouette packets', async () => {
  // Keep the source Worker entry point and structured-clone boundary real; only
  // adapt its browser messaging interface to a Node thread for this suite.
  const url = new URL('../../docs/games/infinite-castle/district.js', import.meta.url).href;
  const worker = new NodeWorker(`
    const {parentPort, workerData} = require('node:worker_threads');
    globalThis.WorkerGlobalScope = class {};
    globalThis.self = new WorkerGlobalScope();
    self.postMessage = (data, transfer = []) => {
      const arrays = data.vistaPackets ?? [...Object.values(data.chunk ?? {}), ...Object.values(data.geometry ?? {})];
      const expected = new Set(arrays.filter(ArrayBuffer.isView).map(a => a.buffer));
      const complete = expected.size === transfer.length && [...expected].every(b => transfer.includes(b));
      parentPort.postMessage({ data, complete }, transfer);
    };
    import(workerData).then(() => parentPort.on('message', data => self.onmessage({ data })));
  `, { eval: true, workerData: url });
  async function request(job) {
    const reply = once(worker, 'message');
    worker.postMessage(job);
    const [{ data, complete }] = await reply;
    assert.ok(complete, 'Worker cloned or duplicated a transferable buffer');
    assert.equal(data.error, undefined);
    assert.equal(data.id, job.id);
    return data;
  }
  function compare(a, b) {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
    for (const k of Object.keys(b)) {
      if (!ArrayBuffer.isView(b[k])) { assert.deepEqual(a[k], b[k], k); continue; }
      assert.equal(a[k].constructor, b[k].constructor, k);
      const bytes = x => Buffer.from(x.buffer, x.byteOffset, x.byteLength);
      assert.ok(bytes(a[k]).equals(bytes(b[k])), `Worker bytes differ for ${k}`);
    }
  }
  try {
    const job = { seed: 'night-bridge', cx: -1, cz: 1, cy: 1 };
    for (const detail of [true, false]) {
      const input = { ...job, detail, rayScene: true, id: detail ? 1 : 2 };
      const pending = request(input), expected = solve(input), data = await pending;
      compare(data.geometry, expected.geometry);
      compare(data.chunk, expected.chunk);
      for (const field of ['flightFaces', 'flightBins', 'flightSkip', 'floorBins', 'boxBins']) assert.equal(!!data.chunk[field]?.length, detail, field);
      assert.equal(!!data.geometry.lightTriangles?.length, detail);
      assert.ok(data.geometry.lightVoxels.length && data.geometry.lightVoxels.length % 4 === 0);
    }
    const vistaBatch = [2, 3].map(lod => {
      const step = lod === 3 ? WIDTH * 4 : WIDTH, height = lod === 3 ? BAND_HEIGHT * 8 : BAND_HEIGHT;
      return { lod, seed: seedHash(job.seed), ix: -3, iy: 5, iz: 2, step, height,
        worldX: -2.5 * step, worldY: 5.5 * height, worldZ: 2.5 * step };
    });
    const { vistaPackets } = await request({ id: 3, vistaBatch });
    assert.equal(vistaPackets.length, vistaBatch.length);
    for (const [i, p] of vistaPackets.entries()) {
      assert.ok(p instanceof Float32Array && p.length % VISTA_STRIDE === 0 && p.every(Number.isFinite));
      assert.deepEqual(p, buildVistaPacket(vistaBatch[i]));
    }
  } finally { await worker.terminate(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldDiagnostics } from '../../docs/games/strata-courts/world-diagnostics.js';
import { NativeLand } from '../../docs/games/strata-courts/spatial-native.js';
import { NativeStream } from '../../docs/games/strata-courts/stream-native.js';
import { generate } from '../../docs/games/strata-courts/district-native-job.js';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { cellIndex, coord, packTile, SIZE } from '../../docs/games/strata-courts/world-native-grid.js';

const asset = (role, ports, style) => KIT_MODULES.find(a => a.role === role && a.ports === ports && a.style === style);
const gallery = asset('gallery', 5, 0), mass = asset('mass', 0, 0);
const page = (cx, cy, cz, entries = [], options = {}) => {
  const tiles = new Uint16Array(SIZE ** 3);
  for (const [x, y, z, word] of entries) tiles[cellIndex(x, y, z)] = word;
  return { cx, cy, cz, tiles, detail: true, macro: 'skylight', ...options };
};
const player = { x: -2, footY: -27.75, z: -14, grounded: true };
const face = (model, direction) => model.faces.find(f => f.direction === direction);

function probe(land, explorer = player) {
  const diagnostics = createWorldDiagnostics();
  return (cell, stream) => diagnostics.sample(land, explorer, stream, { cell });
}

test('reads a negative XYZ tile, its resolved recipe, joined ports and bearing patch', () => {
  const land = new NativeLand();
  const word = packTile(gallery.id, 1, 0x35);
  const lower = packTile(mass.id, 0, 0);
  const chunk = page(-1, -1, -1, [[7, 1, 4, word], [6, 1, 4, word], [7, 0, 4, lower]]);
  land.install(chunk);
  const revision = land.revision;
  const originalTiles = chunk.tiles.slice();
  const sample = probe(land);

  const { model, world } = sample();
  assert.deepEqual(model.cell, { x: -1, y: -7, z: -4 });
  assert.deepEqual(model.local, { x: 7, y: 1, z: 4 });
  assert.deepEqual(model.district, { key: '-1,-1,-1', cx: -1, cy: -1, cz: -1 });
  assert.equal(model.status, 'occupied');
  assert.equal(model.packedWord, word);
  assert.equal(model.asset.name, gallery.name);
  assert.equal(model.asset.rotationDegrees, 90);
  assert.equal(model.asset.cornerMask, 5);
  assert.equal(model.asset.trimVariant, 3);
  assert.equal(model.primitive.waterInstructions, 0);
  assert.equal(model.primitive.solidInstructions, model.primitive.instructionCount);
  assert.match(model.primitive.signature, /^[0-9a-f]{8}$/);
  assert.equal(Object.values(model.primitive.kindCounts).reduce((a, n) => a + n, 0), model.primitive.instructionCount);
  assert.deepEqual(model.paths, { declared: ['east', 'west'], verified: ['west'], unverified: ['east'], oppositePairs: [] });
  assert.equal(face(model, 'west').connection, 'walk');
  assert.equal(face(model, 'east').status, 'unverified');
  assert.equal(face(model, 'east').neighborStatus, 'missing');
  assert.equal(face(model, 'north').neighborStatus, 'air');
  assert.equal(face(model, 'north').connection, null);
  assert.equal(model.support.status, 'matched');
  assert.equal(model.support.missingPatch, 0);
  assert.deepEqual([world.district.occupancy.occupied, world.district.occupancy.air], [3, 509]);
  assert.equal(world.district.routes.cells, 2);
  assert.equal(world.district.routes.components, 1);
  assert.equal(world.district.routes.unverifiedExits, 1);
  assert.equal(world.district.quality.unverifiedInterfaces, 384);
  assert.equal(world.district.quality.crossDistrictSocketMismatches, 0);
  assert.deepEqual(JSON.parse(JSON.stringify({ model, world })), { model, world });
  assert.deepEqual(chunk.tiles, originalTiles);
  assert.equal(land.revision, revision);

  assert.equal(sample([0, -7, -4]).model.status, 'missing');
  land.install(page(0, -1, -1, [], { macro: 'massif' }));
  const empty = sample([0, -7, -4]);
  assert.equal(empty.model.status, 'air');
  assert.equal(empty.model.packedWord, 0);
  assert.equal(empty.world.district.key, model.district.key);
  const aimed = createWorldDiagnostics().sample(land, player, null, { cell: [0, -7, -4], focusDistrict: true });
  assert.deepEqual(aimed.world.district.key, empty.model.district.key);
  assert.deepEqual(aimed.world.collision, empty.world.collision);
  assert.equal(face(sample().model, 'east').status, 'mismatch');
  assert.equal(sample().world.district.quality.crossDistrictSocketMismatches, 1);
  assert.equal(sample().world.district.quality.unverifiedInterfaces, 320);
  assert.equal(sample().world.district.interfaces.byDirection[1].macroStatus, 'mismatch');

  land.install(page(0, -1, -1, [[0, 1, 4, word]], { macro: 'colonnade' }));
  const connected = sample();
  assert.deepEqual(connected.model.paths.oppositePairs, [['east', 'west']]);
  assert.equal(connected.world.district.routes.verifiedExits, 1);
  assert.equal(connected.world.district.quality.crossDistrictSocketMismatches, 0);
  assert.equal(connected.world.district.interfaces.byDirection[1].macroStatus, 'compatible');
  assert.equal(connected.world.district.checksum, world.district.checksum);
});

test('counts each local and district interface once and keeps invalid packing distinct from air', () => {
  const land = new NativeLand();
  const sample = probe(land, { x: 2, z: 2, footY: 0 });
  assert.equal(sample().world.district.status, 'missing');
  land.install(page(0, 0, 0));
  const plain = sample();
  assert.equal(plain.world.district.interfaces.internal.total, 3 * 7 * 8 * 8);
  assert.equal(plain.world.district.interfaces.internal.compatible, 3 * 7 * 8 * 8);
  assert.equal(plain.world.district.interfaces.boundary.total, 6 * 8 * 8);
  assert.equal(plain.world.district.occupancy.air, 512);

  land.install(page(0, 0, 0, [[0, 0, 0, 1]]));
  const bad = sample();
  assert.equal(bad.model.status, 'invalid');
  assert.equal(bad.model.packedWord, 1);
  assert.ok(bad.model.faces.every(f => f.status === 'unavailable'));
  assert.equal(bad.world.district.quality.invalidWords, 1);
  assert.equal(bad.world.district.interfaces.internal.invalid, 3);
  assert.equal(bad.world.district.quality.localSocketMismatches, 0);
  assert.notEqual(bad.world.district.checksum, plain.world.district.checksum);

  const tile = packTile(gallery.id, 1, 0);
  land.install(page(0, 0, 0, [[4, 4, 4, tile]]));
  const item = sample([4, 4, 4]);
  assert.equal(item.world.district.quality.loadMismatches, 1);
  assert.equal(item.model.support.status, 'mismatch');
  assert.equal(item.model.support.missingPatch, item.model.support.requiredPatch);
  land.install(page(0, 0, 0, [[4, 4, 4, packTile(gallery.id, 1, 2)]]));
  const changed = sample([4, 4, 4]);
  assert.notEqual(changed.world.district.checksum, item.world.district.checksum);
  assert.equal(changed.model.primitive.signature, item.model.primitive.signature);
});

test('full assembly rules reject matching profiles that would form a sealed pocket', () => {
  const land = new NativeLand(), room = asset('room', 1, 0), hall = asset('hall', 1, 0);
  land.install(page(0, 0, 0, [[3, 3, 3, packTile(room.id, 0, 0)], [3, 3, 2, packTile(hall.id, 2, 0)]]));
  const { model } = probe(land, { x: 14, z: 14, footY: 12.25 })();
  const north = face(model, 'north');
  assert.equal(north.socket, 'arch');
  assert.equal(north.neighborSocket, 'arch');
  assert.equal(north.sideProfileFits, true);
  assert.equal(north.status, 'mismatch');
  assert.equal(north.connection, null);
});

test('reports actual load requirements across negative horizontal bounds and a waiting band', () => {
  const land = new NativeLand();
  land.install(page(-1, 0, -1));
  land.install(page(0, 1, -1, [], { detail: false }));
  const explorer = { x: -.05, z: -.05, footY: 31.7, collisionHeight: 1.8, waitingForBand: -1, pending: true };
  const { world: { collision } } = probe(land, explorer)();
  assert.equal(collision.required, 12);
  assert.equal(collision.ready, 1);
  assert.equal(collision.missing, 10);
  assert.equal(collision.outlineOnly, 1);
  assert.equal(collision.waitingBand, -1);
  assert.equal(collision.pending, true);
  assert.equal(collision.missingPages.filter(p => p.cy === -1).length, 4);
  assert.deepEqual(collision.missingPages.find(p => p.status === 'outline'), { key: '0,-1,1', cx: 0, cy: 1, cz: -1, status: 'outline' });
  for (const cy of [-1, 0, 1]) assert.equal(!collision.missingPages.some(p => p.cy === cy), land.hasCollision(explorer.x, explorer.z, cy));
});

test('stream stage census separates completed work awaiting install from work still running', () => {
  const land = new NativeLand();
  land.install(page(0, 0, 0, [], { detail: false }));
  land.install(page(-1, 0, 0));
  const stream = new NativeStream({ seed: 'test', worker: null }, land, {}, () => {}, () => {}, true);
  const key = cx => coord(cx, 0);
  stream.wanted = new Map([[key(0), { detail: true }], [key(1), { skyline: true }], [key(2), {}], [key(3), {}]]);
  stream.inFlight = new Map([[key(1), {}], [key(2), {}], [key(4), {}], [key(5), {}]]);
  stream.ready = [{ job: { key: key(3) } }, { job: { key: key(1) } }, { job: { key: key(4) } }];
  stream.readyHead = 1;
  stream.paused = true;
  const { world: { streaming } } = probe(land, { x: 2, z: 2, footY: 0 })(null, stream);
  assert.equal(streaming.mode, 'local');
  assert.equal(streaming.paused, true);
  assert.equal(streaming.wantedResident, 1);
  assert.equal(streaming.waitingForDetail, 1);
  assert.equal(streaming.queuedForInstall, 1);
  assert.equal(streaming.generating, 1);
  assert.equal(streaming.waitingToStart, 1);
  assert.equal(streaming.residentUnwanted, 1);
  assert.equal(streaming.obsoleteQueued, 1);
  assert.equal(streaming.obsoleteGenerating, 1);
  assert.equal(streaming.priorities.skyline.queuedForInstall, 1);
});

test('stream adds an optional timing request only to new jobs while enabled', () => {
  const land = new NativeLand(), sent = [];
  const worker = { postMessage: job => sent.push(job), terminate() {} };
  const stream = new NativeStream({ seed: 'test', worker }, land, {}, () => {}, () => {}, true);
  for (const [cx, debug] of [[0, false], [1, true], [2, false]]) {
    stream.setDiagnostics(debug);
    const key = coord(cx, 0);
    stream.wanted.set(key, { key, cx, cy: 0, cz: 0 });
    stream.pump();
    assert.equal(Object.hasOwn(sent.at(-1), 'debug'), debug);
    if (debug) assert.equal(sent.at(-1).debug, true);
    stream.wanted.clear();
    stream.receive(stream.workers[0], { id: sent.at(-1).id });
  }
  assert.equal(sent.length, 3);
});

test('generated pages have deterministic packed outputs with or without real opt-in phase timings', () => {
  const job = { seed: 'diagnostic-geometry', cx: -1, cy: -1, cz: 0, detail: true };
  const normal = generate(job);
  const timed = generate({ ...job, debug: true });
  const neighbor = generate({ ...job, cx: 0 });
  assert.equal(Object.hasOwn(normal, 'generationTimings'), false);
  assert.deepEqual(normal.tiles, timed.tiles);
  assert.deepEqual(normal.indices, timed.indices);
  assert.equal(normal.macro, timed.macro);
  assert.equal(normal.octants, timed.octants);
  assert.equal(timed.generationTimings.spawn, null);
  for (const phase of ['setup', 'tiles', 'themeLookup', 'summary', 'total']) {
    assert.ok(Number.isFinite(timed.generationTimings[phase]) && timed.generationTimings[phase] >= 0, phase);
  }
  assert.ok(timed.generationTimings.total >= timed.generationTimings.tiles);

  const land = new NativeLand();
  land.install(normal);
  land.install(neighbor);
  const sample = probe(land, { x: -16, footY: -16, z: 16 });
  const ordinary = sample().world.district;
  assert.equal(ordinary.generation.timingMs, null);
  assert.equal(ordinary.quality.localSocketMismatches, 0);
  assert.equal(ordinary.quality.crossDistrictSocketMismatches, 0);
  assert.equal(ordinary.quality.unverifiedInterfaces, 320);
  land.install(timed);
  const measured = sample().world.district;
  assert.equal(ordinary.checksum, measured.checksum);
  assert.deepEqual(measured.generation.timingMs, timed.generationTimings);
  assert.equal(measured.generation.macroCacheMisses, timed.solve.macroObservations);
});

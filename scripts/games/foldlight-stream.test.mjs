import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BAND_LEVELS, LOWEST_LEVEL, SIZE, TILE, VISTA_FAR, WIDTH, coord } from '../../docs/games/foldlight/grid.js';
import { generate } from '../../docs/games/foldlight/district-mesh.js';
import { DistrictStream, districtJobs } from '../../docs/games/foldlight/district-stream.js';
import { Land } from '../../docs/games/foldlight/spatial.js';
import { INSTANCE_APPEARANCE_STRIDE, INSTANCE_TRANSFORM_STRIDE, POSITION_SCALE, SURFACE } from '../../docs/games/foldlight/kit-mesh.js';

const middle = WIDTH / 2;

for (const coarse of [false, true]) test(`predicts motion rather than camera direction (${coarse ? 'coarse' : 'desktop'})`, () => {
  const corner = districtJobs(-1, -1, coarse);
  assert.equal(corner[0].key, '-1,-1');
  for (const key of ['0,-1', '-1,0', '0,0']) assert.ok(corner.find(job => job.key === key)?.detail);
  assert.deepEqual(corner, districtJobs(-.5, -.5, coarse));
  const moving = districtJobs(WIDTH * .25, middle, coarse, { vx: 27, yaw: Math.PI / 2 });
  const reversing = districtJobs(WIDTH * .25, middle, coarse, { vx: -27, yaw: Math.PI / 2 });
  assert.equal(moving.find(job => job.key === '1,0').detail, true);
  assert.equal(reversing.find(job => job.key === '1,0').detail, false);
  const ahead = jobs => jobs.find(job => job.key === '1,0').distance;
  assert.ok(ahead(moving) + WIDTH * .2 < ahead(reversing));
});

test('all eight chunks at a three-axis join reserve collision detail before skyline work', () => {
  for (const coarse of [false, true]) {
    const jobs = districtJobs(-.12, -.12, coarse, { y: -8.4 - .04, vy: -2 });
    const keys = new Set(jobs.filter(j => j.detail && j.urgent).map(j => j.key));
    for (const x of [-1, 0]) for (const z of [-1, 0]) for (const cy of [-1, 0]) assert.ok(keys.has(coord(x, z, cy)));
    assert.equal(jobs.filter(j => j.detail).length, 8);
    assert.ok(jobs.length <= (coarse ? 39 : 51));
  }
});

class WorkerStub {
  postMessage(data) {
    if ('cancel' in data) { this.cancelled = data.cancel; return; }
    assert.equal(this.pending, undefined, 'only one job is assigned to a worker');
    this.pending = { ...data, key: coord(data.cx, data.cz, data.cy) };
  }
  complete(error) {
    if (!this.pending) return;
    const { id, cx, cz, cy, detail, skyline } = this.pending;
    this.pending = undefined;
    const data = error ? { id, error } : id === this.cancelled ? { id, cancelled: true } :
      { id, result: { chunk: { cx, cz, cy, detail, skyline }, geometry: {} } };
    this.onmessage({ data });
    return data;
  }
  terminate() { this.dead = true; }
}

function stubGlobal(t, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  });
}

function fixture(t, coarse) {
  stubGlobal(t, 'Worker', WorkerStub);
  stubGlobal(t, 'navigator', { hardwareConcurrency: 8 });
  const land = new Land();
  let wakes = 0;
  const plotted = new Set(), errors = [], ranges = [];
  const view = { install(chunk) { plotted.add(chunk); }, drop(chunk) { plotted.delete(chunk); },
    setVista(range) { if (ranges.at(-1) !== range) ranges.push(range); } };
  const stream = new DistrictStream('stream-fixture', land, view, () => { wakes++; }, error => errors.push(error), coarse);
  t.after(() => stream.dispose());
  return { stream, land, plotted, errors, ranges, get wakes() { return wakes; } };
}

function settle({ stream, land, plotted, errors }) {
  for (let frame = 0; frame < stream.chunkCapacity * 2 + 20; frame++) {
    const previous = new Map(land.chunks);
    stream.pump();
    assert.ok([...land.chunks.values()].filter(c => c.detail).length <= stream.detailCapacity);
    assert.ok(land.chunks.size <= Math.max(previous.size, stream.chunkCapacity),
      'an over-budget transition never allocates another district');
    assert.equal(plotted.size, land.chunks.size);
    assert.ok(stream.inFlight.size <= stream.pool.length + 1);
    const changed = [...land.chunks].filter(([key, chunk]) => previous.get(key) !== chunk).length +
      [...previous.keys()].filter(key => !land.chunks.has(key)).length;
    assert.ok(changed <= 1, 'one publication or eviction per pump');
    for (const { worker } of stream.pool) worker.complete();
    if (!changed && !stream.inFlight.size) break;
  }
  assert.deepEqual(errors, []);
  assert.equal(stream.inFlight.size, 0);
  assert.ok(land.chunks.size <= stream.chunkCapacity);
  for (const job of stream.wanted.values()) {
    const chunk = land.chunks.get(job.key);
    assert.equal(chunk?.detail, job.detail, job.key);
    assert.equal(Boolean(chunk.skyline), Boolean(job.skyline), job.key);
  }
}

for (const coarse of [false, true]) test(`wider LOD fill extends haze only with continuous coverage (${coarse ? 'coarse' : 'desktop'})`, t => {
  const sim = fixture(t, coarse), { stream, land, ranges } = sim;
  stream.focus(middle, middle, { y: 0 });
  settle(sim);
  const previewSize = land.chunks.size;
  assert.equal(ranges.at(-1), 0);
  stream.focus(middle, middle, { y: 0, extended: true });
  assert.ok(ranges.at(-1) < 190, 'a distant ring is not visible before it arrives');
  settle(sim);
  assert.equal(ranges.at(-1), coarse ? VISTA_FAR.coarse : VISTA_FAR.desktop);
  assert.ok(land.chunks.size > 1.65 * previewSize);
  assert.ok([...land.chunks.values()].filter(c => c.skyline).length >= 25);
  assert.equal(land.at(middle, middle).detail, true);
  stream.focus(30 * WIDTH, 0, { y: 0, extended: true });
  assert.equal(ranges.at(-1), 0, 'leaving the loaded disk immediately restores the preview haze');
  settle(sim);
  assert.equal(ranges.at(-1), coarse ? VISTA_FAR.coarse : VISTA_FAR.desktop);
  stream.focus(30 * WIDTH, 0, { y: -11, extended: true });
  settle(sim);
  assert.equal(ranges.at(-1), 0);
  assert.ok(land.chunks.size <= previewSize + 1);
});

test('distant detail is downgraded and travel cannot accumulate geometry', t => {
  const sim = fixture(t, false);
  const { stream, land } = sim;
  stream.setPins('0,0', '-1,0');
  stream.focus(WIDTH * .92, WIDTH * .6);
  settle(sim);
  for (let x = -2; x < 12; x++) {
    stream.focus((x + .1) * WIDTH, -WIDTH * .12, { vx: 27 });
    settle(sim);
    stream.focus((x + .93) * WIDTH, -WIDTH * .12);
    settle(sim);
    assert.equal(land.chunks.get('0,0')?.detail, true);
    assert.equal(land.chunks.get('-1,0')?.detail, true);
  }
  stream.setPins('0,0');
  stream.focus(WIDTH * 12, 0);
  settle(sim);
  assert.equal(land.chunks.has('-1,0'), false);
});

for (const coarse of [false, true]) test(`two distant pins leave the stream idle (${coarse ? 'coarse' : 'desktop'})`, t => {
  const sim = fixture(t, coarse);
  const { stream, land } = sim;
  const origin = coord(0, 0), anchor = coord(4, 0), y = -29;
  stream.setPins(origin, anchor);
  stream.focus(WIDTH * 4.5, middle, { y });
  settle(sim);

  stream.focus(WIDTH * 9.5, middle, { y });
  settle(sim);
  assert.equal(land.chunks.get(origin)?.detail, true);
  assert.equal(land.chunks.get(anchor)?.detail, true);
  assert.equal(land.chunks.get(coord(9, 0, -1))?.detail, true);
  assert.ok(stream.wanted.size <= stream.chunkCapacity);

  const wakes = sim.wakes;
  for (let frame = 0; frame < 10; frame++) stream.pump();
  assert.equal(sim.wakes, wakes, 'a stationary pose must not schedule another paint');
});

test('retain detail across its entry threshold and clear it beyond the leave distance', t => {
  const sim = fixture(t, true);
  const { stream, land } = sim;
  stream.focus(middle, middle);
  settle(sim);
  assert.equal(land.chunks.get('1,0').detail, false);
  stream.focus(WIDTH * .68, middle);
  settle(sim);
  const detailed = land.chunks.get('1,0');
  assert.equal(detailed.detail, true);
  for (const x of [middle, middle + 6, middle]) {
    stream.focus(x, middle);
    settle(sim);
    assert.equal(land.chunks.get('1,0'), detailed);
  }
  stream.focus(WIDTH * .17, middle);
  settle(sim);
  assert.equal(land.chunks.get('1,0').detail, false);
});

test('retain the skyline beyond its load radius until it clears the eviction band', t => {
  const sim = fixture(t, true);
  const { stream, land } = sim;
  stream.focus(middle, middle);
  settle(sim);
  const silhouette = land.chunks.get('2,0');
  assert.equal(silhouette?.detail, false);
  stream.focus(-WIDTH * .4, middle);
  settle(sim);
  assert.equal(stream.wanted.has('2,0'), false);
  assert.equal(land.chunks.get('2,0'), silhouette);
  stream.focus(-WIDTH * .75, middle);
  settle(sim);
  assert.equal(land.chunks.has('2,0'), false);
});

test('cancel obsolete requests and ignore delayed replies after a teleport', t => {
  const { stream, land, errors } = fixture(t, true);
  stream.focus(0, 0);
  stream.pump();
  const worker = stream.pool[0].worker;
  const old = worker.pending.id;
  stream.focus(WIDTH * -987, WIDTH * 34);
  assert.equal(worker.cancelled, old);
  const stale = worker.complete('obsolete result');
  stream.pump();
  assert.equal(worker.pending.key, '-987,34');
  worker.onmessage({ data: stale });
  assert.deepEqual(errors, []);
  worker.complete();
  stream.pump();
  assert.equal(land.chunks.get('-987,34')?.detail, true);
  stream.dispose();
  assert.equal(worker.dead, true);
  assert.equal(land.chunks.size, 0);
});

test('an imminent crossing can displace an optional worker job', t => {
  const { stream, land } = fixture(t, true);
  stream.focus(middle, middle);
  stream.pump();
  const worker = stream.pool[0].worker;
  worker.complete();
  stream.pump();
  assert.equal(land.chunks.get('0,0')?.detail, true);
  const background = worker.pending;
  assert.notEqual(background.key, '-1,0');
  stream.focus(10, middle, { vx: -13 });
  assert.equal(worker.cancelled, background.id);
  worker.complete();
  stream.pump();
  assert.equal(worker.pending.key, '-1,0');
  assert.equal(worker.pending.detail, true);
});

test('install the nearest ready result first and only one per paint', t => {
  const { stream, land } = fixture(t, false);
  stream.focus(middle, middle);
  stream.pump();
  const [near, far] = stream.pool.map(slot => slot.worker);
  const nearest = near.pending.key, neighbor = far.pending.key;
  assert.equal(nearest, '0,0');
  assert.notEqual(neighbor, nearest);
  far.complete();
  near.complete();
  stream.pump();
  assert.deepEqual([...land.chunks.keys()], [nearest]);
  stream.pump();
  assert.deepEqual([...land.chunks.keys()], [nearest, neighbor]);
});

test('release completed results immediately when focus jumps', t => {
  const { stream, land } = fixture(t, true);
  stream.focus(0, 0);
  stream.pump();
  const worker = stream.pool[0].worker;
  worker.complete();
  assert.equal(stream.ready.length, 1);
  stream.focus(WIDTH * 9, WIDTH * -3);
  assert.equal(stream.ready.length, 0);
  assert.equal(stream.inFlight.size, 0);
  assert.equal(land.chunks.size, 0);
  stream.pump();
  assert.equal(worker.pending.key, '9,-3');
});

test('park a bounded result without publication while hidden or paused', t => {
  const { stream, land } = fixture(t, true);
  const document = { hidden: true };
  stubGlobal(t, 'document', document);
  stream.focus(0, 0);
  const worker = stream.pool[0].worker;
  stream.pump();
  assert.equal(stream.inFlight.size, 0);
  document.hidden = false;
  stream.pump();
  document.hidden = true;
  worker.complete();
  stream.pump();
  assert.equal(worker.pending, undefined);
  assert.equal(land.chunks.size, 0);
  assert.equal(stream.ready.length, 1);
  document.hidden = false;
  stream.setPaused(true);
  stream.pump();
  assert.equal(land.chunks.size, 0);
  stream.setPaused(false);
  stream.pump();
  assert.equal(land.chunks.get('0,0')?.detail, true);
});

function checkPacket({ chunk, geometry }) {
  assert.ok(chunk.map instanceof Map);
  assert.ok(chunk.floorBins.length && chunk.boxBins.length);
  assert.ok(chunk.floors instanceof Float32Array && chunk.boxes instanceof Float32Array);
  assert.ok(geometry.position instanceof Int16Array && geometry.position.length && geometry.index.length);
  assert.ok(geometry.bounds instanceof Float32Array);
  const vertices = geometry.position.length / 3;
  assert.ok(geometry.normal instanceof Int8Array);
  assert.equal(geometry.normal.length, vertices * 3);
  for (const channel of [geometry.ambient, geometry.light, geometry.material]) {
    assert.ok(channel instanceof Uint8Array);
    assert.equal(channel.length, vertices);
  }
  const { y0, light, water, material } = chunk.environment;
  assert.equal(y0, (chunk.cy ?? 0) * BAND_LEVELS + LOWEST_LEVEL);
  for (const field of [light, water, material]) {
    assert.ok(field instanceof Uint8Array);
    assert.equal(field.length, BAND_LEVELS * SIZE ** 2);
  }
  assert.ok(material.every(code => code < 4));
  for (const { transform, appearance } of geometry.instances ?? []) {
    assert.ok(transform instanceof Float32Array && appearance instanceof Uint8Array);
    assert.equal(transform.length / INSTANCE_TRANSFORM_STRIDE, appearance.length / INSTANCE_APPEARANCE_STRIDE);
  }
  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < geometry.position.length; i++) {
    const axis = i % 3, n = Math.fround(geometry.position[i] / POSITION_SCALE);
    bounds[axis] = Math.min(bounds[axis], n);
    bounds[axis + 3] = Math.max(bounds[axis + 3], n);
  }
  assert.deepEqual([...geometry.bounds], bounds);
  assert.equal('floors' in geometry, false);
}

test('an actual worker packet transfers geometry and usable collision with its request id', { timeout: 5000 }, async t => {
  const pending = new Map();
  const self = { postMessage(data, transfer = []) {
    const { resolve, reject } = pending.get(data.id);
    try {
      pending.delete(data.id);
      if (data.result) {
        const { geometry, chunk } = data.result;
        const arrays = [...Object.values(geometry).filter(ArrayBuffer.isView),
          ...(geometry.instances ?? []).flatMap(({ transform, appearance }) => [transform, appearance]),
          chunk.environment.light, chunk.environment.water, chunk.environment.material,
          chunk.floors, chunk.boxes, chunk.floorBins, chunk.boxBins];
        assert.deepEqual(new Set(transfer), new Set(arrays.map(array => array.buffer)),
          'every render, instance, environment and collision buffer has ownership transferred');
        assert.equal(transfer.length, new Set(transfer).size);
      }
      const copy = structuredClone(data, { transfer });
      assert.ok(transfer.every(buffer => buffer.detached));
      resolve(copy);
    } catch (error) { reject(error); }
  } };
  stubGlobal(t, 'self', self);
  await import('../../docs/games/foldlight/district.worker.js');
  const request = data => {
    const gate = Promise.withResolvers();
    pending.set(data.id, gate);
    self.onmessage({ data });
    return gate.promise;
  };
  const { id, result, error } = await request({ id: 17, seed: 'sun-court', cx: -1, cz: 0, detail: true });
  assert.equal(error, undefined);
  assert.equal(id, 17);
  assert.equal(result.chunk.cx, -1);
  assert.ok(result.geometry.instances?.length > 0);
  assert.ok(result.chunk.environment.light.some(value => value >> 4), 'generated fixtures light the packet');
  assert.ok(result.chunk.floorBins instanceof Uint32Array && result.chunk.boxBins instanceof Uint32Array);
  checkPacket(result);
  const land = new Land(), { spawn } = land.install(result.chunk);
  assert.ok(Math.abs(land.floor(spawn.x - WIDTH, spawn.z, spawn.y + .1) - spawn.y) < .001);

  const obsolete = request({ id: 18, seed: 'sun-court/cancel', cx: 9, cz: -3, detail: true });
  self.onmessage({ data: { cancel: 18 } });
  assert.deepEqual(await obsolete, { id: 18, cancelled: true });
});

test('the worker bake transmits lamp and sky through sockets but not through closed basement walls', () => {
  const part = (kind, x, z, extra) => ({ kind, x, y: -1, z, ports: 0, dir: 0, ...extra });
  const blueprint = { seed: 'light fixture', cx: 0, cz: 0, cy: 0, cells: [
    part('gallery', 2, 2, { feature: 'vault', ports: 2, cap: true }),
    part('gallery', 3, 2, { ports: 10, cap: true }),
    part('gallery', 4, 2, { ports: 8, cap: true }),
    part('gallery', 5, 2, { cap: true }),
    part('court', 6, 6, { openSky: true, ports: 2 }),
    part('gallery', 7, 6, { ports: 8, cap: true, sockets: ['wall', 'wall', 'wall', 'jamb'] }),
    part('gallery', 8, 6, { cap: true }),
    part('canal', 1, 6, {}),
  ] };
  const make = detail => generate({ ...blueprint, detail }, { *get() { return blueprint; } });
  const near = make(true), outline = make(false);
  const { light, water } = near.chunk.environment;
  const index = (x, z) => (-1 - LOWEST_LEVEL) * SIZE ** 2 + z * SIZE + x;
  const at = (x, z) => light[index(x, z)];
  assert.deepEqual([2, 3, 4, 5].map(x => at(x, 2)), [15 << 4, 13 << 4, 11 << 4, 0]);
  assert.deepEqual([6, 7, 8].map(x => at(x, 6)), [15, 12, 0]);
  assert.equal(water[index(1, 6)], 1);
  assert.deepEqual(outline.chunk.environment, near.chunk.environment, 'the light field is independent of LOD');
  for (const { geometry } of [near, outline]) {
    assert.ok(geometry.light.some(value => value >> 4));
    assert.ok(geometry.light.some(value => value & 15));
    assert.ok(geometry.light.some(value => value === 0));
    const [, , , xMax, , zMax] = geometry.waterBounds;
    assert.ok(xMax <= 2 * TILE && zMax <= 7 * TILE);
    assert.ok(geometry.material.some(value => (value & 15) === SURFACE.WATER));
    assert.ok(geometry.material.some(value => (value & 15) === SURFACE.STONE));
  }
});

test('worker startup failure still yields and stages one real local result', { timeout: 5000 }, async t => {
  stubGlobal(t, 'Worker', class { constructor() { throw new Error('module workers unavailable'); } });
  let yields = 0;
  stubGlobal(t, 'scheduler', { yield() { yields++; return Promise.resolve(); } });
  const land = new Land(), plotted = [];
  const view = { install(chunk, geometry) { plotted.push({ chunk, geometry }); }, drop() {} };
  let complete, fail;
  const generated = new Promise((resolve, reject) => { complete = resolve; fail = reject; });
  let stream;
  stream = new DistrictStream('sun-court', land, view, () => { if (stream?.ready.length) complete(); }, fail, true);
  t.after(() => stream.dispose());
  stream.focus(middle, middle);
  stream.pump();
  await generated;
  assert.ok(yields >= 1);
  assert.equal(land.chunks.size, 0);
  stream.setPaused(true);
  stream.pump();
  assert.equal(land.chunks.size, 0);
  stream.setPaused(false);
  stream.pump();
  assert.equal(land.chunks.get('0,0'), plotted[0].chunk);
  checkPacket(plotted[0]);
});

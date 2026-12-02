import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PalaceStream } from '../../docs/games/infinite-castle/stream.js';
import { PalaceView } from '../../docs/games/infinite-castle/view.js';
import { WIDTH } from '../../docs/games/foldlight/grid.js';
import { K, adjacent, index, seedHash } from '../../docs/games/foldlight/world-grid.js';
import { buildCastleSteps, connectivity, sockets, walkLevels } from '../../docs/games/infinite-castle/world.js';
import { DECK_BY_NAME, KEEP_BY_NAME } from '../../docs/games/infinite-castle/palace-catalog.js';

const scope = { messages: [], postMessage(message) { this.messages.push(message); } };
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

test('each deck gap has two independent arrivals and clearance constrains mirror modules', () => {
  let mirrored = 0;
  for (const seedText of ['lantern-court', 'ember-well', 'night-bridge']) for (const cy of [-1, 0, 1]) {
    const seed = seedHash(seedText), levels = walkLevels(seed, cy);
    const { modules, blocked, stats } = finish(connectivity(seed, 0, 0, cy));
    const { cells } = finish(buildCastleSteps(seedText, 0, 0, cy));
    assert.equal(stats.flights, 4);
    assert.equal(cells.filter(cell => cell.kind === 'stair').length, 8);
    for (const level of levels.slice(0, -1)) for (const y of [level, level + 1]) {
      const flights = cells.filter(cell => cell.kind === 'stair' && cell.y === y);
      assert.equal(flights.length, 2);
      for (const cell of flights) {
        assert.equal(modules[adjacent(index(cell.x, y, cell.z), 4)].kind, K.landing);
        assert.match(cell.fixture.type, /^(lantern|pair)$/);
      }
    }
    const placed = new Map(cells.map(cell => [index(cell.x, cell.y, cell.z), cell]));
    for (const cell of cells) {
      if (cell.role === 'drop') assert.equal(cell.fixture.type, 'pair');
      if (cell.underside !== 'mirror') continue;
      mirrored++;
      const at = index(cell.x, cell.y, cell.z), below = adjacent(at, 5);
      assert.equal(modules[below].kind, K.air);
      assert.ok(!placed.has(below));
      if (cell.kind === 'keep') {
        const { lower, upper, flip } = KEEP_BY_NAME[cell.form];
        assert.ok(!lower && !upper && !flip);
      } else {
        assert.equal(cell.kind, 'deck');
        assert.ok(!blocked.has(index(cell.x, -2, cell.z)) && !DECK_BY_NAME[cell.form].crown);
      }
    }
  }
  assert.ok(mirrored > 10);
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
    assert.equal(stream.workers.length, 2);
    assert.equal(posted.length, 1, JSON.stringify(posted.map(job => [job.id, job.key])));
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

test('WFC districts remain deterministic and keep bounded packed geometry', () => {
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
  assert.ok(first.geometry.index.length / 3 < 45_000);
  assert.ok(Object.values(first.geometry).reduce((bytes, value) => bytes + value.byteLength, 0) < 1_500_000);
  const near = solve({ ...job, detail: true });
  sameArray(first.geometry.lamps, near.geometry.lamps);
  assert.ok(first.geometry.lamps.length / 4 >= 150);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PalaceStream } from '../../docs/games/infinite-castle/stream.js';
import { PalaceView } from '../../docs/games/infinite-castle/view.js';
import { WIDTH } from '../../docs/games/foldlight/grid.js';
import { sockets } from '../../docs/games/infinite-castle/world.js';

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

function solve(job) {
  const steps = buildDistrict(job);
  let result;
  do result = steps.next(); while (!result.done);
  return result.value;
}

const sameArray = (a, b) => assert.deepEqual(a, b);

test('shared castle gates agree across all four neighboring district faces', () => {
  const seed = 'ember-terrace', cx = -7, cz = 12, cy = 3;
  const neighbors = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]];
  for (const [dx, dz, face, reciprocal] of neighbors) {
    sameArray(sockets(seed, cx, cz, cy, face), sockets(seed, cx + dx, cz + dz, cy, reciprocal));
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
  assert.ok(first.geometry.index instanceof Uint32Array);
  assert.ok(first.geometry.index.length / 3 < 60_000);
  assert.ok(Object.values(first.geometry).reduce((bytes, value) => bytes + value.byteLength, 0) < 2_200_000);
});

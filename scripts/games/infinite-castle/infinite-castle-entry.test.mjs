import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { INSPECTION, inspectionNames, inspectionPalettes, lightingView, parseInspection, rayEnds } from '../../../docs/games/infinite-castle/sdf-inspection.js';
import { decodeProbe } from '../../../docs/games/infinite-castle/sdf-debug-model.js';
import { FLOOR_JOIN, modules, topologyWord, waves } from '../../../docs/games/infinite-castle/sdf-lattice.js';
import { PROBE_BYTES } from '../../../docs/games/infinite-castle/sdf-rays.js';
import { spans } from '../../../docs/games/infinite-castle/sdf-shape.js';
import { captureSettings, packedPixels, withCaptureAbort } from '../../../docs/games/infinite-castle/capture-frame.js';

const game = new URL('../../../docs/games/infinite-castle/', import.meta.url);

test('publishes the module entry, engine and worker without old bundle artifacts', () => {
  const files = readdirSync(game, { recursive: true }).map(path => path.replaceAll('\\', '/'));
  for (const entry of ['app.js', 'sdf-game.js', 'sdf-sector.worker.js', 'capture-ui.js', 'capture-frame.js']) {
    assert.ok(files.includes(entry), `Missing module: ${entry}`);
  }
  assert.deepEqual(files.filter(path => path.endsWith('.min.js') || /^legacy(?:\/|$)/.test(path)), []);
});

test('inspection URLs map to unique shader IDs and preserve legacy links', () => {
  assert.equal(INSPECTION.lit, 0);
  assert.equal(parseInspection('1'), 'clay');
  assert.deepEqual(inspectionNames.slice(0, 6), ['lit', 'clay', 'zebra', 'normals', 'cells', 'depth']);
  assert.deepEqual(Object.values(INSPECTION), Array.from(inspectionNames, (_, i) => i));
  assert.deepEqual(Object.keys(inspectionPalettes), inspectionNames.slice(1));
  assert.deepEqual(inspectionNames.filter(view => lightingView(INSPECTION[view])), ['direct', 'indirect', 'specular', 'shadow']);
  for (const view of inspectionNames) assert.equal(parseInspection(view), view);
  for (const bad of [null, '', '2', 'unknown', 'constructor', '__proto__']) assert.equal(parseInspection(bad), 'lit');
});

test('reticle record preserves signed coordinates and unrounded model data', () => {
  const buffer = new ArrayBuffer(PROBE_BYTES);
  const words = new Uint32Array(buffer), ints = new Int32Array(buffer), floats = new Float32Array(buffer);
  const id = modules.findIndex(module => module.family === 'bridge');
  const [start, count] = spans[id];
  const assembly = id | (3 << 16), word = topologyWord(id, 3) | (127 << 11);
  ints.set([-9, 0, -17]);
  words.set([assembly, word, 5, start], 4);
  floats.set([-52, 2, -102, 3.125, 0, 1, 0, .5, 2, -1.5, 0, 1], 8);
  floats.set([.125, .25, .375, -1.125, -.0625], 20);
  words.set([2, 1], 25);
  floats[27] = .25;
  const model = decodeProbe(buffer, [321, 240], waves(57));
  assert.equal(model.termination, 'hit');
  assert.deepEqual(model.cell, [-9, 0, -17]);
  assert.deepEqual(model.pixel, [321, 240]);
  assert.deepEqual(model.part, { index: start, slot: 0, kind: 'box', fixture: false, material: 'wood' });
  assert.deepEqual(model.module, { shape: id, family: 'bridge', rotation: 3, upperJoin: false, lowerJoin: false, partCount: count, word, assembly, lamp: 127 });
  assert.deepEqual(model.samples.albedo, [.125, .25, .375]);
  assert.equal(model.samples.atlasDistance, -.0625);
  assert.ok(Number.isFinite(model.samples.collisionDistance) && model.samples.collisionDistance <= .65);
  assert.equal(model.samples.roughness, .18);
  assert.equal(model.samples.emission, 0);
  assert.equal(model.samples.metal, true);
  assert.equal(model.samples.overlapInside, 2);
  assert.equal(model.samples.overlapOutside, 1);
  assert.equal(model.samples.ambientFactor, .25);
  assert.equal(model.distance, 3.125);
  const joined = modules.findIndex(module => module.sockets[2] === FLOOR_JOIN && module.sockets[3] === FLOOR_JOIN);
  assert.ok(joined >= 64);
  const joinedWord = topologyWord(joined, 2) | (127 << 11), joinedShape = joined | (2 << 16);
  words.set([joinedShape, joinedWord, 5, spans[joined][0]], 4);
  assert.deepEqual(decodeProbe(buffer, [321, 240], waves(57)).module, {shape: joined, family: 'hall', rotation: 2,
    upperJoin: true, lowerJoin: true, partCount: spans[joined][1], word: joinedWord, assembly: joinedShape, lamp: 127});
  for (let stop = 1; stop < rayEnds.length; stop++) {
    words[3] = stop;
    const miss = decodeProbe(buffer, [321, 240], waves(57));
    assert.equal(miss.termination, rayEnds[stop]);
    assert.equal(miss.travel, 3.125);
    for (const name of ['distance', 'point', 'normal', 'part', 'module', 'samples']) assert.equal(miss[name], null);
  }
});

const captureCamera = { x: -9.75, y: 1.125, z: 17, yaw: -2, pitch: -.72 };

test('capture validates and snapshots ordered view IDs, camera, and fixed pixel size', () => {
  const options = { modes: ['atlas', 'lit'], pose: { ...captureCamera, extra: true }, width: 337, height: 251 };
  const capture = captureSettings(options, captureCamera, [640, 480], 8192);
  options.pose.x = 999;
  options.modes.reverse();
  assert.deepEqual(capture, { pose: captureCamera, modes: ['atlas', 'lit'], viewport: [337, 251] });
  assert.deepEqual(captureSettings({}, captureCamera, [3840, 2160], 8192).viewport, [1920, 1080]);
  assert.deepEqual(captureSettings({}, captureCamera, [640, 480], 8192).modes, inspectionNames);
  for (const bad of [{ modes: [] }, { modes: Array(1) }, { modes: ['__proto__'] }, { modes: ['atlas', 'atlas'] },
    { width: 0, height: 200 }, { width: 300 }, { width: 2000, height: 2000 },
    { pose: { ...captureCamera, x: Infinity } }, { pose: { ...captureCamera, pitch: Math.PI } }]) {
    assert.throws(() => captureSettings(bad, captureCamera, [640, 480], 8192), RangeError);
  }
});

test('capture readback strips row padding and converts native BGRA into opaque PNG channel order', () => {
  const padded = new Uint8Array(512).fill(222);
  padded.set([1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 255]);
  padded.set([11, 12, 13, 255, 14, 15, 16, 255, 17, 18, 19, 255], 256);
  assert.deepEqual([...packedPixels(padded, 3, 2, 256, false)], [
    1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 255, 11, 12, 13, 255, 14, 15, 16, 255, 17, 18, 19, 255,
  ]);
  assert.deepEqual([...packedPixels(padded, 3, 2, 256, true)], [
    3, 2, 1, 255, 6, 5, 4, 255, 9, 8, 7, 255, 13, 12, 11, 255, 16, 15, 14, 255, 19, 18, 17, 255,
  ]);
});

test('cancellation stops waiting on streaming but consumes deferred job errors', async () => {
  const controller = new AbortController();
  const job = Promise.withResolvers();
  const wait = withCaptureAbort(job.promise, controller.signal);
  controller.abort();
  await assert.rejects(wait, { name: 'AbortError' });
  job.reject(Error('Late worker error'));
  await assert.rejects(withCaptureAbort(Promise.reject(Error('Worker closed')), controller.signal), { name: 'AbortError' });
  assert.equal(await withCaptureAbort(Promise.resolve(343), new AbortController().signal), 343);
});

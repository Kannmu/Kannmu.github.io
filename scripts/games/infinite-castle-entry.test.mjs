import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { INSPECTION, inspectionNames, inspectionPalettes, lightingView, parseInspection, rayEnds } from '../../docs/games/infinite-castle/sdf-inspection.js';
import { decodeProbe } from '../../docs/games/infinite-castle/sdf-debug-model.js';
import { modules, waves } from '../../docs/games/infinite-castle/sdf-lattice.js';
import { PROBE_BYTES } from '../../docs/games/infinite-castle/sdf-rays.js';
import { spans } from '../../docs/games/infinite-castle/sdf-shape.js';

const game = new URL('../../docs/games/infinite-castle/', import.meta.url);

test('publishes the module entry, engine and worker without old bundle artifacts', () => {
  const files = readdirSync(game, { recursive: true }).map(path => path.replaceAll('\\', '/'));
  for (const entry of ['app.js', 'sdf-game.js', 'sdf-sector.worker.js']) {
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
  const assembly = id | (3 << 16), word = id | (3 << 6) | (127 << 11);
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
  assert.deepEqual(model.module, { shape: id, family: 'bridge', rotation: 3, cap: false, base: false, partCount: count, word, assembly, lamp: 127 });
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
  for (let stop = 1; stop < rayEnds.length; stop++) {
    words[3] = stop;
    const miss = decodeProbe(buffer, [321, 240], waves(57));
    assert.equal(miss.termination, rayEnds[stop]);
    assert.equal(miss.travel, 3.125);
    for (const name of ['distance', 'point', 'normal', 'part', 'module', 'samples']) assert.equal(miss[name], null);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {graphScore} from '../../docs/benchmarks/wfc-spatial/v2/map-score.js';
import {visibleLandmark} from '../../docs/benchmarks/wfc-spatial/v2/visibility.js';
import {geodesicDistance} from '../../docs/benchmarks/wfc-spatial/v2/distance.js';
import {DIR, LEVEL} from '../../docs/benchmarks/wfc-spatial/v2/world.js';
import {verifyTrace, compactTrace} from '../../docs/benchmarks/wfc-spatial/replay.js';
import * as contract from '../../docs/benchmarks/wfc-spatial/v2/contract.js';
import {episode} from '../../docs/benchmarks/wfc-spatial/v2/episode.js';

const base = new URL('../../docs/benchmarks/wfc-spatial/', import.meta.url);
const file = name => readFile(new URL(name, base));
const json = async name => JSON.parse(await file(name));
const digest = value => createHash('sha256').update(value).digest('hex');

test('map matches repeated unlabeled rooms and reversed passages without collapsing distinct coordinates', () => {
  const at = x => [x, 0, 0];
  const room = x => ({at: at(x), type: 'straight', landmark: null});
  const map = {nodes: [room(0), room(6), room(12)], edges: [[at(0), at(6)], [at(6), at(12)]]};
  const correct = {nodes: map.nodes.toReversed(), edges: map.edges.map(edge => edge.toReversed())};
  assert.deepEqual(graphScore(map, correct), {nodeF1: 1, edgeF1: 1, coordMae: 0, exact: true});
  const wrong = graphScore(map, {nodes: [room(0), room(0), room(12.2)], edges: [[at(0), at(12.2)]]});
  assert.equal(wrong.exact, false);
  assert.equal(wrong.nodeF1, 2 / 3);
  assert.equal(wrong.edgeF1, 0);
  assert.ok(wrong.coordMae > 0);
});

test('the same geometry used for rendering blocks an actual line-of-sight ray', () => {
  const start = {id: '1,0,0', x: 1, y: 0, z: 0, variant: 11, label: '1', links: [null, null, null, '0,0,0']};
  const goal = {id: '0,0,0', x: 0, y: 0, z: 0, variant: 11, label: '2', links: [null, '1,0,0', null, null], feature: 2};
  const world = {nodes: new Map([[start.id, start], [goal.id, goal]])};
  const config = {preset: 'neutral', extent: 'bounded', grid: [3, 3, 1], camera_height: 1.45};
  assert.equal(visibleLandmark(world, config, start, goal), true);
  start.links[3] = goal.links[1] = null;
  assert.equal(visibleLandmark(world, config, start, goal), false);
});

test('remaining distance on a ramp attaches to both ends of the passage', () => {
  const a = {id: '0,0,0', x: 0, y: 0, z: 0, links: [null, '1,1,0', null, null]};
  const b = {id: '1,1,0', x: 1, y: 1, z: 0, links: [null, null, null, '0,0,0']};
  const world = {nodes: new Map([[a.id, a], [b.id, b]])};
  const middle = {node: a.id, x: 3, y: 1.8, z: 0};
  assert.ok(Math.abs(geodesicDistance(world, middle, b) - 3.963331) < .00001);
  assert.ok(Math.abs(geodesicDistance(world, {...middle, node: b.id}, b) - 3.963331) < .00001);
});

test('held human movement traverses a ramp without snapping floors', async () => {
  const {$defs: defs} = await json('spec/schema-v2.json');
  for (let seed = 0; seed < 80; seed++) {
    const config = contract.normalize({difficulty: 'easy', task: 'vertical_nav', action: 'continuous', seed, obs: []}, defs);
    const reference = episode(config, defs);
    await reference.evaluate();
    const trace = await reference.exportTrace(), from = trace.poses[0];
    const [x, y, z] = from.node.split(',').map(Number);
    const slope = trace.nodes.find(room => room.id === from.node).links.find(id => id && Number(id.split(',')[1]) !== y);
    if (!slope) continue;
    const [nx, ny, nz] = slope.split(',').map(Number);
    const targetYaw = 90 * DIR.findIndex(([dx, dz]) => dx === nx - x && dz === nz - z);
    const angle = (targetYaw - from.yaw + 540) % 360 - 180;
    const sim = episode(config, defs);
    await sim.step({linear_velocity: 0, angular_velocity: 2 * angle, pitch_delta: 0, dt: .5});
    for (let i = 0; i < 44; i++) {
      const sample = await sim.step({linear_velocity: 2.8, angular_velocity: 0, pitch_delta: 0, dt: .05});
      assert.equal(sample.info.collision, false);
    }
    await sim.step('STOP');
    const trip = await sim.exportTrace();
    assert.equal(trip.poses.at(-1).node, slope);
    assert.equal(trip.poses.at(-1).y, ny * LEVEL);
    assert.ok(trip.poses.filter(p => p.y > Math.min(y, ny) * LEVEL && p.y < Math.max(y, ny) * LEVEL).length > 8);
    for (let i = 1; i < trip.poses.length; i++) assert.ok(Math.abs(trip.poses[i].y - trip.poses[i - 1].y) <= .211);
    return;
  }
  assert.fail('No ramp fixture found in the seeded range.');
});

test('full and compact v2 imports rebuild scores, rejecting changed poses or points', async () => {
  const {$defs: defs} = await json('spec/schema-v2.json');
  const engine = {...contract, episode, defs};
  const config = contract.normalize({difficulty: 'easy', obs: []}, defs);
  const sim = episode(config, defs);
  sim.initial();
  await sim.step('MOVE_FORWARD');
  await sim.step('STOP');
  const trace = await sim.exportTrace();
  assert.deepEqual(await verifyTrace(trace, engine), trace);
  assert.deepEqual(await verifyTrace(compactTrace(trace), engine), trace);
  const changed = structuredClone(trace); changed.evaluation.metrics.score += 1;
  await assert.rejects(verifyTrace(changed, engine), /does not replay/);
  changed.evaluation.metrics.score -= 1;
  changed.poses[0].x += 1;
  await assert.rejects(verifyTrace(changed, engine), /does not replay/);
});

test('v2 release manifest pins the full ruleset, including the frozen topology dependency', async () => {
  const manifest = await json('spec/version-v2.json');
  const modules = (await readdir(new URL('v2/', base))).filter(name => name.endsWith('.js')).map(name => `v2/${name}`);
  const pinned = [...modules, 'v1/world.js', 'spec/schema-v2.json', 'spec/official-splits-v2.json'].sort();
  assert.equal(manifest.version, '2.0');
  assert.deepEqual(Object.keys(manifest.sha256).sort(), pinned);
  for (const [name, expected] of Object.entries(manifest.sha256)) assert.equal(digest(await file(name)), expected, name);
});

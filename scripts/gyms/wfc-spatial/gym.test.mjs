import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEnv} from '../../../docs/gyms/wfc-spatial/gym/env.js';
import {normalizeAction, normalizeConfig, TASK_NAMES} from '../../../docs/gyms/wfc-spatial/gym/contract.js';
import {parseTrace} from '../../../docs/gyms/wfc-spatial/gym/trace.js';

const config = {seed: '182345678910999887763', channels: [], curriculum: {grid: [4, 4, 2]}};
const inputs = [
  {type: 'ROTATE', yaw: 37, pitch: 8}, {type: 'MOVE', distance: 4.5, strafe: .8},
  {type: 'PLACE_BEACON', label: 'anchor'}, {type: 'MOVE_AND_LOOK', yaw: 90, distance: -2},
  {type: 'MOVE', distance: 2, strafe: -2}, {type: 'STOP'},
];
const transport = x => JSON.parse(JSON.stringify(x));
function start(overrides = {}) {
  const env = createEnv({...config, ...overrides});
  return [env, env.reset()];
}
function verifySurface(result) {
  assert.deepEqual(Object.keys(result).sort(), ['info', 'observation', 'reward', 'telemetry', 'terminated', 'truncated']);
  const {observation: obs, telemetry: t} = result;
  assert.deepEqual(Object.keys(obs).sort(), ['beacons_remaining', 'collision', 'phase', 'step_index', 'task_prompt']);
  for (const key of ['pose_gt', 'navigation', 'exploration', 'perception', 'kinematics', 'events', 'subgoals', 'reward_breakdown']) assert.ok(key in t, key);
  assert.ok('geodesic_delta_m' in t.navigation);
  assert.equal(result.reward, Object.values(t.reward_breakdown).reduce((a, b) => a + b, 0));
  assert.deepEqual(transport(t), t, 'must survive JSON transport unchanged');
  if (result.terminated || result.truncated) {
    assert.ok(t.verification.length > 0);
    for (const a of t.verification) {
      assert.deepEqual(Object.keys(a).sort(), ['error', 'id', 'passed', 'score_0_1', 'target', 'tolerance', 'value']);
      assert.ok(a.score_0_1 >= 0 && a.score_0_1 <= 1);
    }
  } else assert.ok(!('verification' in t));
}

test('all six tasks settle on both explicit finish and time limit, with no truth in observations', () => {
  for (const task of TASK_NAMES) {
    for (const stop of [true, false]) {
      const [env, initial] = start({task, budget: 2});
      verifySurface(initial);
      assert.ok(initial.observation.task_prompt.text && initial.observation.task_prompt.text_zh);
      env.step(inputs[0]);
      const last = env.step(stop ? {type: 'STOP'} : inputs[1]);
      verifySurface(last);
      assert.equal(last.terminated, stop);
      assert.equal(last.truncated, !stop);
      assert.throws(() => env.step(inputs[0]), /Episode ended/);
    }
  }
});

test('discrete, continuous and realtime controls share one continuous trajectory', () => {
  const same = ['continuous', 'discrete', 'realtime'].map(action_mode => start({action_mode})[0]);
  const motions = [
    [[{type: 'ROTATE', yaw: 45}, 'TURN_RIGHT', {type: 'VELOCITY', vx: 0, vz: 0, vyaw: 450, vpitch: 0, dt: .1}]],
    Array.from({length: 7}, () => [{type: 'MOVE', distance: 1}, 'MOVE_FORWARD', {type: 'VELOCITY', vx: 0, vz: 10, vyaw: 0, vpitch: 0, dt: .1}]),
  ].flat();
  for (const actions of motions) {
    const steps = same.map((env, i) => env.step(actions[i]));
    assert.deepEqual(steps[0], steps[1]);
    assert.deepEqual(steps[1], steps[2]);
  }
});

test('seeded trace and JSON-serialized fork reproduce every signal; tampering is detected', () => {
  const [a] = start({curriculum: {grid: [4, 4, 2], extent: 'unbounded'}});
  const [b] = start({curriculum: {grid: [4, 4, 2], extent: 'unbounded'}});
  for (const action of inputs.slice(0, 3)) assert.deepEqual(a.step(action), b.step(action));
  const snap = transport(a.saveState());
  assert.ok(snap.generatedChunks.length >= 1);
  const arm = inputs.slice(3).map(action => a.step(action));
  assert.equal(a.verifyTrace(a.exportTrace('jsonl')).trusted_origin, true);
  const damaged = a.exportTrace();
  damaged.steps[3].reward += 1;
  assert.deepEqual(a.verifyTrace(damaged), {ok: false, step_index: 4, reason: 'step_mismatch'});
  const originTamper = a.exportTrace();
  originTamper.initial.pose.yaw++;
  assert.equal(a.verifyTrace(originTamper).reason, 'initial_mismatch');
  a.loadState(snap);
  assert.deepEqual(arm, inputs.slice(3).map(action => a.step(action)));
  assert.deepEqual(a.verifyTrace(), {ok: true, steps: 3, trusted_origin: false});
  a.loadState(snap);
  const branch = {type: 'MOVE_AND_LOOK', distance: -2.7, yaw: -94};
  assert.deepEqual(a.step(branch), b.step(branch));
});

test('replay goes backward, seeks forward, and branches without mutating its source trace', () => {
  const [env] = start();
  const empty = env.exportTrace('jsonl');
  assert.deepEqual(parseTrace(empty).steps, []);
  assert.equal(env.verifyTrace(empty).ok, true);
  const results = inputs.map(action => env.step(action));
  const original = parseTrace(env.exportTrace('jsonl'));
  const playback = createEnv();
  for (const count of [2, 3, 5, 1, 4, 4, 2]) assert.deepEqual(playback.replay(original, count), results[count - 1]);
  playback.step({type: 'ROTATE', yaw: -61});
  assert.equal(playback.exportTrace().steps.length, 3);
  assert.equal(original.steps.length, 6);
  assert.equal(playback.verifyTrace().ok, true);
});

test('custom reward weights, outcome-only reward, beacon cap and contract failures', () => {
  const [env, initial] = start({reward_spec: 'outcome_only', reward_weights: {'kinematics.requested_dist_m': -.25}, max_beacons: 1});
  assert.equal(initial.reward, 0);
  assert.equal(env.step({type: 'MOVE', distance: 2}).reward, -.5);
  const place = () => env.step({type: 'PLACE_BEACON'});
  assert.ok(place().telemetry.events.includes('BEACON_PLACED'));
  assert.equal(place().observation.beacons_remaining, 0);
  assert.ok(place().telemetry.events.includes('BEACON_LIMIT'));
  assert.equal(env.saveState().beacons.length, 1);
  const checkpoint = env.saveState();
  for (const action of [{type: 'MOVE', distance: 7}, {type: 'ROTATE', yaw: '90'}, {type: 'SUBMIT', answer: {unexpected: true}}]) assert.throws(() => env.step(action));
  assert.deepEqual(checkpoint, env.saveState(), 'invalid input must not advance or mutate the episode');
  assert.throws(() => normalizeAction('TURN_LEFT'));
  assert.throws(() => normalizeConfig({task: 'active_mapping', task_options: {mode: 'return'}}));
  const [, exp] = start({reward_spec: 'exploration_curiosity'});
  assert.ok('perception.new_visible_cells' in exp.telemetry.reward_breakdown);
});

test('real continuous actions can walk a multi-storey atrium route to a successful STOP', () => {
  const env = createEnv({seed: '42', task_options: {mode: 'atrium'}, channels: [], budget: 128});
  let result = env.reset();
  const origin = result.telemetry.pose_gt.floor;
  let crossed = false;
  for (let i = 0; i < 80 && result.telemetry.subgoals.completed < result.telemetry.subgoals.total; i++) {
    const {path, pose} = env.inspect();
    const next = path.find(at => Math.hypot(at.x - pose.x, at.z - pose.z) > .008);
    assert.ok(next, 'navigation graph must expose a walkable next point');
    const dx = next.x - pose.x, dz = next.z - pose.z;
    const yaw = ((Math.atan2(dx, -dz) * 180 / Math.PI - pose.yaw + 540) % 360) - 180;
    result = env.step({type: 'MOVE_AND_LOOK', yaw, distance: Math.min(6, Math.hypot(dx, dz))});
    crossed ||= result.telemetry.kinematics.floor_changed;
  }
  assert.ok(crossed);
  assert.ok(result.telemetry.pose_gt.floor > origin);
  assert.ok(env.step({type: 'STOP'}).telemetry.verification.every(rule => rule.passed));
  assert.equal(env.verifyTrace().ok, true);
});

test('active scan extends deterministic visual discovery without turning or loading WebGL', () => {
  const [env, initial] = start();
  const result = env.step({type: 'LOOK_AT', angles: [-120, 0, 120]}, {observe: false});
  assert.deepEqual(result.telemetry.pose_gt, initial.telemetry.pose_gt);
  assert.equal(result.telemetry.perception.visibility_sample_count, 3 * 48 * 36);
  assert.deepEqual(result.telemetry.perception.views.map(x => x.yaw_offset_deg), [0, -120, 120]);
  assert.deepEqual(env.verifyTrace(), {ok: true, steps: 1, trusted_origin: true});
});

test('the single schema enumerates the same tasks and validates documented fields', () => {
  const schema = JSON.parse(readFileSync(new URL('../../../docs/gyms/wfc-spatial/spec/schema.json', import.meta.url)));
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(schema.$defs.task.enum, TASK_NAMES);
  assert.deepEqual(Object.keys(schema.$defs.config.properties).sort(), Object.keys(normalizeConfig()).sort());
  const [env] = start();
  const result = env.step(inputs[0]);
  for (const name of schema.$defs.step.required) assert.ok(name in result);
  for (const name of schema.$defs.telemetry.required) assert.ok(name in result.telemetry);
});

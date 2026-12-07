import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld} from '../../../docs/gyms/wfc-spatial/core/wfc-world.js';
import {createNavGraph} from '../../../docs/gyms/wfc-spatial/core/navgraph.js';
import {normalizeConfig} from '../../../docs/gyms/wfc-spatial/gym/contract.js';
import {generateTask} from '../../../docs/gyms/wfc-spatial/tasks/generators.js';
import {createVerifier, taskTruth, verifyStep, verifyTerminal} from '../../../docs/gyms/wfc-spatial/tasks/verifier.js';

// Exercise the verifier independently of any policy. Pose fixtures are legal
// navigation anchors, and lengths are taken from the same world navigation graph.
function fixture(taskId, mode, opts = {}) {
  const config = normalizeConfig({seed: '42', task: taskId, task_options: mode ? {mode} : {}, channels: [],
    curriculum: {grid: [5, 5, 3], topology: {loop_ratio: .8, atrium_ratio: .25}, ...opts}});
  const world = createWorld(config.seed, config.curriculum);
  const nav = createNavGraph(world);
  const task = generateTask(world, nav, config);
  const state = createVerifier(world, nav, task, config);
  let pose = task.start, stepIndex = 0;
  const makePose = target => ({...target, yaw: target.yaw ?? pose.yaw, pitch: target.pitch ?? pose.pitch});
  const step = (target, action = null) => {
    const next = makePose(target), move = nav.distance(pose, [next]);
    const ctx = {world, nav, config, task, state, pose: next, previousPose: pose,
      kinematics: {requested_dist: move, actual_dist: move}, action, stepIndex: stepIndex++,
      terminated: ['STOP', 'SUBMIT'].includes(action?.type)};
    const result = verifyStep(ctx);
    pose = result.pose ?? next;
    if (ctx.terminated) result.verification = verifyTerminal({...ctx, pose});
    return result;
  };
  step(pose);
  return {world, nav, task, state, next: step, truth: () => taskTruth({world, nav, task, state}),
    submit: answer => step(pose, {type: 'SUBMIT', answer}), stop: () => step(pose, {type: 'STOP'})};
}
const passes = result => assert.ok(result.verification.every(c => c.passed), JSON.stringify(result.verification));
function explore(f, n) {
  const {world, nav, task: {start}} = f;
  const adjacent = [start.cellId], seen = new Set(adjacent);
  for (let i = 0; i < adjacent.length && adjacent.length < n; i++) {
    for (const id of nav.adjacency.get(adjacent[i]).keys()) {
      if (!seen.has(id)) { seen.add(id); adjacent.push(id); }
      if (adjacent.length === n) break;
    }
  }
  for (const id of adjacent.slice(1)) f.next(world.cells.get(id).center);
}

test('ordered and higher-floor navigation require the visited checkpoints and final pose', () => {
  for (const mode of ['ordered', 'atrium']) {
    const f = fixture('goal_navigation', mode);
    f.task.checkpoints.forEach(goal => f.next(goal.anchor));
    passes(f.stop());
  }
});

test('memory estimate, return, and seeded visual relocation validate their phase truth', () => {
  const memory = fixture('spatial_memory_return', 'estimate');
  assert.ok(memory.next(memory.task.checkpoints[0].anchor).telemetry.events.includes('PHASE_CHANGED'));
  passes(memory.submit(memory.truth()));
  const back = fixture('spatial_memory_return', 'return');
  back.next(back.task.checkpoints[0].anchor);
  back.next(back.task.start);
  passes(back.stop());
  const scenes = Array.from({length: 2}, () => fixture('visual_relocalization'));
  for (const f of scenes) explore(f, f.task.minCells);
  assert.equal(scenes[0].state.phase, 'estimate');
  assert.deepEqual(scenes[0].truth(), scenes[1].truth());
  assert.ok(Object.hasOwn(scenes[0].state.visits, scenes[0].state.phasePose.cellId));
  const relocal = scenes[0].truth();
  const partial = scenes[0].submit({...relocal, yaw: relocal.yaw + 180}).verification;
  assert.deepEqual(partial.filter(assertion => !assertion.passed).map(assertion => assertion.id), ['landing_yaw']);
});

test('mapping accepts translated and yaw-rotated coordinates, and duplicates cannot add credit', () => {
  const f = fixture('active_mapping');
  explore(f, f.task.minCells);
  const truth = f.truth(), a = .72, c = Math.cos(a), s = Math.sin(a);
  const nodes = truth.nodes.map(({position: [x,y,z], ...node}) => ({...node, position: [x*c-z*s+13, y+5, x*s+z*c-7]}));
  const answer = {nodes, edges: truth.edges};
  passes(f.submit(answer));
  const duplicate = f.submit({...answer, nodes: [...nodes, nodes[0]]}).verification;
  assert.ok(duplicate.find(a => a.id === 'node_f1').score_0_1 < 1);
});

test('perspective grades each answer independently; shortcut tests true outbound and return distance', () => {
  const p = fixture('perspective_reasoning');
  const answer = p.truth();
  passes(p.submit(answer));
  assert.deepEqual(p.submit({...answer, elevation_m: answer.elevation_m + 2}).verification.filter(a => !a.passed).map(a => a.id), ['elevation_m']);
  const s = fixture('shortcut_discovery');
  assert.equal(s.task.mode, 'shortcut');
  for (const goal of s.task.checkpoints) s.next(goal.anchor);
  assert.equal(s.state.phase, 'return');
  s.next(s.task.start);
  passes(s.stop());
});

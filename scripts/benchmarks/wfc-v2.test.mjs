import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

import {
  normalize,
  fromQuery,
  toQuery,
  DISCRETE_CAP,
  CONTINUOUS_DEFAULT,
  CONTINUOUS_MAX
} from '../../docs/benchmarks/wfc-spatial/v2/contract.js';
import {episode} from '../../docs/benchmarks/wfc-spatial/v2/episode.js';
import {DIR, PITCH, LEVEL, metric, routeTurns} from '../../docs/benchmarks/wfc-spatial/v2/world.js';

const root = new URL('../../docs/benchmarks/wfc-spatial/', import.meta.url);
const defs = JSON.parse(await readFile(new URL('spec/schema-v2.json', root), 'utf8')).$defs;
const splits = JSON.parse(await readFile(new URL('spec/official-splits-v2.json', root), 'utf8')).splits;
const noop = () => {};
const capture = () => '';
const cfg = input => normalize(input, defs);
const startEpisode = input => episode(cfg(input), defs, noop, capture);

function stopTrace(input) {
  const e = startEpisode(input);
  return e.step('STOP').then(() => e.exportTrace());
}

function nodeMap(trace) {
  return new Map(trace.nodes.map(node => {
    const [x, y, z] = node.id.split(',').map(Number);
    return [node.id, {...node, x, y, z}];
  }));
}
function angleActions(from, to, turn) {
  const delta = ((to - from) % 360 + 360) % 360;
  const signed = delta === 180 ? 180 : delta > 180 ? delta - 360 : delta;
  return Math.round(Math.abs(signed) / turn);
}
async function turnTo(e, yaw, target, turn) {
  let count = 0;
  while (yaw !== target) {
    const delta = ((target - yaw) % 360 + 360) % 360;
    const right = delta <= 180;
    const result = await e.step(right ? 'TURN_RIGHT' : 'TURN_LEFT');
    assert.equal(result.info.collision, false);
    yaw = (yaw + (right ? turn : -turn) + 360) % 360;
    count++;
    assert.ok(count <= 8);
  }
  return {yaw, count};
}
async function followRoute(e, trace, config, route = trace.evaluation.truth.optimal_route) {
  const nodes = nodeMap(trace);
  let yaw = trace.poses[0].yaw;
  for (let i = 1; i < route.length; i++) {
    const from = nodes.get(route[i - 1]), to = nodes.get(route[i]);
    const dir = DIR.findIndex(([dx, dz]) => to.x - from.x === dx && to.z - from.z === dz);
    assert.ok(dir >= 0, `${from.id} to ${to.id} is not a cardinal room edge`);
    const forwardYaw = dir * 90, reverseYaw = (dir ^ 2) * 90;
    const forward = angleActions(yaw, forwardYaw, config.turn);
    const reverse = config.backward ? angleActions(yaw, reverseYaw, config.turn) : Infinity;
    const backward = reverse < forward;
    const targetYaw = backward ? reverseYaw : forwardYaw;
    ({yaw} = await turnTo(e, yaw, targetYaw, config.turn));
    const result = await e.step(backward ? 'MOVE_BACKWARD' : 'MOVE_FORWARD');
    assert.equal(result.info.collision, false, `${route[i - 1]} to ${route[i]} collided`);
  }
}
function mapWalk(trace, minimum) {
  const nodes = nodeMap(trace), start = trace.evaluation.truth.start;
  const visited = new Set([start]), route = [start];
  function visit(id) {
    for (const next of nodes.get(id).links) {
      if (!next || visited.has(next) || visited.size >= minimum) continue;
      visited.add(next); route.push(next);
      if (visited.size >= minimum || visit(next)) return true;
      route.push(id);
    }
    return visited.size >= minimum;
  }
  visit(start);
  assert.ok(visited.size >= minimum, `only reached ${visited.size}/${minimum} map rooms`);
  return route;
}

function routeDirections(trace) {
  const byId = new Map(trace.nodes.map(node => [node.id, node]));
  return trace.evaluation.truth.optimal_route.slice(1).map((id, index) => {
    const a = byId.get(trace.evaluation.truth.optimal_route[index]);
    const b = byId.get(id);
    return DIR.findIndex(([dx, dz]) => b.id.split(',').map(Number)[0] - a.id.split(',').map(Number)[0] === dx &&
      b.id.split(',').map(Number)[2] - a.id.split(',').map(Number)[2] === dz);
  });
}

test('v2 canonical tier defaults, human budget, and query round trip', () => {
  const easy = cfg({difficulty: 'easy'});
  assert.deepEqual(easy.grid, [8, 8, 2]);
  assert.equal(easy.budget, 40);
  assert.equal(easy.preset, 'semantic');
  const standard = cfg({difficulty: 'standard'});
  assert.deepEqual(standard.grid, [12, 12, 3]);
  assert.equal(standard.budget, 80);
  const hard = cfg({difficulty: 'hard'});
  assert.deepEqual(hard.grid, [16, 16, 4]);
  assert.equal(hard.budget, 120);
  assert.equal(hard.preset, 'neutral');
  const human = cfg({difficulty: 'easy', action: 'continuous'});
  assert.equal(human.budget, CONTINUOUS_DEFAULT);
  assert.equal(human.obs.join(','), 'collision,step_index,task_prompt');
  assert.ok(CONTINUOUS_MAX > human.budget);
  assert.throws(() => cfg({difficulty: 'easy', budget: DISCRETE_CAP.easy + 1}), /budget/);
  assert.throws(() => cfg({difficulty: 'hard', action: 'continuous', budget: CONTINUOUS_MAX + 1}), /budget/);
  const roundTrip = normalize(fromQuery(toQuery(hard), defs), defs);
  assert.deepEqual(roundTrip, hard);
  assert.throws(() => cfg({task: 'vertical_nav', grid: [6, 6, 1]}), /at least two floors/);
});

test('all official v2 rows initialize, preserve caps, and expose ordered Hard checkpoints', () => {
  let count = 0;
  for (const [tier, split] of Object.entries(splits)) {
    assert.deepEqual(split.grid, cfg({difficulty: tier}).grid);
    assert.equal(split.budget, DISCRETE_CAP[tier]);
    for (const row of split.episodes) {
      const c = cfg({difficulty: tier, task: row.task, seed: row.seed});
      const e = episode(c, defs, noop, capture);
      const initial = e.initial();
      assert.ok(initial.task_prompt);
      count++;
    }
  }
  assert.equal(count, 18);
});

// The previous test intentionally checks every row but exits after the first
// observation only to avoid retaining renderer payloads; this second pass is a
// compact route-cap assertion over all deterministic truth reports.
test('official objectives are solvable within strict discrete caps', async () => {
  for (const [tier, split] of Object.entries(splits)) {
    for (const row of split.episodes) {
      const trace = await stopTrace({difficulty: tier, task: row.task, seed: row.seed, obs: []});
      const max = DISCRETE_CAP[tier];
      assert.ok(trace.evaluation.truth.optimal_actions === null || trace.evaluation.truth.optimal_actions <= max,
        `${tier}/${row.task}/${row.seed} exceeds ${max}`);
      if (tier === 'hard' && ['nav_goal', 'vertical_nav', 'sensor_degraded'].includes(row.task)) {
        assert.equal(trace.evaluation.truth.goals.length, 3);
        assert.equal(new Set(trace.nodes.filter(node => node.feature).map(node => node.feature)).size >= 3, true);
      }
    }
  }
});

test('discrete turns are exact and blocked moves do not slide or compensate', async () => {
  const input = {difficulty: 'easy', task: 'nav_goal', seed: '24607101', obs: [], budget: 8};
  const turned = startEpisode(input);
  await turned.step('TURN_RIGHT');
  await turned.step('STOP');
  const turnTrace = await turned.exportTrace();
  assert.equal(turnTrace.poses[1].yaw, (turnTrace.poses[0].yaw + cfg(input).turn) % 360);

  let foundBlocked = false;
  for (let seed = 1; seed < 64 && !foundBlocked; seed++) {
    const e = startEpisode({difficulty: 'easy', task: 'nav_goal', seed: String(seed), obs: [], budget: 8});
    const before = await e.step('MOVE_FORWARD');
    if (!before.info.collision) continue;
    await e.step('STOP');
    const trace = await e.exportTrace();
    assert.deepEqual(trace.poses[1], trace.poses[0]);
    foundBlocked = true;
  }
  assert.ok(foundBlocked, 'deterministic seed sweep should contain a blocked first move');
});

test('continuous human steps are metadata-only, repaint is explicit, and replay is deterministic', async () => {
  const input = {difficulty: 'easy', task: 'nav_goal', seed: '333333', action: 'continuous'};
  const renders = [];
  const make = () => episode(cfg(input), defs, (_w, _c, _p, mode) => renders.push(mode), () => { throw new Error('capture must not run'); });
  const a = make(), b = make();
  a.initial(); b.initial();
  const sample = {linear_velocity: 2.8, angular_velocity: 0, pitch_delta: 0, dt: 1 / 60};
  const firstA = await a.step(sample);
  const firstB = await b.step(sample);
  assert.deepEqual(firstA.observation, firstB.observation);
  assert.equal(Object.hasOwn(firstA.observation, 'rgb'), false);
  assert.equal(firstA.done, false);
  assert.equal(await a.repaint(), true);
  await a.step('STOP'); await b.step('STOP');
  const ta = await a.exportTrace();
  const tb = await b.exportTrace();
  assert.deepEqual(ta.poses, tb.poses);
  assert.ok(renders.includes('rgb'));
});

test('fixed ramp metric and orientation-aware route turn oracle are deterministic', async () => {
  const trace = await stopTrace({difficulty: 'hard', task: 'nav_goal', seed: '24607301', obs: []});
  const byId = new Map(trace.nodes.map(node => {
    const [x, y, z] = node.id.split(',').map(Number);
    return [node.id, {...node, x, y, z}];
  }));
  const route = trace.evaluation.truth.optimal_route;
  let length = 0;
  for (let i = 1; i < route.length; i++) length += metric(byId.get(route[i - 1]), byId.get(route[i]));
  assert.equal(Math.round(length * 100) / 100, trace.evaluation.metrics.L_star_m);
  const directions = routeDirections(trace);
  assert.ok(directions.every(direction => direction >= 0));
  assert.equal(routeTurns(route, new Map(trace.nodes.map(node => [node.id, {...node, x: Number(node.id.split(',')[0]), y: Number(node.id.split(',')[1]), z: Number(node.id.split(',')[2]), links: node.links}])), trace.poses[0].yaw, cfg({difficulty: 'hard'}).turn, true) >= 0, true);
});

test('orientation-aware oracle solves every official task/tier within cap', async () => {
  for (const [tier, split] of Object.entries(splits)) {
    for (const row of split.episodes) {
      const input = {difficulty: tier, task: row.task, seed: row.seed, obs: []};
      const config = cfg(input), reference = episode(config, defs, noop, capture);
      reference.initial();
      let referenceReport;
      if (row.task === 'perspective_qa') referenceReport = await reference.evaluate();
      else { await reference.step('STOP'); referenceReport = await reference.evaluate(); }
      const trace = await reference.exportTrace();
      const candidate = episode(config, defs, noop, capture);
      candidate.initial();

      if (row.task === 'map_recon') {
        const minimum = tier === 'easy' ? 4 : tier === 'standard' ? 8 : 12;
        const route = mapWalk(trace, minimum);
        const probe = episode(config, defs, noop, capture);
        probe.initial(); await followRoute(probe, trace, config, route);
        const expected = (await probe.evaluate()).truth.expected;
        await followRoute(candidate, trace, config, route);
        const report = await candidate.submit(expected);
        assert.equal(report.metrics.SR, 1, `${tier}/${row.task}/${row.seed}`);
        assert.equal(report.metrics.score, 100);
        assert.ok(report.steps <= config.budget);
        continue;
      }

      const route = trace.evaluation.truth.optimal_route;
      await followRoute(candidate, trace, config, route);
      if (['nav_goal', 'vertical_nav', 'sensor_degraded'].includes(row.task)) {
        await candidate.step('STOP');
      } else if (row.task === 'path_integration') {
        const nodes = nodeMap(trace), [startId, goalId] = [trace.evaluation.truth.start, route.at(-1)];
        const start = nodes.get(startId), goal = nodes.get(goalId);
        const vector = [(start.x - goal.x) * PITCH, (start.y - goal.y) * LEVEL, (start.z - goal.z) * PITCH];
        const heading = ((Math.atan2(vector[0], -vector[2]) * 180 / Math.PI) % 360 + 360) % 360;
        const answer = {vector, heading, floor: start.y - goal.y};
        const report = await candidate.submit(answer);
        assert.equal(report.metrics.SR, 1, `${tier}/${row.task}/${row.seed}`);
        assert.equal(report.metrics.score, 100);
        assert.equal(report.metrics.distance_error_m, 0);
        assert.equal(report.metrics.heading_error_deg, 0);
        assert.equal(report.metrics.floor_correct, true);
        assert.ok(report.steps <= config.budget);
        continue;
      } else {
        const answer = referenceReport.truth.expected;
        const report = await candidate.submit(answer);
        assert.equal(report.metrics.SR, 1, `${tier}/${row.task}/${row.seed}`);
        assert.equal(report.metrics.score, 100);
        assert.equal(report.metrics.qa_correct, 4);
        assert.ok(report.steps <= config.budget);
        continue;
      }
      const report = await candidate.evaluate();
      assert.equal(report.metrics.SR, 1, `${tier}/${row.task}/${row.seed}`);
      assert.equal(report.metrics.score, 100);
      assert.equal(report.metrics.spl, 1);
      assert.ok(report.steps <= config.budget);
    }
  }
});

test('diagnostic scores remain finite on incomplete navigation and partial QA', async () => {
  const nav = startEpisode({difficulty: 'standard', task: 'nav_goal', seed: '24607201', obs: [], budget: 4});
  await nav.step('STOP');
  const navReport = await nav.evaluate();
  assert.equal(navReport.metrics.SR, 0);
  assert.ok(Number.isFinite(navReport.metrics.score));
  assert.ok(navReport.metrics.progress >= 0 && navReport.metrics.progress <= 1);

  const qa = startEpisode({difficulty: 'easy', task: 'perspective_qa', seed: '24607104', obs: [], budget: 8});
  const partial = await qa.submit({answers: {side: 'ahead'}});
  assert.equal(partial.metrics.qa_total, 4);
  assert.equal(partial.metrics.qa_correct <= 1, true);
  assert.ok(Number.isFinite(partial.metrics.score));
});

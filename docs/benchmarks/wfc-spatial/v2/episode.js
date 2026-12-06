import {world, shortest, pathTo, metric, nodeType, PITCH, LEVEL, center, vector, length,
  wrap, cardinal, continuousCandidate, routeActionCount, routeLength, routeTurns, minimumTurns, round, random, hash, NAV_TASKS} from './world.js';
import {colors, shapes, markID} from './render.js';
import {atlas, featureLabel} from './truth.js';
import {graphScore} from './map-score.js';
import {visibleLandmark} from './visibility.js';
import {geodesicDistance} from './distance.js';
import {validate, sha, DISCRETE_CAP} from './contract.js';

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const navTasks = new Set(NAV_TASKS);
const idOrder = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const label = (node, config) => String(markID(node, ...config.grid) - 32);
const pointDistance = (a, b) => length(vector(a, b));
const safeRound = (value, digits = 6) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};
const bearing = v => wrap(Math.atan2(v[0], -v[2]) * 180 / Math.PI);
const circularError = (a, b) => Math.abs(wrap(a - b + 180) - 180);

function nameFor(node, config) {
  if (config.difficulty === 'hard') return featureLabel(node) ?? 'unmarked room';
  return `${label(node, config)} (${colors[node.variant % colors.length]}, ${shapes[(node.variant >>> 8) % shapes.length]})`;
}
function localizedName(node, config) {
  if (config.difficulty === 'hard') return node.feature === 1 ? '白色单柱地标' : node.feature === 2 ? '白色双柱地标' : node.feature === 3 ? '白色三柱地标' : '白色几何地标';
  return `${label(node, config)} 号地标`;
}
function objectiveName(node, config) {
  if (config.difficulty === 'hard') return featureLabel(node) ?? 'white geometric landmark';
  return `marker ${nameFor(node, config)}`;
}
const routeCache = new WeakMap();
function routeBetween(nodes, from, to) {
  let sources = routeCache.get(nodes);
  if (!sources) { sources = new Map(); routeCache.set(nodes, sources); }
  let tree = sources.get(from.id);
  if (!tree) { tree = shortest(nodes, from.id); sources.set(from.id, tree); }
  return pathTo(tree.prev, to.id);
}
function routeNodes(nodes, ids) {
  const result = [];
  for (let i = 0; i < ids.length - 1; i++) {
    const part = routeBetween(nodes, nodes.get(ids[i]), nodes.get(ids[i + 1]));
    if (!result.length) result.push(...part); else result.push(...part.slice(1));
  }
  return result;
}
function taskQuestions(config, goal) {
  const sideText = config.difficulty === 'hard'
    ? 'Describe the target’s horizontal direction relative to the starting view.'
    : 'Is the target left, right, ahead, or behind relative to the starting view?';
  const turnsText = `Following a shortest route, what is the fewest ${config.turn}° turns you need from your starting view? ${config.backward ? 'You may move backward.' : 'You cannot move backward.'}`;
  return [
    {id: 'side', text: sideText, text_zh: `以起点朝向为准，${localizedName(goal, config)}在哪个方向？`, type: 'string', ...(config.difficulty === 'hard' ? {} : {choices: ['left', 'right', 'ahead', 'behind']})},
    {id: 'height_m', text: 'How many metres higher or lower is the target than the start?', text_zh: '目标比起点高或低多少米？低于起点填负数。', type: 'number'},
    {id: 'occluded', text: 'Does anything block a direct line from your starting eye position to the marker?', text_zh: '从起点到地标的直视线被墙或其他物体挡住了吗？', type: 'boolean'},
    {id: 'turns', text: turnsText, text_zh: `按最短路线走，从起点朝向算起，最少需要转几次？每次转 ${config.turn}°，${config.backward ? '可以倒着走' : '不能倒着走'}。`, type: 'integer'}
  ];
}

function chooseTask(w, config) {
  const nodes = [...w.nodes.values()];
  const rng = random(`${config.v}|${config.seed}|v2|${config.task}|${config.difficulty}`);
  const start = nodes[Math.floor(rng() * nodes.length)];
  const fromStart = shortest(w.nodes, start.id);
  const distance = node => fromStart.dist.get(node.id) ?? Infinity;
  let candidates = nodes.filter(node => node.id !== start.id && Number.isFinite(distance(node)));
  candidates = candidates.toSorted((a, b) => distance(a) - distance(b) || idOrder(a, b));
  const tier = config.difficulty;
  const cap = DISCRETE_CAP[tier] ?? DISCRETE_CAP.standard;
  const initialYaw = ['path_integration', 'map_recon'].includes(config.task)
    ? 0 : 90 * Math.floor(random(`${config.v}|${config.seed}|v2|yaw|${config.task}|${tier}`)() * 4);
  const actionCost = route => routeActionCount(route, w.nodes, initialYaw, config.turn, config.backward);
  const taskNeedsFloor = config.task === 'vertical_nav';
  const crossFloorObjective = config.grid[2] > 1 && (taskNeedsFloor || (tier !== 'easy' && ['nav_goal', 'path_integration', 'perspective_qa', 'sensor_degraded'].includes(config.task)));
  if (crossFloorObjective) candidates = candidates.filter(node => node.y !== start.y);
  if (config.task === 'perspective_qa') {
    const near = candidates.filter(node => distance(node) <= 30 && (node.x !== start.x || node.z !== start.z));
    if (near.length) candidates = near;
  }

  let goals;
  const reserve = tier === 'hard' ? 12 : 2;
  if (config.task === 'map_recon') {
    goals = [];
  } else if (tier === 'hard' && navTasks.has(config.task)) {
    const poolA = candidates.filter(node => node.y !== start.y).slice(0, 180);
    const poolB = nodes.filter(node => node.id !== start.id).toSorted((a, b) => distance(a) - distance(b) || idOrder(a, b)).slice(0, 220);
    let best = null;
    for (const a of poolA) for (const b of poolB) {
      if (a.id === b.id || a.y === b.y || (taskNeedsFloor && b.y !== start.y)) continue;
      const route = routeNodes(w.nodes, [start.id, a.id, b.id, start.id]);
      const cost = actionCost(route);
      if (cost <= cap - reserve && (!best || cost > best.cost)) best = {goals: [a, b], route, cost};
    }
    if (!best) {
      throw new RangeError(`No Hard ordered objective pair fits the ${cap}-action tier cap for seed ${config.seed}.`);
    }
    goals = best.goals;
  } else {
    const shortSearch = ['path_integration', 'perspective_qa'].includes(config.task);
    const quantile = shortSearch ? (tier === 'easy' ? .16 : .35) : {easy: .20, standard: .48, hard: .60}[tier];
    const preferred = Math.min(candidates.length - 1, Math.floor(candidates.length * quantile));
    const feasible = candidates.map((node, index) => ({node, index, cost: actionCost(routeBetween(w.nodes, start, node))}))
      .filter(item => item.cost <= cap - reserve)
      .sort((a, b) => Math.abs(a.index - preferred) - Math.abs(b.index - preferred) || b.cost - a.cost || idOrder(a.node, b.node));
    if (!feasible.length) throw new RangeError(`No objective fits the ${cap}-action tier cap for seed ${config.seed}.`);
    goals = [feasible[0].node];
  }
  const targetNodes = goals;
  const hardReturn = tier === 'hard' && navTasks.has(config.task);
  const checkpointNodes = hardReturn ? [...targetNodes, start] : targetNodes;
  const goalIds = checkpointNodes.map(node => node.id);
  const fullIds = [start.id, ...goalIds];
  const fullRoute = routeNodes(w.nodes, fullIds);
  const yaw = initialYaw;

  // Background features were assigned on chunk construction; only the
  // task's checkpoints receive episode-specific geometry here.
  if (tier === 'hard') {
    targetNodes.forEach((node, index) => { node.feature = index + 1; });
    if (hardReturn) start.feature = 3;
  } else {
    targetNodes.forEach(node => { node.mark = true; });
  }
  const names = targetNodes.map(node => objectiveName(node, config));
  const namesZh = targetNodes.map(node => localizedName(node, config));
  if (hardReturn) { names.push('the triple white pillar at the start'); namesZh.push('起点的白色三柱地标'); }
  const target = targetNodes[0];
  const minNodes = config.task === 'map_recon' ? (tier === 'easy' ? 4 : tier === 'standard' ? 8 : 12) : 0;
  const promptText = {
    nav_goal: hardReturn ? `Find the ${names[0]}, then the ${names[1]}, then return to ${names[2]}. Stop in the center of the starting room.` : `Find ${names[0]} and stop at its room center.`,
    vertical_nav: hardReturn ? `Take ramps to find the ${names[0]}, then the ${names[1]}, then return to ${names[2]}. Stop in the center of the starting room.` : `Take ramps to find ${names[0]} and stop at its room center.`,
    sensor_degraded: hardReturn ? `With the narrowed view, find the ${names[0]}, then the ${names[1]}, then return to ${names[2]}. Stop in the center of the starting room.` : `With the narrowed view, find ${names[0]} and stop at its room center.`,
    path_integration: `Reach ${names[0]}. You start facing north (-Z). Submit the vector from your feet to the start in world metres and the bearing to start (north=0°, clockwise).`,
    perspective_qa: `Reach ${names[0]} and answer all four spatial questions.`,
    map_recon: `You start facing north (-Z). Visit at least ${minNodes} rooms. Reconstruct every visited room and passage relative to the start, in metres and world axes.`
  }[config.task];
  const textZh = {
    nav_goal: hardReturn ? `先找${namesZh[0]}，再找${namesZh[1]}，最后回到${namesZh[2]}并停止。` : `找到 ${namesZh[0]}，在房间中央停止。`,
    vertical_nav: hardReturn ? `走斜坡换楼层，先找${namesZh[0]}，再找${namesZh[1]}，最后回到${namesZh[2]}并停止。` : `走斜坡换楼层，找到 ${namesZh[0]}，在房间中央停止。`,
    sensor_degraded: hardReturn ? `用窄视野依次找到${namesZh[0]}和${namesZh[1]}，回到${namesZh[2]}后停止。` : `用窄视野找到 ${namesZh[0]}，在房间中央停止。`,
    path_integration: `到达${namesZh[0]}后，估计起点离你多远、在哪个方位。刚开始时你面朝北。`,
    perspective_qa: `到达${namesZh[0]}，回答下方四个小问题。`,
    map_recon: `刚开始时你面朝北。至少走过 ${minNodes} 间房，再以起点为中心画出房间位置和相连的通道。`
  }[config.task];
  const format = {
    path_integration: '{"vector":[dx,dy,dz],"heading":degrees,"floor":integer?}',
    map_recon: '{"nodes":[{"at":[x,y,z],"type":string,"landmark":string|null}],"edges":[[[x,y,z],[x,y,z]]]}',
    perspective_qa: '{"answers":{"side":string,"height_m":number,"occluded":boolean,"turns":integer}}'
  }[config.task] ?? 'STOP';
  const questions = config.task === 'perspective_qa' ? taskQuestions(config, target) : undefined;
  const controls = config.action !== 'discrete' ? '' : ` Each TURN action is ${config.turn}°. ${config.backward ? 'You may move backward.' : 'You cannot move backward.'}`;
  const controlsZh = config.action !== 'discrete' ? '' : ` 每步固定转 ${config.turn}°。${config.backward ? '可以后退。' : '不能后退。'}`;
  const prompt = {task: config.task, text: `${promptText}${controls}`, text_zh: `${textZh}${controlsZh}`, target: target ? names[0] : null,
    min_nodes: minNodes, answer_format: format, targets: names};
  if (questions) prompt.questions = questions;
  routeCache.delete(w.nodes);
  return {start, goals: checkpointNodes, goalIds, route: fullRoute, opt: routeLength(fullRoute, w.nodes), optimalActions: actionCost(fullRoute), yaw, prompt};
}

function graphAnswer(w, visited, start, config) {
  const coord = node => vector(center(node), center(start));
  const nodes = [], edges = [];
  for (const id of visited) {
    const node = w.nodes.get(id);
    nodes.push({at: coord(node), type: nodeType(node), landmark: config.difficulty === 'hard' ? featureLabel(node) : node.mark ? label(node, config) : null});
    for (const neighbor of node.links) if (neighbor && neighbor > id && visited.has(neighbor)) edges.push([coord(node), coord(w.nodes.get(neighbor))]);
  }
  return {nodes, edges};
}
function sideAnswer(start, goal, yaw) {
  const from = center(start), to = center(goal);
  const dx = to[0] - from[0], dz = to[2] - from[2];
  const angle = wrap(Math.atan2(dx, -dz) * 180 / Math.PI - yaw + 180) - 180;
  if (Math.abs(angle) <= 45) return 'ahead';
  if (Math.abs(angle) >= 135) return 'behind';
  return angle > 0 ? 'right' : 'left';
}
function qaExpected(w, start, goal, config, yaw, route) {
  const from = center(start), to = center(goal), dv = vector(to, from);
  const turns = config.topo === 'acyclic' ? routeTurns(route, w.nodes, yaw, config.turn, config.backward)
    : minimumTurns(w.nodes, start.id, goal.id, yaw, config.turn, config.backward);
  return {side: sideAnswer(start, goal, yaw), height_m: safeRound(dv[1], 1), occluded: !visibleLandmark(w, config, start, goal), turns};
}
function qaGrade(answer, expected) {
  const got = answer?.answers ?? {};
  const fields = ['side', 'height_m', 'occluded', 'turns'];
  const checked = fields.filter(key => Object.hasOwn(got, key));
  const aliases = {forward: 'ahead', front: 'ahead', backwards: 'behind', back: 'behind', 左: 'left', 左边: 'left', 右: 'right', 右边: 'right', 前: 'ahead', 前方: 'ahead', 后: 'behind', 后方: 'behind'};
  const correct = checked.reduce((sum, key) => {
    const value = key === 'side' ? got[key].trim().toLowerCase() : got[key];
    return sum + Number(key === 'height_m' ? Math.abs(value - expected[key]) <= .1000001 : (key === 'side' && Object.hasOwn(aliases, value) ? aliases[value] : value) === expected[key]);
  }, 0);
  return {correct, total: fields.length};
}
function navProgress(w, pose, objectives, completed, initialDistance) {
  if (!objectives.length) return {dtg: 0, progress: 1};
  const current = objectives[Math.min(completed, objectives.length - 1)];
  let dtg = geodesicDistance(w, pose, current);
  for (let i = completed; i < objectives.length - 1; i++) dtg += routeLength(routeBetween(w.nodes, objectives[i], objectives[i + 1]), w.nodes);
  const progress = clamp(1 - dtg / Math.max(initialDistance, 1e-9), 0, 1);
  return {dtg, progress};
}

export function episode(config, defs, draw = () => {}, capture = () => '') {
  const w = world(config);
  const task = chooseTask(w, config);
  const {start, goals, goalIds} = task;
  w.light = hash(`${config.seed}|light`) % 360;
  let pose = {node: start.id, x: start.x * PITCH, y: round(start.y * LEVEL), z: start.z * PITCH, yaw: task.yaw, pitch: config.pitch};
  const noise = [0, 0, 0, 0];
  const noiseR = random(`${config.seed}|odometry-drift`);
  const drift = () => {
    if (!config.noise) return;
    for (let i = 0; i < 4; i++) {
      const u = Math.max(1e-12, noiseR()), v = noiseR();
      noise[i] = safeRound(noise[i] + Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * config.noise, 6);
    }
  };
  const poses = [{...pose}], steps = [], frames = [], visited = new Set([start.id]);
  let collision = false, hits = 0, travel = 0, reason = null, answer = null, report = null;
  let goalCursor = 0, deadSince = null, extra = 0;
  const initialDistance = task.opt || 1;
  const finishHash = sha(config);
  const visit = node => {
    if (pose.node === node.id) return;
    if (deadSince !== null) extra += steps.length - deadSince + 1;
    pose.node = node.id; visited.add(node.id);
    deadSince = node.links.filter(Boolean).length === 1 ? steps.length : null;
  };
  const markObjective = () => {
    while (goalCursor < goals.length && pose.node === goals[goalCursor].id && pointDistance([pose.x, pose.y, pose.z], center(goals[goalCursor])) <= config.radius) {
      goalCursor++;
      deadSince = null; // planned visits to A, B or the finish are not detours
    }
  };
  const moveDiscrete = backward => {
    const dirYaw = wrap(pose.yaw + (backward ? 180 : 0));
    const dir = cardinal(dirYaw);
    if (dir < 0) return false;
    const node = w.nodes.get(pose.node), id = node.links[dir];
    if (!id) return false;
    const next = w.ensure(id); if (!next) return false;
    travel = round(travel + metric(node, next));
    visit(next); [pose.x, pose.y, pose.z] = center(next); return true;
  };
  const driveContinuous = action => {
    const count = Math.ceil(action.dt * 60);
    const applyCandidate = next => {
      travel = round(travel + Math.hypot(next.x - pose.x, next.y - pose.y, next.z - pose.z));
      const node = w.nodes.get(next.node); visit(node); pose = {...pose, ...next};
    };
    for (let i = 0; i < count; i++) {
      const dt = Math.min(1 / 60, action.dt - i / 60);
      if (dt <= 0) continue;
      pose.yaw = wrap(pose.yaw + action.angular_velocity * dt);
      pose.pitch = round(clamp(pose.pitch + action.pitch_delta * dt / action.dt, -60, 60));
      const angle = pose.yaw * Math.PI / 180;
      const x = round(pose.x + Math.sin(angle) * action.linear_velocity * dt);
      const z = round(pose.z - Math.cos(angle) * action.linear_velocity * dt);
      const full = continuousCandidate(w, pose, x, z);
      if (full) { applyCandidate(full); continue; }
      collision = true;
      // Human velocity can continue along a clear axis at a wall. Discrete
      // one-room actions never use this compensation path.
      if (x !== pose.x) {
        const alongX = continuousCandidate(w, pose, x, pose.z);
        if (alongX) applyCandidate(alongX);
      }
      if (z !== pose.z) {
        const alongZ = continuousCandidate(w, pose, pose.x, z);
        if (alongZ) applyCandidate(alongZ);
      }
    }
  };
  const prep = () => {
    if (config.extent === 'unbounded') { const node = w.nodes.get(pose.node); for (const id of node.links) if (id) w.ensure(id); }
  };
  const atlases = new Map();
  const cacheTruth = () => {
    if (w.chunks.size === atlases.size) return;
    for (const chunk of w.chunks) if (!atlases.has(chunk)) {
      const [cx, cz] = chunk.split(',').map(Number);
      const part = [...w.nodes.values()].filter(node => Math.floor(node.x / config.grid[0]) === cx && Math.floor(node.z / config.grid[1]) === cz);
      atlases.set(chunk, atlas(config, part, cx, cz));
    }
  };
  const paint = (mode = 'rgb', offset = 0) => { prep(); draw(w, config, pose, mode, offset); };
  function observe(channels = config.obs, display = true, allowCapture = true) {
    if (!Array.isArray(channels) || channels.some(channel => !config.obs.includes(channel))) throw new Error('Observation channel is not enabled.');
    const out = {}; let lastPass = null;
    for (const channel of channels) {
      if (channel === 'step_index') { out.step_index = steps.length; out.remaining = config.budget - steps.length; }
      else if (channel === 'collision') out.collision = collision;
      else if (channel === 'task_prompt') out.task_prompt = structuredClone(task.prompt);
      else if (channel === 'odometry') out.odometry = {position: vector([pose.x, pose.y, pose.z], center(start)).map((value, index) => safeRound(value + noise[index], 3)), heading: safeRound(wrap(pose.yaw - task.yaw + noise[3]), 2)};
      else if (!allowCapture) continue;
      else if (channel === 'multi_cam') {
        out.multi_cam = config.camera_angles.map(angle => { paint('rgb', angle); lastPass = angle === 0 ? 'rgb' : 'side'; return capture(); });
      } else { paint(channel); lastPass = channel; out[channel] = capture(); }
    }
    if (display && config.action !== 'continuous' && !config.batch_mode && config.obs.includes('rgb') && lastPass !== 'rgb') paint();
    return out;
  }
  function initial() { const observation = observe(config.obs, true, true); if (config.embed_frames) frames.push(structuredClone(observation)); return observation; }
  function repaint() { paint('rgb'); return true; }

  async function evaluate() {
    if (report) return structuredClone(report);
    reason ??= 'EVALUATE';
    const finalGoal = goals.at(-1) ?? start;
    const progressData = navTasks.has(config.task) ? navProgress(w, pose, goals, goalCursor, initialDistance) : {dtg: null, progress: null};
    const atFinalGoal = pose.node === finalGoal.id && pointDistance([pose.x, pose.y, pose.z], center(finalGoal)) <= config.radius;
    const atAllGoals = goalCursor >= goals.length && atFinalGoal;
    const routeExpected = task.route;
    let expected = null;
    const metrics = {SR: 0, score: 0, progress: progressData.progress === null ? null : safeRound(progressData.progress, 3), dtg_m: progressData.dtg === null ? null : safeRound(progressData.dtg, 1), spl: null,
      coverage: steps.length ? safeRound(Math.min(1, visited.size / steps.length), 3) : 0, collision_rate: safeRound(hits / Math.max(1, steps.length), 3),
      backtrack_waste: Math.max(0, Math.floor(extra)), distance_error_m: null, heading_error_deg: null, floor_correct: null,
      node_f1: null, edge_f1: null, coord_mae_m: null, sub_qa_score: null, qa_correct: null, qa_total: null,
      path_length_m: navTasks.has(config.task) || config.task === 'path_integration' ? safeRound(travel, 2) : null,
      L_star_m: navTasks.has(config.task) || config.task === 'path_integration' ? safeRound(task.opt, 2) : null};
    if (navTasks.has(config.task)) {
      metrics.SR = +(reason === 'STOP' && atAllGoals);
      const splRaw = metrics.SR ? task.opt / Math.max(travel, task.opt || 1) : 0;
      metrics.spl = safeRound(splRaw, 2);
      metrics.score = safeRound(60 * (progressData.progress ?? 0) + 40 * splRaw, 1);
    } else if (config.task === 'path_integration') {
      const actual = [pose.x, pose.y, pose.z];
      const expectedVector = vector(center(start), actual), expectedHeading = bearing(expectedVector);
      const expectedFloor = Math.round(expectedVector[1] / LEVEL);
      expected = {vector: expectedVector, heading: expectedHeading, floor: expectedFloor};
      const movement = navProgress(w, pose, goals, goalCursor, initialDistance);
      metrics.progress = safeRound(movement.progress, 3);
      metrics.dtg_m = safeRound(movement.dtg, 1);
      const reachedTarget = goalCursor >= 1 && pose.node === goals[0].id && pointDistance(actual, center(goals[0])) <= config.radius;
      let answerQuality = 0, answerPass = false;
      if (answer) {
        const distanceError = length(vector(answer.vector, expectedVector));
        const headingError = circularError(answer.heading, expectedHeading);
        metrics.distance_error_m = safeRound(distanceError, 2);
        metrics.heading_error_deg = safeRound(headingError, 2);
        metrics.floor_correct = answer.floor === undefined ? Math.round(answer.vector[1] / LEVEL) === expectedFloor : answer.floor === expectedFloor;
        const distanceQuality = clamp(1 - distanceError / Math.max(1, length(expectedVector)), 0, 1);
        const headingQuality = clamp(1 - headingError / 180, 0, 1);
        answerQuality = .5 * distanceQuality + .3 * headingQuality + .2 * Number(metrics.floor_correct);
        answerPass = metrics.floor_correct && distanceError <= config.radius && headingError <= 15;
      }
      metrics.SR = +(reason === 'SUBMIT_ANSWER' && reachedTarget && answerPass);
      metrics.score = safeRound(movement.progress * (60 + 40 * answerQuality), 1);
    } else if (config.task === 'map_recon') {
      expected = graphAnswer(w, visited, start, config);
      const tolerance = config.difficulty === 'hard' ? .25 : .6;
      const scored = graphScore(expected, answer, tolerance);
      Object.assign(metrics, {node_f1: safeRound(scored.nodeF1, 2), edge_f1: safeRound(scored.edgeF1, 2), coord_mae_m: scored.coordMae === null ? null : safeRound(scored.coordMae, 2)});
      const quality = (scored.nodeF1 * .45 + scored.edgeF1 * .45 + (scored.coordMae === null ? 0 : clamp(1 - scored.coordMae / 6, 0, 1) * .1));
      const mapCoverage = Math.min(visited.size / Math.max(1, task.prompt.min_nodes), 1);
      metrics.SR = +(reason === 'SUBMIT_ANSWER' && visited.size >= task.prompt.min_nodes && scored.exact);
      metrics.score = safeRound(quality * mapCoverage * 100, 1);
    } else if (config.task === 'perspective_qa') {
      const route = routeBetween(w.nodes, start, goals[0]); expected = {answers: qaExpected(w, start, goals[0], config, task.yaw, route)};
      const qa = qaGrade(answer, expected.answers);
      metrics.qa_correct = qa.correct; metrics.qa_total = qa.total;
      metrics.sub_qa_score = safeRound(qa.correct / qa.total, 3);
      metrics.SR = +(reason === 'SUBMIT_ANSWER' && qa.correct === qa.total && goalCursor >= 1 && pose.node === goals[0].id && pointDistance([pose.x, pose.y, pose.z], center(goals[0])) <= config.radius);
      metrics.score = safeRound(qa.correct / qa.total * 100, 1);
    }
    const configHash = await finishHash;
    const traceSha = await sha({config_hash: configHash, steps, poses, reason});
    report = {benchmark_version: config.v, config_hash: configHash, trace_sha256: traceSha, seed: config.seed,
      timestamp: new Date().toISOString(), steps: steps.length, reason, task: config.task, metrics,
      truth: {start: start.id, goal: finalGoal.id, expected, optimal_route: routeExpected, goals: goalIds, optimal_actions: task.optimalActions}};
    return structuredClone(report);
  }
  function checkAnswer(value) {
    validate(value, defs.answer, defs, 'answer');
    if (config.task === 'path_integration' && value.vector) return;
    if (config.task === 'map_recon' && value.nodes && value.edges) return;
    if (config.task === 'perspective_qa' && value.answers) return;
    throw new TypeError('Answer format does not match this task.');
  }
  async function step(raw) {
    if (reason) throw new Error('Episode is finished. Call reset.');
    validate(raw, defs.action, defs, 'action');
    const action = typeof raw === 'string' ? {type: raw} : structuredClone(raw);
    const type = action.type;
    if (type === 'SUBMIT_ANSWER') checkAnswer(action.answer);
    if (type === 'MOVE_BACKWARD' && !config.backward) throw new Error('Backward movement disabled.');
    const continuous = config.action === 'continuous';
    if (continuous ? (type !== undefined && !['STOP', 'SUBMIT_ANSWER'].includes(type)) : type === undefined) throw new TypeError('Action does not match control mode.');
    collision = false;
    if (!type) driveContinuous(action);
    else if (type === 'STOP') reason = type;
    else if (type === 'SUBMIT_ANSWER') { answer = action.answer; reason = type; }
    else if (type === 'MOVE_FORWARD' || type === 'MOVE_BACKWARD') {
      if (!moveDiscrete(type === 'MOVE_BACKWARD')) collision = true;
    } else if (type === 'TURN_RIGHT') pose.yaw = wrap(pose.yaw + config.turn);
    else if (type === 'TURN_LEFT') pose.yaw = wrap(pose.yaw - config.turn);
    else if (type === 'LOOK_UP') pose.pitch = clamp(pose.pitch + 15, -60, 60);
    else if (type === 'LOOK_DOWN') pose.pitch = clamp(pose.pitch - 15, -60, 60);
    markObjective();
    if (collision) hits++;
    steps.push({action, collision}); poses.push({...pose});
    drift();
    if (steps.length >= config.budget) reason ??= 'BUDGET';
    const observation = observe(config.obs, config.action !== 'continuous', config.action !== 'continuous');
    if (config.embed_frames) frames.push(structuredClone(observation));
    return {observation, done: !!reason, info: {status: reason ? 'FINISHED' : 'RUNNING', collision}};
  }
  async function exportTrace({include_truth = false, compact = false} = {}) {
    if (!reason) throw new Error('Trace is sealed while RUNNING.');
    const evaluation = await evaluate();
    if (compact) return structuredClone({config, actions: steps.map(step => step.action), reason, timestamp: evaluation.timestamp, trace_sha256: evaluation.trace_sha256});
    if (include_truth) { prep(); cacheTruth(); }
    const trace = {config: structuredClone(config), steps: structuredClone(steps), poses: structuredClone(poses), evaluation,
      nodes: [...w.nodes.values()].map(node => ({id: node.id, links: [...node.links], mark: node.mark ? label(node, config) : null, feature: node.feature ?? null})),
      ...(include_truth ? {atlases: [...atlases.values()]} : {}), ...(config.embed_frames ? {frames} : {})};
    return structuredClone(trace);
  }
  return {initial, observe, step, evaluate, exportTrace, repaint, submit: async value => { await step({type: 'SUBMIT_ANSWER', answer: value}); return evaluate(); }};
}

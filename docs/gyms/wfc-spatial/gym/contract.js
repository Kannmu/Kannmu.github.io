import {TASKS, TASK_IDS} from '../tasks/registry.js';
import {REWARD_PRESETS} from './reward.js';

export const TASK_NAMES = TASK_IDS;
export const CHANNELS = Object.freeze(['rgb', 'multi_cam', 'depth', 'normal', 'semantic', 'odometry']);
export const DISCRETE_ACTIONS = Object.freeze([
  'MOVE_FORWARD', 'MOVE_BACKWARD', 'TURN_LEFT', 'TURN_RIGHT', 'LOOK_UP', 'LOOK_DOWN', 'STOP', 'SUBMIT',
]);
const freeze = obj => {
  if (obj && typeof obj === 'object') { Object.values(obj).forEach(freeze); Object.freeze(obj); }
  return obj;
};
export const DEFAULT_CURRICULUM = freeze({
  grid: [5, 5, 3], extent: 'bounded',
  topology: {loop_ratio: .45, dead_end_ratio: .22, atrium_ratio: .18, vertical_connectivity: .55},
  geometry: {occlusion_density: .40, partition_density: .35},
  visual: {aliasing: .15, landmark_density: .35, light_azimuth: 35},
  sensor: {res: [320, 180], fov: 65, noise_std: 0},
});
export const DEFAULT_CONFIG = freeze({
  seed: '0', task: 'goal_navigation', task_options: {}, curriculum: DEFAULT_CURRICULUM,
  action_mode: 'continuous', budget: 128, channels: ['rgb'], camera_angles: [-60, 0, 60],
  max_beacons: 8, slide: true, odometry: 'none', reward_spec: 'dense_pbrs', reward_weights: {},
});
const isObject = x => x !== null && typeof x === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(x));
const fallback = (value, defaultValue) => value === undefined ? defaultValue : value;
function object(x, fields, label) {
  if (!isObject(x)) throw new TypeError(`${label} must be an object`);
  if (fields) for (const key of Object.keys(x)) if (!fields.includes(key)) throw new TypeError(`${label}.${key} is unknown`);
  return x;
}
function number(x, min, max, label, integer = false) {
  if (!Number.isFinite(x) || x < min || x > max || (integer && !Number.isInteger(x))) {
    throw new RangeError(`${label} must be ${integer ? 'an integer' : 'a number'} in [${min}, ${max}]`);
  }
  return x === 0 ? 0 : x;
}
function choice(x, allowed, label) {
  if (!allowed.includes(x)) throw new TypeError(`${label} must be one of ${allowed.join(', ')}`);
  return x;
}
function tuple(x, limits, label) {
  if (!Array.isArray(x) || x.length !== limits.length) throw new TypeError(`${label} must have ${limits.length} entries`);
  return limits.map(([min, max], i) => number(x[i], min, max, `${label}[${i}]`, true));
}
export function normalizeSeed(seed) {
  if (typeof seed === 'bigint') seed = String(seed);
  if (typeof seed === 'number' && Number.isSafeInteger(seed)) seed = String(seed);
  if (typeof seed !== 'string' || !/^-?\d{1,128}$/.test(seed)) throw new TypeError('seed must be a decimal integer (use a string for large seeds)');
  return BigInt(seed).toString();
}
export function normalizeCurriculum(input = {}, base = DEFAULT_CURRICULUM) {
  object(input, Object.keys(DEFAULT_CURRICULUM), 'curriculum');
  const out = {
    grid: tuple(fallback(input.grid, base.grid), [[3, 24], [3, 24], [1, 8]], 'curriculum.grid'),
    extent: choice(fallback(input.extent, base.extent), ['bounded', 'unbounded'], 'curriculum.extent'),
  };
  for (const group of ['topology', 'geometry', 'visual', 'sensor']) {
    const fields = Object.keys(DEFAULT_CURRICULUM[group]);
    const overrides = object(fallback(input[group], {}), fields, `curriculum.${group}`);
    out[group] = {};
    for (const key of fields) {
      const val = fallback(overrides[key], base[group][key]);
      const label = `curriculum.${group}.${key}`;
      if (key === 'res') out[group][key] = tuple(val, [[16, 1280], [16, 1280]], label);
      else if (key === 'light_azimuth') out[group][key] = ((number(val, -Number.MAX_VALUE, Number.MAX_VALUE, label) % 360) + 360) % 360;
      else if (key === 'fov') out[group][key] = number(val, 30, 120, label);
      else out[group][key] = number(val, 0, key === 'atrium_ratio' ? .4 : 1, label);
    }
  }
  if (out.sensor.res[0] * out.sensor.res[1] > 1_048_576) throw new RangeError('curriculum.sensor.res exceeds 1,048,576 pixels');
  return out;
}
export function normalizeChannels(input) {
  if (!Array.isArray(input) || input.length > CHANNELS.length) throw new TypeError('channels must be an array of sensor names');
  const out = Array.from(input, channel => choice(channel, CHANNELS, 'channel'));
  if (new Set(out).size !== out.length) throw new TypeError('channels must be unique');
  return out;
}
function angles(input, label) {
  if (!Array.isArray(input) || !input.length || input.length > 12) throw new RangeError(`${label} must contain 1–12 yaw offsets`);
  return Array.from(input, x => number(x, -180, 180, label));
}
// Check bounded, plain JSON before crossing the trace, browser, or Python transport.
export function jsonValue(input, label = 'payload', {maxItems = 20000, maxDepth = 16} = {}) {
  let count = 0;
  const copy = (value, depth) => {
    if (++count > maxItems || depth > maxDepth) throw new RangeError(`${label} is too large or deeply nested`);
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value === 0 ? 0 : value;
    if (typeof value === 'string' && value.length <= 8192) return value;
    if (Array.isArray(value)) return Array.from(value, item => copy(item, depth + 1));
    if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => {
      if (['__proto__', 'prototype', 'constructor'].includes(k) || k.length > 128) throw new TypeError(`${label} has an invalid key`);
      return [k, copy(v, depth + 1)];
    }));
    throw new TypeError(`${label} must be plain, finite JSON`);
  };
  return copy(input, 0);
}
function normalizeTaskOptions(task, input) {
  const modes = TASKS[task].modes;
  object(input, modes.length ? ['mode'] : [], 'task_options');
  return input.mode === undefined ? {} : {mode: choice(input.mode, modes, 'task_options.mode')};
}
export function normalizeConfig(input = {}) {
  object(input, Object.keys(DEFAULT_CONFIG), 'config');
  const c = {...DEFAULT_CONFIG, ...input};
  const reward_weights = Object.fromEntries(Object.entries(object(c.reward_weights, null, 'reward_weights')).map(([name, weight]) => {
    if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){0,3}$/.test(name) || name.length > 100) throw new TypeError(`Invalid reward signal: ${name}`);
    return [name, number(weight, -1e6, 1e6, `reward_weights.${name}`)];
  }));
  if (Object.keys(reward_weights).length > 128) throw new RangeError('At most 128 reward_weights');
  if (typeof c.slide !== 'boolean') throw new TypeError('slide must be a boolean');
  return {
    seed: normalizeSeed(c.seed), task: choice(c.task, TASK_NAMES, 'task'),
    task_options: normalizeTaskOptions(c.task, c.task_options),
    curriculum: normalizeCurriculum(c.curriculum),
    action_mode: choice(c.action_mode, ['continuous', 'discrete', 'realtime'], 'action_mode'),
    budget: number(c.budget, 1, 100000, 'budget', true), channels: normalizeChannels(c.channels),
    camera_angles: angles(c.camera_angles, 'camera_angles'), max_beacons: number(c.max_beacons, 0, 64, 'max_beacons', true),
    slide: c.slide, odometry: choice(c.odometry, ['none', 'perfect', 'noisy'], 'odometry'),
    reward_spec: choice(c.reward_spec, Object.keys(REWARD_PRESETS), 'reward_spec'), reward_weights,
  };
}
export function normalizeReset(input = {}, config = DEFAULT_CONFIG) {
  object(input, ['seed', 'curriculum'], 'reset');
  return {...config, seed: normalizeSeed(fallback(input.seed, config.seed)), curriculum: normalizeCurriculum(fallback(input.curriculum, {}), config.curriculum)};
}
const discreteMap = {
  MOVE_FORWARD: {type: 'MOVE', distance: 1}, MOVE_BACKWARD: {type: 'MOVE', distance: -1},
  TURN_LEFT: {type: 'ROTATE', yaw: -45}, TURN_RIGHT: {type: 'ROTATE', yaw: 45},
  LOOK_UP: {type: 'ROTATE', yaw: 0, pitch: 15}, LOOK_DOWN: {type: 'ROTATE', yaw: 0, pitch: -15},
};
const fieldsByAction = {
  MOVE: ['distance', 'strafe'], ROTATE: ['yaw', 'pitch'], MOVE_AND_LOOK: ['distance', 'strafe', 'yaw', 'pitch'],
  LOOK_AT: ['angles'], PLACE_BEACON: ['label'], SUBMIT: ['answer'], STOP: [], VELOCITY: ['vx', 'vz', 'vyaw', 'vpitch', 'dt'],
};
const dimensions = new Set(['vector', 'position']);
const flags = new Set(['occluded', 'other_view_occluded']);
const answerFields = {
  goal_navigation: [], shortcut_discovery: [], active_mapping: ['nodes', 'edges'],
  spatial_memory_return: ['vector', 'bearing_deg', 'elevation_deg', 'floor'],
  visual_relocalization: ['position', 'yaw', 'pitch'],
  perspective_reasoning: ['occluded', 'elevation_m', 'bearing_deg', 'geodesic_m', 'turns', 'other_view_bearing_deg', 'other_view_occluded'],
};
function vector(value, key) {
  if (!Array.isArray(value) || value.length !== 3) throw new TypeError(`${key} must have three coordinates`);
  return value.map(c => number(c, -1e9, 1e9, key));
}
function identifier(value, key) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) throw new TypeError(`${key} must be a non-empty ID, up to 64 characters`);
}
export function normalizeAnswer(answer, task) {
  const out = jsonValue(object(answer, answerFields[task] ?? null, 'answer'), 'answer');
  for (const [key, val] of Object.entries(out)) {
    if (dimensions.has(key)) vector(val, key);
    else if (flags.has(key)) { if (typeof val !== 'boolean') throw new TypeError(`${key} must be boolean`); }
    else if (key === 'nodes') {
      if (!Array.isArray(val) || val.length > 1024) throw new TypeError('nodes must be an array of up to 1024 entries');
      for (const item of val) {
        object(item, ['id', 'position', 'type', 'landmark'], 'node');
        identifier(item.id, 'node.id'); vector(item.position, 'node.position'); identifier(item.type, 'node.type');
        if (item.landmark !== undefined && item.landmark !== null) identifier(item.landmark, 'node.landmark');
      }
    } else if (key === 'edges') {
      if (!Array.isArray(val) || val.length > 2048) throw new TypeError('edges must be an array of up to 2048 entries');
      for (const item of val) {
        object(item, ['from', 'to', 'vertical'], 'edge');
        identifier(item.from, 'edge.from'); identifier(item.to, 'edge.to');
        if (typeof item.vertical !== 'boolean') throw new TypeError('edge.vertical must be boolean');
      }
    } else if (task) number(val, ['turns', 'geodesic_m'].includes(key) ? 0 : -1e9, 1e9, key, ['turns', 'floor'].includes(key));
  }
  return out;
}
export function normalizeAction(input, mode = 'continuous', realtime = false, task) {
  const action = typeof input === 'string' ? {type: input} : object(input, null, 'action');
  const {type} = action;
  if (typeof type !== 'string') throw new TypeError('action.type must be a string');
  if (Object.hasOwn(discreteMap, type)) {
    if (mode !== 'discrete') throw new TypeError('Discrete action names require action_mode: discrete');
    object(action, ['type'], 'action');
    return normalizeAction(discreteMap[type]);
  }
  if (!Object.hasOwn(fieldsByAction, type)) throw new TypeError(`Unknown action: ${type}`);
  object(action, ['type', ...fieldsByAction[type]], 'action');
  const turn = (yaw, pitch) => ({yaw: number(yaw, -180, 180, 'yaw'), pitch: number(fallback(pitch, 0), -60, 60, 'pitch')});
  const walk = () => ({distance: number(action.distance, -6, 6, 'distance'), strafe: number(fallback(action.strafe, 0), -3, 3, 'strafe')});
  switch (type) {
    case 'MOVE': return {type, ...walk()};
    case 'ROTATE': return {type, ...turn(action.yaw, action.pitch)};
    case 'MOVE_AND_LOOK': return {type, ...walk(), ...turn(fallback(action.yaw, 0), action.pitch)};
    case 'LOOK_AT': return {type, angles: angles(action.angles, 'angles')};
    case 'PLACE_BEACON': {
      if (action.label !== undefined && (typeof action.label !== 'string' || Array.from(action.label).length > 48 || /[\u0000-\u001f\u007f]/.test(action.label))) throw new TypeError('label must contain at most 48 printable characters');
      return {type, ...(action.label !== undefined ? {label: action.label} : {})};
    }
    case 'VELOCITY':
      if (mode !== 'realtime' && !realtime) throw new TypeError('VELOCITY requires action_mode: realtime');
      return {type, vx: number(action.vx, -12, 12, 'vx'), vz: number(action.vz, -12, 12, 'vz'),
        vyaw: number(action.vyaw, -3600, 3600, 'vyaw'), vpitch: number(action.vpitch, -3600, 3600, 'vpitch'),
        dt: number(action.dt, 0, .1, 'dt')};
    case 'SUBMIT': return {type, answer: normalizeAnswer(action.answer, task)};
    default: return {type};
  }
}

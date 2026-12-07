  import {createWorld} from '../core/wfc-world.js';
import {move} from '../core/physics.js';
import {createNavGraph} from '../core/navgraph.js';
import {createRenderer} from '../core/renderer.js';
import {generateTask} from '../tasks/generators.js';
import {navigationTargets, publicTask} from '../tasks/registry.js';
import {createVerifier, verifyStep, verifyTerminal} from '../tasks/verifier.js';
import {DEFAULT_CONFIG, normalizeAction, normalizeChannels, normalizeConfig, normalizeReset} from './contract.js';
import {composeReward} from './reward.js';
import {canonicalJSON, encodeTrace, parseTrace, traceRecord} from './trace.js';

const clone = value => structuredClone(value);
const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const emptyMotion = () => ({requested_dist: 0, actual_dist: 0, collided: false,
  collision_normal: null, collision_point: null, floor_changed: false, entered_cells: []});
const isPose = pose => pose && ['x', 'y', 'z', 'yaw', 'pitch', 'floor'].every(key => Number.isFinite(pose[key])) &&
  Number.isInteger(pose.floor) && pose.floor >= 0 && pose.floor < 8;

function sensorSeed(seed, step) {
  let value = step | 0;
  for (const digit of seed) value = Math.imul(value ^ digit.charCodeAt(0), 0x45d9f3b);
  return value >>> 0;
}
function sensorNoise(seed, step) {
  let state = sensorSeed(seed, step);
  function unit() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  return () => (unit() + unit() + unit() + unit() - 2) * Math.sqrt(3);
}

export class WFCSpatialEnv {
  #pending;
  #episode = null;
  #traceInitial = null;
  #traceSteps = [];
  #replay = null;
  #rendererByCanvas = new WeakMap();
  #sensorCanvas = null;
  #inspectCache = null;

  constructor(config = DEFAULT_CONFIG) { this.configure(config); }

  configure(config = {}) {
    this.#pending = normalizeConfig(config);
    return clone(this.#pending);
  }

  get config() { return clone(this.#episode?.config ?? this.#pending); }

  #active() {
    if (!this.#episode) throw new Error('Call reset or loadState before using the gym');
    return this.#episode;
  }

  reset(overrides = {}, options = {}) {
    const config = normalizeReset(overrides, this.#pending);
    const world = createWorld(config.seed, config.curriculum);
    const nav = createNavGraph(world);
    const task = generateTask(world, nav, config);
    world.ensureAround(task.start);
    const state = createVerifier(world, nav, task, config);
    const episode = {config, world, nav, task, state, pose: clone(task.start), beacons: [], stepIndex: 0,
      terminated: false, truncated: false, odometry: {strafe_m: 0, forward_m: 0, vertical_m: 0, yaw_deg: 0, pitch_deg: 0},
      scan: null, reason: null, reward: 0, telemetry: null};
    this.#update(episode, null, episode.pose, emptyMotion());
    this.#episode = episode;
    this.#traceInitial = this.saveState();
    this.#traceSteps = [];
    this.#replay = null;
    return this.#result(options);
  }

  #update(e, action, previousPose, kinematics) {
    const ctx = {...e, previousPose, kinematics, action};
    const {pose, telemetry} = verifyStep(ctx);
    const teleported = Boolean(pose); // Verifier returns a replacement pose only for relocation.
    if (pose) { e.pose = pose; ctx.pose = pose; }
    if (e.terminated || e.truncated) telemetry.verification = verifyTerminal(ctx);
    telemetry.beacons_count = e.beacons.length;
    if (action?.type === 'PLACE_BEACON') telemetry.events.push(kinematics.beacon_placed ? 'BEACON_PLACED' : 'BEACON_LIMIT');
    const {reward, reward_breakdown} = composeReward(telemetry, e.config.reward_spec, e.config.reward_weights);
    e.reward = e.stepIndex ? reward : 0;
    e.telemetry = {...telemetry, reward_breakdown: e.stepIndex ? reward_breakdown : Object.fromEntries(Object.keys(reward_breakdown).map(key => [key, 0]))};
    return teleported;
  }

  step(input, options = {}) {
    this.#replay = null;
    return this.#advance(input, options);
  }

  #advance(input, options) {
    const e = this.#active();
    if (e.terminated || e.truncated) throw new Error('Episode ended; reset or load a running snapshot before stepping');
    const action = normalizeAction(input, e.config.action_mode, options.realtime === true, e.config.task);
    const priorBeacons = e.beacons.length;
    const before = e.pose;
    let pose = {...before};
    let kinematics = emptyMotion();
    e.scan = action.type === 'LOOK_AT' ? action.angles : null;
    let distance = 0, strafe = 0, yaw = 0, pitch = 0;
    switch (action.type) {
      case 'MOVE': ({distance, strafe} = action); break;
      case 'ROTATE': ({yaw, pitch} = action); break;
      case 'MOVE_AND_LOOK': ({distance, strafe, yaw, pitch} = action); break;
      case 'VELOCITY':
        distance = action.vz * action.dt; strafe = action.vx * action.dt;
        yaw = action.vyaw * action.dt; pitch = action.vpitch * action.dt; break;
      case 'PLACE_BEACON':
        if (e.beacons.length < e.config.max_beacons) {
          const slot = e.beacons.length + 1;
          e.beacons.push({kind: 'beacon', id: 0xf00000 + slot, label: action.label ?? `B${slot}`, x: pose.x, y: pose.y, z: pose.z,
            floor: pose.floor, radius: .12, height: .38});
        }
        break;
    }
    if (yaw) pose.yaw = wrap(pose.yaw + yaw);
    if (pitch) pose.pitch = clamp(pose.pitch + pitch, -85, 85);
    const moveYaw = pose.yaw;
    if (distance || strafe) {
      const walkedSamples = [];
      const canTrigger = ['outbound', 'return'].includes(e.state.phase);
      const motion = move(e.world, pose, {distance, strafe, slide: e.config.slide, beacons: e.beacons,
        onSample: canTrigger ? (sample, travel3d) => walkedSamples.push({pose: {...sample, yaw: moveYaw, pitch: pose.pitch}, travel3d}) : undefined});
      pose = motion.pose;
      kinematics = {...motion.kinematics, travel3d: motion.travel3d, walkedSamples};
    }
    e.world.ensureAround(pose);
    e.pose = pose;
    e.stepIndex++;
    e.terminated = action.type === 'STOP' || action.type === 'SUBMIT';
    e.truncated = !e.terminated && e.stepIndex >= e.config.budget;
    e.reason = e.terminated ? action.type.toLowerCase() : e.truncated ? 'budget' : null;
    if (action.type === 'PLACE_BEACON') {
      const marker = e.beacons.at(-1);
      // A repeated attempt at the limit is distinct from a successful placement.
      kinematics.beacon_placed = priorBeacons < e.beacons.length;
      kinematics.beacon_id = kinematics.beacon_placed ? marker.id : null;
    }
    const teleported = this.#update(e, action, before, kinematics);
    if (teleported) this.#inspectCache = null;
    const radians = moveYaw * Math.PI / 180;
    const dx = pose.x - before.x, dz = pose.z - before.z;
    e.odometry = {strafe_m: dx * Math.cos(radians) + dz * Math.sin(radians), forward_m: dx * Math.sin(radians) - dz * Math.cos(radians),
      vertical_m: pose.y - before.y, yaw_deg: wrap(pose.yaw - before.yaw), pitch_deg: pose.pitch - before.pitch};
    if (teleported) e.odometry = null;
    this.#traceSteps.push(traceRecord(action, e));
    return this.#result(options);
  }

  #renderer(canvas) {
    if (!canvas) {
      if (!this.#sensorCanvas) {
        if (typeof OffscreenCanvas !== 'undefined') {
          const offscreen = new OffscreenCanvas(1, 1);
          try {
            const renderer = this.#renderer(offscreen);
            this.#sensorCanvas = offscreen;
            return renderer;
          } catch (error) { if (typeof document === 'undefined') throw error; }
        }
        if (typeof document === 'undefined') throw new Error('Image channels need a browser with WebGL2; use channels: [] for headless logic');
        this.#sensorCanvas = document.createElement('canvas');
      }
      canvas = this.#sensorCanvas;
    }
    let renderer = this.#rendererByCanvas.get(canvas);
    if (!renderer) { renderer = createRenderer(canvas); this.#rendererByCanvas.set(canvas, renderer); }
    return renderer;
  }

  #renderOpts(e, channel, angle, width, height) {
    const {fov, noise_std} = e.config.curriculum.sensor;
    const {aliasing, light_azimuth} = e.config.curriculum.visual;
    return {channel, angle, width, height, fov, noise_std, aliasing, light_azimuth, seed: sensorSeed(e.config.seed, e.stepIndex), step_index: e.stepIndex};
  }

  releaseRenderer(canvas) {
    this.#rendererByCanvas.get(canvas)?.dispose();
    this.#rendererByCanvas.delete(canvas);
  }

  render(canvas, channel = 'rgb', angle = 0) {
    const e = this.#active();
    const [width, height] = e.config.curriculum.sensor.res;
    // Letterbox non-16:9 cameras in Studio without changing what the policy sees.
    const scale = 640 / Math.max(width, height);
    const renderWidth = Math.max(1, Math.round(width * scale));
    const renderHeight = Math.max(1, Math.round(height * scale));
    const cameraChannel = channel === 'multi_cam' ? 'rgb' : channel;
    return this.#renderer(canvas).draw(e.world, e.pose, [...e.task.markers, ...e.beacons],
      this.#renderOpts(e, cameraChannel, angle, renderWidth, renderHeight));
  }

  observe(channels) {
    const e = this.#active();
    const requested = normalizeChannels(channels ?? e.config.channels);
    const phase = e.state.phase ?? null;
    const prompt = publicTask(e.task, e.state);
    const observation = {task_prompt: clone(prompt), phase, step_index: e.stepIndex,
      collision: e.telemetry.kinematics.collided, beacons_remaining: e.config.max_beacons - e.beacons.length};
    const [width, height] = e.config.curriculum.sensor.res;
    const frame = (channel, angle) => this.#renderer().capture(e.world, e.pose, [...e.task.markers, ...e.beacons],
      this.#renderOpts(e, channel, angle, width, height));
    for (const channel of requested) {
      if (channel === 'odometry') {
        if (e.config.odometry !== 'none') {
          const noise = sensorNoise(e.config.seed, e.stepIndex);
          observation.odometry = e.odometry === null ? null : Object.fromEntries(Object.entries(e.odometry).map(([key, val]) =>
            [key, e.config.odometry === 'noisy' && e.stepIndex ? val + noise() * e.config.curriculum.sensor.noise_std * (key.endsWith('_deg') ? 30 : 1) : val]));
        }
      } else if (channel === 'multi_cam') {
        observation.multi_cam = (e.scan ?? e.config.camera_angles).map(angle => ({...frame('rgb', angle), yaw_offset_deg: angle}));
      } else observation[channel] = frame(channel, 0);
    }
    return observation;
  }

  #result(options = {}) {
    const {telemetry, reward, terminated, truncated, reason, scan, config} = this.#active();
    const configured = options.channels ?? config.channels;
    const channels = scan && !configured.includes('multi_cam') ? [...configured, 'multi_cam'] : configured;
    return {observation: options.observe === false ? this.observe([]) : this.observe(channels), reward,
      terminated, truncated, telemetry: clone(telemetry), info: {reason}};
  }

  saveState() {
    const {world, nav, ...data} = this.#active();
    return clone({...data, generatedChunks: [...world.generatedChunkIds]});
  }

  #restore(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || !isPose(snapshot.pose) || !isPose(snapshot.task?.start) ||
      !snapshot.state || !snapshot.telemetry || !Array.isArray(snapshot.beacons) || !Array.isArray(snapshot.task.markers) ||
      !Number.isInteger(snapshot.stepIndex) || snapshot.stepIndex < 0 || !Number.isFinite(snapshot.reward) ||
      typeof snapshot.terminated !== 'boolean' || typeof snapshot.truncated !== 'boolean' ||
      !Array.isArray(snapshot.generatedChunks) || snapshot.generatedChunks.length > 100000 ||
      snapshot.generatedChunks.some(id => typeof id !== 'string' || !/^-?\d{1,9},-?\d{1,9}$/.test(id))) {
      throw new TypeError('Invalid environment snapshot');
    }
    const data = clone(snapshot);
    const {generatedChunks, ...episode} = data;
    const config = normalizeConfig(data.config);
    if (data.stepIndex > config.budget || data.task.id !== config.task || data.beacons.length > config.max_beacons ||
      data.telemetry.step_index !== data.stepIndex || (data.terminated && data.truncated)) throw new TypeError('Snapshot does not match the episode configuration');
    const current = this.#episode;
    // Rollout forks usually stay in the same loaded tiles. Keep immutable geometry
    // and derived nav caches if the seed, curriculum and exact chunk set match.
    const reuse = current && current.config.seed === config.seed &&
      canonicalJSON(current.config.curriculum) === canonicalJSON(config.curriculum) &&
      current.world.generatedChunkIds.length === generatedChunks.length &&
      current.world.generatedChunkIds.every((id, i) => id === generatedChunks[i]);
    const world = reuse ? current.world : createWorld(config.seed, config.curriculum, generatedChunks);
    const nav = reuse ? current.nav : createNavGraph(world);
    if (!world.cellAt(data.pose)) throw new TypeError('Snapshot pose is outside the generated world');
    this.#episode = {...episode, config, world, nav};
    this.#pending = config;
    this.#inspectCache = null;
  }

  loadState(snapshot, options = {}) {
    this.#restore(snapshot);
    this.#traceInitial = this.saveState();
    this.#traceSteps = [];
    this.#replay = null;
    return this.#result(options);
  }

  exportTrace(format) {
    this.#active();
    const trace = clone({config: this.#traceInitial.config, initial: this.#traceInitial, steps: this.#traceSteps});
    return format ? encodeTrace(trace, format) : trace;
  }

  replay(input, count, options = {}) {
    if (!this.#replay || this.#replay.input !== input) {
      const trace = clone(parseTrace(input));
      if (canonicalJSON(trace.config) !== canonicalJSON(trace.initial.config)) throw new TypeError('Trace configuration does not match the initial snapshot');
      this.#replay = {input, trace, cursor: -1};
    }
    const replay = this.#replay;
    const {trace} = replay;
    const end = count ?? trace.steps.length;
    if (!Number.isInteger(end) || end < 0 || end > trace.steps.length) throw new RangeError('Replay step index is outside the trace');
    if (replay.cursor < 0 || replay.cursor > end) {
      this.#restore(trace.initial);
      this.#traceInitial = this.saveState();
      this.#traceSteps = [];
      replay.cursor = 0;
    }
    for (; replay.cursor < end; replay.cursor++) this.#advance(trace.steps[replay.cursor].action, {observe: false, realtime: true});
    return this.#result(options);
  }

  verifyTrace(input = this.exportTrace()) {
    try {
      const trace = parseTrace(input);
      if (canonicalJSON(trace.config) !== canonicalJSON(trace.initial.config)) return {ok: false, step_index: 0, reason: 'config_mismatch'};
      const fork = new WFCSpatialEnv(trace.config);
      if (trace.initial.stepIndex === 0) {
        fork.reset({}, {observe: false});
        if (canonicalJSON(trace.initial) !== canonicalJSON(fork.saveState())) return {ok: false, step_index: 0, reason: 'initial_mismatch'};
      } else fork.loadState(trace.initial, {observe: false});
      for (let i = 0; i < trace.steps.length; i++) {
        fork.#advance(trace.steps[i].action, {observe: false, realtime: true});
        if (canonicalJSON(trace.steps[i]) !== canonicalJSON(fork.#traceSteps[i])) return {ok: false,
          step_index: trace.initial.stepIndex + i + 1, reason: 'step_mismatch'};
      }
      return {ok: true, steps: trace.steps.length, trusted_origin: trace.initial.stepIndex === 0};
    } catch (error) { return {ok: false, reason: 'invalid_trace', message: error.message}; }
  }

  inspect() {
    const {world, nav, task, state, pose, telemetry, config} = this.#active();
    if (this.#inspectCache?.world !== world || this.#inspectCache.revision !== world.revision) {
      const cells = [...world.cells.values()].map(({id, gx, gz, x, y, z, floor, kind, neighbors}) =>
        ({id, gx, gz, x, y, z, floor, type: kind, neighbors: [...neighbors]}));
      this.#inspectCache = {world, revision: world.revision, cells};
    }
    const targets = navigationTargets(task, state);
    const path = targets.length ? nav.route(pose, targets.slice(0, 1))?.waypoints ?? [] : [];
    return clone({cells: this.#inspectCache.cells, pose, visited: state.visits ?? {}, path, telemetry,
      fov: config.curriculum.sensor.fov, phase: state.phase ?? null, traceLength: this.#traceSteps.length});
  }
}

export function createEnv(config) { return new WFCSpatialEnv(config); }

import { installAPI } from '../gym/api.js';
import { CHANNELS, DEFAULT_CONFIG, DEFAULT_CURRICULUM, normalizeConfig } from '../gym/contract.js';
import { REWARD_PRESETS } from '../gym/reward.js';
import { createCopyFeedback } from '../../../tools/shared/copy-feedback.mjs';
import { $, angleName, format, msg, t } from './i18n.js';
import { humanControls } from './human-controls.js';
import { telemetryPanel } from './telemetry-panel.js';
import { replayUI } from './replay-ui.js';

const noReadback = Object.freeze({ observe: false });
const humanStep = Object.freeze({ observe: false, realtime: true });
const trainerInterval = 100;

const makePreset = (grid, topology, geometry, visual) => ({
  ...DEFAULT_CURRICULUM, grid,
  topology: { ...DEFAULT_CURRICULUM.topology, ...topology },
  geometry: { ...DEFAULT_CURRICULUM.geometry, ...geometry },
  visual: { ...DEFAULT_CURRICULUM.visual, ...visual },
});
function presets() {
  return {
    bright: makePreset([4, 4, 1], { loop_ratio: .65, dead_end_ratio: .08, atrium_ratio: 0 },
      { occlusion_density: .05, partition_density: .05 }, { aliasing: 0, landmark_density: .7, light_azimuth: 30 }),
    standard: structuredClone(DEFAULT_CURRICULUM),
    white: makePreset([7, 7, 3], { dead_end_ratio: .36, atrium_ratio: .12 },
      { occlusion_density: .65, partition_density: .62 }, { aliasing: 1, landmark_density: .20 }),
    atrium: makePreset([10, 10, 4], { loop_ratio: .58, dead_end_ratio: .46, atrium_ratio: .38, vertical_connectivity: .85 },
      { occlusion_density: .60, partition_density: .65 }, { aliasing: .35, landmark_density: .36 }),
  };
}

const taskOptions = {
  goal_navigation: [['single', 'Single target', '单目标'], ['ordered', 'Ordered targets', '顺序目标'], ['atrium', 'Atrium navigation', '中庭导航']],
  spatial_memory_return: [['return', 'Return', '返回'], ['estimate', 'Estimate', '估计']],
  visual_relocalization: [['estimate', 'Estimate', '估计'], ['return', 'Return', '返回']],
};

function mount(studio) {
  const canvas = $('view');
  const worldPresets = presets();
  const configUI = makeConfigUI(worldPresets);
  const copy = createCopyFeedback({ field: $('copy-text'), status: $('copy-status'), reveal: $('copy-manual'),
    copied: msg('copied'), manual: msg('manual'), clearAfter: 2400 });
  let api, env, ready = false, inLocalCall = 0;
  let frame = null, frameRequest = null, trainerTimer = null;
  let sceneDirty = true, trainerDirty = true, trainerLast = -Infinity;
  let webglFailed = false, screenVisible = true, trainerVisible = true;
  let traceLength = 0, lastPrompt = '', activeConfig = null;
  let phase, angleKey;

  function locally(fn) {
    inLocalCall++;
    try { return fn(); } finally { inLocalCall--; }
  }
  function report(message = '', error) {
    const detail = error instanceof Error ? error.message : '';
    $('studio-error').textContent = detail && !document.documentElement.lang.startsWith('zh') && detail !== message
      ? `${message} ${detail}` : message;
  }
  const terminal = () => !!(frame?.terminated || frame?.truncated);
  const live = () => ready && !replay.active() && !terminal();
  const humanMode = () => $('controller').value === 'human';
  function setPhase(key) {
    if (phase === key) return;
    phase = key;
    $('studio-phase').textContent = msg(key);
  }
  function sync() {
    const playing = replay.active();
    const man = humanMode();
    const ended = terminal();
    $('human-panel').hidden = !man || playing;
    $('human-buttons').disabled = !live() || !man || webglFailed;
    $('beacon').disabled = !frame?.observation?.beacons_remaining;
    $('agent-controls').hidden = man || playing;
    $('agent-controls').querySelector('button').disabled = !live();
    $('answer-controls').hidden = !ready || playing || !frame?.observation?.task_prompt?.answer_format?.startsWith('{');
    $('answer-controls').querySelector('button').disabled = !live();
    $('controller').disabled = playing;
    $('review-run').disabled = !ready || playing || !traceLength;
    $('trace-file').disabled = $('export-json').disabled = $('export-jsonl').disabled = !ready;
    setPhase(!ready ? 'unavailable' : playing ? 'replay' : frame?.truncated ? 'limit' : ended ? 'complete' : 'ready');
  }

  function request() {
    if (!document.hidden && frameRequest === null) frameRequest = requestAnimationFrame(draw);
  }
  function redraw({ immediate = false, view = true } = {}) {
    sceneDirty ||= view;
    trainerDirty = true;
    if (immediate) trainerLast = -Infinity;
    request();
  }
  function draw(now) {
    frameRequest = null;
    if (!ready || document.hidden) return;
    const playback = replay.tick(now);
    const moving = human.tick(now);
    // Physics and API events only invalidate the canvas. One WebGL draw per display frame.
    if (sceneDirty && screenVisible && !webglFailed) {
      sceneDirty = false;
      try {
        env.render(canvas, $('sensor-view').value, Number($('camera-angle').value));
        canvas.hidden = false;
        $('view-message').hidden = true;
      } catch (error) { graphicsError(error); }
    }
    if (trainerDirty && trainerVisible && $('telemetry-panel').open) {
      if (now - trainerLast >= trainerInterval) {
        trainerLast = now;
        trainerDirty = false;
        try { panel.render(env.inspect(), { yawOffset: Number($('camera-angle').value), aspect: canvas.width / canvas.height }); } catch (error) { report(msg('actionError'), error); }
      } else if (trainerTimer === null) {
        trainerTimer = setTimeout(() => { trainerTimer = null; request(); }, trainerInterval - (now - trainerLast));
      }
    }
    if (moving || playback) request();
  }

  function accept(result, change = {}) {
    if (!result?.observation) return;
    frame = result;
    const obs = frame.observation;
    const prompt = obs.task_prompt;
    const text = t(prompt?.text, prompt?.text_zh ?? prompt?.text) ?? '';
    const hint = prompt?.answer_format?.startsWith('{') ? t(`Answer format: ${prompt.answer_format}`, `答案格式：${prompt.answer_format}`) : '';
    if (text !== lastPrompt || change.reset) {
      $('task-prompt').textContent = text;
      $('answer').value = '';
      const questions = $('answer-questions');
      questions.hidden = !prompt?.questions?.length;
      questions.replaceChildren(...(prompt?.questions ?? []).map(question => {
        const item = document.createElement('li');
        item.textContent = t(question.text, question.text_zh ?? question.text);
        return item;
      }));
      lastPrompt = text;
    }
    if ($('answer-hint').textContent !== hint) $('answer-hint').textContent = hint;
    if (change.reset) {
      traceLength = 0;
      panel.reset(result);
      activeConfig = env.config;
      showAngles(activeConfig);
    } else if (change.stepped) {
      traceLength++;
      panel.record(result);
    }
    const scanAngles = obs.multi_cam?.map(image => image.yaw_offset_deg) ??
      result.telemetry?.perception?.views?.map(view => view.yaw_offset_deg) ?? [];
    const renderConfig = change.config ?? activeConfig;
    if (renderConfig) showAngles(renderConfig, scanAngles);
    if (terminal()) human.clear({ release: true });
    sync();
    redraw({ immediate: change.reset || terminal() || change.immediate });
  }
  function step(input, opts = noReadback, failure = 'actionError') {
    if (!live()) return;
    try {
      const result = locally(() => api.step(input, opts));
      accept(result, { stepped: true });
      if ($('studio-error').textContent) report();
    } catch (error) {
      human.clear({ release: true });
      report(msg(failure), error);
    }
  }
  function showAngles(config, scan = []) {
    const angles = [...new Set([0, ...config.camera_angles, ...scan])];
    const key = angles.join(',');
    if (angleKey === key) return;
    angleKey = key;
    const control = $('camera-angle'), value = control.value;
    control.replaceChildren(...angles.map(angle => new Option(angleName(angle), String(angle))));
    control.value = angles.includes(Number(value)) ? value : '0';
  }

  const panel = telemetryPanel(studio, () => redraw({ immediate: true, view: false }));
  const human = humanControls({ canvas, lockButton: $('pointer-lock'), crosshair: $('crosshair'),
    moveButtons: [...studio.querySelectorAll('[data-move]')], enabled: () => live() && humanMode() && !webglFailed,
    wake: request, advance: action => step(action, humanStep), command: action => step(action), report });
  let replay;
  function boot() {
    const controller = installAPI({ canvas, config: configUI.value() });
    ({ api, env } = controller);
    replay = replayUI({ api, locally, request, ready: () => ready, onChange: sync, report,
      update(trace, cursor, result) {
        human.clear({ release: true });
        panel.replay(trace, cursor, result);
        accept(result, {config: trace.config});
      },
      finish({ trace, cursor, result }, takeOver) {
        activeConfig = env.config;
        showAngles(activeConfig);
        panel.replay(trace, cursor, result);
        traceLength = cursor;
        if (takeOver) {
          $('controller').value = 'human';
          configUI.set(activeConfig);
        }
        accept(result, { immediate: true });
        if (takeOver && !canvas.hidden) canvas.focus(); else $('review-run').focus();
      },
    });
    const initial = locally(() => api.reset({}, noReadback));
    ready = true;
    $('view-tools').disabled = $('config-tools').disabled = false;
    accept(initial, { reset: true });
    api.subscribe(({ type, result }) => {
      if (!ready || inLocalCall) return;
      if (type === 'configure' || type === 'config') { configUI.set(result); return; }
      const leftReplay = replay.active();
      if (leftReplay) replay.clear(msg('external'));
      if (type === 'step' && !leftReplay) accept(result, { stepped: true });
      else if (type === 'reset' || type === 'load') {
        human.clear({ release: true });
        accept(result, { reset: true });
        configUI.set(activeConfig);
      } else if (type === 'replay' || (type === 'step' && leftReplay)) {
        const trace = api.exportTrace();
        traceLength = trace.steps.length;
        activeConfig = env.config;
        configUI.set(activeConfig);
        showAngles(activeConfig);
        panel.replay(trace, traceLength, result);
        accept(result, { immediate: true });
      }
    });
  }

  function graphicsError(error) {
    webglFailed = true;
    human.clear({ release: true });
    canvas.hidden = true;
    $('view-message').hidden = false;
    $('view-message').textContent = msg('graphicsError');
    if (error) console.warn('WFC-Spatial canvas:', error);
    sync();
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); graphicsError(); });
  canvas.addEventListener('webglcontextrestored', () => {
    env.releaseRenderer?.(canvas);
    webglFailed = false;
    sync(); redraw({ immediate: true });
  });
  $('controller').addEventListener('change', () => { human.clear({ release: true }); report(); sync(); });
  for (const id of ['sensor-view', 'camera-angle']) $(id).addEventListener('change', () => {
    sceneDirty = true; request();
  });
  $('beacon').addEventListener('click', () => step({ type: 'PLACE_BEACON' }));
  $('stop').addEventListener('click', () => step({ type: 'STOP' }));
  for (const [form, field, kind] of [['agent-controls', 'agent-action', 'actionError'], ['answer-controls', 'answer', 'answerError']]) {
    $(form).addEventListener('submit', event => {
      event.preventDefault();
      let value;
      try { value = JSON.parse($(field).value); }
      catch { report(msg('invalidJSON')); $(field).focus(); return; }
      if (field === 'answer') {
        if (!value || Array.isArray(value) || typeof value !== 'object') { report(msg('jsonObject')); $(field).focus(); return; }
        step({ type: 'SUBMIT', answer: value }, noReadback, kind);
      } else step(value, noReadback, kind);
    });
  }
  $('telemetry-panel').addEventListener('toggle', () => { if ($('telemetry-panel').open) redraw({ immediate: true, view: false }); });

  function reset(config) {
    human.clear({ release: true });
    const result = locally(() => { api.configure(config); return api.reset({}, noReadback); });
    if (replay.active()) replay.clear();
    report();
    accept(result, { reset: true });
    configUI.set(activeConfig);
  }
  $('setup').addEventListener('submit', event => {
    event.preventDefault();
    if (!ready) return;
    try { reset(configUI.value()); } catch (error) { report(msg('configError'), error); }
  });
  $('reset-run').addEventListener('click', () => {
    if (!ready) return;
    try { reset(activeConfig); } catch (error) { report(msg('configError'), error); }
  });
  $('setup').addEventListener('input', () => copy.reset());
  for (const button of studio.querySelectorAll('[data-copy]')) button.addEventListener('click', () => {
    if (!$('setup').reportValidity()) return;
    try { void copy.copy(configSnippet(button.dataset.copy, configUI.value())); }
    catch (error) { report(msg('configError'), error); }
  });

  function visibility(target, change) {
    if ('oncontentvisibilityautostatechange' in target) {
      target.addEventListener('contentvisibilityautostatechange', event => change(!event.skipped));
    } else if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => change(entry.isIntersecting), { rootMargin: '160px' }).observe(target);
    }
  }
  visibility($('screen'), visible => { screenVisible = visible; if (visible) request(); });
  visibility($('telemetry-body'), visible => { trainerVisible = visible; if (visible) request(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (frameRequest !== null) cancelAnimationFrame(frameRequest);
      frameRequest = null;
      if (trainerTimer !== null) clearTimeout(trainerTimer);
      trainerTimer = null;
    } else redraw();
  });
  for (const name of ['(prefers-color-scheme: dark)', '(forced-colors: active)']) {
    matchMedia(name).addEventListener('change', () => redraw({ view: false, immediate: true }));
  }
  new MutationObserver(() => redraw({ view: false, immediate: true })).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

  try { boot(); }
  catch (error) {
    ready = false;
    setPhase('unavailable');
    report(msg('initError'), error);
    $('view-message').textContent = msg('initError');
  }
}

function makeConfigUI(worldPresets) {
  const container = $('curriculum-fields');
  const ranges = [];
  const channels = new Map();
  let base = DEFAULT_CONFIG;
  function section(key) {
    const row = document.createElement('fieldset');
    row.className = 'studio-form studio-sliders';
    const label = document.createElement('legend'); label.textContent = msg(key);
    row.append(label); container.append(row);
    return row;
  }
  function label(key, control) {
    const heading = document.createElement('label');
    control.id = control.name = `c-${key}`;
    heading.htmlFor = control.id;
    heading.textContent = msg(key);
    return heading;
  }
  function select(parent, key, values) {
    const input = document.createElement('select'); input.className = 'kt-field';
    input.append(...values.map(value => new Option(msg(value), value)));
    const wrapper = document.createElement('div'); wrapper.append(label(key, input), input); parent.append(wrapper);
    return input;
  }
  function range(parent, key, path, min, max, step = 'any') {
    const wrapper = document.createElement('div'); wrapper.className = 'studio-slider';
    const head = document.createElement('div'); head.className = 'studio-row';
    const control = document.createElement('input'); control.type = 'range';
    control.min = min; control.max = max; control.step = step;
    const value = document.createElement('span'); value.setAttribute('aria-hidden', 'true');
    head.append(label(key, control), value); wrapper.append(head, control); parent.append(wrapper);
    function update() { value.textContent = format(control.valueAsNumber, 3); }
    control.addEventListener('input', () => { update(); $('preset').value = 'custom'; });
    ranges.push({ control, path, update });
  }
  const grid = section('grid');
  range(grid, 'gridWidth', ['grid', 0], 3, 24, 1);
  range(grid, 'gridDepth', ['grid', 1], 3, 24, 1);
  range(grid, 'gridFloors', ['grid', 2], 1, 8, 1);
  const extent = select(grid, 'extent', ['bounded', 'unbounded']);
  extent.addEventListener('change', () => { $('preset').value = 'custom'; });

  const topology = section('topology');
  for (const [key, schema, cap] of [['loop', 'loop_ratio', 1], ['deadEnds', 'dead_end_ratio', 1], ['atrium', 'atrium_ratio', .4], ['vertical', 'vertical_connectivity', 1]]) {
    range(topology, key, ['topology', schema], 0, cap, .01);
  }
  const geometry = section('geometry');
  range(geometry, 'occlusion', ['geometry', 'occlusion_density'], 0, 1, .01);
  range(geometry, 'partition', ['geometry', 'partition_density'], 0, 1, .01);
  const visual = section('visual');
  range(visual, 'aliasing', ['visual', 'aliasing'], 0, 1, .01);
  range(visual, 'landmark', ['visual', 'landmark_density'], 0, 1, .01);
  range(visual, 'light', ['visual', 'light_azimuth'], 0, 360, 1);
  const sensors = section('sensor');
  range(sensors, 'resolutionWidth', ['sensor', 'res', 0], 16, 1280, 1);
  range(sensors, 'resolutionHeight', ['sensor', 'res', 1], 16, 1280, 1);
  range(sensors, 'fov', ['sensor', 'fov'], 30, 120, 1);
  range(sensors, 'noise', ['sensor', 'noise_std'], 0, 1, .01);
  const channelSection = section('channels');
  const channelList = document.createElement('div'); channelList.className = 'studio-row studio-checks';
  channelSection.append(channelList);
  for (const channel of CHANNELS) {
    const input = document.createElement('input'); input.type = 'checkbox'; input.value = channel;
    const row = document.createElement('div'); row.append(input, label(channel, input)); channelList.append(row);
    channels.set(channel, input);
  }
  const angles = document.createElement('input'); angles.type = 'text'; angles.className = 'kt-field'; angles.required = true;
  const hint = document.createElement('p'); hint.id = 'camera-hint'; hint.className = 'studio-hint'; hint.textContent = msg('cameraHint');
  angles.setAttribute('aria-describedby', hint.id);
  channelSection.append(label('cameraAngles', angles), hint, angles);
  const odometry = select(channelSection, 'odometry', ['none', 'perfect', 'noisy']);

  const behavior = section('behavior');
  const beaconLimit = document.createElement('input'); beaconLimit.type = 'number'; beaconLimit.min = 0; beaconLimit.max = 64;
  beaconLimit.step = 1; beaconLimit.required = true; beaconLimit.className = 'kt-field';
  const slide = document.createElement('input'); slide.type = 'checkbox';
  const slideRow = document.createElement('div'); slideRow.className = 'studio-inline'; slideRow.append(slide, label('slide', slide));
  behavior.append(label('maxBeacons', beaconLimit), beaconLimit, slideRow);

  const reward = $('reward-preset');
  reward.replaceChildren(...Object.keys(REWARD_PRESETS).map(key => new Option(msg(key), key)));
  function showOptions(task, mode = '') {
    const options = taskOptions[task] ?? [];
    $('task-options').replaceChildren(new Option(msg('defaultMode'), ''), ...options.map(([value, en, cn]) => new Option(t(en, cn), value)));
    $('task-options').value = mode;
    $('task-options-field').hidden = !options.length;
  }
  $('task').addEventListener('change', () => showOptions($('task').value));
  function setCurriculum(curriculum) {
    for (const { control, path, update } of ranges) {
      control.value = String(path.reduce((value, key) => value[key], curriculum));
      update();
    }
    extent.value = curriculum.extent;
    $('preset').value = Object.keys(worldPresets).find(key => JSON.stringify(worldPresets[key]) === JSON.stringify(curriculum)) ?? 'custom';
  }
  $('preset').addEventListener('change', () => {
    const selected = $('preset').value;
    if (selected !== 'custom') setCurriculum(worldPresets[selected]);
  });
  $('random-seed').addEventListener('click', () => {
    const [high, low] = crypto.getRandomValues(new Uint32Array(2));
    $('seed').value = String((BigInt(high) << 32n) | BigInt(low));
    $('seed').dispatchEvent(new Event('input', { bubbles: true }));
  });
  function set(config) {
    base = config;
    for (const [id, key] of [['task', 'task'], ['seed', 'seed'], ['action-mode', 'action_mode'], ['budget', 'budget'], ['reward-preset', 'reward_spec']]) $(id).value = String(config[key]);
    showOptions(config.task, config.task_options?.mode);
    for (const [key, input] of channels) input.checked = config.channels.includes(key);
    angles.value = config.camera_angles.join(', ');
    odometry.value = config.odometry;
    beaconLimit.value = String(config.max_beacons); slide.checked = config.slide;
    setCurriculum(config.curriculum);
  }
  function value() {
    const curriculum = structuredClone(base.curriculum);
    curriculum.extent = extent.value;
    for (const { control, path } of ranges) {
      const parent = path.slice(0, -1).reduce((value, key) => value[key], curriculum);
      parent[path.at(-1)] = control.valueAsNumber;
    }
    const selectedTaskMode = $('task-options').value;
    const selectedReward = reward.value;
    const camera_angles = angles.value.split(',').map(part => part.trim() ? Number(part) : NaN);
    return normalizeConfig({ ...base,
      task: $('task').value, task_options: selectedTaskMode ? { mode: selectedTaskMode } : {},
      seed: $('seed').value, budget: $('budget').valueAsNumber, action_mode: $('action-mode').value,
      curriculum, channels: [...channels].filter(([, input]) => input.checked).map(([key]) => key), camera_angles,
      max_beacons: beaconLimit.valueAsNumber, slide: slide.checked, odometry: odometry.value,
      reward_spec: selectedReward, reward_weights: selectedReward === base.reward_spec ? base.reward_weights : {},
    });
  }
  set(normalizeConfig({ ...DEFAULT_CONFIG, budget: 36000, seed: '42' }));
  return { set, value };
}

function configSnippet(formatName, config) {
  if (formatName === 'json') return JSON.stringify(config, null, 2);
  const runner = new URL('../runner.html', import.meta.url).href;
  if (formatName === 'playwright') return `import { chromium } from 'playwright';

const config = ${JSON.stringify(config, null, 2)};
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(${JSON.stringify(runner)});
  await page.waitForFunction(() => window.WFCSpatialGym);
  const initial = await page.evaluate(config => {
    window.WFCSpatialGym.configure(config);
    return window.WFCSpatialGym.reset({}, { observe: false });
  }, config);
  console.log(initial.observation.task_prompt);
} finally {
  await browser.close();
}`;
  return `import json
from wfc_spatial_gym import WFCSpatialGym  # put the helper next to this script

config = json.loads(${JSON.stringify(JSON.stringify(config))})
with WFCSpatialGym(${JSON.stringify(runner)}, config=config) as env:
    observation, info = env.reset()
    print(observation["task_prompt"])`;
}

const root = $('gym-studio');
if (root) mount(root);

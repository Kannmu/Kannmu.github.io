import {loadVersion} from './versions.js';
import {createAgent, publishAgent} from './v2/api.js';
import {bootAutomation} from './automation.js';
import {humanControls, commands} from './human-controls.js';
import {mountReplay} from './replay-ui.js';
import {actionNames, option, t, taskName} from './ui-text.js';
import {createCopyFeedback} from '../../tools/shared/copy-feedback.mjs';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const camera = $('view');
if (document.documentElement.classList.contains('headless')) {
  try { await bootAutomation(camera, query); camera.hidden = false; $('camera-loading').hidden = true; }
  catch (error) { $('errors').textContent = error.message; }
} else {
  await mount();
}

async function mount() {
  const form = $('setup');
  const turns = t('AI turn per action', 'AI 每步转向角度');
  const stage = $('moves');
  const submitter = form.querySelector('button[type="submit"]');
  const agentCamera = camera.cloneNode(false);
  agentCamera.id = 'agent-view';
  agentCamera.setAttribute('aria-label', t('Fixed-step camera', '固定步进视角'));
  let engine, drive, automation, human, activeConfig, cameraInfo;
  let original = {};
  let mode = query.get('mode') === 'agent' ? 'agent' : 'human';
  let ready = false, missingGL = false, finished = true, busy = false, epoch = 0;
  let answerReader = () => JSON.parse($('answer').value);
  let answerHasValue = () => Boolean($('answer').value.trim());

  function errorText(error) {
    return typeof error === 'string' ? error : t(String(error.message ?? error), '操作未完成：请核对设置、答案或轨迹后再试。');
  }
  function showError(error) { $('errors').textContent = errorText(error); }
  async function guard(fn) {
    if (busy) return;
    busy = true;
    $('errors').textContent = '';
    try { await fn(); } catch (error) { showError(error); } finally { busy = false; }
  }
  const review = mountReplay(guard);
  const copy = createCopyFeedback({field: $('manual'), status: $('copied'), copied: t('Copied.', '已复制。'), manual: t('Select and copy the text.', '请选择并复制。')});

  function fallBack() {
    missingGL = true;
    controls.clear();
    ready = false;
    finished = true;
    $('camera-loading').hidden = true;
    camera.hidden = agentCamera.hidden = true;
    $('webgl-fallback').hidden = false;
    $('prompt').textContent = t('You can still explore an example route below.', '你仍然可以在下方查看一条示例路线。');
    $('setup').querySelectorAll('input, select, button[type="button"]').forEach(el => { el.disabled = true; });
    $('advanced').querySelectorAll('input, select').forEach(el => { el.disabled = true; });
    setControls();
    $('answer-panel').hidden = true;
  }
  const controls = humanControls(camera, {
    active: () => mode === 'human' && ready && !finished && !busy,
    advance: advanceHuman, paint: () => human?.repaint(), reportError: showError
  });
  for (const canvas of [camera, agentCamera]) canvas.addEventListener('webglcontextlost', () => {
    if (canvas === (mode === 'human' ? camera : agentCamera)) fallBack();
  });
  submitter.disabled = true;
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (missingGL) {
      $('webgl-fallback').hidden = false;
      $('example-replay').focus();
    } else if (engine && automation) guard(() => start({focus: true, updateURL: true}));
  });

  const buttons = new Map();
  const keyHints = {MOVE_FORWARD: 'W', MOVE_BACKWARD: 'S', TURN_LEFT: 'A', TURN_RIGHT: 'D', LOOK_UP: 'Q', LOOK_DOWN: 'E'};
  for (const [action, label] of Object.entries(actionNames)) {
    if (action === 'SUBMIT_ANSWER') continue;
    const button = document.createElement('button');
    button.className = 'kt-button'; button.type = 'button'; button.dataset.action = action;
    button.textContent = t(...label);
    if (keyHints[action]) {
      const key = document.createElement('kbd'); key.textContent = keyHints[action];
      key.setAttribute('aria-hidden', 'true'); button.append(' ', key);
    }
    button.addEventListener('click', () => dispatch(action));
    stage.append(button);
    buttons.set(action, button);
  }
  function setControls() {
    for (const [action, button] of buttons) {
      button.disabled = !ready || finished || (action === 'MOVE_BACKWARD' && !activeConfig?.backward);
    }
    $('submit').disabled = !ready || finished;
  }
  setControls();

  function field(key, label, values, parent = $('fields')) {
    const el = document.createElement(values ? 'select' : 'input');
    el.id = `c-${key}`; el.name = key; el.className = 'kt-field';
    if (values) el.append(...values.map(([value, name]) => option(value, name)));
    else { el.type = 'text'; el.inputMode = 'numeric'; el.pattern = '-?[0-9]+'; el.required = true; }
    const heading = document.createElement('label'); heading.htmlFor = el.id; heading.textContent = label;
    const wrap = document.createElement('div'); wrap.append(heading, el); parent.append(wrap);
    return el;
  }
  function setFields(config) {
    for (const key of ['task', 'seed', 'difficulty', 'turn']) $(`c-${key}`).value = config[key];
    $('c-mode').value = mode;
  }
  function pageConfig(action) {
    const task = $('c-task').value, difficulty = $('c-difficulty').value;
    const input = {...original, task, difficulty, seed: $('c-seed').value, turn: Number($('c-turn').value), action};
    if (difficulty !== (original.difficulty ?? 'standard')) for (const key of ['grid', 'budget', 'preset', 'radius']) delete input[key];
    if (task !== (original.task ?? 'nav_goal')) for (const key of ['res', 'fov', 'noise']) delete input[key];
    if (action === 'continuous') {
      delete input.budget;
      Object.assign(input, {obs: ['collision', 'step_index', 'task_prompt'], batch_mode: true, embed_frames: false, backward: true});
    }
    return engine.normalize(input, engine.defs);
  }
  function cameraFacts(config) {
    const grid = config.grid.join('×'), res = config.res.join('×');
    const cap = config.action === 'discrete' ? config.budget : engine.tierDefaults[config.difficulty].budget;
    cameraInfo.textContent = t(`Grid: ${grid}. Camera: ${res} pixels, ${config.fov}° view. Fixed-step limit: ${cap}.`,
      `网格 ${grid}；画面 ${res} 像素，视野 ${config.fov}°。固定步进上限 ${cap} 步。`);
  }
  function shareURL(config, selected = mode) {
    const url = new URL(location.href);
    url.search = engine.toQuery(config);
    if (selected === 'agent') url.searchParams.set('mode', 'agent');
    url.hash = '';
    return url;
  }

  function restoreSurface() {
    camera.hidden = mode !== 'human';
    if (mode === 'agent' && !agentCamera.isConnected) camera.after(agentCamera);
    agentCamera.hidden = mode !== 'agent';
    $('camera-loading').hidden = true;
  }
  async function start({initial, focus = false, updateURL = false} = {}) {
    const config = initial ?? pageConfig(mode === 'human' ? 'continuous' : 'discrete');
    controls.clear();
    const id = ++epoch;
    ready = false;
    const humanMode = mode === 'human';
    review.hide();
    copy.reset();
    let observation;
    if (humanMode) {
      drive ??= engine.renderer(camera);
      human = engine.episode(config, engine.defs, drive, () => camera.toDataURL('image/png'));
      observation = human.initial();
      human.repaint();
    } else {
      await automation.api.configure(config);
      observation = await automation.api.reset();
    }
    if (id !== epoch) return;
    activeConfig = config;
    finished = false;
    ready = true;
    restoreSurface();
    cameraFacts(config);
    onObservation(observation, true);
    setControls();
    if (focus) (humanMode ? camera : agentCamera).focus();
    if (updateURL) history.replaceState(null, '', shareURL(pageConfig('discrete')));
  }
  function showPrompt(prompt) {
    $('prompt').textContent = prompt ? t(prompt.text, prompt.text_zh ?? prompt.text) : t('This episode has no task instructions.', '本轮没有任务提示。');
    prepareAnswer(prompt);
  }
  function onObservation(observation, newRound = false) {
    if (!observation) return;
    if (newRound) showPrompt(observation.task_prompt);
    const counter = mode === 'human' ? t('Free roam', '自由漫游') : observation.step_index === undefined ? '' : `${observation.step_index} / ${activeConfig.budget}`;
    if ($('counter').textContent !== counter) $('counter').textContent = counter;
    const feedback = observation.collision ? t('Passage blocked.', '通道受阻。') : '';
    if ($('feedback').textContent !== feedback) $('feedback').textContent = feedback;
    if (mode === 'agent') renderSensors(observation);
    else if ($('sensors').hasChildNodes()) $('sensors').replaceChildren();
  }
  function renderSensors(observation) {
    const images = [];
    for (const [key, name] of Object.entries({multi_cam: t('Side camera', '侧向画面'), depth: t('Depth', '深度'), normal: t('Surface direction', '表面方向'), semantic: t('Object IDs', '物体编号')})) {
      const urls = observation[key];
      if (!urls) continue;
      for (const [index, url] of (Array.isArray(urls) ? urls : [urls]).entries()) {
        const caption = document.createElement('figcaption');
        caption.textContent = key === 'multi_cam' ? `${name} ${activeConfig.camera_angles[index]}°` : name;
        const image = new Image(); image.alt = caption.textContent; image.src = url;
        const figure = document.createElement('figure');
        if (key === 'depth' || key === 'semantic') {
          const decoded = document.createElement('canvas');
          decoded.setAttribute('aria-label', caption.textContent);
          image.addEventListener('load', () => {
            decoded.width = image.naturalWidth; decoded.height = image.naturalHeight;
            const ctx = decoded.getContext('2d', {willReadFrequently: true});
            if (!ctx) return;
            ctx.drawImage(image, 0, 0);
            const pixels = ctx.getImageData(0, 0, decoded.width, decoded.height), rgba = pixels.data;
            for (let i = 0; i < rgba.length; i += 4) {
              if (key === 'depth') rgba[i] = rgba[i + 1] = rgba[i + 2] = Math.round(255 * Math.sqrt((256 * rgba[i] + rgba[i + 1]) / 65535));
              else {
                const id = rgba[i] + 256 * rgba[i + 1] + 65536 * rgba[i + 2];
                rgba[i] = id ? (71 * id) % 167 + 62 : 0;
                rgba[i + 1] = id ? (43 * id) % 171 + 55 : 0;
                rgba[i + 2] = id ? (113 * id) % 169 + 61 : 0;
              }
            }
            ctx.putImageData(pixels, 0, 0);
          }, {once: true});
          figure.append(decoded, caption);
        } else figure.append(image, caption);
        images.push(figure);
      }
    }
    $('sensors').replaceChildren(...images);
  }
  function prepareAnswer(prompt) {
    const panel = $('answer-panel'), text = $('answer'), hint = $('answer-hint');
    panel.querySelector('#answer-inputs')?.remove();
    text.value = '';
    text.hidden = false;
    for (const label of panel.querySelectorAll('label[for="answer"]')) label.hidden = false;
    const type = activeConfig.task;
    panel.hidden = !['path_integration', 'map_recon', 'perspective_qa'].includes(type);
    hint.textContent = panel.hidden ? '' : prompt?.answer_format ?? '';
    answerReader = () => JSON.parse(text.value);
    answerHasValue = () => Boolean(text.value.trim());
    if (!prompt || panel.hidden) return;
    if (type === 'map_recon') {
      const example = document.createElement('code'); example.textContent = prompt.answer_format;
      hint.replaceChildren(t('Use the starting room as (0, 0, 0). List each room and each pair of rooms joined by a passage. Use metres. ',
        '把起点记作 (0, 0, 0)。用米记录走过的房间，再把相连的两个房间写成一条通道。'), ' ', example);
    }
    const inputs = document.createElement('div'); inputs.id = 'answer-inputs';
    const make = (name, label, config) => {
      const input = document.createElement(config.choices ? 'select' : 'input');
      input.className = 'kt-field'; input.id = `answer-${name}`; input.required = true;
      if (config.choices) input.append(option('', t('Choose…', '请选择…')), ...config.choices.map(([value, title]) => option(value, title)));
      else if (config.number) { input.type = 'number'; input.step = 'any'; }
      const heading = document.createElement('label'); heading.htmlFor = input.id; heading.textContent = label;
      const wrap = document.createElement('div'); wrap.append(heading, input); inputs.append(wrap);
      return input;
    };
    if (type === 'path_integration') {
      const relative = [make('x', t('East / west (m)', '东西距离（米）'), {number: true}),
        make('y', t('Up / down (m)', '上下距离（米）'), {number: true}), make('z', t('South / north (m)', '南北距离（米）'), {number: true})];
      const heading = make('heading', t('Direction to start (degrees)', '起点在什么方位（度）'), {number: true});
      heading.min = -360; heading.max = 360;
      answerReader = () => ({vector: relative.map(input => Number(input.value)), heading: Number(heading.value)});
      hint.textContent = t('East, up and south are positive. North is 0°; east is 90°.', '往东、往上、往南填正数。朝北是 0°，往东是 90°。');
    } else if (type === 'perspective_qa' && prompt.questions) {
      const fields = prompt.questions.map((question, index) => {
        const choices = question.type === 'boolean' ? [['true', t('Yes', '是')], ['false', t('No', '否')]] : question.choices?.map(choice => [choice, localChoice(choice)]);
        const input = make(`q${index + 1}`, t(question.text, question.text_zh ?? question.text), {choices, number: question.type === 'integer' || question.type === 'number'});
        input.required = false;
        if (question.type === 'integer') input.step = 1;
        if (!choices && question.type === 'string') input.placeholder = t('Direction in English, e.g. left', '填左、右、前或后');
        return [question, input];
      });
      const directions = {'左': 'left', '左边': 'left', '右': 'right', '右边': 'right', '前': 'ahead', '前方': 'ahead', '后': 'behind', '后方': 'behind'};
      answerReader = () => ({answers: Object.fromEntries(fields.filter(([, input]) => input.value.trim()).map(([question, input]) => {
        const value = input.value.trim().toLowerCase();
        return [question.id, question.type === 'boolean' ? value === 'true' : input.type === 'number' ? Number(value) : directions[value] ?? value];
      }))});
      hint.textContent = t('Answer as many as you can. Each question earns its own points.', '能答几题就填几题，每小题单独计分。');
    }
    if (!inputs.hasChildNodes()) return;
    text.before(inputs);
    text.hidden = true;
    for (const label of panel.querySelectorAll('label[for="answer"]')) label.hidden = true;
    answerHasValue = () => [...inputs.querySelectorAll('input,select')].every(input => input.reportValidity());
  }
  function localChoice(choice) {
    const labels = {above: '上方', below: '下方', level: '同层', left: '左边', right: '右边', ahead: '前方', behind: '后方', yes: '是', no: '否', visible: '看得见', occluded: '被挡住'};
    return t(choice, labels[choice] ?? choice);
  }
  async function advanceHuman(action) {
    if (!human || finished) return;
    const session = human;
    const result = await session.step(action);
    if (session !== human || mode !== 'human') return;
    onObservation(result.observation);
    if (result.done) {
      finished = true;
      controls.clear();
      human.repaint();
      setControls();
      $('answer-panel').hidden = true;
      await review.show(await session.exportTrace());
    }
  }
  function dispatch(action) {
    if (!ready || finished || (action === 'MOVE_BACKWARD' && !activeConfig?.backward)) return;
    if (mode === 'human' && action !== 'STOP') controls.tap(action);
    else guard(() => mode === 'human' ? advanceHuman(action) : automation.api.step(action));
  }
  function submitAnswer() {
    if (!ready || finished || $('answer-panel').hidden || !answerHasValue()) return;
    controls.clear();
    guard(() => {
      const answer = answerReader();
      return mode === 'human' ? advanceHuman({type: 'SUBMIT_ANSWER', answer}) : automation.api.submit(answer);
    });
  }
  $('submit').addEventListener('click', submitAnswer);
  const interactive = 'input,textarea,button,select,a,summary,[contenteditable],[tabindex]';
  document.addEventListener('keydown', event => {
    if (!ready || finished || busy || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase(), action = commands[key];
    const surface = mode === 'human' ? camera : agentCamera;
    if (!action || (event.target !== surface && (event.target.closest(interactive) || key.startsWith('arrow') || key === 'enter'))) return;
    event.preventDefault();
    if (event.repeat) return;
    if (mode === 'human' && action !== 'STOP') controls.press(key, action, event.timeStamp);
    else dispatch(action);
  });
  document.addEventListener('keyup', event => controls.release(event.key.toLowerCase(), event.timeStamp));
  document.addEventListener('focusin', event => { if (event.target !== camera && event.target.closest(interactive)) controls.clear(); });

  try {
    engine = await loadVersion('2.0');
    let defaultConfig;
    try {
      original = engine.fromQuery(query, engine.defs);
      if (original.v === '1.0') {
        showError(t('WFC-Spatial 1.0 is archived. This page runs 2.0.', 'WFC-Spatial 1.0 已存档。此页面运行 2.0。'));
        original = {};
      }
      defaultConfig = engine.normalize({...original, action: 'discrete'}, engine.defs);
    } catch (error) {
      showError(error);
      original = {};
      defaultConfig = engine.normalize({}, engine.defs);
    }
    field('task', t('Task', '任务'), engine.defs.config.properties.task.enum.map(task => [task, taskName(task)]));
    field('difficulty', t('Difficulty', '难度'), [['easy', t('Easy', '入门')], ['standard', t('Standard', '标准')], ['hard', t('Hard: all white', '高难素白')]]);
    field('seed', t('Seed', '种子'));
    field('mode', t('Controls', '控制方式'), [['human', t('Free roam', '自由漫游')], ['agent', t('AI fixed steps', 'AI 固定步进')]], $('advanced'));
    field('turn', turns, [[90, '90°'], [45, '45°']], $('advanced'));
    cameraInfo = document.createElement('p'); $('advanced').append(cameraInfo);
    setFields(defaultConfig);
    cameraFacts(defaultConfig);
    automation = createAgent(agentCamera, engine, defaultConfig);
    automation.subscribe(info => {
      if (mode !== 'agent' || !ready || missingGL) return;
      if (info.config) {
        epoch++;
        activeConfig = info.config;
        setFields(activeConfig);
        cameraFacts(activeConfig);
        finished = false;
        review.hide();
      }
      if (info.observation) onObservation(info.observation, Boolean(info.config));
      if (info.done && !finished) {
        finished = true;
        $('answer-panel').hidden = true;
        if (!activeConfig.batch_mode) {
          const id = epoch;
          automation.api.exportTrace().then(trace => { if (epoch === id) return review.show(trace); }).catch(showError);
        }
      }
      setControls();
    });
    $('c-mode').addEventListener('change', () => guard(async () => {
      if (missingGL) return;
      ready = false;
      mode = $('c-mode').value;
      await start({updateURL: true});
    }));
    $('c-turn').addEventListener('change', () => {
      if (mode === 'agent') guard(() => start({updateURL: true}));
    });
    $('random').addEventListener('click', () => { $('c-seed').value = String(crypto.getRandomValues(new Uint32Array(1))[0]); });
    $('url').addEventListener('click', () => guard(() => copy.copy(shareURL(pageConfig('discrete')).href)));
    $('pw').addEventListener('click', () => guard(() => {
      const url = new URL('./runner.html', import.meta.url);
      url.search = engine.toQuery(pageConfig('discrete'));
      url.searchParams.set('headless', '1');
      return copy.copy(`await page.goto(${JSON.stringify(url.href)});\nawait page.waitForFunction(() => window.KannmuBench?.wfcSpatial);\nconst first = await page.evaluate(() => KannmuBench.wfcSpatial.observe());`);
    }));
    $('mcp').addEventListener('click', () => guard(() => copy.copy(JSON.stringify({name: 'wfc_spatial_init', arguments: {config: pageConfig('discrete')}}, null, 2))));
    try {
      await start({initial: mode === 'agent' ? defaultConfig : pageConfig('continuous')});
    } catch (error) {
      if (!/webgl2|required|shader/i.test(error.message)) throw error;
      fallBack();
    }
    if (!missingGL) publishAgent(automation, engine.defs);
  } catch (error) {
    showError(error);
  } finally { submitter.disabled = false; }
}

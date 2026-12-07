import {loadVersion} from './versions.js';
import {verifyTrace, traceRecords, compactTrace} from './replay.js';
import {t, option, taskName, actionNames, metricItems} from './ui-text.js';
import {downloadFile} from '../../tools/shared/runtime.js';

const $ = id => document.getElementById(id);
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_RECORDS = 100;

export function mountReplay(guard) {
  const history = [];
  const renderers = new Map(), downloads = new Map();
  const originalSurface = $('replay');
  let current;
  function addRecord(trace) {
    history.push(trace);
    $('record').add(option(history.length - 1, `${taskName(trace.config.task)} / ${trace.config.seed}`));
  }
  async function show(trace) { addRecord(trace); await selectRecord(history.length - 1); }
  async function selectRecord(index) {
    const trace = history[index];
    if (!trace) return;
    const {config, evaluation} = trace;
    const engine = await loadVersion(config.v);
    const world = engine.replayWorld?.(config, trace) ?? engine.world(config);
    world.light = engine.hash(`${config.seed}|light`) % 360;
    for (const n of trace.nodes) {
      const local = world.ensure(n.id);
      if (!local) continue;
      local.mark = n.mark !== null;
      if ('feature' in n) local.feature = n.feature;
    }
    $('record').value = index;
    $('compact').checked = !trace.frames;
    $('time').max = trace.steps.length;
    $('time').value = trace.steps.length;
    $('deck').replaceChildren(...Array.from({length: config.grid[2]}, (_, i) => option(i, String(i + 1))));
    $('metrics').replaceChildren(...metricItems(evaluation.metrics, evaluation.reason));
    const decks = new Map();
    for (const n of trace.nodes) {
      const xyz = n.id.split(',').map(Number);
      if (!decks.has(xyz[1])) decks.set(xyz[1], []);
      decks.get(xyz[1]).push({...n, xyz});
    }
    current = {trace, engine, world, decks, route: evaluation.truth.optimal_route.map(id => id.split(',').map(Number))};
    $('review').hidden = false;
    prepareCamera(config.v);
    paint(true);
  }
  function prepareCamera(version) {
    if (!renderers.has(version)) {
      const canvas = renderers.size ? originalSurface.cloneNode(false) : originalSurface;
      if (canvas !== originalSurface) {
        canvas.id = `replay-${version === '1.0' ? 'v1' : 'v2'}`;
        originalSurface.after(canvas);
      }
      let draw;
      try { draw = current.engine.renderer(canvas); } catch { /* The map is a real 2D replay, not an imitation RGB sensor. */ }
      renderers.set(version, {canvas, draw});
      canvas.addEventListener('webglcontextlost', () => {
        renderers.get(version).draw = null;
        if (current?.trace.config.v === version) prepareCamera(version);
      });
    }
    for (const [v, {canvas, draw}] of renderers) canvas.hidden = v !== version || !draw;
    $('replay-unavailable').hidden = Boolean(renderers.get(version).draw);
  }
  function paint(follow) {
    if (!current) return;
    const {trace, engine, world, decks, route} = current;
    const index = Number($('time').value), pose = trace.poses[index];
    const floorOf = p => Number(p.node.split(',')[1]);
    if (follow) $('deck').value = floorOf(pose);
    const floor = Number($('deck').value);
    renderers.get(trace.config.v).draw?.(world, trace.config, pose);
    const step = trace.steps[index - 1], names = actionNames[step?.action.type];
    const action = !step ? t('Start', '起点') : names ? t(...names) : t('Move camera', '移动视角');
    $('decision').textContent = `${index} / ${trace.steps.length} — ${action}${step?.collision ? t(' (blocked)', '（受阻）') : ''}`;
    const ctx = $('map').getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#eeeae2';
    ctx.fillRect(0, 0, 480, 320);
    const nodes = decks.get(floor) ?? [];
    if (!nodes.length) return;
    const xs = nodes.map(n => n.xyz[0]), zs = nodes.map(n => n.xyz[2]);
    const xmin = Math.min(...xs), zmin = Math.min(...zs);
    const scale = Math.min(440 / (Math.max(...xs) - xmin + 1), 280 / (Math.max(...zs) - zmin + 1));
    const pos = (x, z) => [20 + (x - xmin + .5) * scale, 20 + (z - zmin + .5) * scale];
    const p = engine.PITCH;
    function segment(a, b) { ctx.moveTo(...a); ctx.lineTo(...b); }
    function connect(a, b) {
      if (a[1] !== floor && b[1] !== floor) return;
      if (a[1] !== floor) [a, b] = [b, a];
      segment(pos(a[0], a[2]), b[1] === floor ? pos(b[0], b[2]) : pos((a[0] + b[0]) / 2, (a[2] + b[2]) / 2));
    }
    function stroke(color, width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
    ctx.beginPath();
    for (const n of nodes) for (const id of n.links) if (id) connect(n.xyz, id.split(',').map(Number));
    stroke('#9daba6', 3);
    ctx.fillStyle = '#455a54';
    for (const {xyz: [x,,z]} of nodes) { const [mx, mz] = pos(x, z); ctx.fillRect(mx - 2, mz - 2, 4, 4); }
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let j = 1; j < route.length; j++) connect(route[j - 1], route[j]);
    stroke('#88631c', 5);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.fillStyle = '#b84b36';
    for (let j = 1; j <= index; j++) {
      const a = trace.poses[j - 1], b = trace.poses[j];
      connect([a.x / p, floorOf(a), a.z / p], [b.x / p, floorOf(b), b.z / p]);
      if (trace.steps[j - 1].collision && floorOf(b) === floor) {
        const [x, z] = pos(b.x / p, b.z / p);
        ctx.fillRect(x - 3, z - 3, 6, 6);
      }
    }
    stroke('#337984', 2);
    if (floorOf(pose) === floor) {
      const [x, z] = pos(pose.x / p, pose.z / p), yaw = pose.yaw * Math.PI / 180;
      ctx.beginPath(); ctx.arc(x, z, 5, 0, 2 * Math.PI); ctx.fillStyle = '#143d46'; ctx.fill();
      ctx.beginPath(); segment([x, z], [x + 11 * Math.sin(yaw), z - 11 * Math.cos(yaw)]); stroke('#143d46', 2);
    }
  }
  async function load(records) {
    if (records.length > MAX_RECORDS) throw new Error(t('Choose a file with 100 episodes or fewer.', '请选择不超过 100 轮的轨迹文件。'));
    const start = history.length;
    const checked = [];
    for (const input of records) {
      if (input?.config?.v === '1.0') throw new Error(t('WFC-Spatial 1.0 is archived; only 2.0 traces can be replayed.', 'WFC-Spatial 1.0 已存档；此处只能回放 2.0 轨迹。'));
      checked.push(await verifyTrace(input, await loadVersion(input?.config?.v)));
    }
    checked.forEach(addRecord);
    await selectRecord(start);
  }
  async function importFile(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) throw new Error(t('The trace file exceeds 64 MiB.', '轨迹文件超过 64 MiB。'));
    await load(traceRecords(await file.text()));
  }
  async function openPublished(button) {
    const url = new URL(button.dataset.replayUrl, location.href);
    if (url.origin !== location.origin) throw new Error(t('This replay is not on this site.', '此轨迹不在本站。'));
    if (!downloads.has(url.href)) downloads.set(url.href, fetch(url).then(async response => {
      if (!response.ok) throw new Error(t('Could not download the replay.', '无法载入回放。'));
      return traceRecords(await response.text());
    }).catch(error => { downloads.delete(url.href); throw error; }));
    const record = (await downloads.get(url.href))[Number(button.dataset.replayIndex)];
    if (!record) throw new Error(t('Episode not found in this run.', '未在记录中找到这一轮。'));
    await load([record]);
    $('time').focus();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-replay-url]');
    if (button) guard(() => openPublished(button));
  });
  $('time').addEventListener('input', () => paint(true));
  $('deck').addEventListener('change', () => paint(false));
  $('record').addEventListener('change', () => guard(() => selectRecord(Number($('record').value))));
  $('trace-file').addEventListener('change', event => {
    const file = event.target.files[0];
    guard(() => importFile(file));
    event.target.value = '';
  });
  $('drop').addEventListener('dragover', event => event.preventDefault());
  $('drop').addEventListener('drop', event => { event.preventDefault(); guard(() => importFile(event.dataTransfer.files[0])); });
  const portable = trace => $('compact').checked ? compactTrace(trace) : trace;
  $('json').addEventListener('click', () => {
    if (current) downloadFile(JSON.stringify(portable(current.trace)), `wfc-${current.trace.config.seed}.json`, 'application/json');
  });
  $('jsonl').addEventListener('click', () => {
    if (history.length) downloadFile(history.map(trace => JSON.stringify(portable(trace))).join('\n') + '\n', 'wfc-session.jsonl', 'application/x-ndjson');
  });
  return {show, hide() { $('review').hidden = true; }};
}

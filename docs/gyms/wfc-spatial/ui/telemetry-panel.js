import { $, floorName, format, msg, t } from './i18n.js';

const sampleCount = 240;
const series = [
  { key: 'reward', dash: [], unit: '' },
  { key: 'progress', dash: [7, 4], unit: ' m' },
  { key: 'exploration', dash: [2, 4], unit: ' m²' },
  { key: 'collision', dash: [9, 3, 2, 3], unit: '' },
];
const metricLabels = ['steps', 'reward', 'totalReward', 'distance', 'traveled', 'coverage', 'collisions'];
const number = (...values) => values.find(Number.isFinite);
const nested = (telemetry, key, member) => telemetry?.[key]?.[member] ?? telemetry?.[`${key}.${member}`];

function sample(result, step, total) {
  const data = result?.telemetry;
  const breakdown = data?.reward_breakdown ?? {};
  return {
    step,
    total,
    reward: number(result?.reward, nested(data, 'reward', 'total')),
    progress: number(breakdown['navigation.geodesic_delta_m'], breakdown.navigation?.geodesic_delta_m),
    exploration: number(breakdown['exploration.new_area_m2'], breakdown.exploration?.new_area_m2),
    collision: number(breakdown['kinematics.collided'], 0),
  };
}

export function telemetryPanel(root, wake) {
  const graphCanvas = $('metric-graph'), mapCanvas = $('minimap');
  const graph = graphCanvas.getContext('2d'), map = mapCanvas.getContext('2d');
  const data = [];
  let lastFrame, latest, mapData, count = 0, rewardSum = 0, collisionCount = 0;
  let floorKey;
  const metricValues = new Map();
  const row = series.map(({ key, dash, unit }) => ({ key, dash, unit, swatch: root.querySelector(`[data-series="${key}"]`) }));
  for (const key of metricLabels) {
    const group = document.createElement('div');
    const heading = document.createElement('dt');
    const value = document.createElement('dd');
    heading.textContent = msg(key);
    value.textContent = '—';
    metricValues.set(key, value);
    group.append(heading, value);
    $('metrics').append(group);
  }
  $('map-floor').addEventListener('change', wake);
  $('telemetry-panel').querySelectorAll('details').forEach(el => el.addEventListener('toggle', () => { if (el.open) wake(); }));

  function record(result) {
    count++;
    if (nested(result?.telemetry, 'kinematics', 'collided')) collisionCount++;
    rewardSum += Number.isFinite(result?.reward) ? result.reward : 0;
    const point = sample(result, count, rewardSum);
    if (data.length === sampleCount) data.shift();
    data.push(point);
    latest = point;
    lastFrame = result;
  }
  function reset(result) {
    data.length = 0;
    count = rewardSum = 0;
    collisionCount = 0;
    latest = undefined;
    lastFrame = result;
    $('map-floor').value = 'auto';
  }
  function replay(trace, index, result) {
    reset(result);
    count = index;
    for (let i = 0; i < index; i++) {
      rewardSum += trace.steps[i].reward || 0;
      if (trace.steps[i].telemetry.kinematics?.collided) collisionCount++;
    }
    let total = rewardSum;
    for (let i = index - 1; i >= Math.max(0, index - sampleCount); i--) {
      data.push(sample(trace.steps[i], i + 1, total));
      total -= trace.steps[i].reward || 0;
    }
    data.reverse();
    latest = data.at(-1);
  }

  function render(snapshot, view = {}) {
    mapData = snapshot;
    const data = mapData?.telemetry ?? lastFrame?.telemetry ?? {};
    const values = {
      steps: format(number(data.step_index, data.step, data.steps, count), 0),
      reward: format(latest?.reward),
      totalReward: format(number(nested(data, 'reward', 'cumulative'), rewardSum)),
      distance: units(number(nested(data, 'navigation', 'geodesic_dist_m'), nested(data, 'navigation', 'geodesic_m'), nested(data, 'navigation', 'distance_m')), ' m'),
      traveled: units(number(nested(data, 'kinematics', 'path_length_total_m'), nested(data, 'kinematics', 'path_length_m')), ' m'),
      coverage: share(number(nested(data, 'exploration', 'coverage'), nested(data, 'exploration', 'coverage_ratio'),
        mapData?.cells?.length ? (nested(data, 'exploration', 'total_unique_cells') ?? 0) / mapData.cells.length : 0)),
      collisions: format(number(nested(data, 'kinematics', 'collision_count'), collisionCount), 0),
    };
    for (const [key, value] of metricValues) if (value.textContent !== values[key]) value.textContent = values[key];
    const json = $('telemetry-json');
    if (json.parentElement.open) json.textContent = JSON.stringify(data, null, 2);
    const assertions = Array.isArray(data.verification) ? data.verification : [];
    const terminal = !!(lastFrame?.terminated || lastFrame?.truncated);
    const panel = $('assertions-panel');
    const list = $('terminal-assertions');
    panel.hidden = !terminal || !assertions.length;
    if (!panel.hidden && panel.open) {
      list.replaceChildren(...assertions.map(assertion => {
        const item = document.createElement('li');
        const expected = assertion.target === undefined ? '' : t(`; target ${literal(assertion.target)}`, `；目标 ${literal(assertion.target)}`);
        const actual = assertion.value === undefined ? '' : t(`; got ${literal(assertion.value)}`, `；实际 ${literal(assertion.value)}`);
        const score = Number.isFinite(assertion.score_0_1) ? t(`; score ${format(assertion.score_0_1)}`, `；得分 ${format(assertion.score_0_1)}`) : '';
        item.textContent = `${msg(assertion.passed ? 'passed' : 'failed')} — ${assertion.id}${expected}${actual}${score}`;
        return item;
      }));
    }
    const style = getComputedStyle(root);
    const palette = {
      text: style.getPropertyValue('--kt-text').trim(), muted: style.getPropertyValue('--kt-muted').trim(),
      line: style.getPropertyValue('--kt-line').trim(), accent: style.getPropertyValue('--kt-accent').trim(),
      paper: style.getPropertyValue('--kt-panel').trim(), forced: matchMedia('(forced-colors: active)').matches,
    };
    if (palette.forced) Object.assign(palette, { text: 'CanvasText', muted: 'CanvasText', line: 'GrayText', accent: 'Highlight', paper: 'Canvas' });
    if (graph) paintGraph(graph, graphCanvas.width, graphCanvas.height, row, latest, dataPoints(), palette);
    if (map) paintMap(map, mapCanvas.width, mapCanvas.height, mapData, palette, $('map-floor'), $('map-summary'), key => {
      const changed = floorKey !== key;
      floorKey = key;
      return changed;
    }, view);
    const table = $('graph-summary');
    if (table.parentElement.open) paintTable(table, dataPoints());
  }
  function dataPoints() { return data; }
  return { record, reset, replay, render };
}

const units = (value, unit) => Number.isFinite(value) ? format(value) + unit : '—';
const share = value => Number.isFinite(value) ? format(100 * value, 1) + '%' : '—';
const literal = value => typeof value === 'number' ? format(value) : JSON.stringify(value);

function paintGraph(ctx, w, h, rows, current, data, palette) {
  ctx.clearRect(0, 0, w, h);
  ctx.font = '13px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const x = 132, end = w - 24, rowH = (h - 22) / rows.length;
  rows.forEach(({ key, dash, unit, swatch }, i) => {
    const top = 7 + i * rowH, bottom = top + rowH - 12;
    const y = top + 8;
    const color = palette.forced ? palette.text : (getComputedStyle(swatch, '::before').borderTopColor || palette.accent);
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.fillText(msg(key), 12, y);
    ctx.fillStyle = palette.muted;
    ctx.fillText(units(current?.[key], unit), 12, y + 18);
    const valid = data.map(point => point[key]).filter(Number.isFinite);
    const low = Math.min(0, ...valid), high = Math.max(0, ...valid);
    const span = high - low || 1;
    const ordinate = value => bottom - ((value - low) / span) * (bottom - top - 4);
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, ordinate(0)); ctx.lineTo(end, ordinate(0)); ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let pen = false, tip;
    data.forEach((point, index) => {
      if (!Number.isFinite(point[key])) { pen = false; return; }
      const px = x + index / Math.max(1, data.length - 1) * (end - x);
      const py = ordinate(point[key]);
      if (pen) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      pen = true;
      tip = [px, py];
    });
    ctx.stroke();
    ctx.setLineDash([]);
    if (tip) { ctx.beginPath(); ctx.arc(...tip, 2.4, 0, Math.PI * 2); ctx.fill(); }
  });
  ctx.fillStyle = palette.muted;
  if (data.length) {
    ctx.fillText(`${msg('steps')} ${data[0].step}`, x, h - 10);
    ctx.textAlign = 'right';
    ctx.fillText(String(data.at(-1).step), end, h - 10);
  } else ctx.fillText(msg('noGraph'), x, h - 10);
}

function paintTable(target, data) {
  if (!data.length) { target.textContent = msg('noGraph'); return; }
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const key of ['steps', ...series.map(series => series.key)]) {
    const cell = document.createElement('th');
    cell.scope = 'col'; cell.textContent = msg(key); head.append(cell);
  }
  const body = table.createTBody();
  for (const point of data.slice(-12).reverse()) {
    const row = body.insertRow(), step = document.createElement('th');
    step.scope = 'row'; step.textContent = String(point.step); row.append(step);
    for (const { key, unit } of series) row.insertCell().textContent = units(point[key], unit);
  }
  target.replaceChildren(table);
}

function paintMap(ctx, w, h, snapshot, palette, select, summary, floorKeyChanged, view) {
  ctx.clearRect(0, 0, w, h);
  const { cells: raw, visited = {}, pose, path = [], fov = 70 } = snapshot ?? {};
  const cells = (raw instanceof Map ? [...raw.values()] : Array.isArray(raw) ? raw : Object.values(raw ?? {}))
    .filter(cell => Number.isFinite(cell.x) && Number.isFinite(cell.z) && Number.isInteger(cell.floor));
  const floors = [...new Set(cells.map(cell => cell.floor))].sort((a, b) => a - b);
  if (floorKeyChanged(floors.join(','))) {
    const old = select.value;
    const follow = select.options[0];
    select.replaceChildren(follow, ...floors.map(floor => new Option(floorName(floor), String(floor))));
    select.value = floors.includes(Number(old)) && old !== 'auto' ? old : 'auto';
  }
  const floor = select.value === 'auto' ? pose?.floor ?? floors[0] : Number(select.value);
  const floorCells = cells.filter(cell => cell.floor === floor);
  if (!floorCells.length) { summary.textContent = msg('noMap'); return; }
  const byID = new Map(cells.map(cell => [cell.id, cell]));
  const coords = floorCells.reduce((bounds, cell) => [Math.min(bounds[0], cell.x), Math.min(bounds[1], cell.z), Math.max(bounds[2], cell.x), Math.max(bounds[3], cell.z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const guide = floorCells.find(cell => Number.isFinite(cell.gx) && Number.isFinite(cell.gz));
  const neighbor = guide && floorCells.find(cell => cell !== guide && Math.abs(cell.gx - guide.gx) + Math.abs(cell.gz - guide.gz) === 1);
  const side = neighbor ? Math.hypot(neighbor.x - guide.x, neighbor.z - guide.z) : 1;
  const spanX = coords[2] - coords[0] + side, spanZ = coords[3] - coords[1] + side;
  const scale = Math.min((w - 30) / spanX, (h - 30) / spanZ);
  const at = point => [(w - spanX * scale) / 2 + (point.x - coords[0] + side / 2) * scale,
    (h - spanZ * scale) / 2 + (point.z - coords[1] + side / 2) * scale];
  const tile = side * scale;
  let seen = 0;
  for (const cell of floorCells) {
    const [x, y] = at(cell);
    const visits = (visited instanceof Map ? visited.get(cell.id) : visited[cell.id]) || 0;
    ctx.fillStyle = palette.paper;
    ctx.fillRect(x - tile / 2 + 1, y - tile / 2 + 1, tile - 2, tile - 2);
    ctx.strokeStyle = palette.line;
    ctx.strokeRect(x - tile / 2 + 1, y - tile / 2 + 1, tile - 2, tile - 2);
    if (visits > 0) {
      seen++;
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = Math.min(.76, .2 + Math.log1p(visits) * .12);
      ctx.fillRect(x - tile / 2 + 1, y - tile / 2 + 1, tile - 2, tile - 2);
      ctx.globalAlpha = 1;
    }
    for (const id of cell.neighbors ?? []) {
      const to = byID.get(id);
      if (!to || to.floor !== floor || id < cell.id) continue;
      const [tx, ty] = at(to);
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = Math.max(1, Math.min(3, scale));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
    }
  }
  ctx.setLineDash([6, 4]); ctx.lineWidth = 2.5; ctx.strokeStyle = palette.text;
  ctx.beginPath();
  let connects = false;
  for (const entry of path) {
    const point = typeof entry === 'string' ? byID.get(entry) : entry;
    if (!point || (point.floor ?? floor) !== floor || !Number.isFinite(point.x) || !Number.isFinite(point.z)) { connects = false; continue; }
    if (connects) ctx.lineTo(...at(point)); else ctx.moveTo(...at(point));
    connects = true;
  }
  ctx.stroke(); ctx.setLineDash([]);
  if (pose?.floor === floor) {
    const [x, y] = at(pose);
    const yaw = ((pose.yaw ?? 0) + (view.yawOffset ?? 0)) * Math.PI / 180 - Math.PI / 2;
    const verticalFov = (fov ?? 70) * Math.PI / 180;
    const half = Math.atan(Math.tan(verticalFov / 2) * Math.max(.01, view.aspect ?? 1));
    const reach = Math.min(54, Math.max(18, tile * .8));
    ctx.fillStyle = ctx.strokeStyle = palette.accent;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, reach, yaw - half, yaw + half); ctx.closePath();
    ctx.globalAlpha = .26; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = palette.paper; ctx.stroke();
  }
  const where = pose?.floor === floor ? t(` Position: x ${format(pose.x)}, z ${format(pose.z)}, yaw ${format(pose.yaw)}°.`, ` 位置：x ${format(pose.x)}、z ${format(pose.z)}，朝向 ${format(pose.yaw)}°。`) : '';
  summary.textContent = t(`${floorName(floor)}: visited ${seen} of ${floorCells.length} cells.${where}`, `${floorName(floor)}：已到访 ${seen} / ${floorCells.length} 格。${where}`);
}

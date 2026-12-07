import { createWorldDiagnostics } from './world-diagnostics.js';
import { auditRay, launchTiming, residentDistricts } from './capture-api.js';
export { createCaptureAPI } from './capture-api.js';

// The full audit UI and solver tables are fetched only when the panel is opened.
const labels = {
  playerCell: ['Player cell', '玩家所在单元'], centerCell: ['Center-ray cell', '中心射线命中单元'],
  playerDistrict: ['Player district', '玩家所在区块'], centerDistrict: ['Sampled district', '取样区块'],
  cell: ['Cell XYZ', '单元 XYZ'], local: ['Local XYZ', '区块内 XYZ'], district: ['District XYZ', '区块 XYZ'],
  resident: ['Residency', '加载状态'], tile: ['Packed tile', '单元编码'], asset: ['Kit module', '构件原型'],
  rotation: ['Rotation', '旋转'], profile: ['Support profile', '支撑轮廓'], variant: ['Variation bits', '变体位'],
  corners: ['Lower / upper corners', '下层／上层角点'], mirror: ['Mirror X', '水平镜像'],
  recipe: ['Analytic recipe', '解析体配方'], kinds: ['Primitive families', '解析体种类'],
  support: ['Support check', '承重检查'], patches: ['Needed / bearing / missing', '所需／已有／缺失承重位'],
  anchors: ['Side anchors', '侧向支点'], faces: ['Six interfaces', '六向接口'], cross: ['cross-district', '跨区块'],
  columnVertex: ['Owner cell', '所属单元'], columnWorld: ['Column center', '柱体中心'],
  columnState: ['Ownership', '归属'], complete: ['Single cell', '单元内完整柱体'],
  'no-column': ['No column', '无柱体'], noColumn: ['No column near the sample.', '取样点附近没有柱体。'],
  shaft: ['Radius / base / top', '半径／柱底／柱顶'], columnDistrict: ['District scan', '区块柱体扫描'],
  columnCount: ['Columns', '柱体总数'], columnCandidates: ['Inspect a column', '选择柱体检查'],
  ray: ['Center-ray readback', '中心射线读回'], rayStatus: ['Result', '结果'], hit: ['Hit', '命中'], miss: ['No hit', '未命中'],
  sampled: ['Center ray sampled.', '已取样中心射线。'], sampleError: ['Center-ray sample unavailable.', '未能取样中心射线。'],
  position: ['Hit position', '命中坐标'], distance: ['Ray distance', '射线距离'], normal: ['World normal', '世界法线'],
  operation: ['Primitive / op index', '解析体／指令索引'], entry: ['After cell entry', '距入单元位置'],
  residual: ['Signed field at hit', '命中点有符号场值'], steps: ['Traversal steps', '射线遍历步数'],
  touched: ['Crossed', '穿过区域'], missingDistrict: ['Missing district', '未加载区块'],
  occupiedCell: ['Occupied cell', '有模块单元'], agreement: ['GPU / CPU tile match', 'GPU／CPU 单元一致性'],
  theme: ['Macro theme', '宏观主题'], checksum: ['Tile checksum', '区块单元校验值'],
  occupancy: ['Filled cells', '单元填充'], layers: ['Filled per layer (bottom up)', '各层填充数（从下到上）'],
  kitDiversity: ['Assets / profiles / poses', '原型／轮廓／放置朝向数'],
  instructionCount: ['Analytic instructions', '解析体指令数'],
  routes: ['Local port graph', '区块内通行口图'], routeNodes: ['Cells / links', '单元／连通边'],
  routeComponents: ['Groups / largest / isolated', '连通组数／最大组／孤立单元'],
  exits: ['Verified / unchecked exits', '已核对／待核对出口'],
  interfaces: ['Interface audit', '接口审计'], invalid: ['Invalid tile words', '无效单元编码'],
  mismatches: ['Local / cross-district mismatches', '区内／跨区块不匹配'],
  unchecked: ['Unchecked boundary faces', '待核对边界面'],
  topology: ['Disagreements / comparisons', '不一致数／已核对数'],
  sharedFaces: ['Shared faces', '共享面'], sharedEdges: ['Shared edges', '共享棱'], sharedCorners: ['Shared vertices', '共享角点'],
  loads: ['Mismatched / unchecked loads', '承重不匹配／待核对'],
  generation: ['Generation', '生成'], observations: ['Entropy observations', '最小熵坍缩'],
  propagations: ['Arc revisions', '弧一致性传播'], backtracks: ['Backtracks / retries', '局部回溯／重解'],
  regions: ['Corner / edge / face / interior solves', '角／棱／面／体求解数'],
  macroMisses: ['Macro cache misses', '宏观求解缓存未命中'], solverHits: ['Solver cache hits', '结构求解缓存命中'],
  timing: ['Build time', '构建用时'], unmeasured: ['Not measured', '未测量'], setup: ['Setup', '初始化'],
  tiles: ['Solve cells', '单元坍缩'], spawn: ['Spawn survey', '出生点勘测'],
  themeLookup: ['Theme lookup', '主题查询'], summary: ['Occupancy summary', '占用摘要'],
  streaming: ['Streaming', '区块流式加载'], backend: ['Generator', '生成方式'],
  worker: ['Workers', '后台线程'], localThread: ['Main thread fallback', '回退到主线程'],
  waiting: ['Waiting to start', '等待派发'], generating: ['Generating', '生成中'],
  install: ['Ready to install', '等待安装'], detail: ['Detailed', '精细'], outline: ['Outline', '轮廓'], skyline: ['Skyline', '天际线'],
  upgrade: ['Waiting for detail', '等待精细数据'], obsolete: ['Obsolete jobs / results', '已过期任务／结果'],
  workerSlots: ['Busy / idle workers', '在忙／空闲线程'], reconciling: ['Residency update', '驻留更新'],
  pending: ['Pending', '待处理'], settled: ['Settled', '已完成'],
  collision: ['Collision pages', '碰撞数据页'], grounded: ['Grounded', '着地'], waitingBand: ['Waiting for band Y', '等待垂直区带 Y'],
  collisionPages: ['Ready / required', '已就绪／所需'], missing: ['Not loaded', '未加载'], outlineOnly: ['Outline only', '仅轮廓'],
  frame: ['Last submitted frame', '最近提交帧'], target: ['Internal resolution', '内部渲染分辨率'],
  giSize: ['Indirect sample grid', '间接光采样分辨率'], quality: ['Adaptive quality tier', '自适应画质档'],
  far: ['Ray limit / certified vista', '射线最远距离／已确认视距'],
  passes: ['Pass order', '渲染通道顺序'], encoding: ['CPU encode', 'CPU 编码'],
  gpu: ['Queue completion', 'GPU 队列完成延迟'], gpuElapsed: ['GPU timestamp span', 'GPU 时间戳耗时'],
  cache: ['Surface cache / active limit', '表面缓存／每帧活跃上限'], memory: ['GPU allocations', 'GPU 资源分配'],
  gbuffer: ['G-buffer', '主表面缓冲'], cacheTable: ['Cache table', '辐射缓存哈希表'], cacheList: ['Cache work buffers', '活跃缓存工作缓冲'],
  buffers: ['Buffers', '缓冲区'], textures: ['Textures', '纹理'], boot: ['From page load', '从页面打开计时'],
  firstDistrict: ['Spawn district ready', '出生区块就绪'], firstSubmit: ['First frame submitted', '首帧已提交'],
  firstGpu: ['First frame completed', '首帧 GPU 完成'],
  air: ['Loaded air', '已加载的空单元'], invalidWord: ['Invalid', '无效'], occupied: ['Loaded module', '已加载的构件'],
  compatible: ['Compatible', '匹配'], mismatch: ['Mismatch', '不匹配'], unverified: ['Unchecked', '待核对'],
  unavailable: ['Unavailable', '无法检查'], walk: ['Walk port', '步行口'], water: ['Water port', '水道口'], wade: ['Wading port', '涉水口'],
  'not-required': ['Not needed', '无需支撑'], north: ['North −Z', '北 −Z'], east: ['East +X', '东 +X'],
  south: ['South +Z', '南 +Z'], west: ['West −X', '西 −X'], up: ['Up +Y', '上 +Y'], down: ['Down −Y', '下 −Y'],
  yes: ['Yes', '是'], no: ['No', '否'],
};

const lang = document.documentElement.lang;
const zh = lang === 'zh-CN';
const label = key => Object.hasOwn(labels, key) ? labels[key][+zh] : key;
const dash = '–';
const integers = new Intl.NumberFormat(lang);
const decimals = new Intl.NumberFormat(lang, { maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 1 });
const count = n => Number.isFinite(n) ? integers.format(n) : dash;
const scalar = n => Number.isFinite(n) ? decimals.format(n) : dash;
const units = (n, unit) => Number.isFinite(n) ? `${scalar(n)} ${unit}` : dash;
const mm = n => n == null ? dash : units(n * 1000, 'mm');
const ms = n => units(n, 'ms');
const mib = n => n == null ? dash : units(n / 2 ** 20, 'MiB');
const xyz = v => (Array.isArray(v) ? v : v && [v.x ?? v.cx, v.y ?? v.cy, v.z ?? v.cz])?.map(scalar).join(', ') ?? dash;
const hex = (n, size = 4) => n == null ? dash : `0x${n.toString(16).padStart(size, '0')}`;
const size = v => v?.map(count).join(' × ') ?? dash;
const sum = (...values) => values.map(count).join(' / ');
const verdict = value => label({ matched: 'compatible', invalid: 'invalidWord' }[value] ?? value);
const yesNo = value => label(value ? 'yes' : 'no');

function element(tag, value) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  return node;
}

function metrics(heading, rows) {
  const list = element('dl');
  list.className = 'diagnostics-metrics';
  for (const [key, value, alert] of rows) {
    const dd = element('dd', value ?? dash);
    dd.toggleAttribute('data-alert', Boolean(alert));
    list.append(element('dt', label(key)), dd);
  }
  return heading ? [element('h2', label(heading)), list] : [list];
}

function rayRows(ray, tileMatch) {
  const crossed = [ray.crossedMissing && label('missingDistrict'), ray.crossedOccupied && label('occupiedCell')].filter(Boolean);
  const rows = [['rayStatus', label(ray.status)], ['distance', units(ray.distance ?? ray.farDistance, 'm')],
    ['steps', count(ray.steps)], ['touched', crossed.join(', ') || dash, ray.crossedMissing]];
  if (ray.status === 'hit') rows.push(['position', `${xyz(ray.position)} m`], ['normal', xyz(ray.normal)],
    ['operation', `${ray.primitive} / ${ray.op}`], ['entry', mm(ray.entryDistance)], ['residual', mm(ray.residual)],
    ['agreement', tileMatch == null ? dash : yesNo(tileMatch), tileMatch === false]);
  return rows;
}

function modelView({ model: item, ray, tileMatch }) {
  const { asset, primitive: shape, support } = item;
  const rows = [['cell', xyz(item.cell)], ['district', xyz(item.district)], ['local', xyz(item.local)],
    ['resident', verdict(item.status)], ['tile', hex(item.packedWord)]];
  if (asset) {
    rows.push(['asset', `${asset.name} #${asset.id}`], ['rotation', `${asset.rotationDegrees}°`],
      ['mirror',yesNo(asset.mirror)], ['faces',asset.faces.join(' / ')],
      ['profile', asset.profile], ['variant', hex(asset.micro, 2)]);
    rows.push(['recipe', `${shape.signature} (${count(shape.instructionCount)})`],
      ['kinds', Object.entries(shape.kindCounts).map(([name, n]) => `${name} ×${n}`).join(', ')],
      [ 'support', `${verdict(support.status)} (${support.profile})`, support.status === 'mismatch']);
    if (support.requiredPatch) rows.push(['patches', [support.requiredPatch, support.bearingPatch, support.missingPatch].map(n => hex(n)).join(' / ')]);
    if (support.anchorFaces.length) rows.push(['anchors', support.anchorFaces.map(f => label(f.direction)).join(', ')]);
  }
  const parts = ray ? metrics('ray', rayRows(ray, tileMatch)) : [];
  parts.push(...metrics(ray?.status === 'hit' ? 'centerCell' : 'playerCell', rows));
  if (item.status === 'occupied') {
    const faces = element('ul');
    faces.className = 'diagnostics-faces';
    for (const face of item.faces) {
      const li = element('li');
      li.append(element('strong', `${label(face.direction)}: `),
        `${face.socket ?? dash} ↔ ${face.neighborSocket ?? dash}; ${verdict(face.status)}${face.connection ? `, ${label(face.connection)}` : ''}${face.crossDistrict ? ` (${label('cross')})` : ''}`);
      faces.append(li);
    }
    parts.push(element('h2', label('faces')), faces);
  }
  return parts;
}

function worldView({ world, ray }) {
  const { district: d, streaming: s, collision: c } = world;
  const a = d.assembly, o = d.occupancy, r = d.routes, q = d.quality, g = d.generation;
  const rows = [['district', xyz(d)], ['resident', verdict(d.status)], ['theme', d.macro], ['checksum', d.checksum]];
  if (o && a) rows.push(['occupancy', `${count(o.occupied)} / ${count(o.total)} (${percent.format(o.fraction)})`],
    ['layers', o.byLayer.map(l => count(l.occupied)).join(' / ')],
    ['kitDiversity', sum(a.distinctAssets, a.distinctProfiles, a.distinctOrientations)],
    ['instructionCount', count(a.primitiveInstructions)]);
  const parts = metrics(ray?.status === 'hit' ? 'centerDistrict' : 'playerDistrict', rows);
  if (r) parts.push(...metrics('routes', [['routeNodes', sum(r.cells, r.links)],
    ['routeComponents', sum(r.components, r.largest, r.isolated)], ['exits', sum(r.verifiedExits, r.unverifiedExits)]]));
  if (q) {
    const {local,boundary}=d.interfaces.topology;
    parts.push(...metrics('interfaces', [['invalid', count(q.invalidWords), q.invalidWords],
      ['mismatches', sum(q.localSocketMismatches, q.crossDistrictSocketMismatches), q.localSocketMismatches + q.crossDistrictSocketMismatches],
      ['unchecked', count(q.unverifiedInterfaces)], ['loads', sum(q.loadMismatches, q.unverifiedLoads), q.loadMismatches]]));
    const joins=[['faces','sharedFaces'],['stairPairs',zh?'楼梯接口':'Stair joints'],['tallPairs',zh?'挑高接口':'Tall bays'],
      ['bridgeAnchors',zh?'桥端支承':'Bridge anchors'],['ledgeGuards',zh?'挑空护栏':'Guarded drops'],
      ['navePairs',zh?'藻井长厅':'Nave joints'],['cisternPairs',zh?'池厅拱层':'Cistern joints'],['gravity',zh?'重力':'Gravity']];
    parts.push(...metrics('topology', joins.map(([key,title])=>{
      const bad=local[key].mismatches+boundary[key].mismatches;
      return [title,sum(bad,local[key].checked+boundary[key].checked),bad];
    })));
  }
  if (g) {
    const t = g.timingMs;
    const measurements = t ? [['timing', ms(t.total)], ...['setup', 'tiles', 'spawn', 'themeLookup', 'summary']
      .filter(key => t[key] !== null).map(key => [key, ms(t[key])])] : [['timing', label('unmeasured')]];
    parts.push(...metrics('generation', [...measurements, ['observations',count(g.observations)],
      ['propagations',count(g.propagations)], ['backtracks',sum(g.backtracks,g.restarts)],
      ['regions',g.regionsByDimension?.map(count).join(' / ')], ['macroMisses', count(g.macroCacheMisses)], ['solverHits', count(g.solverCacheHits)]]));
  }
  if (s) parts.push(...metrics('streaming', [['backend', label(s.mode === 'worker' ? 'worker' : 'localThread')],
    ['waiting', count(s.waitingToStart)], ['generating', count(s.generating)], ['install', count(s.queuedForInstall)],
    ['upgrade', count(s.waitingForDetail)], ['obsolete', sum(s.obsoleteGenerating, s.obsoleteQueued)],
    ['workerSlots', sum(s.activeWorkers, s.idleWorkers)], ['reconciling', label(s.reconciling ? 'pending' : 'settled')]]));
  if (c) parts.push(...metrics('collision', [['grounded', yesNo(c.grounded)], ['collisionPages', sum(c.ready, c.required)],
    ['waitingBand', count(c.waitingBand), c.waitingBand !== null],
    ...c.missingPages.map(p => [p.status === 'outline' ? 'outlineOnly' : 'missing', xyz(p), true])]));
  return parts;
}

function columnView({ columns }, vertex) {
  const { selected, nearby, district } = columns;
  const nodes = [];
  if (selected) {
    nodes.push(...metrics(null, [['columnState',verdict(selected.status)],['columnVertex',xyz(selected.cell)],
      ...selected.columns.flatMap(p=>[['columnWorld',`${xyz(p.center)} m`],
        ['shaft',[mm(p.radius),units(p.base,'m'),units(p.top,'m')].join(' / ')]])]));
  } else nodes.push(element('p', label('noColumn')));
  if (district.status === 'resident') {
    nodes.push(...metrics('columnDistrict', [['columnCount', count(district.total)]]));
  }
  const candidates = new Map([...nearby.slice(0, 3), ...district.examples.slice(0, 5)].map(candidate => [candidate.vertex.join(','), candidate]));
  if (candidates.size) {
    const buttons = element('div');
    buttons.className = 'column-candidates';
    for (const [key, c] of candidates) {
      const button = element('button', `${xyz(c.vertex)}: ${verdict(c.status)}`);
      button.className = 'action glass';
      button.type = 'button';
      button.dataset.vertex = key;
      button.setAttribute('aria-pressed', String((vertex ?? selected?.vertex)?.join(',') === key));
      buttons.append(button);
    }
    nodes.push(element('h2', label('columnCandidates')), buttons);
  }
  return nodes;
}

function renderView(r, lookupMode) {
  if (!r) return [];
  return [...metrics(null, [['frame', `#${count(r.frame)}: ${lookupMode(r.mode) ?? r.mode ?? dash}`],
    ['target', size(r.internalSize)], ['giSize', size(r.giSize)],
    ['quality', count(r.qualityTier)], ['far', `${units(r.farDistance, 'm')} / ${units(r.farTarget, 'm')}`],
    ['passes', r.passes.join(' → ') || dash], ['encoding', ms(r.cpuEncodeMs)], ['gpu', ms(r.gpuQueueCompletionMs)],
    ['gpuElapsed', ms(r.gpuFrameMs)], ...Object.entries(r.gpuPassMs ?? {}).map(([pass,time]) => [pass, ms(time)]),
    ['cache', sum(r.cacheCapacity, r.cacheBudget)], [zh?'采样相位数':'GI phase count',count(r.giPhases)],
    [zh?'驻留 / 卸载页':'Page installs / drops',sum(r.pageInstalls,r.pageDrops)],
    [zh?'清表 / 历史失效':'Cache clears / history invalidations',sum(r.cacheClears,r.historyInvalidations)]]),
  ...metrics('memory', [['buffers', mib(r.bufferBytes)], ['textures', mib(r.textureBytes)],
     ['gbuffer', mib(r.gbufferBytes)], ['cacheTable', mib(r.cacheBytes)], ['cacheList', mib(r.cacheWorkBytes)]]),
  ...metrics('boot', Object.entries(launchTiming()).map(([key, n]) => [key, ms(n)]))];
}

function download(snapshot) {
  const json = new Blob([JSON.stringify(snapshot, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(json), link = element('a');
  link.href = url;
  link.download = 'strata-courts-diagnostics.json';
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to consume the URL after the click.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountDiagnostics(section, context) {
  const audit = createWorldDiagnostics();
  const [model, columns, world, renderer] = section.querySelectorAll('details');
  const show = (part, nodes) => part.querySelector('.diagnostics-content').replaceChildren(...nodes);
  const probeButton = section.querySelector('#diagnostics-probe');
  const exportButton = section.querySelector('#diagnostics-export');
  const status = section.querySelector('#diagnostics-status');
  const modeName = new Map(Array.from(document.querySelectorAll('#inspect-sdf option'), option => [Number(option.dataset.mode), option.textContent]));
  let ray = null, rayView, vertex, pending = false, token = 0;

  function assemble(c) {
    const hit = rayView === c.view ? ray : null;
    return auditRay(audit, c.land, c.explorer, c.stream, hit, { vertex });
  }

  function refreshRender() {
    const c = context();
    if (c && renderer.open) show(renderer, renderView(c.view.diagnostics(), id => modeName.get(id)));
  }

  function refreshWorld() {
    const c = context();
    if (!c || !world.open) return;
    show(world, worldView(assemble(c)));
  }

  function refresh() {
    const c = context();
    if (!c) return;
    probeButton.disabled = typeof c.view.probeCenter !== 'function';
    exportButton.disabled = false;
    if (model.open || columns.open || world.open) {
      const data = assemble(c);
      if (model.open) show(model, modelView(data));
      if (columns.open) show(columns, columnView(data, vertex));
      if (world.open) show(world, worldView(data));
    }
    refreshRender();
  }

  for (const detail of [model, columns, world, renderer]) detail.addEventListener('toggle', () => { if (detail.open) refresh(); });
  columns.addEventListener('click', event => {
    const target = event.target.closest('button[data-vertex]'), c = context();
    if (!target || !c) return;
    const key = target.dataset.vertex;
    vertex = key.split(',').map(Number);
    show(columns, columnView(assemble(c), vertex));
    [...columns.querySelectorAll('button[data-vertex]')].find(button => button.dataset.vertex === key)?.focus({ preventScroll: true });
  });
  probeButton.addEventListener('click', async () => {
    const c = context();
    if (!c || pending) return;
    const revision = ++token;
    pending = true;
    probeButton.setAttribute('aria-disabled', 'true');
    status.textContent = '';
    try {
      const hit = await c.view.probeCenter();
      if (revision !== token || context()?.view !== c.view) return;
      if (!hit) { status.textContent = label('sampleError'); return; }
      ray = hit;
      rayView = c.view;
      vertex = undefined;
      model.open = true;
      if (c.inspection === 'column-assembly' || c.inspection === 'column-quadrants') columns.open = true;
      status.textContent = label('sampled');
      refresh();
    } catch {
      if (revision === token && context()?.view === c.view) status.textContent = label('sampleError');
    } finally {
      if (revision === token) {
        pending = false;
        probeButton.removeAttribute('aria-disabled');
      }
    }
  });
  exportButton.addEventListener('click', () => {
    const c = context();
    if (!c) return;
    const { cameraX, cameraY, cameraZ, x, footY, z, yaw, pitch } = c.explorer;
    const render = c.view.diagnostics(), [width, height] = render.internalSize;
    download({ schemaVersion: 1, build: c.version, seed: c.seed, url: c.url,
      view: { key: c.inspection, id: c.inspectionId },
      pose: { cameraMeters: [cameraX, cameraY, cameraZ], feetMeters: [x, footY, z], yawRadians: yaw, pitchRadians: pitch },
      scene: { source: 'live', camera: { position: [cameraX, cameraY, cameraZ], yaw, pitch }, width, height,
        far: render.farDistance, mobile: c.view.coarse, districts: residentDistricts(c.land) },
      ...assemble(c), render, launchMs: launchTiming() });
  });
  return { refresh, refreshRender, refreshWorld, clear() {
    token++;
    pending = false;
    ray = rayView = null;
    vertex = undefined;
    probeButton.removeAttribute('aria-disabled');
    status.textContent = '';
  } };
}

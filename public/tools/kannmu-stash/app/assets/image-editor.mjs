import { ASPECTS, clamp, COLORS, fitPercent, FORMATS, fullRect, MAX_LAYERS, MAX_SIDE, MAX_TEXT, outputDimensions, resizePixels, validateImageState } from './image-state.mjs';
import { compose, encodeImage, fontSize, imageThumbnail, layerBox, measureTextLayer, openImage, PRIVACY } from './image-canvas.mjs';
import { contains, drawBounds, handles, moveBounds, moveLayer, resizeBounds } from './image-geometry.mjs';
import { make, optionMenu } from './dom.mjs';

const tools = {
  select: ['Select', '选择', 'cursor', 'V'], hand: ['Pan', '平移', 'hand', 'P'], crop: ['Crop', '裁剪', 'crop', 'C'],
  mosaic: ['Mosaic', '马赛克', 'mosaic', 'M'], blur: ['Blur', '模糊', 'blur', 'B'], rect: ['Rectangle', '矩形', 'square', 'R'],
  ellipse: ['Ellipse', '椭圆', 'circle', 'O'], arrow: ['Arrow', '箭头', 'arrow-up-right', 'A'], highlight: ['Highlight', '荧光笔', 'highlighter', 'H'],
  text: ['Text', '文字', 'type', 'T'],
};
const cursors = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', start: 'grab', end: 'grab' };
const colorNames = [['Red', '红'], ['Yellow', '黄'], ['Green', '绿'], ['Blue', '蓝'], ['Black', '黑'], ['White', '白']];
const cameraGutter = 18;

function fitCropResize(resize, area) {
  if (resize.mode === 'percent') return { ...resize, percent: fitPercent(resize.percent, area) };
  return resize.locked ? { ...resize, ...resizePixels('width', resize.width, resize.height, area, true) } : resize;
}

/** The detail dialog owns the original Blob, history, clipboard and persistence. */
export async function mountImageEditor({ container, blob, state = null, original = false, t, onChange, onError, signal, button, imageOptions }) {
  signal.throwIfAborted();
  const lease = openImage(blob, imageOptions);
  try {
    const image = await lease.ready;
    signal.throwIfAborted();
    const current = validateImageState(state, image.naturalWidth, image.naturalHeight);
    return createEditor({ container, blob, original, t, onChange, onError, signal, lease, image, current, hostState: state, button });
  } catch (error) { lease.close(); throw error; }
}

function createEditor({ container, blob, original, t, onChange, onError, signal, lease, image, current, hostState, button }) {
  const source = fullRect(image.naturalWidth, image.naturalHeight);
  const lifetime = new AbortController();
  const listen = (node, type, fn, options) => node.addEventListener(type, fn, { ...options, signal: lifetime.signal });
  let tool = 'select', selected = null, hovered = null, drag, textEdit, sidebar = 'style', animation = 0, destroyed = false, space = false;
  let camera = { zoom: 1, x: 0, y: 0 }, lastScene, prefix, cache;
  const previewWorkspace = {}, prefixWorkspace = {};
  let processed, estimateTimer;
  const defaults = new Map(), measured = new WeakMap();
  const label = kind => t(...tools[kind]);
  const alert = () => onError?.(t('Could not complete the image edit', '无法完成图片编辑'));
  const safe = fn => event => { try { fn(event); } catch { if (!destroyed) alert(); } };
  const key = (name, symbol, fn, options = {}) => button(name, safe(fn), { only: true, symbol, ...options });
  const group = name => { const node = make('div', 'kt-keybank'); node.setAttribute('role', 'group'); node.setAttribute('aria-label', name); return node; };
  const field = (name, control) => {
    const node = make('label', 'stash-img-field'); node.append(make('span', '', name), control); return node;
  };
  const number = (min, max, step = 1) => Object.assign(make('input'), { type: 'number', inputMode: step === 1 ? 'numeric' : 'decimal', min, max, step });
  const valueOf = (control, fallback) => Number.isFinite(control.valueAsNumber) ? control.valueAsNumber : fallback;

  const editor = make('section', 'stash-img');
  editor.setAttribute('aria-label', t('Image editor', '图片编辑器'));
  const toolbar = make('div', 'stash-img-toolbar');
  const controls = {};
  for (const names of [['select', 'hand', 'crop'], ['mosaic', 'blur'], ['rect', 'ellipse', 'arrow', 'highlight', 'text']]) {
    const bank = group(t('Image tools', '图片工具'));
    for (const kind of names) {
      const [, , symbol, shortcut] = tools[kind];
      const control = controls[kind] = key(label(kind), symbol, () => choose(kind), { pressed: false });
      control.title = `${label(kind)} (${shortcut})`;
      control.setAttribute('aria-keyshortcuts', shortcut);
      control.dataset.tool = kind; bank.append(control);
    }
    toolbar.append(bank);
  }
  const stage = make('div', 'stash-img-stage');
  const board = make('div', 'stash-img-board stash-checker');
  const preview = make('canvas', 'stash-img-preview'); preview.setAttribute('aria-hidden', 'true');
  const overlay = make('canvas', 'stash-img-overlay'); overlay.tabIndex = 0;
  overlay.setAttribute('aria-label', t('Image canvas', '图像画布'));
  overlay.title = t('Space: pan · Scroll: zoom', '空格：平移 · 滚轮：缩放');
  const zoom = group(t('Zoom', '缩放')); zoom.classList.add('stash-img-zoom');
  zoom.append(key(t('Zoom out', '缩小'), 'minus', () => zoomAt(1 / 1.28)),
    key(t('Fit canvas', '适合画布'), 'focus', () => { resetCamera(); requestPaint(); }),
    key(t('Zoom in', '放大'), 'plus', () => zoomAt(1.28)));
  stage.append(board, overlay); board.append(preview);
  const workbench = make('div', 'stash-img-workbench');
  const side = make('aside', 'stash-img-side');
  workbench.append(stage, side, zoom);
  editor.append(toolbar, workbench);

  const panelKeys = group(t('Image options', '图片选项'));
  const layersKey = key(t('Layers', '图层'), 'layers', () => { sidebar = sidebar === 'layers' ? 'style' : 'layers'; sync(); }, { pressed: false, name: 'image-layers' });
  const outputKey = key(t('Output settings', '导出设置'), 'sliders', () => { sidebar = sidebar === 'output' ? 'style' : 'output'; sync(); scheduleEstimate(); }, { pressed: false, name: 'image-output' });
  panelKeys.append(layersKey, outputKey);
  const context = make('div', 'stash-img-context');
  const cropPanel = make('section', 'stash-img-panel');
  const ratio = optionMenu(t('Aspect ratio', '裁剪比例'), [['free', t('Free', '自由')], ...Object.keys(ASPECTS).slice(1).map(pair => [pair, pair])], current.cropAspect, key => {
    const pair = ASPECTS[key];
    let crop = current.crop;
    if (pair) {
      const region = crop ?? source, [rw, rh] = pair;
      const factor = Math.max(1, Math.floor(Math.min(region.width / rw, region.height / rh)));
      const width = rw * factor, height = rh * factor;
      crop = { x: clamp(Math.round(region.x + (region.width - width) / 2), 0, source.width - width),
        y: clamp(Math.round(region.y + (region.height - height) / 2), 0, source.height - height), width, height };
    }
    setCrop(crop, key);
  });
  for (const option of ratio.options) {
    const pair = ASPECTS[option.value];
    if (pair) option.disabled = pair[0] > source.width || pair[1] > source.height;
  }
  const cropRow = make('div', 'stash-img-row');
  const clearCrop = key(t('Clear crop', '取消裁剪'), 'undo', () => setCrop(null));
  cropRow.append(ratio, clearCrop); cropPanel.append(cropRow);

  const stylePanel = make('section', 'stash-img-panel');
  const palette = make('div', 'stash-img-palette');
  palette.setAttribute('role', 'group'); palette.setAttribute('aria-label', t('Color', '颜色'));
  const swatches = COLORS.map((color, i) => {
    const control = key(t(...colorNames[i]), 'check', () => changeStyle('color', color), { pressed: false });
    control.style.setProperty('--swatch', color);
    palette.append(control); return control;
  });
  const weight = optionMenu(t('Strength', '强度'), [[1, t('Light', '轻')], [2, t('Medium', '中')], [3, t('Strong', '强')]], 2, next => changeStyle('weight', Number(next)));
  const weightField = field('', weight);
  stylePanel.append(palette, weightField);

  const layerPanel = make('section', 'stash-img-panel');
  const list = make('div', 'stash-img-layerlist');
  list.setAttribute('role', 'group'); list.setAttribute('aria-label', t('Layers', '图层'));
  layerPanel.append(list);
  const layerActions = make('div', 'stash-img-row');
  const raise = key(t('Bring to front', '置顶图层'), 'arrow-up', () => reorder(true), { name: 'raise-layer' });
  const lower = key(t('Send to back', '置底图层'), 'arrow-down', () => reorder(false));
  const editText = key(t('Edit text', '修改文字'), 'pen-line', () => { const layer = picked(); if (layer?.type === 'text') beginText(layer, layer); });
  const remove = key(t('Delete layer', '删除图层'), 'trash', deleteLayer, { name: 'delete-layer' });
  layerActions.append(editText, raise, lower, remove);

  const outputPanel = make('section', 'stash-img-panel');
  const format = optionMenu(t('File format', '文件格式'), FORMATS.map((mime, i) => [mime, ['PNG', 'JPG', 'WebP'][i]]), current.format, next => commit({ ...current, format: next }));
  const sizeMode = optionMenu(t('Size by', '大小单位'), [['percent', '%'], ['pixels', 'px']], current.resize.mode, next => {
    const area = current.crop ?? source, size = outputDimensions(area, current.resize), { locked } = current.resize;
    resize(next === 'percent' ? { mode: next, locked, percent: fitPercent(100 * size.width / area.width, area) } :
      { mode: next, locked, ...(locked ? resizePixels('width', size.width, size.height, area, true) : size) });
  });
  const settings = make('div', 'stash-img-row'); settings.append(format, sizeMode);
  const percent = number(.01, 400, .01), percentField = field(t('Scale (%)', '缩放 (%)'), percent);
  listen(percent, 'change', safe(() => resize({ ...current.resize, percent: fitPercent(valueOf(percent, current.resize.percent), current.crop ?? source) })));
  const dims = make('div', 'stash-img-size');
  const dimensions = ['width', 'height'].map((name, i) => {
    const input = number(1, MAX_SIDE);
    listen(input, 'change', safe(() => resize({ ...current.resize, ...resizePixels(name, valueOf(input, current.resize[name]), current.resize[i ? 'width' : 'height'], current.crop ?? source, current.resize.locked) })));
    dims.append(field(i ? t('Height', '高') : t('Width', '宽'), input));
    return input;
  });
  const lock = Object.assign(make('input'), { type: 'checkbox' });
  const lockField = make('label', 'stash-img-lock'); lockField.append(lock, t('Keep ratio', '保持比例'));
  listen(lock, 'change', safe(() => resize(fitCropResize({ ...current.resize, locked: lock.checked }, current.crop ?? source))));
  const quality = Object.assign(make('input'), { type: 'range', min: 0, max: 100, step: 1 });
  const qualityField = field(t('Quality', '质量'), quality);
  listen(quality, 'input', () => quality.setAttribute('aria-valuetext', `${quality.value}%`));
  listen(quality, 'change', safe(() => commit({ ...current, quality: Number(quality.value) / 100 })));
  const estimate = make('output', 'stash-img-estimate');
  outputPanel.append(settings, percentField, dims, lockField, qualityField, estimate);
  context.append(cropPanel, stylePanel, layerPanel, layerActions, outputPanel);
  side.append(panelKeys, context);

  const frameCtx = overlay.getContext('2d');
  const picked = () => current.layers.find(layer => layer.id === selected);
  const cropMode = () => !original && tool === 'crop';
  const areaForView = () => original || cropMode() ? source : current.crop ?? source;
  const styleFor = kind => {
    if (!defaults.has(kind)) defaults.set(kind, { weight: PRIVACY.includes(kind) ? 3 : 2, ...(PRIVACY.includes(kind) ? {} : { color: kind === 'highlight' ? COLORS[1] : COLORS[0] }) });
    return defaults.get(kind);
  };
  function box(layer) {
    if (!measured.has(layer)) measured.set(layer, layerBox(frameCtx, layer));
    return measured.get(layer);
  }
  function pixel(p, area = areaForView()) {
    return { x: clamp(Math.round(p.x), area.x, area.x + area.width - 1), y: clamp(Math.round(p.y), area.y, area.y + area.height - 1) };
  }
  function textLayer(layer, area = source) {
    let bounds = box(layer);
    if (bounds.width > area.width || bounds.height > area.height) {
      const ratio = Math.min(area.width / bounds.width, area.height / bounds.height);
      layer = { ...layer, fontSize: Math.max(1, Math.floor(fontSize(layer) * ratio)) };
      bounds = box(layer);
    }
    const { x, y } = moveBounds(bounds, 0, 0, area);
    return { ...layer, x, y };
  }
  function updateLayer(layer) { commit({ ...current, layers: current.layers.map(entry => entry.id === layer.id ? layer : entry) }); }
  function addLayer(layer) { selected = layer.id; commit({ ...current, layers: [...current.layers, layer] }); }
  function setCrop(crop, cropAspect = current.cropAspect) {
    commit({ ...current, crop, cropAspect, resize: fitCropResize(current.resize, crop ?? source) });
  }
  function resize(next) { commit({ ...current, resize: next }); }
  function commit(next) {
    if (original || destroyed) return;
    const normalized = validateImageState(next, source.width, source.height);
    if (JSON.stringify(normalized) === JSON.stringify(current)) { sync(); return; }
    hostState = current = normalized;
    sync(); scheduleEstimate(); onChange?.(current);
  }
  function changeStyle(name, value) {
    const layer = picked();
    if (tool !== 'select' && !cropMode()) styleFor(tool)[name] = value;
    if (!layer) { sync(); return; }
    let next = { ...layer, [name]: value };
    if (layer.type === 'text' && name === 'weight') { delete next.fontSize; next = textLayer(next, areaForView()); }
    updateLayer(next);
  }
  function choose(kind) {
    const before = cropMode();
    finishText(true); cancelDrag();
    tool = kind; hovered = null;
    if (kind !== 'select') selected = null;
    if (before !== cropMode()) resetCamera();
    sidebar = 'style'; sync();
  }
  function deleteLayer() {
    if (!picked()) return;
    const layers = current.layers.filter(layer => layer.id !== selected);
    selected = null; hovered = null;
    if (layerActions.contains(document.activeElement)) overlay.focus({ preventScroll: true });
    commit({ ...current, layers });
  }
  function reorder(top) {
    const layer = picked();
    if (!layer) return;
    const layers = current.layers.filter(entry => entry !== layer);
    if (top) layers.push(layer); else layers.unshift(layer);
    commit({ ...current, layers });
  }
  function idForLayer() {
    let index = 1;
    const used = new Set(current.layers.map(layer => layer.id));
    while (used.has(`layer-${index}`)) index++;
    return `layer-${index}`;
  }
  function canAdd() {
    if (current.layers.length < MAX_LAYERS) return true;
    onError?.(t(`Up to ${MAX_LAYERS} layers per image`, `每张图片最多 ${MAX_LAYERS} 个图层`));
    return false;
  }
  function originalCrop() {
    const pair = ASPECTS[current.cropAspect];
    if (!pair) return source;
    const k = Math.floor(Math.min(source.width / pair[0], source.height / pair[1]));
    const width = k * pair[0], height = k * pair[1];
    return { x: Math.floor((source.width - width) / 2), y: Math.floor((source.height - height) / 2), width, height };
  }
  function sync() {
    editor.dataset.original = String(original);
    overlay.dataset.tool = original ? 'original' : tool;
    for (const [kind, control] of Object.entries(controls)) {
      control.disabled = original;
      control.setAttribute('aria-pressed', String(kind === tool && !original));
    }
    side.hidden = original;
    layersKey.setAttribute('aria-pressed', String(sidebar === 'layers'));
    outputKey.setAttribute('aria-pressed', String(sidebar === 'output'));
    ratio.value = current.cropAspect;
    clearCrop.disabled = !current.crop;
    cropPanel.hidden = sidebar !== 'style' || !cropMode();
    const layer = picked(), kind = layer?.type ?? tool, style = layer ?? styleFor(kind);
    stylePanel.hidden = sidebar === 'output' || !['rect', 'ellipse', 'arrow', 'highlight', 'text', ...PRIVACY].includes(kind);
    palette.hidden = PRIVACY.includes(kind);
    swatches.forEach((swatch, i) => swatch.setAttribute('aria-pressed', String(style.color === COLORS[i])));
    weight.value = style.weight;
    const caption = kind === 'text' ? t('Text size', '字号') : PRIVACY.includes(kind) ? t('Strength', '强度') : t('Stroke', '线宽');
    weight.setAttribute('aria-label', caption);
    weightField.firstChild.textContent = caption;
    layerPanel.hidden = sidebar !== 'layers';
    const signature = JSON.stringify(current.layers.map(layer => [layer.id, layer.type, layer.text]));
    if (!layerPanel.hidden && list.dataset.signature !== signature) {
      list.dataset.signature = signature;
      const buttons = [...current.layers].reverse().map((entry, i) => {
        const name = entry.text?.replace(/\s+/gu, ' ').slice(0, 22) || label(entry.type);
        const control = button(`${current.layers.length - i}  ${name}`, () => {
          const before = cropMode(); finishText(true); selected = entry.id; tool = 'select'; if (before) resetCamera(); sync();
        }, { symbol: tools[entry.type][2], pressed: false });
        control.dataset.layerId = entry.id;
        control.addEventListener('pointerenter', () => { hovered = entry.id; requestPaint(); });
        control.addEventListener('pointerleave', () => { hovered = null; requestPaint(); });
        control.addEventListener('focus', () => { hovered = entry.id; requestPaint(); });
        control.addEventListener('blur', () => { hovered = null; requestPaint(); });
        return control;
      });
      list.replaceChildren(...(buttons.length ? buttons : [make('span', '', t('No layers', '没有图层'))]));
    }
    for (const node of list.querySelectorAll('button')) node.setAttribute('aria-pressed', String(node.dataset.layerId === selected));
    layerActions.hidden = !layer || sidebar === 'output';
    editText.hidden = layer?.type !== 'text';
    const position = current.layers.indexOf(layer);
    raise.disabled = position === current.layers.length - 1;
    lower.disabled = position <= 0;
    outputPanel.hidden = sidebar !== 'output';
    const size = current.resize;
    sizeMode.value = size.mode; format.value = current.format;
    percentField.hidden = size.mode !== 'percent';
    dims.hidden = lockField.hidden = size.mode !== 'pixels';
    percent.value = size.percent ?? '';
    dimensions[0].value = size.width ?? ''; dimensions[1].value = size.height ?? '';
    lock.checked = size.locked;
    qualityField.hidden = format.value === 'image/png';
    quality.value = Math.round(current.quality * 100);
    quality.setAttribute('aria-valuetext', `${quality.value}%`);
    requestPaint();
  }

  function resetCamera() { camera = { zoom: 1, x: 0, y: 0 }; }
  function frame() {
    const area = areaForView();
    const size = original || cropMode() ? area : outputDimensions(area, current.resize);
    const w = stage.clientWidth, h = stage.clientHeight;
    const fitScale = Math.min(Math.max(1, w - cameraGutter * 2) / size.width, Math.max(1, h - cameraGutter * 2) / size.height);
    const width = size.width * fitScale * camera.zoom, height = size.height * fitScale * camera.zoom;
    const clampPan = (delta, full, viewport) => clamp(delta, -Math.max(0, (full + viewport) / 2 - 28), Math.max(0, (full + viewport) / 2 - 28));
    camera.x = clampPan(camera.x, width, w); camera.y = clampPan(camera.y, height, h);
    const x = (w - width) / 2 + camera.x, y = (h - height) / 2 + camera.y;
    return { area, w, h, x, y, width, height, sx: width / area.width, sy: height / area.height };
  }
  function screen(f, point) { return { x: f.x + (point.x - f.area.x) * f.sx, y: f.y + (point.y - f.area.y) * f.sy }; }
  function world(f, p) { return { x: (p.x - f.x) / f.sx + f.area.x, y: (p.y - f.y) / f.sy + f.area.y }; }
  function eventPoint(event) {
    const bounds = overlay.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
  function zoomAt(multiplier, point) {
    if (drag && drag.kind !== 'pan') return;
    const before = frame();
    const p = point ?? { x: before.w / 2, y: before.h / 2 };
    const zoom = clamp(camera.zoom * multiplier, .35, 40);
    const ratio = zoom / camera.zoom;
    camera.x = p.x - before.w / 2 - ratio * (p.x - before.w / 2 - camera.x);
    camera.y = p.y - before.h / 2 - ratio * (p.y - before.h / 2 - camera.y);
    camera.zoom = zoom; requestPaint();
  }
  function resizeCanvas(canvas, width, height) {
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  function draftText() {
    if (!textEdit) return null;
    const { layer, control } = textEdit;
    const text = control.value.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/gu, ' ');
    return text ? textLayer({ ...layer, text }, areaForView()) : null;
  }
  function drawScene(f, dpr) {
    const left = Math.max(0, f.x), top = Math.max(0, f.y);
    const width = Math.min(f.x + f.width, f.w) - left, height = Math.min(f.y + f.height, f.h) - top;
    board.hidden = width <= 0 || height <= 0;
    if (board.hidden) return;
    const at = world(f, { x: left, y: top });
    const area = { x: Math.max(f.area.x, at.x), y: Math.max(f.area.y, at.y), width: width / f.sx, height: height / f.sy };
    const shape = drag?.next && !drag.kind.startsWith('crop') && drag.kind !== 'pan' ? drag.next : null;
    const editingText = textEdit?.control.value;
    const layers = original ? [] : current.layers;
    const white = !original && !cropMode() && current.format === 'image/jpeg';
    const fast = Boolean(drag || textEdit);
    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
    const scene = `${left}:${top}:${w}:${h}:${width}:${height}:${area.x}:${area.y}:${white}:${fast}`;
    if (lastScene?.key === scene && lastScene.state === hostState && lastScene.original === original && lastScene.shape === shape && lastScene.text === editingText && lastScene.edit === textEdit) return;
    if (!lastScene || lastScene.key !== scene) Object.assign(board.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    resizeCanvas(preview, w, h);
    const changing = shape ?? draftText();
    const id = changing?.id ?? textEdit?.layer.id;
    if (id && !original) {
      const position = layers.findIndex(layer => layer.id === id);
      const index = position < 0 ? layers.length : position;
      const base = prefix ??= document.createElement('canvas');
      if (cache?.key !== scene || cache.layers !== layers || cache.index !== index) {
        resizeCanvas(base, w, h);
        compose(base, image, area, layers.slice(0, index), { fast: true, workspace: prefixWorkspace });
        cache = { key: scene, layers, index };
      }
      compose(preview, image, area, [...(changing ? [changing] : []), ...layers.slice(index + Number(position >= 0))], { fast: true, white, base, workspace: previewWorkspace });
    } else compose(preview, image, area, layers, { fast, white, workspace: previewWorkspace });
    lastScene = { key: scene, state: hostState, original, shape, text: editingText, edit: textEdit };
  }
  function handlePoints(layer, bounds) {
    return layer?.type === 'arrow' ? [['start', layer.x, layer.y], ['end', layer.x2, layer.y2]] : handles(bounds);
  }
  function outline(f, layer, bounds, active, cropping = false) {
    const { x, y } = screen(f, bounds), w = bounds.width * f.sx, h = bounds.height * f.sy;
    const ctx = frameCtx, dark = '#292a27', light = '#fffaf0';
    if (layer?.type === 'arrow') {
      const a = screen(f, layer), b = screen(f, { x: layer.x2, y: layer.y2 });
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = light; ctx.lineWidth = 1; ctx.stroke();
    } else {
      ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.strokeRect(x, y, w, h);
      ctx.strokeStyle = light; ctx.lineWidth = 1.1;
      if (cropping) ctx.setLineDash([5, 4]);
      ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
    }
    if (!active) return;
    for (const [, xx, yy] of handlePoints(layer, bounds)) {
      const p = screen(f, { x: xx, y: yy });
      ctx.fillStyle = light; ctx.strokeStyle = dark;
      ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
      ctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7);
    }
  }
  function paint() {
    const f = frame();
    if (!f.w || !f.h) return;
    const dpr = Math.min(devicePixelRatio || 1, drag ? 1 : 1.6, Math.sqrt(1_500_000 / (f.w * f.h)));
    drawScene(f, dpr);
    resizeCanvas(overlay, Math.round(f.w * dpr), Math.round(f.h * dpr));
    frameCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    frameCtx.clearRect(0, 0, f.w, f.h);
    if (!original && cropMode()) {
      const rect = drag?.next ?? current.crop ?? originalCrop();
      const p = screen(f, rect);
      frameCtx.fillStyle = 'rgb(25 26 24 / .56)';
      frameCtx.beginPath(); frameCtx.rect(f.x, f.y, f.width, f.height); frameCtx.rect(p.x, p.y, rect.width * f.sx, rect.height * f.sy); frameCtx.fill('evenodd');
      outline(f, null, rect, true, true);
    } else if (!original && !textEdit) {
      const layer = drag?.next && drag.kind !== 'pan' ? drag.next : picked();
      const hover = current.layers.find(entry => entry.id === hovered);
      if (hover && hover !== layer && !drag) outline(f, hover, box(hover), false);
      if (layer) outline(f, layer, box(layer), true);
    }
    if (textEdit) positionText(f);
  }
  function requestPaint() {
    if (!animation && !destroyed) animation = requestAnimationFrame(() => { animation = 0; try { paint(); } catch { alert(); } });
  }
  function pickHandle(f, p, layer, bounds, touch) {
    if (!bounds) return null;
    const radius = touch ? 15 : 10;
    let best = radius, near = null;
    for (const [kind, x, y] of handlePoints(layer, bounds)) {
      const pos = screen(f, { x, y }), distance = Math.hypot(pos.x - p.x, pos.y - p.y);
      if (distance < best) { best = distance; near = { kind, x, y }; }
    }
    return near;
  }
  function hit(f, at) {
    if (!contains(f.area, at, 3 / f.sx, 3 / f.sy)) return null;
    for (let i = current.layers.length - 1; i >= 0; i--) {
      const layer = current.layers[i];
      if (!contains(box(layer), at, 8 / f.sx, 8 / f.sy)) continue;
      if (layer.type !== 'arrow') return layer;
      const dx = (layer.x2 - layer.x) * f.sx, dy = (layer.y2 - layer.y) * f.sy;
      const px = (at.x - layer.x) * f.sx, py = (at.y - layer.y) * f.sy;
      const k = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(px - dx * k, py - dy * k) <= 11) return layer;
    }
    return null;
  }
  function adjustText(layer, handle, at, area) {
    const bounds = box(layer), { width, height } = resizeBounds(bounds, handle, at, area);
    const axes = [/[ew]/.test(handle) ? width / bounds.width : null, /[ns]/.test(handle) ? height / bounds.height : null].filter(v => v !== null);
    const next = { ...layer, fontSize: clamp(Math.round(fontSize(layer) * Math.max(...axes)), 1, 512) };
    const changed = box(next);
    return textLayer({ ...next,
      x: handle.includes('w') ? bounds.x + bounds.width - changed.width : layer.x,
      y: handle.includes('n') ? bounds.y + bounds.height - changed.height : layer.y }, area);
  }
  function cancelDrag(restore = false) {
    const pointer = drag?.pointer;
    if (restore && drag?.kind === 'pan') camera = drag.camera;
    drag = undefined;
    if (pointer !== undefined && overlay.hasPointerCapture(pointer)) overlay.releasePointerCapture(pointer);
    overlay.style.cursor = '';
    requestPaint();
  }
  listen(overlay, 'pointerdown', safe(event => {
    if (!event.isPrimary || (event.button !== 0 && event.button !== 1) || drag) return;
    const f = frame(), p = eventPoint(event), at = world(f, p), anchor = pixel(at);
    const base = { pointer: event.pointerId, p, at, anchor };
    if (original || tool === 'hand' || space || event.button === 1) {
      drag = { ...base, kind: 'pan', camera: { ...camera } };
      overlay.style.cursor = 'grabbing';
    } else {
      finishText(true);
      if (cropMode()) {
        const crop = current.crop ?? originalCrop(), grip = pickHandle(f, p, null, crop, event.pointerType === 'touch');
        if (grip) drag = { ...base, kind: 'crop-resize', grip, crop };
        else if (current.crop && contains(crop, at)) drag = { ...base, kind: 'crop-move', crop };
        else if (contains(source, at)) drag = { ...base, kind: 'crop-draw' };
      } else {
        const layer = picked(), grip = layer && pickHandle(f, p, layer, box(layer), event.pointerType === 'touch');
        if (grip) drag = { ...base, kind: 'layer-resize', layer, grip };
        else if (tool === 'select') {
          const layer = hit(f, at);
          selected = layer?.id ?? null; sync();
          if (layer) drag = { ...base, kind: 'layer-move', layer };
        } else if (contains(f.area, at) && canAdd()) {
          if (tool === 'text') { event.preventDefault(); beginText(anchor); return; }
          drag = { ...base, kind: 'draw', tool, id: idForLayer(), style: { ...styleFor(tool) } };
        }
      }
    }
    event.preventDefault(); overlay.focus({ preventScroll: true });
    if (drag) { overlay.setPointerCapture(event.pointerId); requestPaint(); }
  }));
  function movePointer(event) {
    const f = frame(), p = eventPoint(event), at = world(f, p);
    if (!drag) {
      if (original || space || tool === 'hand') return;
      const layer = cropMode() ? null : picked();
      const bounds = cropMode() ? current.crop ?? originalCrop() : layer && box(layer);
      const grip = pickHandle(f, p, layer, bounds, event.pointerType === 'touch');
      const item = tool === 'select' ? hit(f, at) : null;
      overlay.style.cursor = grip ? cursors[grip.kind] : item || cropMode() && current.crop && contains(current.crop, at) ? 'move' : '';
      const id = item?.id ?? null;
      if (hovered !== id) { hovered = id; requestPaint(); }
      return;
    }
    if (event.pointerId !== drag.pointer) return;
    if (drag.kind === 'pan') {
      camera.x = drag.camera.x + p.x - drag.p.x; camera.y = drag.camera.y + p.y - drag.p.y;
      requestPaint(); return;
    }
    if (!drag.next && Math.hypot(p.x - drag.p.x, p.y - drag.p.y) < 2) return;
    const dx = Math.round(at.x - drag.at.x), dy = Math.round(at.y - drag.at.y), position = { x: drag.grip?.x + dx, y: drag.grip?.y + dy };
    const tip = pixel(at, f.area), pair = ASPECTS[current.cropAspect];
    const { layer, crop, anchor, grip } = drag;
    if (drag.kind === 'crop-draw') drag.next = drawBounds(anchor, at, source, pair);
    else if (drag.kind === 'crop-move') drag.next = moveBounds(crop, dx, dy, source);
    else if (drag.kind === 'crop-resize') drag.next = resizeBounds(crop, grip.kind, position, source, pair);
    else if (drag.kind === 'layer-move') drag.next = moveLayer(layer, box(layer), dx, dy, f.area);
    else if (drag.kind === 'layer-resize') {
      if (layer.type === 'arrow') {
        const point = pixel(position, f.area);
        drag.next = { ...layer, ...(grip.kind === 'start' ? point : { x2: point.x, y2: point.y }) };
      } else if (layer.type === 'text') drag.next = adjustText(layer, grip.kind, position, f.area);
      else drag.next = { ...layer, ...resizeBounds(box(layer), grip.kind, position, source) };
    } else {
      const type = drag.tool;
      drag.next = { id: drag.id, type, ...drag.style, ...(type === 'arrow' ? { ...anchor, x2: tip.x, y2: tip.y } : drawBounds(anchor, at, f.area)) };
    }
    requestPaint();
  }
  listen(overlay, 'pointermove', safe(movePointer));
  listen(overlay, 'pointerup', safe(event => {
    if (event.pointerId !== drag?.pointer) return;
    movePointer(event);
    const { kind, next } = drag;
    cancelDrag();
    if (!next) return;
    if (kind.startsWith('crop')) setCrop(next);
    else if (kind.startsWith('layer')) updateLayer(next);
    else addLayer(next);
  }));
  for (const type of ['pointercancel', 'lostpointercapture']) listen(overlay, type, event => { if (drag?.pointer === event.pointerId) cancelDrag(true); });
  listen(overlay, 'pointerleave', () => { if (!drag) { hovered = null; requestPaint(); } });
  listen(overlay, 'dblclick', safe(event => {
    if (original || tool !== 'select') return;
    const f = frame(), layer = hit(f, world(f, eventPoint(event)));
    if (layer?.type === 'text') beginText(layer, layer);
  }));
  listen(stage, 'wheel', event => {
    if (event.target.closest('textarea')) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 80 : 1);
    zoomAt(Math.exp(-clamp(delta, -160, 160) * .0035), eventPoint(event));
  }, { passive: false });

  function positionText(f) {
    const draft = draftText() ?? textEdit.layer;
    const pos = screen(f, draft);
    const { width, height, lineHeight } = measureTextLayer(frameCtx, draft);
    const size = fontSize(draft) * f.sy;
    Object.assign(textEdit.control.style, {
      left: `${pos.x}px`, top: `${pos.y}px`, width: `${Math.max(18, width * f.sy + 7)}px`, height: `${Math.max(24, height * f.sy + 1)}px`,
      fontSize: `${size}px`, lineHeight: `${lineHeight * f.sy}px`, transform: `scaleX(${f.sx / f.sy})`,
    });
  }
  function beginText(at, existing) {
    finishText(true);
    const control = make('textarea', 'stash-img-inline-editor');
    control.maxLength = MAX_TEXT; control.wrap = 'off'; control.spellcheck = false;
    control.setAttribute('aria-label', t('Image annotation text', '图片标注文字'));
    control.title = t('Enter: save · Shift+Enter: new line · Esc: cancel', '回车保存 · Shift+回车换行 · Esc 取消');
    const layer = existing ?? { id: idForLayer(), type: 'text', ...pixel(at), ...styleFor('text'), text: '' };
    textEdit = { layer, control, existing: Boolean(existing) };
    control.value = layer.text;
    if (existing) selected = layer.id;
    control.addEventListener('input', requestPaint);
    control.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation(); finishText(event.key === 'Enter', true);
      } else if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) event.stopPropagation();
    });
    control.addEventListener('blur', () => finishText(true), { once: true });
    stage.append(control); positionText(frame()); control.focus({ preventScroll: true });
    if (existing) control.select();
    requestPaint();
  }
  function finishText(save, focus = false) {
    if (!textEdit) return;
    const { control, existing, layer } = textEdit;
    const next = save ? draftText() : null;
    textEdit = undefined; control.remove();
    if (focus) overlay.focus({ preventScroll: true });
    if (next?.text.trim()) { if (existing) updateLayer(next); else addLayer(next); }
    else if (save && existing && layer.text) deleteLayer();
    requestPaint();
  }
  function escape() {
    if (drag) { cancelDrag(true); return true; }
    if (textEdit) { finishText(false, true); return true; }
    if (selected) { selected = null; hovered = null; sync(); return true; }
    if (tool !== 'select') { choose('select'); return true; }
    return false;
  }
  function shortcuts(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.isComposing || event.target.closest('input,textarea,select')) return;
    const layer = picked(), step = event.shiftKey ? 10 : 1;
    const direction = { ArrowLeft: [-step, 0], ArrowUp: [0, -step], ArrowRight: [step, 0], ArrowDown: [0, step] }[event.key];
    const selectedTool = !event.altKey && Object.keys(tools).find(kind => tools[kind][3] === event.key.toUpperCase());
    if (event.key === ' ' && event.target === overlay) { space = true; overlay.style.cursor = 'grab'; }
    else if (event.key === '+' || event.key === '=') zoomAt(1.28);
    else if (event.key === '-') zoomAt(1 / 1.28);
    else if (event.key === '0') { resetCamera(); requestPaint(); }
    else if (!original && selectedTool) { choose(selectedTool); overlay.focus({ preventScroll: true }); }
    else if (event.target === overlay && !original && direction && layer) updateLayer(moveLayer(layer, box(layer), ...direction, areaForView()));
    else if (event.target === overlay && cropMode() && direction) setCrop(moveBounds(current.crop ?? originalCrop(), ...direction, source));
    else if (event.target === overlay && !original && layer && ['Delete', 'Backspace'].includes(event.key)) deleteLayer();
    else if (event.target === overlay && !original && event.key === 'Enter') {
      if (layer?.type === 'text') beginText(layer, layer);
      else if (tool === 'crop' && !current.crop) setCrop(originalCrop());
      else if (!['select', 'hand', 'crop'].includes(tool) && canAdd()) {
        const area = areaForView();
        const at = pixel({ x: area.x + area.width / 3, y: area.y + area.height / 3 }, area);
        if (tool === 'text') beginText(at);
        else {
          const end = pixel({ x: at.x + area.width / 3, y: at.y + area.height / 3 }, area);
          addLayer({ id: idForLayer(), type: tool, ...styleFor(tool), ...(tool === 'arrow' ? { ...at, x2: end.x, y2: end.y } : drawBounds(at, end, area)) });
        }
      }
    } else return;
    event.preventDefault();
  }
  listen(window, 'keyup', event => { if (event.code === 'Space') { space = false; if (!drag) overlay.style.cursor = ''; } });
  listen(window, 'blur', () => { space = false; cancelDrag(true); });

  async function output(snapshot) {
    if (processed?.snapshot === snapshot) return processed.result;
    const result = encodeImage(image, snapshot);
    processed = { snapshot, result };
    try { return await result; }
    catch (error) { if (processed?.result === result) processed = undefined; throw error; }
  }
  function scheduleEstimate() {
    clearTimeout(estimateTimer);
    if (sidebar !== 'output' || original) return;
    const snapshot = current, { width, height } = outputDimensions(snapshot.crop ?? source, snapshot.resize);
    estimate.value = `${width} × ${height}`;
    estimateTimer = setTimeout(async () => {
      if (destroyed || drag || sidebar !== 'output' || current !== snapshot) return;
      try {
        const result = await output(snapshot);
        if (!destroyed && current === snapshot) estimate.value = `${width} × ${height} · ${Math.max(1, Math.round(result.size / 1024))} KB`;
      } catch { /* Geometry remains available even if this format has no encoder. */ }
    }, 500);
  }
  const monitor = new ResizeObserver(requestPaint);
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(estimateTimer); cancelAnimationFrame(animation);
    lifetime.abort(); monitor.disconnect(); finishText(false); cancelDrag(); editor.remove();
    for (const canvas of [preview, overlay, prefix, previewWorkspace.scratch, prefixWorkspace.scratch]) if (canvas) canvas.width = canvas.height = 1;
    lease.close(); processed = lastScene = cache = image = null;
  }
  try {
    container.append(editor); monitor.observe(stage);
    listen(container.closest('dialog') ?? editor, 'keydown', safe(shortcuts));
    listen(signal, 'abort', destroy, { once: true }); sync();
  } catch (error) { destroy(); throw error; }
  return {
    escape: () => !original && escape(), finish: () => { finishText(true); cancelDrag(true); }, destroy,
    setState(next, showOriginal = false) {
      if (destroyed || (next === hostState && showOriginal === original)) return;
      finishText(false); cancelDrag(true);
      if (original !== showOriginal) resetCamera();
      hostState = next; current = validateImageState(next, source.width, source.height); original = showOriginal;
      if (!picked()) selected = null;
      sync(); scheduleEstimate();
    },
    thumbnail: snapshot => imageThumbnail(image, snapshot),
    async output(options) {
      if (original && (!options || blob.type === options.format && blob.type !== 'image/svg+xml')) return blob;
      finishText(true);
      const snapshot = original ? validateImageState(null, source.width, source.height) : current;
      return options && options.format !== snapshot.format ? encodeImage(image, snapshot, options) : output(snapshot);
    },
  };
}

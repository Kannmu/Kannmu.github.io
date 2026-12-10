import { ASPECTS, clamp, COLORS, fitPercent, FORMATS, fullRect, MAX_LAYERS, MAX_SIDE, MAX_TEXT, outputDimensions, resizePixels, validateImageState } from './image-state.mjs';
import { compose, encodeImage, layerBox, openImage, PRIVACY } from './image-canvas.mjs';

export { validateImageState };
export { prepareImage, renderImageBlob } from './image-canvas.mjs';

const formatNames = ['PNG', 'JPEG', 'WebP'];
const names = {
  select: ['Select', '选择'], crop: ['Crop', '裁剪'], rect: ['Rectangle', '矩形'], ellipse: ['Ellipse', '椭圆'],
  arrow: ['Arrow', '箭头'], highlight: ['Highlight', '荧光笔'], text: ['Text', '文字'], mosaic: ['Mosaic', '马赛克'], blur: ['Blur', '模糊'],
};
const colorNames = [['Red', '红'], ['Yellow', '黄'], ['Green', '绿'], ['Blue', '蓝'], ['Black', '黑'], ['White', '白']];
let mounts = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function options(select, entries) {
  for (const [value, label] of entries) select.add(new Option(label, value));
  return select;
}

function dimsInputs(fields, numberInput, makeField) {
  const inputs = Object.create(null);
  const row = element('div', 'stash-img-fields');
  for (const [key, label, min] of fields) {
    inputs[key] = numberInput(min, MAX_SIDE, 1);
    row.append(makeField(label, inputs[key]));
  }
  return { inputs, row };
}

function boundedRect(a, b, width, height, ratio) {
  if (!ratio) return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.max(1, Math.abs(a.x - b.x)), height: Math.max(1, Math.abs(a.y - b.y)) };
  const [rw, rh] = ratio;
  const left = b.x < a.x, up = b.y < a.y;
  const anchor = { x: clamp(a.x, left ? rw : 0, left ? width : width - rw), y: clamp(a.y, up ? rh : 0, up ? height : height - rh) };
  const k = clamp(Math.round(Math.max(Math.abs(a.x - b.x) / rw, Math.abs(a.y - b.y) / rh)), 1,
    Math.floor(Math.min((left ? anchor.x : width - anchor.x) / rw, (up ? anchor.y : height - anchor.y) / rh)));
  return { x: anchor.x - (left ? k * rw : 0), y: anchor.y - (up ? k * rh : 0), width: k * rw, height: k * rh };
}

function croppedResize(resize, crop) {
  if (resize.mode === 'percent') return { ...resize, percent: fitPercent(resize.percent, crop) };
  return resize.locked ? { ...resize, ...resizePixels('width', resize.width, resize.height, crop, true) } : resize;
}

function translateLayer(layer, dx, dy, width, height) {
  const x1 = Math.min(layer.x, layer.x2 ?? layer.x), y1 = Math.min(layer.y, layer.y2 ?? layer.y);
  const textWidth = layer.type === 'text' ? Math.max(1, Math.ceil(layer.text.length * [16, 28, 44][layer.weight - 1] * .62)) : 0;
  const x2 = layer.x2 !== undefined ? Math.max(layer.x, layer.x2) + 1 : layer.x + (layer.width ?? textWidth);
  const y2 = layer.y2 !== undefined ? Math.max(layer.y, layer.y2) + 1 : layer.y + (layer.height ?? Math.ceil([16, 28, 44][layer.weight - 1] * 1.25));
  dx = clamp(dx, -x1, width - x2);
  dy = clamp(dy, -y1, height - y2);
  return { ...layer, x: layer.x + dx, y: layer.y + dy, ...(layer.type === 'arrow' ? { x2: layer.x2 + dx, y2: layer.y2 + dy } : {}) };
}

/** The host owns the original Blob, history, clipboard, download and persistence. */
export async function mountImageEditor({ container, blob, state = null, original = false, t = en => en, onChange, onError, signal, icon }) {
  signal?.throwIfAborted();
  const lease = openImage(blob);
  const stopDecoding = () => lease.close();
  signal?.addEventListener('abort', stopDecoding, { once: true });
  let image, current;
  try {
    image = await lease.ready;
    signal?.throwIfAborted();
    current = validateImageState(state, image.naturalWidth, image.naturalHeight);
  } catch (error) {
    lease.close();
    throw error;
  } finally { signal?.removeEventListener('abort', stopDecoding); }
  try {
    return createEditor({ container, blob, original, t, onChange, onError, signal, lease, image, current, icon });
  } catch (error) {
    lease.close();
    throw error;
  }
}

function createEditor({ container, blob, original, t, onChange, onError, signal, lease, image, current, icon }) {
  const width = image.naturalWidth, height = image.naturalHeight;
  const source = fullRect(width, height);
  const originalSize = blob.size;
  const prefix = `stash-img-${++mounts}`;
  const lifetime = new AbortController();
  const listen = (node, event, handler) => node.addEventListener(event, handler, { signal: lifetime.signal });
  const label = tool => t(...names[tool]);
  const report = error => {
    if (!destroyed) {
      alert.textContent = t('Image edit could not be completed.', '无法完成图片编辑。');
      onError?.(error);
    }
  };
  const guard = handler => event => {
    if (original || destroyed) return;
    try { handler(event); } catch (error) { report(error); }
  };
  const makeButton = (text, handler, symbol = '') => {
    const node = element('button', 'stash-button');
    node.type = 'button';
    node.title = text;
    if (symbol && icon) node.append(icon(symbol));
    node.append(document.createTextNode(text));
    listen(node, 'click', guard(handler));
    return node;
  };
  const makeField = (text, node) => {
    const field = element('label', 'stash-img-field');
    field.append(element('span', null, text), node);
    return field;
  };
  const numberInput = (min, max, step) => Object.assign(element('input'), { type: 'number', inputMode: step === 1 ? 'numeric' : 'decimal', min, max, step });
  const box = (legend, className) => {
    const fieldset = element('section', className);
    fieldset.setAttribute('role', 'group');
    fieldset.setAttribute('aria-label', legend);
    fieldset.append(element('h3', 'stash-img-panel-title', legend));
    return fieldset;
  };

  const editor = element('section', 'stash-img');
  editor.setAttribute('aria-label', t('Image editor', '图片编辑器'));
  const toolbar = box(t('Image tools', '图片工具'), 'stash-img-toolbar');
  const tools = {};
  for (const key of Object.keys(names)) {
    const control = tools[key] = makeButton(label(key), () => {
      cancelDrag();
      if (textEdit) finishText(true);
      tool = key;
      if (key !== 'select') selected = null;
      sync();
    }, ({ select: 'mouse-pointer-2', crop: 'crop', rect: 'square', ellipse: 'circle', arrow: 'arrow-up-right', highlight: 'highlighter', text: 'type', mosaic: 'grid-2x2', blur: 'scan-eye' })[key]);
    control.dataset.tool = key;
    toolbar.append(control);
  }

  const hint = element('p', 'stash-img-hint');
  hint.id = `${prefix}-hint`;
  const stage = element('div', 'stash-img-stage');
  const board = element('div', 'stash-img-board');
  const preview = element('canvas', 'stash-img-preview');
  preview.setAttribute('aria-hidden', 'true');
  const overlay = element('canvas', 'stash-img-overlay');
  overlay.setAttribute('aria-label', t('Image preview', '图片预览'));
  overlay.setAttribute('aria-describedby', hint.id);
  board.append(preview, overlay);
  stage.append(board);
  const workbench = element('div', 'stash-img-workbench');
  const main = element('div', 'stash-img-main');
  const side = element('div', 'stash-img-side');
  const canvasHelp = element('div', 'stash-img-canvas-help');
  const center = makeButton(t('Add at center', '在中央添加'), addAtCenter, 'plus');
  const alert = element('p', 'stash-img-error');
  alert.setAttribute('role', 'alert');
  canvasHelp.append(hint, center);
  main.append(stage, canvasHelp, alert);
  workbench.append(main, side);
  editor.append(toolbar, workbench);

  const cropPanel = box(t('Crop area', '裁剪区域'), 'stash-img-panel');
  const ratio = options(element('select'), [['free', t('Free', '自由')], ['1:1', '1:1'], ['16:9', '16:9'], ['4:3', '4:3']]);
  const xywh = [['x', 'X', 0], ['y', 'Y', 0], ['width', t('Width', '宽度'), 1], ['height', t('Height', '高度'), 1]];
  const cropFields = dimsInputs(xywh, numberInput, makeField);
  const clearCrop = makeButton(t('Clear crop', '取消裁剪'), () => changeCrop(null));
  cropPanel.append(makeField(t('Aspect ratio', '裁剪比例'), ratio), cropFields.row, clearCrop);
  for (const option of ratio.options) {
    const pair = ASPECTS[option.value];
    if (pair) option.disabled = pair[0] > width || pair[1] > height;
  }

  const stylePanel = box(t('Tool style', '工具样式'), 'stash-img-panel');
  const palette = element('div', 'stash-img-palette');
  palette.setAttribute('role', 'group');
  palette.setAttribute('aria-label', t('Color', '颜色'));
  const swatches = COLORS.map((color, i) => {
    const swatch = makeButton('', () => setStyle('color', color));
    const name = t(...colorNames[i]);
    swatch.setAttribute('aria-label', name);
    swatch.title = name;
    swatch.style.setProperty('--stash-img-swatch', color);
    palette.append(swatch);
    return swatch;
  });
  const weight = options(element('select'), [[1, t('Small', '小')], [2, t('Medium', '中')], [3, t('Large', '大')]]);
  const weightLabel = makeField('', weight);
  stylePanel.append(palette, weightLabel);
  listen(weight, 'change', guard(() => setStyle('weight', +weight.value)));

  const layerPanel = box(t('Layers', '图层'), 'stash-img-panel');
  const list = element('select');
  list.setAttribute('aria-label', t('Select layer', '选择图层'));
  const editText = makeButton(t('Edit text', '修改文字'), () => {
    const layer = selectedLayer();
    if (layer?.type === 'text') beginText(layer, layer.id);
  });
  const layerFields = dimsInputs([...xywh, ['x2', t('End X', '终点 X'), 0], ['y2', t('End Y', '终点 Y'), 0]], numberInput, makeField);
  const layerActions = element('div', 'stash-img-row');
  const raise = makeButton(t('Raise', '上移'), () => moveLayer(1));
  const lower = makeButton(t('Lower', '下移'), () => moveLayer(-1));
  const remove = makeButton(t('Delete', '删除'), deleteLayer);
  layerActions.append(raise, lower, remove);
  layerPanel.append(list, layerFields.row, editText, layerActions);
  listen(list, 'change', guard(() => {
    selected = list.value || null;
    tool = 'select';
    sync();
  }));

  const outputPanel = box(t('Output', '输出'), 'stash-img-panel');
  const sizeMode = options(element('select'), [['percent', t('Percent', '百分比')], ['pixels', t('Pixels', '像素')]]);
  const lock = Object.assign(element('input'), { type: 'checkbox' });
  const lockField = makeField(t('Lock width / height ratio', '锁定宽高比'), lock);
  lockField.classList.add('stash-img-check');
  const percent = numberInput(.01, 400, .01);
  const percentField = makeField(t('Scale (%)', '缩放 (%)'), percent);
  const sizeFields = dimsInputs(xywh.slice(2), numberInput, makeField);
  const format = options(element('select'), FORMATS.map((mime, i) => [mime, formatNames[i]]));
  const quality = Object.assign(element('input'), { type: 'range', min: 0, max: 100, step: 1 });
  const qualityField = makeField('', quality);
  const estimate = element('p', 'stash-img-estimate');
  estimate.setAttribute('role', 'status');
  estimate.setAttribute('aria-live', 'polite');
  outputPanel.append(makeField(t('Size by', '大小单位'), sizeMode), percentField, sizeFields.row, lockField,
    makeField(t('File format', '文件格式'), format), qualityField, estimate);
  side.append(cropPanel, layerPanel, stylePanel, outputPanel);

  let tool = 'select', selected = null;
  const defaults = new Map();
  let animation = 0, drag = null, textEdit = null, destroyed = false;
  let previewKey = '', displayArea = source;
  let estimateTimer, estimateVersion = 0, encoding;
  let resizeObserver;
  const hints = {
    select: t('Drag a layer to move it, or select one in Layers. Use arrow keys to nudge it.', '拖拽移动图层，或从「图层」中选择。用方向键微调位置。'),
    crop: t('Drag a crop box or enter its position and size.', '拖出裁剪框，或输入位置和尺寸。'),
    text: t('Click the image to type. Select the text layer to move it.', '点击图片输入文字。选中文字图层即可移动。'),
    mask: t('Drag to hide an area. Heavy mosaic is harder to read than a light blur.', '拖拽框选打码区域。较强的马赛克比轻度模糊更难辨认。'),
    shapes: t('Drag to draw on the image.', '在图片上拖拽绘制。'),
  };

  function selectedLayer() { return current.layers.find(layer => layer.id === selected); }

  function asDraft(kind) {
    if (!defaults.has(kind)) defaults.set(kind, { color: kind === 'highlight' ? COLORS[1] : COLORS[0], weight: PRIVACY.includes(kind) ? 3 : 2 });
    return defaults.get(kind);
  }

  function commit(next) {
    const normalized = validateImageState(next, width, height);
    if (JSON.stringify(current) === JSON.stringify(normalized)) { sync(); return; }
    current = normalized;
    alert.textContent = '';
    sync();
    scheduleEstimate();
    try { onChange?.(current); } catch (error) { report(error); }
  }

  function changeCrop(crop, cropAspect = current.cropAspect) {
    const region = crop ?? source;
    commit({ ...current, crop, cropAspect, resize: croppedResize(current.resize, region) });
  }

  listen(ratio, 'change', guard(() => {
    let crop = current.crop;
    const pair = ASPECTS[ratio.value];
    if (crop && pair) {
      const [rw, rh] = pair;
      const scale = Math.min(Math.floor(Math.min(width / rw, height / rh)), Math.max(1, Math.floor(Math.min(crop.width / rw, crop.height / rh))));
      const w = rw * scale, h = rh * scale;
      crop = { x: clamp(crop.x + Math.round((crop.width - w) / 2), 0, width - w), y: clamp(crop.y + Math.round((crop.height - h) / 2), 0, height - h), width: w, height: h };
    }
    changeCrop(crop, ratio.value);
  }));

  function inputNumber(control, fallback) { return Number.isFinite(control.valueAsNumber) ? control.valueAsNumber : fallback; }

  function initialCrop() {
    const pair = ASPECTS[current.cropAspect];
    if (!pair) return source;
    const [rw, rh] = pair;
    const k = Math.floor(Math.min(width / rw, height / rh));
    return { x: 0, y: 0, width: rw * k, height: rh * k };
  }

  for (const [key, control] of Object.entries(cropFields.inputs)) listen(control, 'change', guard(() => {
    const crop = { ...(current.crop ?? initialCrop()) };
    const value = Math.round(inputNumber(control, crop[key]));
    if (key === 'x' || key === 'y') crop[key] = clamp(value, 0, key === 'x' ? width - crop.width : height - crop.height);
    else {
      const pair = ASPECTS[current.cropAspect];
      if (!pair) crop[key] = clamp(value, 1, key === 'width' ? width - crop.x : height - crop.y);
      else {
        const [rw, rh] = pair;
        const k = clamp(Math.round(value / (key === 'width' ? rw : rh)), 1, Math.floor(Math.min(width / rw, height / rh)));
        crop.width = k * rw;
        crop.height = k * rh;
        crop.x = Math.min(crop.x, width - crop.width);
        crop.y = Math.min(crop.y, height - crop.height);
      }
    }
    changeCrop(crop);
  }));

  function updateLayer(layer) {
    commit({ ...current, layers: current.layers.map(entry => entry.id === layer.id ? layer : entry) });
  }

  function setStyle(key, value) {
    const layer = selectedLayer();
    if (layer) updateLayer({ ...layer, [key]: value });
    else { asDraft(tool)[key] = value; sync(); }
  }

  function moveLayer(delta) {
    const layers = [...current.layers], index = layers.findIndex(layer => layer.id === selected);
    if (index < 0 || index + delta < 0 || index + delta >= layers.length) return;
    [layers[index], layers[index + delta]] = [layers[index + delta], layers[index]];
    commit({ ...current, layers });
  }

  function deleteLayer() {
    if (!selected) return;
    const index = current.layers.findIndex(layer => layer.id === selected);
    const layers = current.layers.filter(layer => layer.id !== selected);
    selected = layers[Math.min(index, layers.length - 1)]?.id ?? null;
    // Move focus before removing or disabling the focused delete control.
    if (document.activeElement === remove) (layers.length ? list : tools.select).focus();
    commit({ ...current, layers });
  }

  for (const [key, control] of Object.entries(layerFields.inputs)) listen(control, 'change', guard(() => {
    const layer = selectedLayer();
    if (!layer || layer[key] === undefined) return;
    const value = Math.round(inputNumber(control, layer[key]));
    let next;
    if (key === 'x' || key === 'y') next = translateLayer(layer, key === 'x' ? value - layer.x : 0, key === 'y' ? value - layer.y : 0, width, height);
    else {
      const max = { width: width - layer.x, height: height - layer.y, x2: width - 1, y2: height - 1 }[key];
      next = { ...layer, [key]: clamp(value, key.endsWith('2') ? 0 : 1, max) };
    }
    updateLayer(next);
  }));

  function editResize(resize) { commit({ ...current, resize }); }

  listen(sizeMode, 'change', guard(() => {
    const area = current.crop ?? source, { locked } = current.resize;
    const size = outputDimensions(area, current.resize);
    if (sizeMode.value === 'pixels') editResize({ mode: 'pixels', locked, ...(locked ? resizePixels('width', size.width, size.height, area, true) : size) });
    else editResize({ mode: 'percent', locked, percent: fitPercent(100 * size.width / area.width, area) });
  }));
  listen(percent, 'change', guard(() => editResize({ ...current.resize, percent: fitPercent(inputNumber(percent, current.resize.percent), current.crop ?? source) })));
  for (const [key, control] of Object.entries(sizeFields.inputs)) listen(control, 'change', guard(() => {
    const resize = current.resize, other = key === 'width' ? resize.height : resize.width;
    editResize({ ...resize, ...resizePixels(key, inputNumber(control, resize[key]), other, current.crop ?? source, resize.locked) });
  }));
  listen(lock, 'change', guard(() => editResize(croppedResize({ ...current.resize, locked: lock.checked }, current.crop ?? source))));
  listen(format, 'change', guard(() => commit({ ...current, format: format.value })));
  function qualityCaption(value) {
    qualityField.firstChild.textContent = t(`Quality: ${value}%`, `质量：${value}%`);
    quality.setAttribute('aria-valuetext', `${value}%`);
  }
  listen(quality, 'input', guard(() => {
    qualityCaption(+quality.value);
    scheduleEstimate({ ...current, quality: +quality.value / 100 });
  }));
  listen(quality, 'change', guard(() => commit({ ...current, quality: +quality.value / 100 })));

  function bytes(size) {
    if (size < 1024) return `${size} B`;
    return size >= 1024 ** 2 ? `${(size / 1024 ** 2).toFixed(2)} MiB` : `${(size / 1024).toFixed(1)} KiB`;
  }

  async function makeOutput(snapshot, active = () => true) {
    if (encoding?.snapshot === snapshot) return encoding.pending;
    while (encoding) {
      try { await encoding.pending; } catch { /* the caller handles its own encoding failure */ }
      if (encoding?.snapshot === snapshot) return encoding.pending;
    }
    if (destroyed) throw new DOMException('Image editor closed', 'AbortError');
    if (!active()) return null;
    const pending = encodeImage(image, snapshot);
    encoding = { snapshot, pending };
    try { return await pending; }
    finally { if (encoding?.pending === pending) encoding = null; }
  }

  function scheduleEstimate(snapshot = current) {
    const version = ++estimateVersion;
    clearTimeout(estimateTimer);
    const size = original ? source : outputDimensions(snapshot.crop ?? source, snapshot.resize);
    const dimensions = `${size.width} × ${size.height}`;
    estimate.textContent = original ? `${dimensions} — ${bytes(originalSize)}` : `${dimensions} — ${t('Measuring…', '正在计算…')}`;
    if (original) return;
    estimateTimer = setTimeout(async () => {
      try {
        const result = await makeOutput(snapshot, () => version === estimateVersion);
        if (result && !destroyed && version === estimateVersion) estimate.textContent = `${dimensions} — ${bytes(result.size)}`;
      } catch {
        if (!destroyed && version === estimateVersion) estimate.textContent = `${dimensions} — ${t('Size unavailable for this format', '无法计算此格式的大小')}`;
      }
    }, 400);
  }

  function sync() {
    toolbar.disabled = layerPanel.disabled = cropPanel.disabled = stylePanel.disabled = outputPanel.disabled = original;
    for (const [key, button] of Object.entries(tools)) button.setAttribute('aria-pressed', String(!original && key === tool));
    overlay.tabIndex = original ? -1 : 0;
    overlay.dataset.tool = original ? 'original' : tool;
    hint.textContent = original ? t('Original image. Editing is read-only.', '原始图片。当前不可编辑。') :
      hints[PRIVACY.includes(tool) ? 'mask' : tool] ?? hints.shapes;
    center.hidden = original || tool === 'crop' || tool === 'select';
    cropPanel.hidden = original || tool !== 'crop';
    ratio.value = current.cropAspect;
    clearCrop.disabled = !current.crop;
    const crop = current.crop ?? initialCrop();
    for (const [key, input] of Object.entries(cropFields.inputs)) input.value = crop[key];

    const layer = selectedLayer(), kind = layer?.type ?? tool;
    const style = layer ?? asDraft(kind);
    stylePanel.hidden = original || kind === 'select' || kind === 'crop';
    palette.hidden = PRIVACY.includes(kind);
    for (const [i, swatch] of swatches.entries()) swatch.setAttribute('aria-pressed', String(style.color === COLORS[i]));
    weight.value = style.weight;
    weightLabel.firstChild.textContent = kind === 'text' ? t('Text size', '字号') :
      PRIVACY.includes(kind) ? t('Strength', '强度') : t('Line width', '线宽');
    layerPanel.hidden = original || !current.layers.length;
    const signature = JSON.stringify(current.layers.map(item => [item.id, item.type, item.text]));
    if (list.dataset.signature !== signature) {
      list.dataset.signature = signature;
      list.replaceChildren(new Option(t('No layer selected', '未选择图层'), ''));
      for (let i = current.layers.length - 1; i >= 0; i--) {
        const item = current.layers[i];
        const text = item.text;
        list.add(new Option(`${i + 1}. ${label(item.type)}${text ? `: ${text.slice(0, 32)}` : ''}`, item.id));
      }
    }
    list.value = selected ?? '';
    for (const [key, input] of Object.entries(layerFields.inputs)) {
      input.parentElement.hidden = layer?.[key] === undefined;
      if (layer?.[key] !== undefined) input.value = layer[key];
    }
    editText.hidden = layer?.type !== 'text';
    layerActions.hidden = !layer;
    const at = current.layers.indexOf(layer);
    raise.disabled = at === current.layers.length - 1;
    lower.disabled = at <= 0;

    const resize = current.resize;
    sizeMode.value = resize.mode;
    percentField.hidden = resize.mode !== 'percent';
    sizeFields.row.hidden = lockField.hidden = resize.mode !== 'pixels';
    if (resize.mode === 'percent') percent.value = resize.percent;
    else for (const [key, input] of Object.entries(sizeFields.inputs)) input.value = resize[key];
    lock.checked = resize.locked;
    format.value = current.format;
    qualityField.hidden = current.format === 'image/png';
    quality.value = Math.round(100 * current.quality);
    qualityCaption(+quality.value);
    requestPaint();
  }

  function requestPaint() {
    if (!destroyed && !animation) animation = requestAnimationFrame(() => {
      animation = 0;
      try { paint(); } catch (error) { report(error); }
    });
  }

  function drawOutline(ctx, rect, sx, sy, dx, dy, draft = false) {
    const x = rect.x * sx + dx, y = rect.y * sy + dy, w = rect.width * sx, h = rect.height * sy;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = draft ? '#ffcf3a' : '#fff';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
  }

  function paint() {
    const cropMode = !original && tool === 'crop';
    displayArea = original || cropMode ? source : current.crop ?? source;
    const size = original || cropMode ? source : outputDimensions(displayArea, current.resize);
    const availableWidth = stage.clientWidth;
    if (!availableWidth) return;
    const scale = Math.min(availableWidth / size.width, Math.min(560, window.innerHeight * .52) / size.height);
    const cssWidth = Math.max(1, size.width * scale), cssHeight = Math.max(1, size.height * scale);
    board.style.width = `${cssWidth}px`;
    board.style.height = `${cssHeight}px`;
    const pxRatio = Math.min(devicePixelRatio || 1, 1.6, (drag ? 640 : 1100) / Math.max(cssWidth, cssHeight));
    const w = Math.max(1, Math.round(cssWidth * pxRatio)), h = Math.max(1, Math.round(cssHeight * pxRatio));
    const effectiveLayers = original ? [] : drag?.next && drag.type !== 'crop' && drag.type !== 'crop-move'
      ? drag.type === 'move' ? current.layers.map(layer => layer.id === drag.next.id ? drag.next : layer) : [...current.layers, drag.next]
      : current.layers;
    const key = JSON.stringify([displayArea, w, h, effectiveLayers, !original && !cropMode && current.format === 'image/jpeg']);
    if (key !== previewKey) {
      if (preview.width !== w) preview.width = overlay.width = w;
      if (preview.height !== h) preview.height = overlay.height = h;
      compose(preview, image, displayArea, effectiveLayers, { white: !original && !cropMode && current.format === 'image/jpeg' });
      previewKey = key;
    }
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (original) return;
    const sx = w / displayArea.width, sy = h / displayArea.height, dx = -displayArea.x * sx, dy = -displayArea.y * sy;
    if (cropMode) {
      const rect = drag?.next ?? current.crop;
      if (rect) {
        ctx.fillStyle = 'rgb(0 0 0 / .49)';
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.rect(rect.x * sx, rect.y * sy, rect.width * sx, rect.height * sy);
        ctx.fill('evenodd');
        drawOutline(ctx, rect, sx, sy, dx, dy, !!drag);
      }
    } else {
      const layer = drag?.next ?? selectedLayer();
      if (layer) drawOutline(ctx, layerBox(ctx, layer), sx, sy, dx, dy, !!drag);
    }
    if (textEdit) positionText();
  }

  function point(event) {
    const rect = overlay.getBoundingClientRect();
    return {
      x: clamp(Math.round((event.clientX - rect.left) / rect.width * displayArea.width) + displayArea.x, displayArea.x, displayArea.x + displayArea.width),
      y: clamp(Math.round((event.clientY - rect.top) / rect.height * displayArea.height) + displayArea.y, displayArea.y, displayArea.y + displayArea.height),
    };
  }

  function pixel(p) {
    return { x: Math.min(p.x, displayArea.x + displayArea.width - 1), y: Math.min(p.y, displayArea.y + displayArea.height - 1) };
  }

  function hit(p) {
    const ctx = overlay.getContext('2d');
    const bounds = overlay.getBoundingClientRect();
    const padX = 5 * displayArea.width / bounds.width, padY = 5 * displayArea.height / bounds.height;
    for (let i = current.layers.length - 1; i >= 0; i--) {
      const layer = current.layers[i];
      const box = layerBox(ctx, layer);
      if (p.x >= box.x - padX && p.x <= box.x + box.width + padX && p.y >= box.y - padY && p.y <= box.y + box.height + padY) {
        if (layer.type !== 'arrow') return layer;
        // Distance to the arrow shaft, in CSS pixels, not its entire bounding box.
        const sx = 5 / padX, sy = 5 / padY;
        const vx = (layer.x2 - layer.x) * sx, vy = (layer.y2 - layer.y) * sy;
        const px = (p.x - layer.x) * sx, py = (p.y - layer.y) * sy;
        const step = clamp((px * vx + py * vy) / (vx * vx + vy * vy || 1), 0, 1);
        if (Math.hypot(px - vx * step, py - vy * step) <= 12) return layer;
      }
    }
    return null;
  }

  function newID() {
    // An ID is local to the vector state; the fallback also works on HTTP.
    let i = 1;
    const occupied = new Set(current.layers.map(layer => layer.id));
    while (occupied.has(`layer-${i}`)) i++;
    return `layer-${i}`;
  }

  function canAdd() {
    if (current.layers.length < MAX_LAYERS) return true;
    alert.textContent = t(`Up to ${MAX_LAYERS} layers per image. Delete a layer to add another.`, `每张图片最多 ${MAX_LAYERS} 个图层，请先删除一个图层。`);
    return false;
  }

  function addLayer(layer) {
    if (!canAdd()) return;
    selected = layer.id;
    commit({ ...current, layers: [...current.layers, layer] });
  }

  function addAtCenter() {
    if (!canAdd()) return;
    const area = current.crop ?? source;
    const point = { x: area.x + Math.floor(area.width / 2), y: area.y + Math.floor(area.height / 2) };
    if (tool === 'text') { beginText(point); return; }
    const w = Math.max(1, Math.round(area.width * .4)), h = Math.max(1, Math.round(area.height * .25));
    const x = area.x + Math.floor((area.width - w) / 2), y = area.y + Math.floor((area.height - h) / 2);
    const { color, weight } = asDraft(tool);
    const style = PRIVACY.includes(tool) ? { weight } : { color, weight };
    const geometry = tool === 'arrow' ? { x2: Math.min(x + w, width - 1), y2: Math.min(y + h, height - 1) } : { width: w, height: h };
    const layer = { id: newID(), type: tool, x, y, ...style, ...geometry };
    overlay.focus({ preventScroll: true });
    addLayer(layer);
  }

  listen(overlay, 'pointerdown', guard(event => {
    if (event.button !== 0 || !event.isPrimary || drag) return;
    event.preventDefault();
    const p = point(event);
    const anchor = pixel(p);
    if (textEdit) { finishText(true); return; }
    overlay.focus({ preventScroll: true });
    if (tool === 'text') {
      if (canAdd()) beginText(anchor);
      return;
    }
    if (tool === 'select') {
      const layer = hit(p);
      selected = layer?.id ?? null;
      sync();
      if (!layer) return;
      drag = { id: event.pointerId, anchor, type: 'move', layer };
    } else {
      if (tool !== 'crop' && !canAdd()) return;
      const crop = current.crop;
      const insideCrop = tool === 'crop' && crop && p.x >= crop.x && p.x <= crop.x + crop.width && p.y >= crop.y && p.y <= crop.y + crop.height;
      drag = { id: event.pointerId, anchor, type: insideCrop ? 'crop-move' : tool, layerId: newID(), crop };
    }
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    overlay.setPointerCapture(event.pointerId);
  }));

  function changeDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const { type, anchor, layer, layerId, clientX, clientY, crop } = drag;
    if (!drag.next && Math.hypot(clientX - event.clientX, clientY - event.clientY) < 2) return;
    const p = point(event), at = pixel(p);
    let next;
    if (type === 'move') next = translateLayer(layer, at.x - anchor.x, at.y - anchor.y, width, height);
    else if (type === 'crop') next = boundedRect(anchor, p, width, height, ASPECTS[current.cropAspect]);
    else if (type === 'crop-move') next = translateLayer({ ...crop, type: 'rect' }, p.x - anchor.x, p.y - anchor.y, width, height);
    else {
      const { color, weight } = asDraft(type);
      next = { id: layerId, type, weight, ...(PRIVACY.includes(type) ? {} : { color }) };
      if (type === 'arrow') Object.assign(next, anchor, { x2: at.x, y2: at.y });
      else Object.assign(next, boundedRect(anchor, p, width, height, null));
    }
    drag.next = next;
    requestPaint();
  }

  function cancelDrag() {
    const id = drag?.id;
    drag = null;
    if (id !== undefined && overlay.hasPointerCapture(id)) overlay.releasePointerCapture(id);
    requestPaint();
  }

  listen(overlay, 'pointermove', guard(changeDrag));
  listen(overlay, 'pointerup', guard(event => {
    if (event.pointerId !== drag?.id) return;
    changeDrag(event);
    const { type, next } = drag;
    cancelDrag();
    if (!next) return;
    if (type === 'crop' || type === 'crop-move') changeCrop(next);
    else if (type === 'move') updateLayer(next);
    else addLayer(next);
  }));
  for (const event of ['pointercancel', 'lostpointercapture']) listen(overlay, event, e => {
    if (e.pointerId === drag?.id) cancelDrag();
  });
  listen(overlay, 'dblclick', guard(event => {
    if (tool === 'select' && hit(point(event))?.type === 'text') {
      const layer = hit(point(event));
      beginText(layer, layer.id);
    }
  }));

  function positionText() {
    const { wrap, at } = textEdit;
    const x = (at.x - displayArea.x) * board.clientWidth / displayArea.width;
    const y = (at.y - displayArea.y) * board.clientHeight / displayArea.height;
    const w = Math.min(stage.clientWidth, 300);
    wrap.style.width = `${w}px`;
    wrap.style.left = `${clamp(x, (board.clientWidth - stage.clientWidth) / 2, (board.clientWidth + stage.clientWidth) / 2 - w)}px`;
    wrap.style.top = `${clamp(y, 0, Math.max(0, board.clientHeight - 44))}px`;
  }

  function beginText(at, id) {
    if (textEdit) finishText(true);
    const layer = id ? current.layers.find(item => item.id === id) : null;
    const wrap = element('div', 'stash-img-inline-editor');
    const control = Object.assign(element('input'), { type: 'text', maxLength: MAX_TEXT, value: layer?.text ?? '', placeholder: t('Type here…', '在此输入…') });
    control.setAttribute('aria-label', t('Image annotation text', '图片标注文字'));
    const done = element('button', 'stash-button', t('Done', '完成'));
    done.type = 'button';
    wrap.append(control, done);
    board.append(wrap);
    textEdit = { wrap, control, at: pixel(at), id, listeners: new AbortController() };
    const on = (node, name, handler) => node.addEventListener(name, handler, { signal: textEdit.listeners.signal });
    on(wrap, 'keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Escape' || (event.key === 'Enter' && event.target === control)) {
        event.stopPropagation();
        event.preventDefault();
        finishText(event.key === 'Enter', true);
      }
    });
    on(done, 'click', () => finishText(true, true));
    on(wrap, 'focusout', event => {
      if (!wrap.contains(event.relatedTarget)) finishText(true);
    });
    positionText();
    control.focus({ preventScroll: true });
    control.select();
  }

  function finishText(save, focus = false) {
    if (!textEdit) return;
    const { wrap, control, at, id, listeners } = textEdit;
    textEdit = null;
    listeners.abort();
    wrap.remove();
    if (focus) overlay.focus({ preventScroll: true });
    const text = control.value.replace(/[\u0000-\u001f\u007f\u2028\u2029]/gu, ' ').trim();
    if (!save || !text || original || destroyed) return;
    try {
      if (id) {
        const layer = current.layers.find(item => item.id === id);
        if (layer) updateLayer({ ...layer, text });
      } else addLayer({ id: newID(), type: 'text', ...at, text, ...asDraft('text') });
    } catch (error) { report(error); }
  }

  listen(overlay, 'keydown', guard(event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const layer = selectedLayer(), step = event.shiftKey ? 10 : 1;
    const direction = { ArrowLeft: [-step, 0], ArrowUp: [0, -step], ArrowRight: [step, 0], ArrowDown: [0, step] }[event.key];
    let act;
    if (event.key === 'Escape' && drag) act = cancelDrag;
    else if (event.key === 'Enter' && !['select', 'crop'].includes(tool)) act = addAtCenter;
    else if (event.key === 'Enter' && layer?.type === 'text') act = () => beginText(layer, layer.id);
    else if (layer && direction) act = () => updateLayer(translateLayer(layer, ...direction, width, height));
    else if (layer && ['Delete', 'Backspace'].includes(event.key)) act = deleteLayer;
    if (act) { event.preventDefault(); event.stopPropagation(); act(); }
  }));

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    ++estimateVersion;
    clearTimeout(estimateTimer);
    cancelAnimationFrame(animation);
    lifetime.abort();
    finishText(false);
    cancelDrag();
    resizeObserver?.disconnect();
    editor.remove();
    preview.width = preview.height = overlay.width = overlay.height = 1;
    lease.close();
    image = null;
    blob = null;
  }

  try {
    container.append(editor);
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(requestPaint);
      resizeObserver.observe(stage);
    }
    listen(window, 'resize', requestPaint);
    if (signal) listen(signal, 'abort', destroy);
    sync();
    scheduleEstimate();
  } catch (error) { destroy(); throw error; }

  return {
    setState(next, showOriginal = false) {
      if (destroyed || (next === current && original === !!showOriginal)) return;
      try {
        const normalized = validateImageState(next, width, height);
        finishText(false);
        cancelDrag();
        current = normalized;
        original = !!showOriginal;
        if (!selectedLayer()) selected = null;
        alert.textContent = '';
        sync();
        scheduleEstimate();
      } catch (error) { report(error); }
    },
    destroy,
    async output() {
      if (destroyed) throw new DOMException('Image editor closed', 'AbortError');
      if (original) return blob;
      if (textEdit) finishText(true);
      return makeOutput(current);
    },
  };
}

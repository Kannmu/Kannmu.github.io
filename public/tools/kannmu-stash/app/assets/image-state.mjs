export const MAX_INPUT_BYTES = 32 * 1024 * 1024;
export const MAX_SIDE = 8192;
export const MAX_PIXELS = 24_000_000;
export const MAX_LAYERS = 64;
export const MAX_TEXT = 256;
export const FORMATS = Object.freeze(['image/png', 'image/jpeg', 'image/webp']);
export const ASPECTS = Object.freeze({ free: null, '1:1': [1, 1], '16:9': [16, 9], '4:3': [4, 3] });
export const COLORS = Object.freeze(['#ff453a', '#ffcb24', '#36b97a', '#2196ff', '#181818', '#ffffff']);
export const LAYERS = Object.freeze(['rect', 'ellipse', 'arrow', 'highlight', 'text', 'mosaic', 'blur']);
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const fullRect = (width, height) => ({ x: 0, y: 0, width, height });
const fail = field => { throw new Error(`Invalid image ${field}`); };

export function checkDimensions(width, height) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= MAX_SIDE) || width * height > MAX_PIXELS) {
    throw new Error(`Image exceeds the supported dimensions (${MAX_SIDE}px per side, 24 MP)`);
  }
}

function object(value, fields) {
  if (!value || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('object');
  for (const key of Reflect.ownKeys(value)) {
    if (!fields.includes(key) || !Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value')) fail('field');
  }
  return value;
}

function num(value, min, max, field) {
  if (!Number.isFinite(value) || value < min || value > max) fail(field);
  return value;
}

function int(value, min, max, field) {
  if (!Number.isInteger(value)) fail(field);
  return num(value, min, max, field);
}

function oneOf(value, list, field) {
  if (!list.includes(value)) fail(field);
  return value;
}

export function outputDimensions(crop, resize) {
  if (resize.mode === 'pixels') return { width: resize.width, height: resize.height };
  return {
    width: Math.max(1, Math.round(crop.width * resize.percent / 100)),
    height: Math.max(1, Math.round(crop.height * resize.percent / 100)),
  };
}

function rect(value, width, height) {
  const x = int(value.x, 0, width - 1, 'x');
  const y = int(value.y, 0, height - 1, 'y');
  return { x, y, width: int(value.width, 1, width - x, 'width'), height: int(value.height, 1, height - y, 'height') };
}

function maxMultiplier(width, height) {
  return Math.min(MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_PIXELS / (width * height)));
}

export function fitPercent(value, crop) {
  // Account for integer rounding at the allocation ceiling (e.g. a 1 px edge).
  let percent = clamp(Math.round(value * 100) / 100, .01, Math.min(400, Math.floor(10_000 * maxMultiplier(crop.width, crop.height)) / 100));
  for (;;) {
    const { width, height } = outputDimensions(crop, { mode: 'percent', percent });
    if (width * height <= MAX_PIXELS && width <= MAX_SIDE && height <= MAX_SIDE) return percent;
    percent = Math.max(.01, Math.round((percent - .01) * 100) / 100);
  }
}

export function resizePixels(key, value, otherValue, crop, locked) {
  const otherKey = key === 'width' ? 'height' : 'width';
  if (!locked) return { [key]: clamp(Math.round(value), 1, Math.min(MAX_SIDE, Math.floor(MAX_PIXELS / otherValue))), [otherKey]: otherValue };
  const ratio = crop[otherKey] / crop[key];
  let main = clamp(Math.round(value), 1, Math.max(1, Math.floor(crop[key] * maxMultiplier(crop.width, crop.height))));
  for (;;) {
    const other = Math.max(1, Math.round(main * ratio));
    if (other <= MAX_SIDE && main * other <= MAX_PIXELS) return { [key]: main, [otherKey]: other };
    main--;
  }
}

/** Normalize a parsed JSON value without merging keys into application objects. */
export function validateImageState(value, width, height) {
  checkDimensions(width, height);
  if (value === null) value = {};
  object(value, ['crop', 'cropAspect', 'layers', 'resize', 'format', 'quality']);
  const crop = value.crop === undefined || value.crop === null ? null : rect(object(value.crop, ['x', 'y', 'width', 'height']), width, height);
  const cropAspect = oneOf(value.cropAspect === undefined ? 'free' : value.cropAspect, Object.keys(ASPECTS), 'crop aspect');
  const aspect = ASPECTS[cropAspect];
  if (aspect && (width < aspect[0] || height < aspect[1] || (crop && crop.width * aspect[1] !== crop.height * aspect[0]))) fail('crop aspect');
  const region = crop ?? fullRect(width, height);
  const input = value.resize === undefined ? {} : object(value.resize, ['mode', 'percent', 'width', 'height', 'locked']);
  const mode = oneOf(input.mode === undefined ? 'percent' : input.mode, ['percent', 'pixels'], 'resize mode');
  const locked = input.locked === undefined ? true : input.locked;
  if (typeof locked !== 'boolean') fail('aspect lock');
  // Store only the active size parameters; hidden controls cannot smuggle large values.
  let resize;
  if (mode === 'percent') {
    if (Object.hasOwn(input, 'width') || Object.hasOwn(input, 'height')) fail('resize fields');
    resize = { mode, locked, percent: num(input.percent === undefined ? 100 : input.percent, .01, 400, 'percent') };
  } else {
    if (Object.hasOwn(input, 'percent')) fail('resize fields');
    resize = { mode, locked, width: input.width, height: input.height };
    if (locked) {
      const { width: w, height: h } = resize;
      checkDimensions(w, h);
      if (w !== Math.max(1, Math.round(h * region.width / region.height)) &&
          h !== Math.max(1, Math.round(w * region.height / region.width))) fail('resize aspect');
    }
  }
  const dimensions = outputDimensions(region, resize);
  checkDimensions(dimensions.width, dimensions.height);

  const raw = value.layers === undefined ? [] : value.layers;
  if (!Array.isArray(raw) || Object.getPrototypeOf(raw) !== Array.prototype || raw.length > MAX_LAYERS || Reflect.ownKeys(raw).length !== raw.length + 1) fail('layers');
  const ids = new Set(), layers = [];
  for (let i = 0; i < raw.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(raw, i);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) fail('layer');
    const layer = descriptor.value;
    const base = ['id', 'type', 'x', 'y'];
    const style = ['color', 'weight'];
    object(layer, [...base, 'width', 'height', 'x2', 'y2', 'text', 'fontSize', ...style]);
    const { id, type } = layer;
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,36}$/.test(id) || ids.has(id)) fail('layer id');
    ids.add(id);
    oneOf(type, LAYERS, 'layer type');
    const next = { id, type };
    if (type === 'text' || type === 'arrow') {
      object(layer, [...base, ...style, ...(type === 'text' ? ['text', 'fontSize'] : ['x2', 'y2'])]);
      next.x = int(layer.x, 0, width - 1, 'x');
      next.y = int(layer.y, 0, height - 1, 'y');
      if (type === 'text') {
        if (typeof layer.text !== 'string' || !layer.text.trim() || layer.text.length > MAX_TEXT || /[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/u.test(layer.text)) fail('text');
        next.text = layer.text;
        if (layer.fontSize !== undefined) next.fontSize = int(layer.fontSize, 1, 512, 'font size');
      } else {
        next.x2 = int(layer.x2, 0, width - 1, 'arrow x');
        next.y2 = int(layer.y2, 0, height - 1, 'arrow y');
      }
    } else {
      object(layer, [...base, 'width', 'height', ...(type === 'mosaic' || type === 'blur' ? ['weight'] : style)]);
      Object.assign(next, rect(layer, width, height));
    }
    if (type !== 'mosaic' && type !== 'blur') {
      if (typeof layer.color !== 'string' || !/^#[\da-f]{6}$/i.test(layer.color)) fail('color');
      next.color = layer.color.toLowerCase();
    }
    next.weight = int(layer.weight, 1, 3, 'layer weight');
    layers.push(Object.freeze(next));
  }

  return Object.freeze({
    crop: crop && Object.freeze(crop), cropAspect, layers: Object.freeze(layers), resize: Object.freeze(resize),
    format: oneOf(value.format === undefined ? 'image/png' : value.format, FORMATS, 'format'),
    quality: num(value.quality === undefined ? .9 : value.quality, 0, 1, 'quality'),
  });
}

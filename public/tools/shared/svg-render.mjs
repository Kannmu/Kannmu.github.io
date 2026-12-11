import { canvasOf, encodeCanvas } from './local-photo.mjs';

const svgNS = 'http://www.w3.org/2000/svg';
const xlink = 'http://www.w3.org/1999/xlink';
const elements = new Set('svg g defs symbol switch use rect circle ellipse line polyline polygon path text tspan textPath title desc clipPath mask pattern linearGradient radialGradient stop marker style'.split(' '));
const paint = new Set('color fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-dasharray stroke-dashoffset opacity clip-path clip-rule mask marker-start marker-mid marker-end stop-color stop-opacity font-family font-size font-weight font-style text-anchor text-decoration dominant-baseline alignment-baseline letter-spacing visibility display vector-effect paint-order shape-rendering'.split(' '));
const attributes = new Set([...paint, ...'id class viewBox preserveAspectRatio version x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy rotate width height d points pathLength transform gradientTransform patternTransform gradientUnits spreadMethod clipPathUnits maskUnits maskContentUnits patternUnits patternContentUnits offset markerUnits markerWidth markerHeight refX refY orient startOffset textLength lengthAdjust'.split(' ')]);
const reference = /^#[\w.:-]+$/u;
const urlRef = /url\(\s*(?:"(#[\w.:-]+)"|'(#[\w.:-]+)'|(#[\w.:-]+))\s*\)/gi;
const maxBytes = 2 * 1024 * 1024;
export const svgRasterLimits = Object.freeze({ side: 4096, pixels: 16_000_000 });
const imageViewportLimits = { side: 8192, pixels: 24_000_000 };

/** Recognize a single root, including snippets without xmlns. Parse/clean separately. */
export function standaloneSVGSource(value) {
  const trimmed = String(value).trim();
  const source = (/^(`{3,}|~{3,})[\t ]*(?:svg|xml|html)?[\t ]*\r?\n([\s\S]*?)\r?\n\1[\t ]*$/i.exec(trimmed)?.[2] ?? trimmed)
    .trim().replace(/^<\?xml\s[^?]*\?>\s*/i, '');
  if (!/^(?:<!--[^]*?-->\s*)*<svg(?=[\s/>])/.test(source)) return null;
  const opening = /<\/?([A-Za-z_][\w.:-]*)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'"<>])*>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g;
  let depth = 0, end = 0;
  for (const token of source.matchAll(opening)) {
    if (!token[1]) continue;
    if (depth && source.slice(end, token.index).includes('<') && !/^\s*(?:<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>)/.test(source.slice(end, token.index))) return null;
    if (token[0][1] === '/') --depth;
    else if (!token[0].endsWith('/>')) ++depth;
    end = token.index + token[0].length;
    if (!depth) return /^(?:\s|<!--[\s\S]*?-->)*$/.test(source.slice(end)) ? source : null;
  }
  return null;
}

function length(value) {
  const match = /^(\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?(px|in|cm|mm|q|pt|pc)?$/i.exec(value?.trim() ?? '');
  if (!match) return undefined;
  const n = Number(match[1] + (match[2] ?? '')) * ({ in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, pt: 96 / 72, pc: 16 }[match[3]?.toLowerCase()] ?? 1);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function boundedViewport(width, height, limits) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0) ||
      Math.max(width, height) > limits.side || width * height > limits.pixels) throw new RangeError('svg-size');
  return { width, height };
}

export function svgExportDimensions(width, height, { scale = 2, longEdge } = {}) {
  if (![width, height].every(n => Number.isFinite(n) && n > 0) ||
      (longEdge === undefined ? ![1, 2, 4].includes(scale) : !Number.isInteger(longEdge) || longEdge < 1 || longEdge > svgRasterLimits.side)) {
    throw new RangeError('svg-size');
  }
  const density = longEdge === undefined ? scale : longEdge / Math.max(width, height);
  const w = Math.max(1, Math.round(width * density)), h = Math.max(1, Math.round(height * density));
  return boundedViewport(w, h, svgRasterLimits);
}

function safePaint(value, refs) {
  // Decode no CSS escapes, indirection or non-local URLs. Attributes are
  // serialized by XMLSerializer, never interpolated into markup.
  const found = [];
  const rest = value.replace(urlRef, (_, a, b, c) => { found.push((a ?? b ?? c).slice(1)); return ''; });
  if (!/^[\w\s#%(),.+'"-]*$/u.test(rest) || /\b(?:url|var|attr|src|image|image-set|cross-fade|paint|element)\s*\(/i.test(rest)) return null;
  if (!refs && found.length) return null;
  refs?.push(...found);
  return value;
}

function declarations(value, refs) {
  const result = [];
  for (const declaration of value.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 1) continue;
    const key = declaration.slice(0, colon).trim().toLowerCase();
    if (!paint.has(key)) continue;
    const clean = safePaint(declaration.slice(colon + 1).trim().replace(/\s*!important\s*$/i, ''), refs);
    if (clean) result.push(`${key}:${clean}`);
  }
  return result.join(';');
}

function stylesheet(value) {
  const rules = [];
  // Common exported class rules work without accepting arbitrary CSS, remote
  // fonts, imports, variable/selector tricks, or a reference graph hidden in CSS.
  for (const [, selector, body] of value.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const key = selector.trim();
    if (!/^(?:[.#]?[A-Za-z_][\w-]*)(?:\s*,\s*[.#]?[A-Za-z_][\w-]*){0,15}$/.test(key)) continue;
    const clean = declarations(body);
    if (clean) rules.push(`${key}{${clean}}`);
    if (rules.length >= 128) break;
  }
  return rules.join('');
}

/** Return a bounded, static image factory. The parsed input DOM is never mounted. */
export function prepareSVG(text, { imageViewport = false, intrinsicViewBox = false } = {}) {
  if (typeof text !== 'string' || text.length > maxBytes || new Blob([text]).size > maxBytes || /<!\s*(?:doctype|entity)\b/i.test(text)) throw new Error('svg-source');
  const source = standaloneSVGSource(text);
  if (!source) throw new Error('svg-source');
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const input = doc.documentElement;
  if (input.localName !== 'svg' || (input.namespaceURI && input.namespaceURI !== svgNS) || doc.getElementsByTagName('parsererror').length) throw new Error('svg-source');
  const box = input.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const usableBox = box?.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
  let w = length(input.getAttribute('width')), h = length(input.getAttribute('height'));
  if (w === undefined && h === undefined && usableBox) {
    const multiplier = intrinsicViewBox ? Math.min(1, 1200 / Math.max(box[2], box[3])) : 800 / Math.max(box[2], box[3]);
    w = box[2] * multiplier; h = box[3] * multiplier;
  } else {
    w ??= usableBox && h ? h / box[3] * box[2] : 300;
    h ??= usableBox ? w / box[2] * box[3] : 150;
  }
  if (![w, h].every(Number.isFinite)) throw new RangeError('svg-size');
  const limits = imageViewport || intrinsicViewBox ? imageViewportLimits : svgRasterLimits;
  // Images previously imported into the raster editor must keep their exact
  // coordinate space so a saved crop or redaction never shifts on upgrade.
  const intrinsicScale = intrinsicViewBox ? 1 : Math.min(1, limits.side / Math.max(w, h), Math.sqrt((limits.pixels - 2 * limits.side) / w / h));
  const width = Math.max(1, Math.round(w * intrinsicScale)), height = Math.max(1, Math.round(h * intrinsicScale));
  boundedViewport(width, height, limits);

  const clean = doc.implementation.createDocument(svgNS, 'svg');
  const root = clean.documentElement;
  const byID = new Map(), references = new Map();
  let visited = 0;
  function copy(node, out, depth) {
    if (++visited > 5000 || depth > 32) throw new Error('svg-complexity');
    const refs = [];
    for (const attr of node.attributes) {
      const name = attr.localName, value = attr.value.trim();
      if (name === 'href' && (!attr.namespaceURI || attr.namespaceURI === xlink)) {
        if (reference.test(value) && ['use', 'pattern', 'linearGradient', 'radialGradient', 'textPath'].includes(node.localName)) {
          out.setAttribute(name, value); refs.push(value.slice(1));
        }
      } else if (attr.namespaceURI) continue;
      else if (name === 'style') {
        const style = declarations(value, refs);
        if (style) out.setAttribute(name, style);
      } else if (attributes.has(name)) {
        if (name === 'id') { if (reference.test(`#${value}`) && !byID.has(value)) { byID.set(value, out); out.setAttribute(name, value); } }
        else if (name === 'viewBox' && node === input && !usableBox) continue;
        else if (!paint.has(name) || safePaint(value, refs) !== null) out.setAttribute(name, value);
      }
    }
    references.set(out, refs);
    if (node.localName === 'style') { out.textContent = stylesheet(node.textContent); return; }
    for (const child of node.childNodes) {
      if (child.nodeType === 1 && child.namespaceURI === input.namespaceURI && elements.has(child.localName)) {
        const element = clean.createElementNS(svgNS, child.localName);
        out.append(element);
        copy(child, element, depth + 1);
      } else if ((child.nodeType === 3 || child.nodeType === 4) && ['text', 'title', 'desc', 'tspan', 'textPath'].includes(node.localName)) {
        out.append(clean.createTextNode(child.nodeValue));
      }
    }
  }
  copy(input, root, 0);
  // Bound reference expansion, not just the input DOM. A small chain of
  // repeated symbols, masks, or patterns can otherwise multiply work.
  let budget = 32_000;
  const path = new Set();
  function check(node, depth) {
    if (--budget < 0 || depth > 48 || path.has(node)) throw new Error('svg-complexity');
    path.add(node);
    for (const id of references.get(node)) if (byID.has(id)) check(byID.get(id), depth + 1);
    for (const child of node.children) check(child, depth + 1);
    path.delete(node);
  }
  check(root, 0);
  const blob = (size = { width, height }) => {
    const dimensions = boundedViewport(size.width, size.height, limits);
    if (!usableBox) root.setAttribute('viewBox', `0 0 ${w} ${h}`);
    root.setAttribute('width', dimensions.width);
    root.setAttribute('height', dimensions.height);
    return new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' });
  };
  return { width, height, blob };
}

export function sanitizeSVG(source) { return prepareSVG(source).blob(); }

/** The image element owns the lease until load/error, abort, or disposal. */
export function setSVGImage(image, blob) {
  const url = URL.createObjectURL(blob);
  const release = () => {
    image.removeEventListener('load', release);
    image.removeEventListener('error', release);
    URL.revokeObjectURL(url);
  };
  image.addEventListener('load', release);
  image.addEventListener('error', release);
  image.src = url;
  return release;
}

/** Decode at the requested vector viewport, then encode a PNG or white-backed JPEG. */
export async function renderSVGBlob(text, format = 'image/png', options) {
  if (!['image/png', 'image/jpeg'].includes(format)) throw new Error('svg-format');
  const svg = prepareSVG(text);
  const size = svgExportDimensions(svg.width, svg.height, options ?? { longEdge: Math.min(1600, 2 * Math.max(svg.width, svg.height)) });
  const image = new Image();
  const release = setSVGImage(image, svg.blob(size));
  let canvas;
  try {
    await image.decode();
    canvas = canvasOf(size.width, size.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('svg-canvas');
    if (format === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size.width, size.height); }
    ctx.drawImage(image, 0, 0, size.width, size.height);
    const encoded = await encodeCanvas(canvas, format, .92);
    if (encoded.type !== format) throw new Error('svg-format');
    return encoded;
  } finally {
    release();
    if (canvas) canvas.width = canvas.height = 1;
  }
}

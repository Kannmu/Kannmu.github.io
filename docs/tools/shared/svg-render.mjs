const ns = 'http://www.w3.org/2000/svg';
const allowed = new Set('svg g defs symbol use rect circle ellipse line polyline polygon path text tspan title desc clipPath mask pattern linearGradient radialGradient stop marker style'.split(' '));
const localRef = /^#[A-Za-z_][\w.:-]*$/;
const safeCSS = value => !/[\\@]|\/\*|\b(?:image|image-set|cross-fade|filter|animation|transition)\b/i.test(value) &&
  !/\burl\s*\(/i.test(value.replace(/url\(\s*(?:['"])?#[A-Za-z_][\w.:-]*(?:['"])?\s*\)/gi, ''));

/** Parse and strictly sanitize SVG without ever attaching untrusted nodes to the document. */
export function sanitizeSVG(source, { maxBytes = 2 * 1024 * 1024, logicalSide = 1024 } = {}) {
  const text = String(source);
  if (new Blob([text]).size > maxBytes || /<!\s*(?:doctype|entity)/i.test(text)) throw new Error('Unsupported SVG document');
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root?.localName !== 'svg' || root.namespaceURI !== ns || doc.getElementsByTagName('parsererror').length) throw new Error('Invalid SVG');
  const vb = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const validBox = vb?.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
  const length = value => {
    if (!value || value === 'auto' || value.endsWith('%')) return undefined;
    const hit = /^(\d+(?:\.\d*)?|\.\d+)(?:px)?$/i.exec(value.trim());
    return hit ? Number(hit[1]) : undefined;
  };
  let width = length(root.getAttribute('width')), height = length(root.getAttribute('height'));
  if (width === undefined && height === undefined && validBox) {
    const scale = logicalSide / Math.max(vb[2], vb[3]);
    width = Math.max(1, Math.round(vb[2] * scale)); height = Math.max(1, Math.round(vb[3] * scale));
  } else {
    width ??= validBox && height ? height * vb[2] / vb[3] : 300;
    height ??= validBox ? width * vb[3] / vb[2] : 150;
  }
  width = Math.max(1, Math.min(4096, Math.round(width)));
  height = Math.max(1, Math.min(4096, Math.round(height)));
  if (width * height > 16_000_000) throw new Error('SVG is too large to render');
  const nodes = [root, ...root.querySelectorAll('*')];
  if (nodes.length > 5000) throw new Error('SVG is too complex');
  for (const node of nodes) {
    let depth = 0;
    for (let parent = node.parentElement; parent; parent = parent.parentElement) if (++depth > 32) throw new Error('SVG is too complex');
    if (node.namespaceURI !== ns || !allowed.has(node.localName) || node.localName === 'style' && !safeCSS(node.textContent)) { node.remove(); continue; }
    for (const attr of [...node.attributes]) {
      const name = attr.localName.toLowerCase();
      if (attr.namespaceURI === 'http://www.w3.org/2000/xmlns/') continue;
      if (name === 'href' ? !localRef.test(attr.value) : /^on|^base$|^filter$|^src$/.test(name) ||
        ((name === 'style' || /url\s*\(|\\/i.test(attr.value)) && !safeCSS(attr.value))) node.removeAttributeNode(attr);
    }
  }
  const uses = [...root.querySelectorAll('use')];
  for (const use of uses) {
    const target = doc.getElementById((use.getAttribute('href') ?? '').slice(1));
    if (!target || target.localName === 'use' || target.querySelector('use')) use.remove();
  }
  root.setAttribute('width', String(width)); root.setAttribute('height', String(height));
  return new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' });
}

export async function svgPreviewBlob(text) {
  const source = String(text).trim().replace(/^```(?:svg|xml)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1').replace(/^~~~(?:svg|xml)?\s*\r?\n([\s\S]*?)\r?\n~~~$/i, '$1');
  return sanitizeSVG(source);
}

/** Rasterize a sanitized SVG at bounded 1×/2×/4× density for download and clipboard. */
export async function renderSVGBlob(text, format = 'image/png', scale = 2) {
  if (!['image/png', 'image/jpeg'].includes(format) || ![1, 2, 4].includes(scale)) throw new Error('Unsupported SVG export');
  const blob = await svgPreviewBlob(text);
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const density = Math.min(scale, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * density));
    const height = Math.max(1, Math.round(image.naturalHeight * density));
    if (width * height > 16_000_000) throw new Error('SVG export is too large');
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    if (format === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height); }
    ctx.drawImage(image, 0, 0, width, height);
    const result = await new Promise(resolve => canvas.toBlob(resolve, format, .92));
    canvas.width = canvas.height = 1;
    if (!result) throw new Error('Could not encode SVG export');
    return result;
  } finally { URL.revokeObjectURL(url); }
}

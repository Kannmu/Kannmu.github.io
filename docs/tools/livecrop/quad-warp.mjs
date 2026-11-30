import {canvasLimits, edgeLengths, quadHomography} from './quad.mjs';

const CPU_SOURCE_PIXELS = 4_194_304, GPU_JOB_PIXELS = 24_000_000;
const GPU_CACHE_PIXELS = 1_048_576;
let tail = Promise.resolve(), gpuPromise, retryAt = 0;

function canvasOf(width, height) {
  if (globalThis.document) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  return new OffscreenCanvas(width, height);
}

function context2d(canvas, read = false) {
  const ctx = canvas.getContext('2d', read ? {willReadFrequently: true} : undefined);
  if (!ctx) throw Error('canvas');
  return ctx;
}

function sourceSize(source) {
  const width = source?.naturalWidth ?? source?.videoWidth ?? source?.displayWidth ?? source?.width?.baseVal?.value ?? source?.width;
  const height = source?.naturalHeight ?? source?.videoHeight ?? source?.displayHeight ?? source?.height?.baseVal?.value ?? source?.height;
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError('source');
  return [width, height];
}

function samplingPlan(q, m, sw, sh, width, height) {
  // Retain one neighbor at fractional crop edges. For smaller sources upload the
  // whole texture so immutable preview bitmaps can reuse it as the quad moves.
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  let x = Math.max(0, Math.floor(Math.min(x0, x1, x2, x3) * sw - .5));
  let y = Math.max(0, Math.floor(Math.min(y0, y1, y2, y3) * sh - .5));
  let rw = Math.min(sw, Math.ceil(Math.max(x0, x1, x2, x3) * sw + .5)) - x;
  let rh = Math.min(sh, Math.ceil(Math.max(y0, y1, y2, y3) * sh + .5)) - y;
  const [top, right, bottom, left] = edgeLengths(q, sw, sh);
  // At least two samples per output pixel along the shorter opposing edges.
  // Export normally keeps full precision; reduced previews need fewer texels.
  const scale = Math.min(1, 2 * Math.max(width / Math.min(top, bottom), height / Math.min(right, left)));
  if (scale === 1 && sw * sh <= GPU_CACHE_PIXELS && Math.max(sw, sh) <= 4096) {
    x = y = 0;
    rw = sw;
    rh = sh;
  }
  const w = Math.max(1, Math.ceil(rw * scale)), h = Math.max(1, Math.ceil(rh * scale));
  const hom = m.slice();
  for (let i = 0; i < 3; i++) {
    hom[i] = (sw * m[i] - x * m[i + 6]) / rw;
    hom[i + 3] = (sh * m[i + 3] - y * m[i + 6]) / rh;
  }
  return {x, y, rw, rh, w, h, sw, sh, hom};
}

function drawRegion(ctx, source, p, x, y, w, h) {
  const sx = p.rw / p.w, sy = p.rh / p.h;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, p.x + x * sx, p.y + y * sy, w * sx, h * sy, 0, 0, w, h);
}

function exactRect(q, sw, sh, width, height) {
  const points = q.map((n, i) => n * (i % 2 ? sh : sw));
  const [x, y, tx, ty, bx, by, lx, ly] = points.map(Math.round);
  if (!points.every(n => Math.abs(n - Math.round(n)) < 1e-8)) return null;
  const a = (tx - x) / width, c = (ty - y) / width;
  const b = (lx - x) / height, d = (ly - y) / height;
  if (Math.abs(a) + Math.abs(c) !== 1 || Math.abs(b) + Math.abs(d) !== 1 || a * d - b * c !== 1 ||
      bx !== tx + lx - x || by !== ty + ly - y) return null;
  const left = Math.min(x, bx), top = Math.min(y, by);
  return {left, top, w: Math.abs(bx - x), h: Math.abs(by - y),
    transform: [a, b, c, d, a * (left - x) + c * (top - y), b * (left - x) + d * (top - y)]};
}

function drawExact(source, rect, width, height) {
  const canvas = canvasOf(width, height), ctx = context2d(canvas);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(...rect.transform);
  ctx.drawImage(source, rect.left, rect.top, rect.w, rect.h, 0, 0, rect.w, rect.h);
  ctx.resetTransform();
  ctx.imageSmoothingEnabled = true;
  return canvas;
}

const shader = /* wgsl */ `
struct Projection { x: vec4f, y: vec4f, den: vec4f }
@group(0) @binding(0) var<uniform> p: Projection;
@group(0) @binding(1) var image: texture_2d<f32>;
@group(0) @binding(2) var clampLinear: sampler;
@vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let corners = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(corners[i], 0, 1);
}
@fragment fn fragment(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let uv1 = vec3f(pos.x * p.x.w, pos.y * p.y.w, 1.0);
  let xy = vec2f(dot(p.x.xyz, uv1), dot(p.y.xyz, uv1)) / dot(p.den.xyz, uv1);
  return textureSample(image, clampLinear, xy);
}`;

async function initGPU() {
  const gpu = globalThis.navigator?.gpu;
  if (!gpu) return null;
  const adapter = await gpu.requestAdapter({powerPreference: 'high-performance'});
  if (!adapter || adapter.info?.isFallbackAdapter) return null;
  const dimension = Math.min(canvasLimits().side, adapter.limits.maxTextureDimension2D);
  const device = await adapter.requestDevice({requiredLimits: {maxTextureDimension2D: dimension}});
  const entry = {device, lost: false};
  device.lost.then(() => {
    entry.lost = true;
    retryAt = Date.now() + 1000;
    gpuPromise = undefined;
    entry.context?.unconfigure();
    if (entry.canvas) entry.canvas.width = entry.canvas.height = 1;
    entry.texture?.destroy();
  });
  try {
    const canvas = entry.canvas = canvasOf(1, 1), context = entry.context = canvas.getContext('webgpu');
    if (!context) throw Error('webgpu');
    const format = gpu.getPreferredCanvasFormat();
    context.configure({device, format, alphaMode: 'premultiplied'});
    const module = device.createShaderModule({code: shader});
    entry.pipe = await device.createRenderPipelineAsync({
      layout: 'auto', vertex: {module, entryPoint: 'vertex'},
      fragment: {module, entryPoint: 'fragment', targets: [{format}]},
    });
    entry.sampler = device.createSampler({minFilter: 'linear', magFilter: 'linear'});
    entry.uniform = device.createBuffer({size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
    return entry.lost ? null : entry;
  } catch (error) {
    device.destroy();
    throw error;
  }
}

async function gpuWarp(source, p, width, height) {
  if (Date.now() < retryAt || width * height + p.w * p.h > GPU_JOB_PIXELS) return null;
  const m = p.hom, den = [1, 1 + m[6], 1 + m[7], 1 + m[6] + m[7]];
  // Keep highly ill-conditioned mappings in the double-precision fallback.
  if (Math.min(...den) < 1e-3 * Math.max(...den)) return null;
  const gpu = await (gpuPromise ??= initGPU().catch(() => null));
  if (!gpu || gpu.lost) return null;
  const {device, pipe, sampler, uniform, canvas, context} = gpu;
  if (Math.max(width, height, p.w, p.h) > device.limits.maxTextureDimension2D) return null;
  const cacheable = typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap &&
    p.w === p.sw && p.h === p.sh && p.w * p.h <= GPU_CACHE_PIXELS;
  const hit = cacheable && gpu.source?.deref() === source;
  let texture, staging, result, saved = false, error;
  device.pushErrorScope('out-of-memory');
  device.pushErrorScope('validation');
  try {
    if (hit) {
      texture = gpu.texture;
    } else {
      texture = device.createTexture({size: [p.w, p.h], format: 'rgba8unorm', usage:
        GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT});
      if (p.w !== p.rw || p.h !== p.rh) {
        staging = canvasOf(p.w, p.h);
        drawRegion(context2d(staging), source, p, 0, 0, p.w, p.h);
      }
      device.queue.copyExternalImageToTexture(
        {source: staging || source, origin: staging ? [0, 0] : [p.x, p.y]},
        {texture, premultipliedAlpha: true}, [p.w, p.h]);
    }
    device.queue.writeBuffer(uniform, 0, new Float32Array([
      m[0], m[1], m[2], 1 / width, m[3], m[4], m[5], 1 / height, m[6], m[7], m[8], 0,
    ]));
    const group = hit ? gpu.group : device.createBindGroup({layout: pipe.getBindGroupLayout(0), entries: [
      {binding: 0, resource: {buffer: uniform}}, {binding: 1, resource: texture.createView()}, {binding: 2, resource: sampler},
    ]});
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({colorAttachments: [{
      view: context.getCurrentTexture().createView(), clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store',
    }]});
    pass.setPipeline(pipe);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
    result = canvasOf(width, height);
    context2d(result).drawImage(canvas, 0, 0);
    if (cacheable && !hit) {
      gpu.texture?.destroy();
      Object.assign(gpu, {source: new WeakRef(source), texture, group});
      saved = true;
    }
  } catch (cause) {
    error = cause;
  } finally {
    try {
      const checks = [device.popErrorScope(), device.popErrorScope(), device.queue.onSubmittedWorkDone()];
      const [validation, memory] = await Promise.all(checks);
      error ||= validation || memory;
    } catch (cause) {
      error ||= cause;
    } finally {
      if (staging) staging.width = staging.height = 1;
      if (!hit && !saved) texture?.destroy();
      if (canvas.width * canvas.height > GPU_CACHE_PIXELS) canvas.width = canvas.height = 1;
    }
  }
  if (error || gpu.lost) {
    if ((hit || saved) && gpu.texture === texture) {
      texture?.destroy();
      gpu.texture = gpu.source = gpu.group = undefined;
    }
    if (result) result.width = result.height = 1;
    return null;
  }
  return result;
}

function readRegion(source, p, x, y, w, h) {
  const canvas = canvasOf(w, h);
  let data;
  try {
    const ctx = context2d(canvas, true);
    drawRegion(ctx, source, p, x, y, w, h);
    data = ctx.getImageData(0, 0, w, h).data;
  } finally {
    canvas.width = canvas.height = 1;
  }
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255) continue;
    const a = data[i + 3] / 255;
    data[i] *= a;
    data[i + 1] *= a;
    data[i + 2] *= a;
  }
  return {data, x, y, w, h};
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function regionForTile(p, width, height, x, y, w, h) {
  const m = p.hom, points = [];
  for (const v of [(y + .5) / height, (y + h - .5) / height]) {
    for (const u of [(x + .5) / width, (x + w - .5) / width]) {
      const inv = 1 / (m[6] * u + m[7] * v + 1);
      points.push([(m[0] * u + m[1] * v + m[2]) * inv * p.w - .5,
        (m[3] * u + m[4] * v + m[5]) * inv * p.h - .5]);
    }
  }
  // A projective map without a pole here attains each coordinate extrema
  // at a corner. Add the bilinear neighbor and a pad for proxy resampling.
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const x0 = clamp(Math.floor(Math.min(...xs)) - 2, 0, p.w - 1), y0 = clamp(Math.floor(Math.min(...ys)) - 2, 0, p.h - 1);
  const x1 = clamp(Math.floor(Math.max(...xs)) + 3, x0, p.w - 1), y1 = clamp(Math.floor(Math.max(...ys)) + 3, y0, p.h - 1);
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

function renderTile(ctx, p, width, height, x, y, w, h, input) {
  const image = ctx.createImageData(w, h), dst = image.data;
  const {data, x: sx, y: sy, w: sw, h: sh} = input;
  const m = p.hom;
  const dx = m[0] * p.w / width, dy = m[3] * p.h / width, dd = m[6] / width;
  let ptr = 0;
  for (let row = 0; row < h; row++) {
    const u = (x + .5) / width, v = (y + row + .5) / height;
    let nx = (m[0] * u + m[1] * v + m[2]) * p.w, ny = (m[3] * u + m[4] * v + m[5]) * p.h;
    let den = m[6] * u + m[7] * v + 1;
    for (let col = 0; col < w; col++, ptr += 4, nx += dx, ny += dy, den += dd) {
      const inv = 1 / den;
      const px = clamp(nx * inv - .5 - sx, 0, sw - 1), py = clamp(ny * inv - .5 - sy, 0, sh - 1);
      const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
      const a = (iy * sw + ix) * 4, b = ix + 1 < sw ? a + 4 : a;
      const step = iy + 1 < sh ? sw * 4 : 0, c = a + step, d = b + step;
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      const alpha = Math.round(data[a + 3] * wa + data[b + 3] * wb + data[c + 3] * wc + data[d + 3] * wd);
      if (alpha) {
        const unpremultiply = 255 / alpha;
        for (let k = 0; k < 3; k++) {
          dst[ptr + k] = Math.round(data[a + k] * wa + data[b + k] * wb + data[c + k] * wc + data[d + k] * wd) * unpremultiply;
        }
        dst[ptr + 3] = alpha;
      }
    }
  }
  ctx.putImageData(image, x, y);
}

async function cpuWarp(source, p, rect, width, height) {
  if (rect) return drawExact(source, rect, width, height);
  const canvas = canvasOf(width, height), ctx = context2d(canvas);
  const fits = (w, h) => w * h <= CPU_SOURCE_PIXELS && Math.max(w, h) <= 4096;
  const input = fits(p.w, p.h) ? readRegion(source, p, 0, 0, p.w, p.h) : null;
  function tile(x, y, w, h) {
    if (input) return renderTile(ctx, p, width, height, x, y, w, h, input);
    const region = regionForTile(p, width, height, x, y, w, h);
    if (fits(region[2], region[3])) {
      renderTile(ctx, p, width, height, x, y, w, h, readRegion(source, p, ...region));
    } else if (w >= h && w > 1) {
      const half = w >> 1;
      tile(x, y, half, h);
      tile(x + half, y, w - half, h);
    } else {
      const half = h >> 1;
      tile(x, y, w, half);
      tile(x, y + half, w, h - half);
    }
  }
  let lastYield = performance.now();
  for (let y = 0; y < height; y += 128) {
    for (let x = 0; x < width; x += 1024) {
      tile(x, y, Math.min(1024, width - x), Math.min(128, height - y));
      if ((x + 1024 < width || y + 128 < height) && performance.now() - lastYield > 20) {
        await new Promise(resolve => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
  }
  return canvas;
}

// Returns an independently owned 2D canvas, suitable for drawImage and PNG
// export. Callers should retain the decoded source until the promise resolves.
export async function warpQuad(source, quad, width, height, {preferGPU = true} = {}) {
  const {side, pixels} = canvasLimits();
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0 && n <= side) || width * height > pixels) {
    throw new RangeError('size');
  }
  const m = quadHomography(quad), q = Array.from(quad), [sw, sh] = sourceSize(source);
  const rect = exactRect(q, sw, sh, width, height);
  const p = samplingPlan(q, m, sw, sh, width, height);
  // A bounded FIFO prevents simultaneous full-size GPU uploads or CPU staging
  // allocations. Drop/coalesce outdated preview requests at the caller.
  const run = tail.then(async () => {
    if (preferGPU && !(rect && width * height > GPU_CACHE_PIXELS)) {
      const canvas = await gpuWarp(source, p, width, height).catch(() => null);
      if (canvas) return {canvas, backend: 'webgpu'};
    }
    return {canvas: await cpuWarp(source, p, rect, width, height), backend: 'cpu'};
  });
  tail = run.then(() => {}, () => {});
  return run;
}

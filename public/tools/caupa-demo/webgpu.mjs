// WebGPU-only acoustic backend for the CAUPA workspace.
// Source geometry is prepared on the CPU. Field sampling, normalization and
// visible geometry are executed by WebGPU pipelines.
import { tau, pose, rotate, illumination, byte, microphones } from './field.mjs';

const fullScreenVertex = `
@vertex
fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = array<vec2f, 3>(vec2f(-1., -1.), vec2f(3., -1.), vec2f(-1., 3.));
  return vec4f(p[i], 0., 1.);
}`;

const fieldUniforms = `
struct FieldUniforms {
  center: vec3f, _pad0: f32,
  right: vec3f, _pad1: f32,
  up: vec3f, _pad2: f32,
  back: vec3f, span: f32,
  viewport: vec2f, convergence: f32, farZ: f32,
  low: vec3f, _pad3: f32,
  size: vec3f, threshold: f32,
  density: f32, phase: f32, pitch: f32, floorZ: f32,
  cutAxis: vec3f, cut: f32,
  mode: u32, flags: u32, _pad4: vec2f,
};
@group(0) @binding(0) var<uniform> u: FieldUniforms;
@group(0) @binding(1) var fieldTex: texture_3d<f32>;
@group(0) @binding(2) var<storage, read> peak: array<u32>;
`;

const fieldFragment = `${fieldUniforms}
fn palette(v0: f32) -> vec3f {
  let v = clamp(v0, 0., 1.);
  var c = mix(vec3f(.09, .27, .52), vec3f(.10, .71, .83), smoothstep(0., .32, v));
  c = mix(c, vec3f(.42, .91, .82), smoothstep(.32, .53, v));
  c = mix(c, vec3f(1., .72, .29), smoothstep(.53, .69, v));
  c = mix(c, vec3f(1., .31, .09), smoothstep(.69, .85, v));
  return mix(c, vec3f(1., .99, .85), smoothstep(.85, 1., v));
}
fn fieldAt(pos: vec3f) -> vec4f {
  let size = vec3f(textureDimensions(fieldTex));
  if (size.z <= 1.) { return textureLoad(fieldTex, vec3i(pos.xy * size.xy), 0); }
  let q = clamp(pos * (size - vec3f(1.)), vec3f(0.), size - vec3f(1.));
  var p = min(vec3i(q), vec3i(size) - vec3i(1));
  p = min(p, vec3i(size) - vec3i(2));
  let f = q - vec3f(p);
  let x0 = textureLoad(fieldTex, p, 0);
  let x1 = textureLoad(fieldTex, p + vec3i(1, 0, 0), 0);
  let y0 = textureLoad(fieldTex, p + vec3i(0, 1, 0), 0);
  let y1 = textureLoad(fieldTex, p + vec3i(1, 1, 0), 0);
  let z0 = textureLoad(fieldTex, p + vec3i(0, 0, 1), 0);
  let z1 = textureLoad(fieldTex, p + vec3i(1, 0, 1), 0);
  let z2 = textureLoad(fieldTex, p + vec3i(0, 1, 1), 0);
  let z3 = textureLoad(fieldTex, p + vec3i(1, 1, 1), 0);
  return mix(mix(mix(x0, x1, f.x), mix(y0, y1, f.x), f.y),
             mix(mix(z0, z1, f.x), mix(z2, z3, f.x), f.y), f.z);
}
fn boxHit(start: vec3f, dir: vec3f) -> vec2f {
  let inv = 1. / select(vec3f(.000001), dir, abs(dir) >= vec3f(.000001));
  let a = (u.low - start) * inv;
  let b = (u.low + u.size - start) * inv;
  return vec2f(max(max(min(a.x, b.x), min(a.y, b.y)), min(a.z, b.z)),
               min(min(max(a.x, b.x), max(a.y, b.y)), max(a.z, b.z)));
}
@fragment
fn fragment(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  if ((u.flags & 8u) != 0u) {
    let texSize = vec2f(textureDimensions(fieldTex).xy);
    let xy = vec2i(clamp(frag.xy / u.viewport * texSize, vec2f(0.), texSize - vec2f(1.)));
    let p = vec3i(xy.x, xy.y, 0);
    let raw = textureLoad(fieldTex, p, 0);
    let relative = raw.r / max(.000001, bitcast<f32>(peak[0]));
    let value = select(relative, 1. + log10(max(relative, .0000001)) / 1.6, u.mode == 0u);
    var rgb = palette(value);
    if (u.mode == 2u) { rgb = .55 + .45 * cos(atan2(raw.b, raw.g) - u.phase + vec3f(0., 2., 4.)); }
    return vec4f(rgb, 1.);
  }
  let uv = frag.xy / u.viewport;
  let offset = (uv - vec2f(.5)) * u.viewport / u.viewport.y * u.span;
  let lateral = u.right * offset.x + u.up * offset.y;
  let start = u.center + lateral;
  let dir = lateral * u.convergence - u.back;
  var base = mix(vec3f(.043, .064, .082), vec3f(.121, .173, .205),
                 exp(-3.5 * dot(offset, offset) / (u.span * u.span)));
  if ((u.flags & 2u) != 0u && abs(dir.z) > .0001) {
    let t = (u.floorZ - start.z) / dir.z;
    let p = (start + t * dir).xy;
    let fw = max(vec2f(.12), fwidth(p));
    let l = abs(fract(p / u.pitch + vec2f(.5)) - vec2f(.5)) * u.pitch / fw;
    let line = 1. - smoothstep(.05, .95, min(l.x, l.y));
    let fade = exp(-length(p) / u.span * 1.95) * smoothstep(.015, .22, abs(dir.z));
    if (t > -u.farZ / (1. + u.farZ * u.convergence)) {
      base += vec3f(.12, .17, .19) * line * fade;
      base += vec3f(.05, .28, .18) * (1. - smoothstep(0., 1.4, abs(p.x) / fw.x)) * fade;
      base += vec3f(.37, .11, .07) * (1. - smoothstep(0., 1.4, abs(p.y) / fw.y)) * fade;
    }
  }
  if (u.density <= 0.) { return vec4f(base, 1.); }
  var hit = boxHit(start, dir);
  var first = max(hit.x, -u.farZ / (1. + u.farZ * u.convergence));
  var last = hit.y;
  let slope = dot(u.cutAxis, dir);
  let side = select(1., -1., dot(u.cutAxis, u.back) < -.0001);
  if (abs(slope) > .0001) {
    let crossT = (u.cut - dot(u.cutAxis, start)) / slope;
    if (slope * side < 0.) { first = max(first, crossT); } else { last = min(last, crossT); }
  } else if (side * (dot(u.cutAxis, start) - u.cut) > 0.) {
    return vec4f(base, 1.);
  }
  if (last <= first) { return vec4f(base, 1.); }
  let dt = 1. / (length(dir / u.size) * 64.);
  var pos = (start + dir * (first + .5 * dt) - u.low) / u.size;
  let stepP = dir * dt / u.size;
  var sum = vec4f(0.);
  var prev = 0.;
  for (var i = 0u; i < 192u; i++) {
    if (first + f32(i) * dt >= last) { break; }
    let value = fieldAt(pos);
    let m = value.r / max(.000001, bitcast<f32>(peak[0]));
    if (m > u.threshold) {
      let f = clamp(log(m / u.threshold) / log(1. / u.threshold), 0., 1.);
      let v = select(f, m, u.mode == 1u);
      var rgb = palette(v);
      let ph = normalize(value.gb) + vec2f(.0001);
      let wave = dot(ph, vec2f(cos(u.phase), sin(u.phase)));
      if (u.mode == 2u) { rgb = .55 + .45 * cos(atan2(ph.y, ph.x) - u.phase + vec3f(0., 2., 4.)); }
      let edge = min(pos, vec3f(1.) - pos);
      let fade = smoothstep(0., .095, min(edge.x, min(edge.y, edge.z)));
      let animated = select(1., .58 + .42 * wave, (u.flags & 1u) != 0u);
      let alpha = min(.92, fade * u.density * dt * length(dir) * .25 * f * f * animated);
      if ((u.flags & 4u) != 0u && u.mode != 2u) {
        let level = select(.251, .708, m >= .708);
        if (prev < level && m >= level && level > u.threshold) {
          rgb += vec3f(.3, .4, .42) * .35;
        }
      }
      sum += (1. - sum.a) * vec4f(rgb, 1.) * alpha;
      if (sum.a > .994) { break; }
    }
    prev = m;
    pos += stepP;
  }
  return vec4f(sum.rgb + base * (1. - sum.a), 1.);
}`;

const computeShader = `
struct Source {
  position: vec3f, _pad0: f32,
  normal: vec3f, k: f32,
  phase: f32, amplitude: f32, _pad1: vec2f,
};
struct ComputeUniforms {
  low: vec3f, _pad0: f32,
  size: vec3f, _pad1: f32,
  origin: vec3f, _pad2: f32,
  axisU: vec3f, _pad3: f32,
  axisV: vec3f, span: f32,
  dimensions: vec3u, energy: u32,
  sourceCount: u32, _pad4: vec3u,
};
@group(0) @binding(0) var<uniform> u: ComputeUniforms;
@group(0) @binding(1) var<storage, read> sources: array<Source>;
@group(0) @binding(2) var outputField: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var<storage, read_write> peak: atomic<u32>;
fn samplePoint(id: vec3u) -> vec3f {
  if (u.dimensions.z > 1u) {
    return u.low + (vec3f(id) + vec3f(.5)) * u.size / vec3f(u.dimensions);
  }
  let x = u.span * (f32(id.x) + .5) / f32(u.dimensions.x) - u.span * .5;
  let y = u.span * (f32(u.dimensions.y) * .5 - f32(id.y) - .5) / f32(u.dimensions.x);
  return u.origin + u.axisU * x + u.axisV * y;
}
@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id >= u.dimensions)) { return; }
  let p = samplePoint(id);
  var re = 0.;
  var im = 0.;
  var rx = 0.; var ry = 0.; var rz = 0.;
  var ix = 0.; var iy = 0.; var iz = 0.;
  for (var j = 0u; j < u.sourceCount; j++) {
    let a = sources[j];
    let delta = p - a.position;
    let distance = length(delta);
    let axial = dot(delta, a.normal);
    if (axial <= 0. || distance < 2.) { continue; }
    let factor = axial / distance;
    let amp = a.amplitude * factor * factor * factor / max(distance, 5.);
    let theta = distance * a.k + a.phase;
    let real = amp * cos(theta);
    let imag = amp * sin(theta);
    re += real;
    im += imag;
    if (u.energy != 0u) {
      rx += real * delta.x / distance; ry += real * delta.y / distance; rz += real * delta.z / distance;
      ix += imag * delta.x / distance; iy += imag * delta.y / distance; iz += imag * delta.z / distance;
    }
  }
  var magnitude = sqrt(re * re + im * im);
  if (u.energy != 0u) { magnitude = re * re + im * im - 1.5 * (rx * rx + ry * ry + rz * rz + ix * ix + iy * iy + iz * iz); }
  let phaseLength = max(.000001, magnitude);
  textureStore(outputField, id, vec4f(magnitude, re / phaseLength, im / phaseLength, 1.));
  atomicMax(&peak, bitcast<u32>(abs(magnitude)));
}`;

const hardwareVertex = `
struct Camera { center: vec3f, _p0: f32, right: vec3f, _p1: f32, up: vec3f, _p2: f32, back: vec3f, span: f32, viewport: vec2f, convergence: f32, farZ: f32 };
@group(0) @binding(0) var<uniform> c: Camera;
struct V { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) color: vec3f };
struct O { @builtin(position) position: vec4f, @location(0) normal: vec3f, @location(1) color: vec3f };
@vertex
fn vertex(v: V) -> O {
  var o: O;
  let q = v.position - c.center;
  let d = dot(q, c.back);
  o.position = vec4f(2. * vec2f(dot(q, c.right) * c.viewport.y / c.viewport.x, dot(q, c.up)) / c.span,
                     -d / c.farZ, 1. - d * c.convergence);
  o.normal = v.normal;
  o.color = v.color;
  return o;
}
@fragment
fn fragment(v: O) -> @location(0) vec4f {
  let light = .45 + .55 * max(0., dot(normalize(v.normal), normalize(vec3f(-.6, -.6, .8))));
  return vec4f(v.color * light, 1.);
}`;

function align(value, n) {
  return Math.ceil(value / n) * n;
}
function vec3(value) {
  return new Float32Array(value);
}
function uniformBuffer(device, size) {
  return device.createBuffer({ size: align(size, 16), usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
}
function makeShader(device, code) {
  return device.createShaderModule({ code });
}
function colorRgb(value) {
  const m = String(value).match(/^#([0-9a-f]{6})$/i);
  return m ? [parseInt(m[1].slice(0, 2), 16) / 255, parseInt(m[1].slice(2, 4), 16) / 255, parseInt(m[1].slice(4), 16) / 255] : [1, .5, .2];
}

function hardwareVertices(s, entries, loc) {
  const records = [];
  const add = (origin, normal, tangent, radius, height, kind, color) => records.push({ origin, normal, tangent, radius, height, kind, color });
  const metal = [.48, .54, .56], dark = [.13, .19, .22];
  if (s.layout === 'down') add([0, 0, 0], [0, 0, 1], [1, 0, 0], 62, 2, 1, metal);
  for (const { b, frame } of entries) {
    const { tx, normal, R, world } = pose(b), tangent = rotate(R, [1, 0, 0]);
    const part = (p, ...rest) => add(p, normal, tangent, ...rest);
    part(world([0, 0, 0]), 54, 4, 1, dark);
    part(world([0, 0, -2.5]), 54.2, .65, 0, metal);
    tx.forEach((p, i) => {
      const [ph, level] = frame[i];
      const tint = [0, 2, 4].map((shift) => (.62 + .31 * Math.cos((tau * ph) / 256 + shift)) * Math.sqrt(level / 128));
      part(p, 4.52, 7, 2, tint);
    });
    for (const [x, y] of microphones) part(world([x, y, .2]), 1.8, 1, 1, metal);
    const gains = (s.mode === 'cal' ? b.draft : b.trims).rgb;
    const light = (b.independent ? illumination({ ...s, color: b.color, paint: 'fixed' }, 0, 128, 0) : loc.rgb)
      .map((v, i) => byte((v * gains[i] * b.brightness) / 65025) / 255);
    for (const x of [-1, 1]) for (const y of [-1, 1]) part(world([33 * x, 33 * y, 7.2]), 1.25, 1, 0, light);
  }
  const out = [];
  const push = (p, n, c) => out.push(...p, ...n, ...c);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  for (const q of records) {
    const bitangent = unit(cross(q.normal, q.tangent));
    const n = 24;
    const point = (angle, z) => {
      const radial = q.tangent.map((v, i) => v * Math.cos(angle) * q.radius + bitangent[i] * Math.sin(angle) * q.radius);
      return q.origin.map((v, i) => v + radial[i] + q.normal[i] * ((z ? 0 : -1) * q.height));
    };
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n, b = (tau * (i + 1)) / n;
      const p0 = point(a, 1), p1 = point(b, 1), p2 = point(b, 0), p3 = point(a, 0);
      const side = unit(cross(p1.map((v, j) => v - p0[j]), p3.map((v, j) => v - p0[j])));
      push(p0, side, q.color); push(p1, side, q.color); push(p2, side, q.color);
      push(p0, side, q.color); push(p2, side, q.color); push(p3, side, q.color);
      push(p0, q.normal, q.color); push(p3, q.normal, q.color); push(q.origin, q.normal, q.color);
      const back = q.normal.map((v) => -v);
      push(p1, back, q.color); push(q.origin.map((v, j) => v - q.normal[j] * q.height), back, q.color); push(p2, back, q.color);
    }
  }
  return new Float32Array(out);
}

function makeTexture(device, format, width, height, depth = 1) {
  return device.createTexture({ dimension: '3d', size: { width, height, depthOrArrayLayers: depth }, format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
}

function sourceBufferData(sources) {
  const data = new Float32Array(sources.length * 12);
  sources.forEach((source, i) => {
    data.set(source.slice(0, 3), i * 12);
    data.set(source.slice(3, 6), i * 12 + 4);
    data[i * 12 + 7] = source[6];
    data[i * 12 + 8] = source[7];
    data[i * 12 + 9] = source[8];
  });
  return data;
}

function computeUniformData(input, dimensions) {
  const bytes = new ArrayBuffer(112), f = new Float32Array(bytes), u = new Uint32Array(bytes);
  const volume = input.box;
  f.set(volume?.min ?? [0, 0, 0], 0);
  f.set(volume?.size ?? [1, 1, 1], 4);
  f.set(input.o ?? [0, 0, 0], 8);
  f.set(input.u ?? [1, 0, 0], 12);
  f.set(input.v ?? [0, 1, 0], 16);
  f[19] = input.span ?? 1;
  u.set(dimensions, 20);
  u[23] = input.energy ? 1 : 0;
  u[24] = input.sources.length;
  return bytes;
}

export function renderer(canvas, onError = () => {}) {
  let state;
  const timeout = (promise, ms, label) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(Error(label)), ms)),
    ]);
  const fail = (error) => {
    state = { failed: true };
    canvas.dataset.webgpu = 'error';
    onError(error);
  };
  const draw = async function render(cam, s, entries, loc, t, data, pitch, w, h, fast, sliceResult, computeInput) {
    if (!state || state.failed) return;
    const { device, context } = state;
    const ratio = Math.min(devicePixelRatio, Math.sqrt((fast ? 640000 : 2100000) / (w * h)));
    const W = Math.max(1, Math.round(w * ratio)), H = Math.max(1, Math.round(h * ratio));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      state.depth?.destroy();
      state.depth = device.createTexture({ size: [W, H], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT });
      state.depthView = state.depth.createView();
      context.configure({ device, format: state.format, alphaMode: 'opaque' });
    }
    if (computeInput && state.lastCompute !== computeInput) {
      const dimensions = computeInput.box ? [computeInput.n, computeInput.n, computeInput.n] : [computeInput.W, computeInput.H, 1];
      state.fieldTexture?.destroy();
      state.fieldTexture = makeTexture(device, 'rgba16float', dimensions[0], dimensions[1], dimensions[2]);
      const sourceData = sourceBufferData(computeInput.sources);
      if (!state.sourceBuffer || state.sourceBuffer.size < sourceData.byteLength) {
        state.sourceBuffer?.destroy();
        state.sourceBuffer = device.createBuffer({ size: align(Math.max(48, sourceData.byteLength), 16), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      }
      device.queue.writeBuffer(state.sourceBuffer, 0, sourceData);
      device.queue.writeBuffer(state.computeUniform, 0, computeUniformData(computeInput, dimensions));
      device.queue.writeBuffer(state.peakBuffer, 0, new Uint32Array([0]));
      const computeBindGroup = device.createBindGroup({ layout: state.computePipeline.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: state.computeUniform } },
        { binding: 1, resource: { buffer: state.sourceBuffer } },
        { binding: 2, resource: state.fieldTexture.createView() },
        { binding: 3, resource: { buffer: state.peakBuffer } },
      ] });
      const command = device.createCommandEncoder();
      const pass = command.beginComputePass();
      pass.setPipeline(state.computePipeline); pass.setBindGroup(0, computeBindGroup);
      pass.dispatchWorkgroups(Math.ceil(dimensions[0] / 4), Math.ceil(dimensions[1] / 4), Math.ceil(dimensions[2] / 4));
      pass.end(); device.queue.submit([command.finish()]);
      state.lastCompute = computeInput;
    }
    const uniforms = new ArrayBuffer(192), f = new Float32Array(uniforms), u = new Uint32Array(uniforms);
    f.set(cam.center, 0); f.set(cam.right, 4); f.set(cam.up, 8); f.set(cam.back, 12); f[15] = cam.span; f.set([W, H], 16); f[18] = cam.convergence; f[19] = Math.max(cam.span * 6, 1000);
    const box = computeInput?.box ?? { min: [0, 0, 0], size: [1, 1, 1] };
    f.set(box.min, 20); f.set(box.size, 24); f[27] = 10 ** (s.cutoff / 20); f[28] = computeInput && s.fieldVisible ? s.opacity / 100 : 0; f[29] = s.travel ? tau * (t % 1) : 0; f[30] = pitch; f[31] = s.layout === 'up' ? -11 : 0; f.set([0, 0, 0], 32); f[35] = 0; u[36] = ['db', 'linear', 'phase'].indexOf(s.field); u[37] = (s.travel ? 1 : 0) | (s.gridVisible ? 2 : 0) | (s.surfaces ? 4 : 0) | (computeInput?.box ? 0 : 8);
    device.queue.writeBuffer(state.fieldUniform, 0, uniforms);
    const encoder = device.createCommandEncoder(), pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), clearValue: { r: .03, g: .05, b: .06, a: 1 }, loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: state.depthView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setPipeline(state.fieldPipeline); pass.setBindGroup(0, device.createBindGroup({ layout: state.fieldPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: state.fieldUniform } }, { binding: 1, resource: (state.fieldTexture ?? state.emptyVolume).createView() }, { binding: 2, resource: { buffer: state.peakBuffer } }] })); pass.draw(3);
    if (s.arrayVisible) { const vertices = hardwareVertices(s, entries, loc); if (vertices.length) { if (!state.hardwareBuffer || state.hardwareBuffer.size < vertices.byteLength) { state.hardwareBuffer?.destroy(); state.hardwareBuffer = device.createBuffer({ size: align(vertices.byteLength, 4), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); } device.queue.writeBuffer(state.hardwareBuffer, 0, vertices); device.queue.writeBuffer(state.cameraUniform, 0, new Float32Array([...cam.center, 0, ...cam.right, 0, ...cam.up, 0, ...cam.back, cam.span, W, H, cam.convergence, Math.max(cam.span * 6, 1000)])); pass.setPipeline(state.hardwarePipeline); pass.setBindGroup(0, state.cameraBindGroup); pass.setVertexBuffer(0, state.hardwareBuffer); pass.draw(vertices.length / 9); } }
    pass.end(); device.queue.submit([encoder.finish()]);
  };
  if (!navigator.gpu) { fail(Error('WebGPU is required for the CAUPA acoustic workspace.')); return draw; }
  (async () => { try {
    const adapter = await timeout(navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), 5000, 'WebGPU adapter request timed out.'); if (!adapter) throw Error('No WebGPU adapter is available.');
    const device = await timeout(adapter.requestDevice(), 5000, 'WebGPU device request timed out.');
    device.lost.then((info) => fail(Error(`WebGPU device lost: ${info.message || 'unknown reason'}`)));
    device.addEventListener('uncapturederror', (event) => fail(event.error));
    const context = canvas.getContext('webgpu'); if (!context) throw Error('The WebGPU canvas context is unavailable.');
    const format = navigator.gpu.getPreferredCanvasFormat(); context.configure({ device, format, alphaMode: 'opaque' });
    const fieldUniform = uniformBuffer(device, 192), computeUniform = uniformBuffer(device, 112), cameraUniform = uniformBuffer(device, 80), peakBuffer = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const emptyVolume = makeTexture(device, 'rgba16float', 1, 1, 1);
    const fieldPipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module: makeShader(device, fullScreenVertex), entryPoint: 'vertex' }, fragment: { module: makeShader(device, fieldFragment), entryPoint: 'fragment', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
    const computePipeline = device.createComputePipeline({ layout: 'auto', compute: { module: makeShader(device, computeShader), entryPoint: 'main' } });
    const hardwarePipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module: makeShader(device, hardwareVertex), entryPoint: 'vertex', buffers: [{ arrayStride: 36, attributes: [{ shaderLocation: 0, format: 'float32x3', offset: 0 }, { shaderLocation: 1, format: 'float32x3', offset: 12 }, { shaderLocation: 2, format: 'float32x3', offset: 24 }] }] }, fragment: { module: makeShader(device, hardwareVertex), entryPoint: 'fragment', targets: [{ format }] }, primitive: { topology: 'triangle-list', cullMode: 'back' }, depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' } });
    const depth = device.createTexture({ size: [Math.max(1, canvas.width), Math.max(1, canvas.height)], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT });
    state = { device, context, format, fieldUniform, computeUniform, cameraUniform, peakBuffer, emptyVolume, fieldPipeline, computePipeline, hardwarePipeline, depth, depthView: depth.createView(), cameraBindGroup: device.createBindGroup({ layout: hardwarePipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: cameraUniform } }] }) };
    canvas.dataset.webgpu = 'ready';
    canvas.dispatchEvent(new CustomEvent('caupa-webgpu-ready'));
  } catch (error) { fail(error); }
  })();
  return draw;
}

export function hardware(s, entries, loc) { return hardwareVertices(s, entries, loc); }

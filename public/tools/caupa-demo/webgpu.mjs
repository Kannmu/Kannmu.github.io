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
@group(0) @binding(3) var linear: sampler;
@group(0) @binding(4) var board: texture_2d<f32>;
@group(0) @binding(5) var depth: texture_depth_2d;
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
fn sliceAt(xy: vec2i) -> f32 {
  let end = vec2i(textureDimensions(fieldTex).xy) - vec2i(1);
  return textureLoad(fieldTex, vec3i(clamp(xy, vec2i(0), end), 0), 0).r;
}
fn sliceColor(uv: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(fieldTex).xy);
  let xy = vec2i(uv * size);
  let raw = textureSampleLevel(fieldTex, linear, vec3f(uv, .5), 0.);
  let high = bitcast<f32>(peak[0]);
  let low = -bitcast<f32>(peak[1]);
  if (u.mode >= 3u) {
    var rgb = palette((raw.r - low) / max(1e-8, high - low));
    if (u.mode == 4u) {
      // Show the negative in-plane gradient of the potential on a sparse lattice.
      let cell = floor(uv * size / 8.) * 8. + 4.;
      let p = vec2i(cell);
      let dx = vec2i(1, 0); let dy = vec2i(0, 1);
      let g = vec2f(sliceAt(p - dx) - sliceAt(p + dx), sliceAt(p - dy) - sliceAt(p + dy));
      let unit = g / max(length(g), 1e-9);
      let q = uv * size - cell;
      let x = dot(q, unit); let y = abs(dot(q, vec2f(-unit.y, unit.x)));
      if (length(g) > .001 * (high - low) && abs(x) < 2.8 && (y < .24 || (x > .8 && y < (2.8 - x) * .7))) {
        rgb = mix(rgb, vec3f(1.), .85);
      }
    }
    return rgb;
  }
  if (high <= 0.) { return palette(0.); }
  let m = raw.r / high;
  let angle = atan2(raw.b, raw.g) - u.phase;
  if (u.mode == 2u) { return (.55 + .45 * cos(angle + vec3f(0., 2., 4.))) * min(1., 6. * m); }
  let v = select(m, 1. + log(max(m, 1e-7)) / 3.684136, u.mode == 0u);
  if ((u.flags & 4u) != 0u) {
    let prev = min(sliceAt(xy - vec2i(1, 0)), sliceAt(xy - vec2i(0, 1))) / high;
    let level = select(.251, .708, m >= .708);
    if (prev < level && m >= level) { return vec3f(1.); }
  }
  return palette(v * select(1., .65 + .35 * cos(angle), (u.flags & 1u) != 0u));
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
  let uv = frag.xy / u.viewport;
  if ((u.flags & 8u) != 0u) { return vec4f(sliceColor(uv), 1.); }
  let offset = (uv - vec2f(.5)) * u.viewport / u.viewport.y * u.span;
  let lateral = u.right * offset.x - u.up * offset.y;
  let start = u.center + lateral;
  let dir = lateral * u.convergence - u.back;
  var base = mix(vec3f(.043, .064, .082), vec3f(.121, .173, .205),
                 exp(-3.5 * dot(offset, offset) / (u.span * u.span)));
  let t = (u.floorZ - start.z) / select(.0001, dir.z, abs(dir.z) > .0001);
  let p = (start + t * dir).xy;
  let fw = max(vec2f(.12), fwidth(p));
  if ((u.flags & 2u) != 0u && abs(dir.z) > .0001) {
    let l = abs(fract(p / u.pitch + vec2f(.5)) - vec2f(.5)) * u.pitch / fw;
    let line = 1. - smoothstep(.05, .95, min(l.x, l.y));
    let fade = exp(-length(p) / u.span * 1.95) * smoothstep(.015, .22, abs(dir.z));
    if (t > -u.farZ / (1. + u.farZ * u.convergence)) {
      base += vec3f(.12, .17, .19) * line * fade;
      base += vec3f(.05, .28, .18) * (1. - smoothstep(0., 1.4, abs(p.x) / fw.x)) * fade;
      base += vec3f(.37, .11, .07) * (1. - smoothstep(0., 1.4, abs(p.y) / fw.y)) * fade;
    }
  }
  let pixel = vec2i(frag.xy);
  let z = textureLoad(depth, pixel, 0);
  if (z < 1.) { base = textureLoad(board, pixel, 0).rgb; }
  if (u.density <= 0.) { return vec4f(base, 1.); }
  var hit = boxHit(start, dir);
  var first = max(hit.x, -u.farZ / (1. + u.farZ * u.convergence));
  let d = (2. * z - 1.) * u.farZ;
  var last = min(hit.y, d / max(.00001, 1. - d * u.convergence));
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
    let value = textureSampleLevel(fieldTex, linear, pos, 0.);
    let m = value.r / max(.000001, bitcast<f32>(peak[0]));
    if (m > u.threshold) {
      let f = clamp(log(m / u.threshold) / log(1. / u.threshold), 0., 1.);
      let v = select(f, m, u.mode == 1u);
      var rgb = palette(v);
      let ph = value.gb / max(1e-7, length(value.gb));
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
  sourceCount: u32, slots: u32, piston: u32,
};
@group(0) @binding(0) var<uniform> u: ComputeUniforms;
@group(0) @binding(1) var<storage, read> sources: array<Source>;
@group(0) @binding(2) var outputField: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var<storage, read_write> peak: array<atomic<u32>, 2>;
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
  var sum = 0.;
  var phase = vec2f(0.);
  for (var slot = 0u; slot < u.slots; slot++) {
    var pressure = vec2f(0.);
    var vr = vec3f(0.); var vi = vec3f(0.);
    for (var j = 0u; j < u.sourceCount; j++) {
      let a = sources[slot * u.sourceCount + j];
      let delta = p - a.position;
      let distance = length(delta);
      let axial = dot(delta, a.normal);
      if (axial <= 0. || distance < 2.) { continue; }
      let factor = axial / distance;
      var response = factor * factor * factor / max(distance, 5.);
      if (u.piston != 0u) {
        let x = -5.0625 * a.k * a.k * max(0., 1. - factor * factor);
        var d = 1.;
        for (var n = 13; n > 0; n--) { d = 1. + x * d / f32(n * (n + 1)); }
        response = max(d, 0.) / distance;
      }
      let theta = distance * a.k + a.phase;
      let wave = a.amplitude * response * vec2f(cos(theta), sin(theta));
      pressure += wave;
      if (u.energy != 0u) {
        vr += wave.x * delta / distance;
        vi += wave.y * delta / distance;
      }
    }
    // Sum energies, not complex pressures. The fragment gradient is taken
    // only after averaging, with one common normalization for the whole field.
    sum += dot(pressure, pressure) - 1.5 * (dot(vr, vr) + dot(vi, vi));
    if (u.slots == 1u) { phase = pressure / max(1e-8, length(pressure)); }
  }
  var magnitude = sum / f32(u.slots);
  if (u.energy == 0u) { magnitude = sqrt(max(0., magnitude)); }
  textureStore(outputField, id, vec4f(magnitude, phase, 1.));
  if (magnitude > 0.) { atomicMax(&peak[0], bitcast<u32>(magnitude)); }
  if (magnitude < 0.) { atomicMax(&peak[1], bitcast<u32>(-magnitude)); }
}`;

// One instanced cylinder per part. No CPU tessellation or per-frame mesh upload.
const hardwareShader = `
struct Camera { center: vec3f, _p0: f32, right: vec3f, _p1: f32, up: vec3f, _p2: f32, back: vec3f, span: f32, viewport: vec2f, convergence: f32, farZ: f32 };
@group(0) @binding(0) var<uniform> c: Camera;
struct V {
  @location(0) origin: vec3f, @location(1) normal: vec3f, @location(2) tangent: vec3f,
  @location(3) shape: vec3f, @location(4) color: vec3f,
};
struct O { @builtin(position) position: vec4f, @location(0) face: vec3f, @location(1) color: vec3f };
@vertex
fn vertex(v: V, @builtin(vertex_index) index: u32) -> O {
  let i = index % 12u;
  let next = i == 2u || i == 4u || i == 7u || i == 8u || i == 10u;
  let a = 6.2831853 * f32(index / 12u + u32(next)) / 32.;
  let p = select(vec2f(cos(a), sin(a)), vec2f(0.), i == 0u || i == 3u);
  let front = i < 3u || i == 8u || i >= 10u;
  let radial = v.tangent * p.x + cross(v.normal, v.tangent) * p.y;
  let q = v.origin + radial * v.shape.x - v.normal * select(v.shape.y, 0., front) - c.center;
  let d = dot(q, c.back);
  let w = 1. - d * c.convergence;
  var o: O;
  o.position = vec4f(2. * vec2f(dot(q, c.right) * c.viewport.y / c.viewport.x, dot(q, c.up)) / c.span,
                     .5 * (w - d / c.farZ), w);
  o.face = vec3f(p, select(0., v.shape.z, i < 3u));
  let light = .45 + .35 * dot(radial, normalize(vec3f(-.6, -.6, .5)));
  let wall = select(v.color, vec3f(.51, .58, .61), v.shape.z > 1.5);
  o.color = select(wall * light, v.color * select(.6, 1., front), i < 6u);
  return o;
}
@fragment
fn fragment(v: O) -> @location(0) vec4f {
  let r = length(v.face.xy);
  var rgb = v.color;
  if (v.face.z > 1.5) {
    rgb = mix(rgb, vec3f(.075, .106, .12), smoothstep(.32, .44, r));
    rgb = mix(rgb, vec3f(.34, .40, .42), smoothstep(.69, .75, r));
    rgb += .42 * smoothstep(.75, .82, r) * (1. - smoothstep(.87, .99, r));
  } else if (v.face.z > .5) {
    rgb += .25 * smoothstep(.957, .966, r) * (1. - smoothstep(.972, .98, r));
  }
  return vec4f(rgb, 1.);
}`;

function hardwareInstances(s, entries, loc) {
  const records = [];
  const add = (origin, normal, tangent, radius, height, kind, color) => records.push(...origin, ...normal, ...tangent, radius, height, kind, ...color);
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
    const light = (b.independent && s.mode !== 'tweezers' ? illumination({ ...s, color: b.color, paint: 'fixed' }, 0, 128, 0) : loc.rgb)
      .map((v, i) => byte((v * gains[i] * b.brightness) / 65025) / 255);
    for (const x of [-1, 1]) for (const y of [-1, 1]) part(world([33 * x, 33 * y, 7.2]), 1.25, 1, 0, light);
  }
  return new Float32Array(records);
}

function sourceBufferData(sources) {
  const data = new Float32Array(sources.length * 12);
  sources.forEach((source, i) => {
    const offset = i * 12;
    for (let j = 0; j < 9; j++) data[offset + j + (j < 3 ? 0 : 1)] = source[j];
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
  u[25] = input.slots ?? 1;
  u[24] = input.sources.length / u[25];
  u[26] = +!!input.piston;
  return bytes;
}

function fieldUniformData(cam, s, t, pitch, width, height, box) {
  const bytes = new ArrayBuffer(160), f = new Float32Array(bytes), u = new Uint32Array(bytes);
  f.set(cam.center); f.set(cam.right, 4); f.set(cam.up, 8); f.set(cam.back, 12);
  f[15] = cam.span;
  f.set([width, height, cam.convergence, Math.max(cam.span * 6, 1000)], 16);
  if (box) {
    f.set(box.min, 20); f.set(box.size, 24);
    f[27] = 10 ** (s.cutoff / 20);
    f[28] = s.fieldVisible ? s.opacity / 100 : 0;
    f[30] = pitch;
    f[31] = s.layout === 'up' && s.mode !== 'depth' ? -11 : 0;
    const axis = ['YZ', 'XZ', 'XY'].indexOf(s.section);
    if (axis >= 0) {
      f[32 + axis] = 1;
      f[35] = s.center[axis] + s.cutOffset;
    }
  }
  const travel = s.travel && !(box && s.mode === 'tweezers' && s.envelope && s.field !== 'phase');
  f[29] = travel ? tau * (t % 1) : 0;
  u[36] = ['db', 'linear', 'phase', 'potential', 'force'].indexOf(s.field);
  u[37] = +travel | (+s.gridVisible << 1) | (+(box ? s.surfaces : s.iso) << 2) | (box ? 0 : 8);
  return bytes;
}

async function pipelines(device, format) {
  const module = (label, code) => device.createShaderModule({ label, code });
  const hardware = module('Array', hardwareShader);
  const color = (module) => ({ module, entryPoint: 'fragment', targets: [{ format }] });
  return Promise.all([
    device.createComputePipelineAsync({
      layout: 'auto', compute: { module: module('Pressure', computeShader), entryPoint: 'main' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto', vertex: { module: module('Screen', fullScreenVertex), entryPoint: 'vertex' },
      fragment: color(module('Field', fieldFragment)),
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module: hardware, entryPoint: 'vertex',
        buffers: [{
          arrayStride: 60, stepMode: 'instance',
          attributes: Array.from({ length: 5 }, (_, i) => ({ shaderLocation: i, format: 'float32x3', offset: i * 12 })),
        }],
      },
      fragment: color(hardware),
      primitive: { cullMode: 'back' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    }),
  ]);
}

function drawing(canvas, context, device, format, [compute, field, hardware]) {
  const buffer = (size, usage = GPUBufferUsage.UNIFORM) =>
    device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST });
  const bind = (pipeline, ...resources) => device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: resources.map((resource, binding) => ({ binding, resource })),
  });
  const camera = buffer(160), params = buffer(112), peak = buffer(8, GPUBufferUsage.STORAGE);
  const cameraGroup = bind(hardware, { buffer: camera });
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const attachment = (format) => device.createTexture({
    size: [canvas.width, canvas.height], format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const upload = (old, data, usage) => {
    if (!old || old.size < data.byteLength) {
      old?.destroy();
      old = buffer(Math.max(48, data.byteLength), usage);
    }
    if (data.byteLength) device.queue.writeBuffer(old, 0, data);
    return old;
  };
  let board, depth, texture, sources, instances, lastInput, fieldGroup;
  return (cam, s, entries, loc, t, pitch, w, h, fast, input) => {
    const ratio = Math.min(devicePixelRatio, Math.sqrt((fast ? 640000 : 2100000) / (w * h)));
    const W = Math.max(1, Math.round(w * ratio)), H = Math.max(1, Math.round(h * ratio));
    if (!depth || canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      board?.destroy(); depth?.destroy();
      board = attachment(format);
      depth = attachment('depth24plus');
      fieldGroup = null;
    }
    const encoder = device.createCommandEncoder();
    if (input !== lastInput) {
      const size = input.box ? [input.n, input.n, input.n] : [input.W, input.H, 1];
      if (!texture || texture.width !== size[0] || texture.height !== size[1] || texture.depthOrArrayLayers !== size[2]) {
        texture?.destroy();
        texture = device.createTexture({
          dimension: '3d', size, format: 'rgba16float',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
        });
        fieldGroup = null;
      }
      sources = upload(sources, sourceBufferData(input.sources), GPUBufferUsage.STORAGE);
      device.queue.writeBuffer(params, 0, computeUniformData(input, size));
      encoder.clearBuffer(peak);
      const pass = encoder.beginComputePass();
      pass.setPipeline(compute);
      pass.setBindGroup(0, bind(compute, { buffer: params }, { buffer: sources }, texture.createView(), { buffer: peak }));
      pass.dispatchWorkgroups(...size.map((n) => Math.ceil(n / 4)));
      pass.end();
      lastInput = input;
    }
    device.queue.writeBuffer(camera, 0, fieldUniformData(cam, s, t, pitch, W, H, input.box));
    const colorPass = (view) => [{ view, clearValue: [0, 0, 0, 1], loadOp: 'clear', storeOp: 'store' }];
    const mesh = encoder.beginRenderPass({
      colorAttachments: colorPass(board.createView()),
      depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
    });
    if (input.box && s.arrayVisible) {
      const data = hardwareInstances(s, entries, loc);
      instances = upload(instances, data, GPUBufferUsage.VERTEX);
      mesh.setPipeline(hardware);
      mesh.setBindGroup(0, cameraGroup);
      mesh.setVertexBuffer(0, instances);
      mesh.draw(32 * 12, data.length / 15);
    }
    mesh.end();
    // The board is the ray's far limit, not an opaque overlay on the whole field.
    fieldGroup ??= bind(field, { buffer: camera }, texture.createView(), { buffer: peak }, sampler,
      board.createView(), depth.createView());
    const screen = encoder.beginRenderPass({ colorAttachments: colorPass(context.getCurrentTexture().createView()) });
    screen.setPipeline(field);
    screen.setBindGroup(0, fieldGroup);
    screen.draw(3);
    screen.end();
    device.queue.submit([encoder.finish()]);
  };
}

export function renderer(canvas, onError) {
  let draw;
  const fail = (error, reason = 'render') => {
    if (canvas.dataset.webgpu === 'error') return;
    canvas.dataset.webgpu = 'error';
    draw = null;
    onError(error, reason);
  };
  async function init() {
    if (!isSecureContext) return fail(Error('HTTPS'), 'insecure');
    if (!navigator.gpu) return fail(Error('navigator.gpu'), 'api');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return fail(Error('requestAdapter'), 'adapter');
    const device = await adapter.requestDevice();
    device.lost.then((info) => fail(Error(info.message), 'lost'));
    device.addEventListener('uncapturederror', ({ error }) => fail(error));
    const context = canvas.getContext('webgpu');
    if (!context) throw Error('GPUCanvasContext');
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'opaque' });
    const programs = await pipelines(device, format);
    if (canvas.dataset.webgpu === 'error') return;
    draw = drawing(canvas, context, device, format, programs);
    canvas.dispatchEvent(new CustomEvent('caupa-webgpu-ready'));
  }
  init().catch((error) => fail(error));
  return (...args) => {
    if (!draw) return;
    try {
      draw(...args);
      if (canvas.dataset.webgpu !== 'ready') canvas.dataset.webgpu = 'ready';
    } catch (error) {
      fail(error);
    }
  };
}

import { visibilitySurface } from './gpu-raster-wgsl.js';

const WGSL = ['scene', 'tracing', 'surface', 'cache', 'screen', 'filter'];
const BRICK = 32,
  SIDE = 9,
  SLOTS = SIDE ** 3;
const mod = (x, n) => ((x % n) + n) % n;
const slotOf = (x, y, z) => mod(x, SIDE) + SIDE * (mod(z, SIDE) + SIDE * mod(y, SIDE));
const key = (x, y, z) => `${x},${y},${z}`;

async function shaderSource() {
  const entry = new URL(import.meta.url);
  async function load(name, compressed = false) {
    const url = new URL(name, entry);
    url.search = entry.search;
    const response = await fetch(url, { signal: AbortSignal.timeout(45_000) });
    if (!response.ok) throw Error(`Lighting ${name}: HTTP ${response.status}`);
    return compressed
      ? new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text()
      : response.text();
  }
  return entry.pathname.endsWith('.min.js')
    ? load('./assets/lighting.wgs', true)
    : (await Promise.all(WGSL.map((part) => load(`./gpu-light-${part}.wgsl`)))).join('\n');
}

// Explicit entry-point resource lists match WGSL's statically used bindings.
// Atlas/instance resources are borrowed solely during visibility decode and resolve.
const bindings = {
  rebuildOccupancy: [1, 5, 6],
  retireCache: [0, 14],
  decodeGuide: [0, 10, 13],
  directLight: [0, 1, 2, 3, 4, 7, 8, 10, 11, 12, 17],
  bounceGI: [0, 1, 2, 3, 4, 7, 10, 11, 12, 14, 15, 16, 18, 21],
  waterLight: [0, 1, 2, 3, 4, 7, 8, 10, 11, 12, 14, 19],
  volumeLight: [0, 1, 7, 8, 10, 11, 12, 20, 27],
  temporal: [0, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34],
  adaptExposure: [0, 34, 35],
  atrous: [11, 21, 22, 24, 28, 29, 30, 31],
  populateCache: [0, 1, 2, 3, 10, 11, 14, 16, 21, 22],
  composite: [0, 10, 11, 21, 22, 24, 36],
};
async function compile(device, format, scalar, paired) {
  const half = device.features.has('shader-f16');
  const prefix = half ? 'enable f16;\nalias LightScalar=f16;' : 'alias LightScalar=f32;';
  const module = device.createShaderModule({
    label: 'Strata Courts hybrid lighting',
    code: [prefix, visibilitySurface, (await shaderSource()).replace(
      /(var (rawGI|rawFog|dstGI|dstFog|rawWater):texture_storage_2d<)rgba16float/g,
      (_match, declaration, name) => declaration + (name === 'rawWater' ? scalar : paired),
    )].join('\n'),
  });
  const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
  if (errors.length)
    throw Error(errors.map((m) => `lighting WGSL ${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
  const pipes = {};
  const tasks = [];
  for (const name of Object.keys(bindings)) {
    if (name === 'composite') {
      tasks.push(
        device
          .createRenderPipelineAsync({
            label: name,
            layout: 'auto',
            vertex: { module, entryPoint: 'fullVertex' },
            fragment: { module, entryPoint: name, targets: [{ format }] },
            primitive: { topology: 'triangle-list' },
          })
          .then((p) => {
            pipes[name] = p;
          }),
      );
    } else
      for (const step of name === 'atrous' ? [1, 2, 4] : [0]) {
        const label = name + (step || '');
        tasks.push(
          device
            .createComputePipelineAsync({
              label,
              layout: 'auto',
              compute: { module, entryPoint: name, ...(step ? { constants: { DILATION: step } } : {}) },
            })
            .then((p) => {
              pipes[label] = p;
            }),
        );
      }
  }
  await Promise.all(tasks);
  return pipes;
}
function snapshot(c, aspect) {
  return {
    position: [...c.position],
    right: [...c.right],
    up: [...c.up],
    forward: [...c.forward],
    near: c.near,
    far: c.far,
    tanY: c.tanHalfFovY,
    tanX: c.tanHalfFovY * aspect,
    sky: c.sky ?? 15,
    fogFar: c.fogFar ?? c.far,
  };
}
function cameraUniform(f, offset, c, origin) {
  f.set([...c.position.map((v, i) => v - origin[i]), c.near], offset);
  f.set([...c.right, c.tanX], offset + 4);
  f.set([...c.up, c.tanY], offset + 8);
  f.set([...c.forward, c.far], offset + 12);
}
function samePose(a, b) {
  return (
    a &&
    a.position.every((v, i) => v === b.position[i] && a.forward[i] === b.forward[i] && a.up[i] === b.up[i]) &&
    a.tanY === b.tanY &&
    a.sky === b.sky &&
    a.fogFar === b.fogFar
  );
}
// Extract the authored rectangle from material-4 triangle coordinates. This also
// handles an offset emitter or a changed ceiling height without a renderer edit.
function prototypeLights({ roots, nodes, triangles }) {
  const table = new Float32Array(8 * roots.length);
  const positions = new Uint16Array(triangles.buffer, triangles.byteOffset, triangles.length * 2);
  for (const [id, root] of roots.entries()) {
    const offset = id * 8;
    if (root === 0xffffffff) continue;
    const stack = [root];
    const low = [Infinity, Infinity, Infinity],
      high = [-Infinity, -Infinity, -Infinity];
    while (stack.length) {
      const node = stack.pop() * 12;
      for (let child = 0; child < 4; child++) {
        const ref = nodes[node + child * 3 + 2];
        if (ref === 0xffffffff) continue;
        if (ref < 0x80000000) {
          stack.push(ref);
          continue;
        }
        const first = ref & 0xffffff,
          end = first + ((ref >>> 24) & 127);
        for (let face = first; face < end; face++) {
          const t = face * 10;
          if (positions[t + 9] === 1) table[offset + 3] = 1;
          if (positions[t + 9] !== 4) continue;
          for (let corner = 0; corner < 3; corner++)
            for (let axis = 0; axis < 3; axis++) {
              const metres = positions[t + corner * 3 + axis] * (4 / 65535);
              low[axis] = Math.min(low[axis], metres);
              high[axis] = Math.max(high[axis], metres);
            }
        }
      }
    }
    if (Number.isFinite(low[1]))
      table.set(
        [
          (low[0] + high[0]) * 0.5,
          low[1],
          (low[2] + high[2]) * 0.5,
          4,
          (high[0] - low[0]) * 0.5,
          (high[2] - low[2]) * 0.5,
          0,
          0,
        ],
        offset,
      );
  }
  return table;
}
function packBLAS({ roots, nodes, triangles }, count) {
  if (
    !(roots instanceof Uint32Array) ||
    roots.length !== count ||
    !(nodes instanceof Uint32Array) ||
    nodes.length % 12 ||
    !(triangles instanceof Uint32Array) ||
    triangles.length % 5
  )
    throw TypeError('Invalid prototype BVH4 archive');
  const header = [3, 3 + roots.length, 3 + roots.length + nodes.length];
  const out = new Uint32Array(header[2] + triangles.length);
  out.set(header);
  out.set(roots, header[0]);
  out.set(nodes, header[1]);
  out.set(triangles, header[2]);
  return out;
}

export async function createLighting({ device, format, sdf, bvh, coarse = false }) {
  if (!(sdf instanceof Int8Array) || !sdf.length || sdf.length % 32768)
    throw TypeError('Expected 32³ signed-normalized canonical SDF bricks');
  const bricks = sdf.length / 32768;
  const blas = packBLAS(bvh, bricks);
  const narrowStorage = device.features.has('texture-formats-tier1');
  const scalar = narrowStorage ? 'r16float' : 'r32float';
  const paired = narrowStorage ? 'rg16float' : 'rgba16float';
  const pipes = await compile(device, format, scalar, paired);
  const owned = [],
    sized = [];
  function buffer(label, size, usage, list = owned) {
    const b = device.createBuffer({ label, size, usage });
    list.push(b);
    return b;
  }
  function texture(desc, list = owned) {
    const t = device.createTexture(desc);
    list.push(t);
    return t;
  }
  const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  function upload(label, data) {
    const b = buffer(label, data.byteLength, storage);
    device.queue.writeBuffer(b, 0, data);
    return b;
  }
  const world = texture({
    label: '9³ resident tile slots',
    dimension: '3d',
    size: [72, 72, 72],
    format: 'r16uint',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const atlas = texture({
    label: 'Canonical quantized distance fields ±2m',
    dimension: '3d',
    format: 'r8snorm',
    size: [
      Math.min(8, bricks) * BRICK,
      Math.min(4, Math.ceil(bricks / 8)) * BRICK,
      Math.ceil(bricks / 32) * BRICK,
    ],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  for (let i = 0; i < bricks; i++)
    device.queue.writeTexture(
      { texture: atlas, origin: [i % 8, Math.floor(i / 8) % 4, Math.floor(i / 32)].map((v) => v * BRICK) },
      sdf.subarray(i * 32768, (i + 1) * 32768),
      { bytesPerRow: 32, rowsPerImage: 32 },
      [32, 32, 32],
    );
  const frame = new ArrayBuffer(192),
    floats = new Float32Array(frame),
    ints = new Int32Array(frame),
    uints = new Uint32Array(frame);
  const camera = buffer('Lighting frame', frame.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
  const masks = buffer('16m and 32m occupancy', 4 * SLOTS, storage);
  const changed = buffer('Changed lighting slots', 4 * SLOTS, storage);
  const cacheSlots = coarse ? 32768 : 131072;
  const cache = buffer('SHARC scalar world cache', cacheSlots * 12, storage);
  const counters = buffer('Convergence bins', 8, storage | GPUBufferUsage.COPY_SRC);
  const feedback = buffer('Variance readback', 8, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
  const bins = buffer('Exposure log luminance', 8, storage);
  const exposure = buffer('Adapted exposure', 4, storage);
  const staticResources = {
    0: { buffer: camera },
    1: world.createView(),
    2: atlas.createView(),
    3: device.createSampler({ minFilter: 'linear', magFilter: 'linear' }),
    4: { buffer: upload('Prototype emission and water', prototypeLights(bvh)) },
    5: { buffer: masks },
    6: { buffer: changed },
    7: { buffer: masks },
    8: { buffer: upload('Prototype BVH4', blas) },
    14: { buffer: cache },
    33: { buffer: counters },
    34: { buffer: bins },
    35: { buffer: exposure },
    36: { buffer: exposure },
  };
  function group(label, resources) {
    const name = label.startsWith('atrous') ? 'atrous' : label;
    return device.createBindGroup({
      label,
      layout: pipes[label].getBindGroupLayout(0),
      entries: bindings[name].map((binding) => ({ binding, resource: resources[binding] })),
    });
  }
  const occupancyGroup = group('rebuildOccupancy', staticResources),
    retireGroup = group('retireCache', staticResources);
  const surfaceLayout = [pipes.decodeGuide.getBindGroupLayout(1), pipes.composite.getBindGroupLayout(1)];
  const chunks = new Map(),
    owners = new Array(SLOTS).fill(null),
    empty = new Uint16Array(512);
  const changedIDs = new Uint32Array(SLOTS);
  let centerKey = '',
    dirty = true,
    reset = true,
    invalidated = true,
    destroyed = false;
  let width = 0,
    height = 0,
    halfW = 0,
    halfH = 0,
    groups = [],
    lastDepth,
    images,
    reservoirs;
  let tick = 0,
    warm = 0,
    steady = 0,
    version = 0,
    sampleVersion = -1,
    reading = false,
    converged = false,
    previous, lastTime;
  function invalidate() {
    converged = false;
    steady = 0;
    version++;
  }
  function sync(center) {
    const label = key(...center);
    if (!dirty && centerKey === label) return 0;
    const desired = new Array(SLOTS).fill(null);
    for (const entry of chunks.values())
      if (entry.coord.every((v, i) => Math.abs(v - center[i]) <= 4)) desired[entry.slot] = entry;
    let count = 0;
    for (let s = 0; s < SLOTS; s++)
      if (owners[s] !== desired[s]) {
        const origin = [s % 9, Math.floor(s / 9) % 9, Math.floor(s / 81)].map((v) => v * 8);
        device.queue.writeTexture(
          { texture: world, origin },
          desired[s]?.tiles ?? empty,
          { bytesPerRow: 16, rowsPerImage: 8 },
          [8, 8, 8],
        );
        if ((desired[s] ?? owners[s]).coord.every((v, i) => Math.abs(v - center[i]) <= 1)) invalidated = true;
        owners[s] = desired[s];
        changedIDs[count++] = s;
      }
    if (count) device.queue.writeBuffer(changed, 0, changedIDs, 0, count);
    centerKey = label;
    dirty = false;
    return count;
  }
  function resize(w, h) {
    w = Math.max(1, Math.floor(w));
    h = Math.max(1, Math.floor(h));
    if (width === w && height === h) return;
    for (const resource of sized) resource.destroy();
    sized.length = 0;
    width = w;
    height = h;
    halfW = Math.ceil(w / 2);
    halfH = Math.ceil(h / 2);
    const image = (label, format = 'rgba16float') =>
      texture(
        {
          label: `Half-resolution ${label}`,
          size: [halfW, halfH],
          format,
          usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
        },
        sized,
      ).createView();
    const signals = (label) =>
      [image(`${label} direct and contact`), image(`${label} indirect and AO`, paired), image(`${label} scattering`, paired)];
    images = {
      guide: [image('guide A'), image('guide B')],
      variance: [image('variance A'), image('variance B')],
      raw: signals('sample'),
      temp: signals('temporal'),
      history: [signals('history A'), signals('history B')],
      water: image('optics', scalar),
    };
    reservoirs = [0, 1].map((i) => ({ buffer: buffer(`GI reservoir ${i}`, halfW * halfH * 16, storage, sized) }));
    groups = [];
    lastDepth = null;
    reset = true;
    invalidate();
  }
  function bind(depth) {
    if (depth === lastDepth) return;
    const { raw, temp, water, guide, variance, history } = images;
    groups = [0, 1].map((i) => {
      const prev = 1 - i,
        out = {};
      const h = history[i],
        old = history[prev];
      const base = {
        ...staticResources,
        10: depth,
        11: guide[i],
        12: guide[prev],
        13: guide[i],
        15: reservoirs[prev],
        16: reservoirs[i],
        17: raw[0],
        18: raw[1],
        19: water,
        20: raw[2],
        21: raw[0],
        22: raw[1],
        23: water,
        24: raw[2],
        25: old[0],
        26: old[1],
        27: old[2],
        28: variance[prev],
        29: temp[0],
        30: temp[1],
        31: temp[2],
        32: variance[i],
      };
      for (const name of ['decodeGuide', 'directLight', 'bounceGI', 'waterLight', 'volumeLight', 'temporal', 'adaptExposure'])
        out[name] = group(name, base);
      const signals = (src, dst) => ({
        ...base,
        21: src[0],
        22: src[1],
        24: src[2],
        28: variance[i],
        29: dst[0],
        30: dst[1],
        31: dst[2],
      });
      out.atrous1 = group('atrous1', signals(temp, raw));
      out.atrous2 = group('atrous2', signals(raw, temp));
      out.atrous4 = group('atrous4', signals(temp, h));
      out.composite = group('composite', signals(h, temp));
      out.populateCache = group('populateCache', signals(h, temp));
      return out;
    });
    lastDepth = depth;
  }
  function readPreviousFeedback() {
    if (sampleVersion < 0 || reading) return;
    const measured = sampleVersion;
    sampleVersion = -1;
    reading = true;
    feedback
      .mapAsync(GPUMapMode.READ)
      .then(() => {
        if (destroyed) return;
        const [all, noisy] = new Uint32Array(feedback.getMappedRange());
        feedback.unmap();
        if (version === measured && all && noisy / all < 0.055) converged = true;
      })
      .catch(() => {})
      .finally(() => {
        reading = false;
      });
  }
  return {
    activeFrames: coarse ? 16 : 32,
    drawCalls: 1,
    triangles: 1,
    get converged() {
      return converged;
    },
    install({ cx, cy = 0, cz, tiles, skyline }) {
      if (skyline) return;
      if (!(tiles instanceof Uint16Array) || tiles.length !== 512) throw TypeError('Expected 8³ packed tiles');
      chunks.set(key(cx, cy, cz), { coord: [cx, cy, cz], slot: slotOf(cx, cy, cz), tiles });
      dirty = true;
    },
    drop(cx, cy, cz) {
      if (chunks.delete(key(cx, cy, cz))) {
        dirty = true;
      }
    },
    resize,
    encode(encoder, input) {
      if (destroyed || !width) throw Error('Lighting must be live and resized before encoding');
      readPreviousFeedback();
      const c = snapshot(input.camera, width / height),
        center = c.position.map((v) => Math.floor(v / 32)),
        origin = center.map((v) => v * 32);
      const changeCount = sync(center),
        last = previous ?? c;
      if (!samePose(previous, c) || invalidated) invalidate();
      else steady++;
      const nearLast = c.position.every((v, i) => Math.abs(v - last.position[i]) < 40);
      if (invalidated) {
        encoder.clearBuffer(cache);
        reset = true;
        invalidated = false;
      }
      bind(input.depth);
      cameraUniform(floats, 0, c, origin);
      cameraUniform(floats, 16, last, origin);
      ints.set([...center, +coarse], 32);
      uints.set([tick, Number(!reset && nearLast), version, steady], 36);
      floats.set(
        [Math.max(1, c.fogFar), Math.max(0, Math.min(1, c.sky / 15)), Math.min(1, warm / 8), input.time ?? 0],
        40,
      );
      const now = input.time ?? tick / 60;
      floats[44] = lastTime === undefined ? 1/60 : Math.max(0, now - lastTime);
      lastTime = now;
      device.queue.writeBuffer(camera, 0, frame);
      const g = groups[tick & 1],
        dx = Math.ceil(halfW / 8),
        dy = Math.ceil(halfH / 8);
      const run = (name, bg = g[name], x = dx, y = dy, surface) => {
        const pass = encoder.beginComputePass({ label: name });
        pass.setPipeline(pipes[name]);
        pass.setBindGroup(0, bg);
        if (surface) pass.setBindGroup(1, surface);
        pass.dispatchWorkgroups(x, y);
        pass.end();
      };
      if (changeCount) run('rebuildOccupancy', occupancyGroup, changeCount, 1);
      run('retireCache', retireGroup, Math.ceil(cacheSlots / 4096), 1);
      run('decodeGuide', g.decodeGuide, dx, dy, input.getSurfaceGroup(surfaceLayout[0]));
      run('directLight');
      run('bounceGI');
      run('waterLight');
      run('volumeLight');
      encoder.clearBuffer(counters);
      encoder.clearBuffer(bins);
      run('temporal');
      run('adaptExposure', g.adaptExposure, 1, 1);
      run('atrous1');
      run('atrous2');
      run('atrous4');
      run('populateCache');
      const pass = encoder.beginRenderPass({
        label: 'AgX lighting resolve',
        colorAttachments: [{ view: input.target, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      });
      pass.setPipeline(pipes.composite);
      pass.setBindGroup(0, g.composite);
      pass.setBindGroup(1, input.getSurfaceGroup(surfaceLayout[1]));
      pass.draw(3);
      pass.end();
      if (!reading && sampleVersion < 0 && steady >= 7 && (steady & 15) === 7) {
        encoder.copyBufferToBuffer(counters, 0, feedback, 0, 8);
        sampleVersion = version;
      }
      previous = c;
      tick = (tick + 1) >>> 0;
      warm++;
      reset = false;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const r of [...sized, ...owned]) r.destroy();
      chunks.clear();
      owners.fill(null);
      groups = [];
      images = null;
      reservoirs = null;
    },
  };
}

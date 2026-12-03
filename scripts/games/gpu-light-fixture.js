import { createLighting } from './gpu-light.js';
import { KIT_CATALOG } from './kit-catalog.js';

function require(ok, message) {
  if (!ok) throw Error(message);
}
function buildScene() {
  const lamp = KIT_CATALOG.find((m) => m.role === 'room' && m.style === 2).id;
  const water = KIT_CATALOG.find((m) => m.role === 'water').id;
  const roots = new Uint32Array(water + 1).fill(0xffffffff);
  const sdf = new Int8Array((water + 1) * 32768).fill(127);
  const nodes = [],
    triangles = [];
  const box = [
    [1.8, 0, 0.02],
    [3.8, 1, 0.95],
  ];
  function quad(a, b, c, d, material) {
    return [
      [...a, ...b, ...c, material],
      [...a, ...c, ...d, material],
    ];
  }
  function horizontal(x, X, y, z, Z, mat) {
    return quad([x, y, z], [x, y, Z], [X, y, Z], [X, y, z], mat);
  }
  function module(id, faces, dist) {
    roots[id] = nodes.length / 12;
    nodes.push(
      0xff000000,
      0xffff,
      (0x80000000 | (faces.length << 24) | (triangles.length / 5)) >>> 0,
      0,
      0,
      0xffffffff,
      0,
      0,
      0xffffffff,
      0,
      0,
      0xffffffff,
    );
    for (const face of faces) {
      const q = face.map((x, i) => (i === 9 ? x : Math.round((x * 65535) / 4)));
      for (let k = 0; k < 10; k += 2) triangles.push((q[k] | (q[k + 1] << 16)) >>> 0);
    }
    for (let z = 0; z < 32; z++)
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++)
          sdf[id * 32768 + x + 32 * (y + 32 * z)] = Math.round(
            Math.min(1, Math.max(-1, dist((x * 4) / 31, (y * 4) / 31, (z * 4) / 31) / 2)) * 127,
          );
  }
  module(1, horizontal(1.8, 3.8, 1, 0.02, 0.95, 0), (x, y, z) => {
    const q = [x, y, z].map((p, i) => Math.abs(p - (box[0][i] + box[1][i]) / 2) - (box[1][i] - box[0][i]) / 2);
    return Math.hypot(...q.map((v) => Math.max(0, v))) + Math.min(0, Math.max(...q));
  });
  module(water, [...horizontal(0, 4, 0.29, 0, 4, 1), ...horizontal(0, 4, 0.16, 0, 4, 0)], (x, y, z) => y - 0.29);
  module(lamp, horizontal(1.55, 2.45, 3.53, 1.91, 2.09, 4), (x, y, z) => 3.53 - y);
  return {
    water,
    lamp,
    sdf,
    bvh: { roots, nodes: Uint32Array.from(nodes), triangles: Uint32Array.from(triangles) },
  };
}
export async function run({ preferF16 = true, coarse = true, publishedAssets = preferF16 } = {}) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  require(adapter, 'No WebGPU adapter');
  const hasF16 = preferF16 && adapter.features.has('shader-f16');
  const device = await adapter.requestDevice({ requiredFeatures: [hasF16 && 'shader-f16', adapter.features.has('texture-formats-tier1') && 'texture-formats-tier1'].filter(Boolean) });
  const errors = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  device.pushErrorScope('validation');
  const buffers = new Map(),
    sceneEntries = new Map(),
    labels = [];
  const create = device.createBuffer.bind(device);
  device.createBuffer = (desc) => {
    const observe = [
      'SHARC scalar world cache',
      '16m and 32m occupancy',
      'GI reservoir 0',
      'GI reservoir 1',
    ].includes(desc.label);
    const b = create(observe ? { ...desc, usage: desc.usage | GPUBufferUsage.COPY_SRC } : desc);
    buffers.set(desc.label, b);
    return b;
  };
  const bind = device.createBindGroup.bind(device);
  device.createBindGroup = (desc) => {
    if (desc.label === 'directLight') for (const e of desc.entries) sceneEntries.set(e.binding, e);
    return bind(desc);
  };
  const mkPipeline = device.createComputePipelineAsync.bind(device);
  device.createComputePipelineAsync = async (desc) => {
    labels.push(desc.label);
    return mkPipeline(desc);
  };
  const scene = buildScene();
  const light = await createLighting({ device, format: 'rgba8unorm', ...scene, coarse });
  const w = 33,
    h = 19;
  light.resize(w, h);
  const img = (format, more = 0) =>
    device.createTexture({
      size: [w, h],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | more,
    });
  const id = img('r32uint'),
    depth = img('depth32float'),
    target = img('rgba8unorm', GPUTextureUsage.COPY_SRC);
  const views = { visibility: id.createView(), depth: depth.createView(), target: target.createView() };
  const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const data = (array, usage = storage) => {
    const b = device.createBuffer({ size: array.byteLength, usage });
    device.queue.writeBuffer(b, 0, array);
    return b;
  };
  const geo = new Uint32Array(48);
  geo.set([0, 4, 20, 23]);
  geo.set([0, 3], 4);
  geo.set([0, 1, 2], 20);
  geo.set([0, 0x7f000000, 65535, 0x7f000000, 0, 0x7f00ffff], 23);
  const vertices = data(geo),
    instance = data(new Uint32Array(2064)),
    list = data(new Uint32Array(2));
  const frame = new Float32Array(68),
    cameraBuffer = data(frame, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
  frame.fill(-1,36);
  const groups = new Map();
  views.getSurfaceGroup = (layout) => {
    if (!groups.has(layout))
      groups.set(
        layout,
        device.createBindGroup({
          layout,
          entries: [cameraBuffer, instance, vertices, list, views.visibility, views.depth].map((res, binding) => ({
            binding,
            resource: binding < 4 ? { buffer: res } : res,
          })),
        }),
      );
    return groups.get(layout);
  };
  const cam = {
    position: [0.1, 9.5, -1.15],
    forward: [0, -1, 0],
    right: [1, 0, 0],
    up: [0, 0, -1],
    near: 0.1,
    far: 100,
    tanHalfFovY: 0.13,
  };
  const update = () => {
    frame.set([...cam.position.map((v) => v - Math.floor(v / 32) * 32), 0], 0);
    frame.set([...cam.right, 1], 4);
    frame.set([...cam.up, 0], 8);
    frame.set([...cam.forward, 0], 12);
    frame.set([(cam.tanHalfFovY * w) / h, cam.tanHalfFovY, cam.near, 100], 16);
    frame.set([w, h, 15, 0], 20);
    device.queue.writeBuffer(cameraBuffer, 0, frame);
  };
  const clear = (material = 0, sky = false) => {
    geo[7] = material << 8;
    device.queue.writeBuffer(vertices, 0, geo);
    const e = device.createCommandEncoder();
    const p = e.beginRenderPass({
      colorAttachments: [
        { view: views.visibility, loadOp: 'clear', storeOp: 'store', clearValue: [sky ? 0 : 1, 0, 0, 0] },
      ],
      depthStencilAttachment: {
        view: views.depth,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
        depthClearValue: sky ? 0 : cam.near / cam.position[1],
      },
    });
    p.end();
    device.queue.submit([e.finish()]);
  };
  let tick = 0;
  const draw = async () => {
    update();
    const e = device.createCommandEncoder();
    light.encode(e, { ...views, camera: cam, time: tick++ / 60 });
    device.queue.submit([e.finish()]);
    await device.queue.onSubmittedWorkDone();
  };
  async function read(buffer) {
    const b = device.createBuffer({ size: buffer.size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const e = device.createCommandEncoder();
    e.copyBufferToBuffer(buffer, 0, b, 0, b.size);
    device.queue.submit([e.finish()]);
    await b.mapAsync(GPUMapMode.READ);
    const a = new Uint32Array(b.getMappedRange()).slice();
    b.unmap();
    b.destroy();
    return a;
  }
  async function pixel() {
    const b = device.createBuffer({ size: 256 * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const e = device.createCommandEncoder();
    e.copyTextureToBuffer({ texture: target }, { buffer: b, bytesPerRow: 256 }, [w, h]);
    device.queue.submit([e.finish()]);
    await b.mapAsync(GPUMapMode.READ);
    const off = (h >> 1) * 256 + (w >> 1) * 4;
    const rgb = [...new Uint8Array(b.getMappedRange(), off, 4)];
    b.unmap();
    b.destroy();
    return rgb;
  }
  const tiles = new Uint16Array(512);
  tiles[64] = 2;
  light.install({ cx: 0, cy: 0, cz: 0, tiles });
  clear();
  await draw();
  const err = await device.popErrorScope();
  require(!err, err?.message);
  device.pushErrorScope('validation');
  const firstFrame = await pixel();
  for (let i = 0; i < 16; i++) await draw();
  const shadow = await pixel();
  let cacheCount = 0;
  const cache = await read(buffers.get('SHARC scalar world cache'));
  for (let i = 0; i < cache.length; i += 3) cacheCount += cache[i] !== 0;
  const reservoir = await read(buffers.get(`GI reservoir ${(tick - 1) & 1}`));
  let reused = 0;
  for (let i = 2; i < reservoir.length; i += 4) if (reservoir[i] >>> 16 > 0x3c00) reused++;
  require(cacheCount > 5 && reused > 8, `cache=${cacheCount}, reused=${reused}`);
  const maskBefore = (await read(buffers.get('16m and 32m occupancy')))[0];
  require(maskBefore === 1, `Unexpected occupancy ${maskBefore}`);
  light.drop(0, 0, 0);
  for (let i = 0; i < 3; i++) await draw();
  const sun = await pixel();
  const maskAfter = (await read(buffers.get('16m and 32m occupancy')))[0];
  require(maskAfter === 0 &&
    sun[0] > shadow[0] + 4 &&
    sun[3] === 255, `shadow ${shadow}, sun ${sun}, mask ${maskAfter}`);
  const far = -32 * 10000000;
  cam.position = [far + 0.1, 9.5, far - 1.15];
  light.install({ cx: -10000000, cy: 0, cz: -10000000, tiles });
  for (let i = 0; i < 3; i++) await draw();
  const rebased = await pixel();
  require(rebased[0] < sun[0] - 4, `far shadow ${rebased}, sun ${sun}`);
  clear(4);
  await draw();
  const emission = await pixel();
  clear(1);
  await draw();
  const water = await pixel();
  clear(0, true);
  await draw();
  const sky = await pixel();
  require(emission[0] > shadow[0] + 4 &&
    [shadow, sun, rebased, emission, water, sky].every(([r,g,b]) => r === g && r === b) &&
    water[3] === 255 &&
    sky[2] > 0, `Optical/sky/emission output shadow=${shadow}, emission=${emission}, water=${water}, sky=${sky}`);
  cam.position = [12, 9.5, 12];
  tiles.fill(0);
  for (let r = 0; r < 4; r++) tiles[64 + r] = 2 | (r << 8);
  tiles[68] = scene.water + 1;
  tiles[69] = scene.lamp + 1;
  tiles[5] = 2;
  // A saturated +2m field ending 0.6m ahead must not skip the next cell's wall.
  tiles[192 + 6] = 3;
  tiles[192 + 7] = scene.water + 1;
  light.install({ cx: 0, cy: 0, cz: 0, tiles });
  clear();
  await draw();
  const parts = await Promise.all(
    ['scene', 'tracing'].map((s) => fetch(`./gpu-light-${s}.wgsl`).then((r) => r.text())),
  );
  const testModule = device.createShaderModule({
    code:
      parts.join('\n') +
      `
    @group(0) @binding(9) var<storage,read_write> result:array<vec4f>;
    @compute @workgroup_size(1) fn inspect(@builtin(global_invocation_id)id:vec3u){
      let r=id.x;let p=vec3f(f32(r)*4.,20,0)+2.+rotateQuarter(vec3f(2.7,0,.40)-2.,r);let d=vec3f(0,-1,0);
      let a=traceExact(p,d,30.,true);let b=traceSDF(p,d,30.);result[r]=vec4f(a.t,b.t,f32(a.code),f32(b.code));
      if r==0u{let o=vec3f(18,6,2);let face=traceExact(o,d,6.,false);let bed=traceExact(o,d,6.,true);
        result[4]=vec4f(face.t,bed.t,nearestLamp(vec3f(22,4.5,2),-d),f32(spanCells(vec3i(7,7,7))));
        result[5]=vec4f(nearestLamp(vec3f(22.7,.05,.4),-d),f32(spanCells(vec3i(9,9,9))),
          skyVisibility(vec3f(.2,4.1,2.6)),skyVisibility(vec3f(2.2,4.25,.3)));
        result[6]=vec4f(traceSDF(vec3f(27.4,12.25,2),vec3f(1,0,0),4.).t,0,0,0);}
    }`,
  });
  const test = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module: testModule, entryPoint: 'inspect' },
  });
  const results = device.createBuffer({ size: 112, usage: storage | GPUBufferUsage.COPY_SRC });
  const testGroup = device.createBindGroup({
    layout: test.getBindGroupLayout(0),
    entries: [
      ...[0, 1, 2, 3, 4, 7, 8].map((i) => sceneEntries.get(i)),
      { binding: 9, resource: { buffer: results } },
    ],
  });
  const enc = device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(test);
  pass.setBindGroup(0, testGroup);
  pass.dispatchWorkgroups(4);
  pass.end();
  device.queue.submit([enc.finish()]);
  const hits = new Float32Array((await read(results)).buffer);
  const rotations = [];
  for (let r = 0; r < 4; r++) {
    const [b, s, cb, cs] = hits.slice(r * 4, r * 4 + 4);
    require(Math.abs(b - 15) < 0.002 &&
      Math.abs(s - b) < 0.09 &&
      cb === (2 | (r << 8)) &&
      cs === cb, `rotation ${r}: ${[b, s, cb, cs]}`);
    rotations.push([b, s]);
  }
  const [surfaceT, bedT, lamp, emptySpan] = hits.slice(16);
  require(Math.abs(surfaceT - 1.71) < 0.002 &&
    Math.abs(bedT - 1.84) < 0.002 &&
    lamp > 0 &&
    emptySpan === 4, `Optical/area/occupancy ${hits.slice(16)}`);
  const [blockedLamp, emptyChunk, openShaft, blockedShaft, seamDistance] = hits.slice(20);
  require(blockedLamp === 0 &&
    emptyChunk === 8, `Occluded emitter ${blockedLamp}, empty chunk span ${emptyChunk}`);
  require(openShaft > 0.99 &&
    blockedShaft < 0.15, `Volumetric visibility in a shared cell ${openShaft}, ${blockedShaft}`);
  require(Math.abs(seamDistance - 0.6) < 0.005, `Distance-field seam skipped the next wall: ${seamDistance}`);
  const validation = await device.popErrorScope();
  require(!validation && !errors.length, `${validation?.message} ${errors}`);
  require(['atrous1', 'atrous2', 'atrous4', 'directLight', 'bounceGI', 'volumeLight', 'waterLight'].every((n) =>
    labels.includes(n),
  ), 'Missing lighting pass');
  light.destroy();
  let authored;
  if (publishedAssets) {
    const { loadKitBVH, loadKitSDF } = await import('./kit-assets.js');
    const [bvh, sdf] = await Promise.all([loadKitBVH(), loadKitSDF()]);
    const actual = await createLighting({ device, format: 'rgba8unorm', bvh, sdf, coarse });
    actual.resize(w, h);
    const district = new Uint16Array(512);
    district[64] = scene.lamp + 1;
    district[65] = scene.water + 1;
    actual.install({ cx: 0, cy: 0, cz: 0, tiles: district });
    device.pushErrorScope('validation');
    const record = device.createCommandEncoder();
    actual.encode(record, { ...views, camera: cam, time: 0 });
    const rays = device.createShaderModule({
      code:
        parts.join('\n') +
        `
      @group(0) @binding(9) var<storage,read_write> measured:array<f32>;
      @compute @workgroup_size(1) fn authoredRay() {
        let up=vec3f(0,1,0);let lamp=vec3f(2,5,2);let canal=vec3f(6,6,2);
        let light=traceExact(lamp,up,6.,false);let surface=traceExact(canal,-up,6.,false);
        let bed=traceExact(canal,-up,6.,true);
        measured[0]=light.t;measured[1]=f32(light.material);measured[2]=nearestLamp(lamp,up);
        measured[3]=traceSDF(lamp,up,6.).t;measured[4]=surface.t;measured[5]=f32(surface.material);
        measured[6]=bed.t;measured[7]=f32(bed.material);
      }`,
    });
    const authoredPipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: rays, entryPoint: 'authoredRay' },
    });
    const authoredGroup = device.createBindGroup({
      layout: authoredPipeline.getBindGroupLayout(0),
      entries: [
        ...[0, 1, 2, 3, 4, 7, 8].map((i) => sceneEntries.get(i)),
        { binding: 9, resource: { buffer: results } },
      ],
    });
    const inspect = record.beginComputePass();
    inspect.setPipeline(authoredPipeline);
    inspect.setBindGroup(0, authoredGroup);
    inspect.dispatchWorkgroups(1);
    inspect.end();
    device.queue.submit([record.finish()]);
    const [lampT, mat, irradiance, sdfT, liquidT, waterMaterial, floorT, bedMaterial] = new Float32Array(
      (await read(results)).buffer,
    );
    authored = {
      prototypes: bvh.roots.length,
      lampT,
      mat,
      irradiance,
      sdfT,
      liquidT,
      waterMaterial,
      floorT,
      bedMaterial,
    };
    require(mat === 4 &&
      irradiance > 0.001 &&
      Math.abs(sdfT - lampT) < 0.15 &&
      waterMaterial === 1 &&
      bedMaterial === 0 &&
      Math.abs(liquidT - 1.71) < 0.003 &&
      Math.abs(floorT - 1.96) < 0.003, JSON.stringify(authored));
    const failure = await device.popErrorScope();
    require(!failure && !errors.length, `${failure?.message} ${errors}`);
    actual.destroy();
  }
  device.destroy();
  return {
    adapter: [adapter.info.vendor, adapter.info.architecture],
    shaderF16: hasF16,
    frames: tick,
    firstFrame,
    shadow,
    sun,
    rebased,
    emission,
    water,
    sky,
    cacheCount,
    reused,
    maskBefore,
    maskAfter,
    rotations,
    surfaceT,
    bedT,
    lamp,
    emptySpan,
    blockedLamp,
    emptyChunk,
    openShaft,
    blockedShaft,
    seamDistance,
    authored,
    errors,
  };
}

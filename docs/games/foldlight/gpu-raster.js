import { buffer } from './gpu-raster-atlas.js';
import { compileOcclusion, OccluderPass } from './gpu-raster-occlusion.js';
import { cull, vertex, reduceShader } from './gpu-raster-wgsl.js';
import { surfaceFragment, previewComposite, primerFragment } from './city-material.js';

const pow2 = (n) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));
const targets = [{ format: 'rgba8unorm' }, { format: 'rgba16float' }];
export const MULTI = 'chromium-experimental-multi-draw-indirect';
export async function compilePrimer(d, format) {
  const module = d.createShaderModule({
    label: 'Immediate shared-asset raster',
    code: vertex + primerFragment,
  });
  const primer = await d.createRenderPipelineAsync({
    label: 'First frame forward',
    layout: 'auto',
    vertex: { module, entryPoint: 'pull', constants: { PRIMER: 1 } },
    fragment: { module, entryPoint: 'prime', targets: [{ format }] },
    primitive: { cullMode: 'back' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less-equal' },
  });
  return { primer };
}
export async function compileRaster(d, format) {
  const module = (label, code) => d.createShaderModule({ label, code });
  const cs = module('Tile frustum / Hi-Z / LOD', cull),
    vs = module('Kit vertex pulling and material', vertex + surfaceFragment);
  const fs = module('First light', previewComposite);
  const C = GPUShaderStage.COMPUTE;
  const storage = (type) => ({ buffer: { type } });
  const layout = (defs) =>
    d.createPipelineLayout({
      bindGroupLayouts: [
        d.createBindGroupLayout({
          entries: defs.map((def, binding) => ({ binding, visibility: C, ...def })),
        }),
      ],
    });
  const cullLayout = layout([
    storage('uniform'),
    ...Array(3).fill(storage('read-only-storage')),
    ...Array(3).fill(storage('storage')),
    { texture: { sampleType: 'unfilterable-float' } },
    ...Array(2).fill(storage('read-only-storage')),
  ]);
  const compute = (label, mod, entryPoint, layout, constants = {}) =>
    d.createComputePipelineAsync({
      label,
      layout,
      compute: { module: mod, entryPoint, constants },
    });
  const surface = (mode) =>
    d.createRenderPipelineAsync({
      label: `Kit G-buffer ${mode}`,
      layout: 'auto',
      vertex: { module: vs, entryPoint: 'pull' },
      fragment: { module: vs, entryPoint: 'surface', targets },
      primitive: { cullMode: mode },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' },
    });
  const reduce = (base) =>
    compute(
      base ? 'Hi-Z exact 8x8' : 'Hi-Z max reduction',
      module('Conservative max depth', reduceShader(base)),
      'reduce',
      layout([
        { texture: { sampleType: base ? 'depth' : 'unfilterable-float' } },
        { storageTexture: { format: 'r32float' } },
      ])
    );
  const [single, solid, inspect, occlusion, mip, preview] = await Promise.all([
    compute('Collect certified visible pages', cs, 'collect', cullLayout),
    surface('back'),
    surface('none'),
    compileOcclusion(d),
    reduce(false),
    d.createRenderPipelineAsync({
      label: 'Immediate raster preview',
      layout: 'auto',
      vertex: { module: fs, entryPoint: 'screen' },
      fragment: { module: fs, entryPoint: 'shade', targets: [{ format }] },
    }),
  ]);
  return { single, solid, inspect, occlusion, mip, preview };
}

function bind(d, pipeline, resources) {
  return d.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: resources.map((r, binding) => ({
      binding,
      resource: r instanceof GPUBuffer ? { buffer: r } : r,
    })),
  });
}

export class Raster {
  constructor(d, pipes, atlas) {
    this.d = d;
    this.p = pipes;
    this.atlas = atlas;
    this.slots = [];
    this.ids = new Map();
    const U = GPUBufferUsage;
    this.u = buffer(d, 'Camera / floating origin', 128, U.UNIFORM | U.COPY_DST);
    this.readback = [];
    this.sequence = 0;
    this.published = 0;
    this.recount = true;
    this.resizeSlots(8);
  }
  prepareIndirect() {
    if (this.cmd) return;
    const d = this.d,
      U = GPUBufferUsage;
    this.cmd = buffer(d, 'Indirect page draws', 32, U.INDIRECT | U.STORAGE | U.COPY_DST);
    this.reset = buffer(
      d,
      'Empty indirect draws',
      32,
      U.COPY_SRC,
      new Uint32Array([192, 0, 0, 0, 48, 0, 192, 0])
    );
    this.stats = buffer(d, 'GPU visibility and primitive counts', 40, U.STORAGE | U.COPY_SRC | U.COPY_DST);
    this.readback = Array.from({ length: 3 }, () =>
      buffer(d, 'Asynchronous HUD snapshot', 40, U.MAP_READ | U.COPY_DST)
    );
  }
  resizeSlots(n) {
    const U = GPUBufferUsage;
    this.tiles?.destroy();
    this.chunks?.destroy();
    this.capacity = n;
    this.tiles = buffer(this.d, 'Resident tile codes', n * 1024, U.STORAGE | U.COPY_DST);
    this.chunks = buffer(this.d, 'Rebased chunk origins', n * 16, U.STORAGE | U.COPY_DST);
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i]) this.upload(i, this.slots[i]);
    this.originDirty = this.bindDirty = true;
  }
  upload(i, chunk) {
    this.d.queue.writeBuffer(this.tiles, i * 1024, chunk.tiles);
  }
  install(chunk) {
    if (this.ids.has(chunk)) return;
    if (!(chunk.tiles instanceof Uint16Array) || chunk.tiles.length !== 512)
      throw Error('Expected 8 x 8 x 8 compact tile codes');
    let ix = this.slots.indexOf(null);
    if (ix < 0) ix = this.slots.length;
    if (ix >= this.capacity) this.resizeSlots(this.capacity * 2);
    this.slots[ix] = chunk;
    this.ids.set(chunk, ix);
    this.upload(ix, chunk);
    this.originDirty = this.recount = true;
  }
  drop(chunk) {
    const ix = this.ids.get(chunk);
    if (ix === undefined) return;
    this.ids.delete(chunk);
    this.slots[ix] = null;
    this.d.queue.writeBuffer(this.tiles, ix * 1024, new Uint16Array(512));
    while (this.slots.length && !this.slots.at(-1)) this.slots.pop();
    this.recount = true;
  }
  setAtlas(atlas) {
    this.atlas.destroy();
    this.atlas = atlas;
    this.recount = this.bindDirty = true;
  }
  updateWorld(origin) {
    if (this.recount) {
      let big = 0,
        small = 0;
      for (const chunk of this.ids.keys()) {
        // Cache costs per chunk/atlas. Streaming never repacks existing instances.
        this.costs ??= new WeakMap();
        let cost = this.costs.get(chunk);
        if (cost?.atlas !== this.atlas) {
          cost = { atlas: this.atlas, big: 0, small: 0, water: false };
          for (const code of chunk.tiles) {
            const id = (code & 255) - 1;
            if (id <= 0) continue;
            const pages = this.atlas.costs[id];
            if (!pages) throw Error(`Missing kit module ${id}`);
            cost.small += pages[0];
            cost.big += pages[1];
            cost.water ||= this.atlas.water[id];
          }
          this.costs.set(chunk, cost);
        }
        big += cost.big;
        small += cost.small;
      }
      if (!this.visible || big > this.big || small > this.small) {
        this.big = pow2(big);
        this.small = pow2(small);
        const bytes = (this.big + this.small) * 8;
        if (bytes > this.d.limits.maxStorageBufferBindingSize)
          throw Error(`Resident meshlet list exceeds device limit (${bytes} bytes)`);
        this.visible?.destroy();
        this.visible = buffer(
          this.d,
          'Compacted visible meshlet instances',
          bytes,
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
        );
        this.bindDirty = true;
      }
      this.recount = false;
    }
    if (this.originDirty || !origin.every((v, i) => v === this.origin?.[i])) {
      this.origin = origin.slice();
      const a = new Float32Array(this.slots.length * 4);
      this.slots.forEach((s, i) => {
        if (s) a.set([s.cx * 32 - origin[0], (s.cy ?? 0) * 32 - origin[1], s.cz * 32 - origin[2], 0], i * 4);
      });
      if (a.length) this.d.queue.writeBuffer(this.chunks, 0, a);
      this.originDirty = false;
    }
  }
  resize(width, height, force = false) {
    if (!force && this.width === width && this.height === height) return;
    this.clearImages();
    this.width = width;
    this.height = height;
    const T = GPUTextureUsage;
    const usage = T.RENDER_ATTACHMENT | T.TEXTURE_BINDING;
    const make = (label, format) => this.d.createTexture({ label, format, size: [width, height], usage });
    if (!this.p.single) {
      this.depth = make('First frame depth', 'depth32float');
      this.views = { depth: this.depth.createView() };
      return;
    }
    this.color = make('Plaster / water / emitters', 'rgba8unorm');
    this.normal = make('World normal and roughness', 'rgba16float');
    this.depth = make('Current frame depth', 'depth32float');
    this.views = {
      albedo: this.color.createView(),
      normal: this.normal.createView(),
      depth: this.depth.createView(),
    };
    this.cell = width * height > 1500000 ? 8 : 4;
    const w = pow2(Math.ceil(width / this.cell)),
      h = pow2(Math.ceil(height / this.cell)),
      levels = 1 + Math.log2(Math.max(w, h));
    this.hiz = this.d.createTexture({
      label: 'Current frame maximum-depth pyramid',
      format: 'r32float',
      size: [w, h],
      usage: T.STORAGE_BINDING | T.TEXTURE_BINDING,
      mipLevelCount: levels,
    });
    this.hizView = this.hiz.createView();
    this.mips = [];
    let src = this.hiz.createView({ baseMipLevel: 0, mipLevelCount: 1 });
    for (let i = 1; i < levels; i++) {
      const dst = this.hiz.createView({ baseMipLevel: i, mipLevelCount: 1 });
      const pipe = this.p.mip;
      this.mips.push({
        group: bind(this.d, pipe, [src, dst]),
        pipe,
        x: Math.ceil(Math.max(1, w >> i) / 8),
        y: Math.ceil(Math.max(1, h >> i) / 8),
      });
      src = dst;
    }
    this.previewGroup = bind(this.d, this.p.preview, [
      this.u,
      this.views.albedo,
      this.views.normal,
      this.views.depth,
    ]);
    this.bindDirty = true;
  }
  clearImages() {
    for (const image of [this.color, this.normal, this.depth, this.hiz]) image?.destroy();
  }
  groups() {
    if (!this.bindDirty) return;
    const data = [this.u, this.tiles, this.chunks];
    const a = this.atlas;
    this.occlusion ??= new OccluderPass(this.d, this.p.occlusion);
    this.occlusion.bind(this);
    this.cullGroup = bind(this.d, this.p.single, [
      ...data,
      a.lod,
      this.visible,
      this.cmd,
      this.stats,
      this.hizView,
      a.bounds,
      a.cones,
    ]);
    this.renderGroups = [this.p.solid, this.p.inspect].map((p) =>
      bind(this.d, p, [...data, this.visible, a.page, a.idx, a.vtx])
    );
    this.bindDirty = false;
  }
  frameData(frame, inspection) {
    this.updateWorld(frame.origin);
    const floats = new Float32Array(32),
      ints = new Uint32Array(floats.buffer);
    floats.set([
      ...frame.eye,
      frame.time,
      ...frame.right,
      frame.lodScale,
      ...frame.up,
      0,
      ...frame.forward,
      0,
      frame.tanX,
      frame.tanY,
      frame.near,
      frame.far,
      this.width,
      this.height,
      frame.sky,
      this.cell ?? 4,
    ]);
    ints.set([this.slots.length * 512, this.big, +inspection, 0], 24);
    floats.set([frame.origin[0] % 256, frame.origin[2] % 256, frame.fogFar, 3.56], 28);
    this.d.queue.writeBuffer(this.u, 0, floats);
  }
  prime(enc, target, frame, inspection) {
    this.frameData(frame, inspection);
    const a = this.atlas,
      big = [],
      small = [];
    let triangles = 0,
      instances = 0,
      culled = 0;
    // The start district is available before compute pipelines. Make its real
    // low-LOD page list once on the CPU; normal world frames never use this path.
    this.slots.forEach((s, slot) => {
      if (!s) return;
      const ox = s.cx * 32 - frame.position[0],
        oy = (s.cy ?? 0) * 32 - frame.position[1],
        oz = s.cz * 32 - frame.position[2];
      for (let i = 0; i < 512; i++) {
        const id = (s.tiles[i] & 255) - 1;
        if (id <= 0) continue;
        const x = ox + 4 * (i & 7) + 2,
          y = oy + 4 * (i >> 6) + 2,
          z = oz + 4 * ((i >> 3) & 7) + 2;
        const dot = (b) => x * b[0] + y * b[1] + z * b[2],
          f = dot(frame.forward),
          r = 3.56;
        if (
          f + r < frame.near ||
          Math.abs(dot(frame.right)) > f * frame.tanX + r * Math.hypot(1, frame.tanX) ||
          Math.abs(dot(frame.up)) > f * frame.tanY + r * Math.hypot(1, frame.tanY) ||
          x * x + y * y + z * z > (frame.fogFar + r) ** 2
        ) {
          culled++;
          continue;
        }
        const o = id * 12 + 8,
          table = a.lodTable,
          first = table[o],
          n = table[o + 1];
        for (let j = 0; j < n; j++) big.push(slot * 512 + i, first + j);
        if (table[o + 2]) small.push(slot * 512 + i, first + n);
        triangles += table[o + 3];
        instances++;
      }
    });
    if (big.length) this.d.queue.writeBuffer(this.visible, 0, Uint32Array.from(big));
    if (small.length) this.d.queue.writeBuffer(this.visible, this.big * 8, Uint32Array.from(small));
    const group = bind(this.d, this.p.primer, [
      this.u,
      this.tiles,
      this.chunks,
      this.visible,
      a.page,
      a.idx,
      a.vtx,
    ]);
    const pass = enc.beginRenderPass({
      label: 'Starting district',
      colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: {
        view: this.views.depth,
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    });
    pass.setPipeline(this.p.primer);
    pass.setBindGroup(0, group);
    pass.draw(3, 1, 240);
    // At startup both instance counts are already on the CPU. The normal
    // GPU-generated count buffer is useful only after streaming has started.
    pass.draw(192, big.length / 2, 0);
    pass.draw(48, small.length / 2, 192);
    pass.end();
    return {
      calls: 3,
      activeDraws: 1 + Number(big.length > 0) + Number(small.length > 0),
      apiCalls: 3,
      worldSubmissions: 2,
      triangles: triangles + 1,
      submittedTriangles: big.length * 32 + small.length * 8 + 1,
      visibleInstances: instances,
      occlusionCulled: 0,
      frustumCulled: culled,
      lod0: 0,
      lod1: 0,
      lod2: instances,
      source: 'startup-submission',
    };
  }
  encode(enc, frame, inspection) {
    // Pose arrays are replaced (never edited) on either rotation or travel.
    // Even subpixel movement can uncover distant geometry through a doorway.
    const old = this.certificate;
    const same =
      !this.recount &&
      !this.bindDirty &&
      !this.originDirty &&
      old &&
      old.pose === frame.position &&
      old.lod === frame.lodScale &&
      old.fovX === frame.tanX &&
      old.fovY === frame.tanY &&
      old.fog === frame.fogFar &&
      old.inspection === inspection;
    this.visibilityMode = same ? 'cached-certificates' : 'current-certificates';
    this.certificate = {
      pose: frame.position,
      lod: frame.lodScale,
      fovX: frame.tanX,
      fovY: frame.tanY,
      fog: frame.fogFar,
      inspection,
    };
    this.prepareIndirect();
    this.frameData(frame, inspection);
    this.groups();
    if (!same) this.occlusion.encode(enc, this);
    enc.clearBuffer(this.stats);
    const mode = Number(inspection);
    let apiCalls = 0;
    this.logicalDraws = 0;
    {
      enc.copyBufferToBuffer(this.reset, 0, this.cmd, 0, 32);
      const cp = enc.beginComputePass({ label: 'Frustum, Hi-Z and LOD' });
      cp.setPipeline(this.p.single);
      cp.setBindGroup(0, this.cullGroup);
      if (this.slots.length) cp.dispatchWorkgroups(this.slots.length * 8);
      cp.end();
      const loadOp = 'clear';
      const rp = enc.beginRenderPass({
        label: 'Complete visible world',
        colorAttachments: [this.views.albedo, this.views.normal].map((view) => ({
          view,
          loadOp,
          storeOp: 'store',
          clearValue: [0, 0, 0, 0],
        })),
        depthStencilAttachment: {
          view: this.views.depth,
          depthLoadOp: loadOp,
          depthStoreOp: 'store',
          depthClearValue: 1,
        },
      });
      rp.setPipeline(mode ? this.p.inspect : this.p.solid);
      rp.setBindGroup(0, this.renderGroups[mode]);
      if (this.d.features.has(MULTI) && typeof rp.multiDrawIndirect === 'function') {
        const commandCount = this.cmd.size / 16;
        rp.multiDrawIndirect(this.cmd, 0, commandCount);
        this.logicalDraws += commandCount;
        apiCalls++;
      } else {
        for (let offset = 0; offset < this.cmd.size; offset += 16) {
          rp.drawIndirect(this.cmd, offset);
          this.logicalDraws++;
          apiCalls++;
        }
      }
      rp.end();
    }
    this.apiCalls = apiCalls;
  }
  preview(enc, target) {
    const pass = enc.beginRenderPass({
      label: 'Preview composition',
      colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
    });
    pass.setPipeline(this.p.preview);
    pass.setBindGroup(0, this.previewGroup);
    pass.draw(3);
    pass.end();
  }
  snapshot(enc, onStats, compositeCalls, compositeTriangles) {
    const b = this.readback.find((b) => b.mapState === 'unmapped');
    if (!b) return () => {};
    enc.copyBufferToBuffer(this.stats, 0, b, 0, this.stats.size);
    const seq = ++this.sequence;
    const apiCalls = this.apiCalls + compositeCalls,
      calls = this.logicalDraws + compositeCalls;
    const visibilityMode = this.visibilityMode,
      worldSubmissions = this.apiCalls;
    return () =>
      b
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const [
            visibleInstances,
            frustumCulled,
            occlusionCulled,
            lod0,
            lod1,
            lod2,
            tri,
            padded,
            active,
            backfaceCulled,
          ] = new Uint32Array(b.getMappedRange());
          b.unmap();
          if (seq <= this.published || this.dead) return;
          this.published = seq;
          onStats({
            visibleInstances,
            frustumCulled,
            occlusionCulled,
            backfaceCulled,
            lod0,
            lod1,
            lod2,
            triangles: tri + compositeTriangles,
            submittedTriangles: padded + compositeTriangles,
            activeDraws: active + compositeCalls,
            calls,
            apiCalls,
            source: 'gpu-readback',
            visibilityMode,
            worldSubmissions,
          });
        })
        .catch((error) => {
          if (!this.dead && !this.lost) console.warn('Foldlight GPU count readback', error);
        });
  }
  destroy() {
    this.dead = true;
    this.primerArgs?.destroy();
    this.occlusion?.destroy();
    this.clearImages();
    this.atlas.destroy();
    for (const b of [
      this.u,
      this.cmd,
      this.reset,
      this.stats,
      this.tiles,
      this.chunks,
      this.visible,
      ...this.readback,
    ])
      b?.destroy();
    this.ids.clear();
    this.slots.length = 0;
  }
}

import { compute, bind, dispatch, gpuBuffer } from './webgpu-resources.js';
import { updateWGSL, commitWGSL } from './webgpu-probes.js';

const D = [12, 8, 12],
  COUNT = D[0] * D[1] * D[2],
  BATCH = 32;
const mod = (a, b) => ((a % b) + b) % b;
const decode = (id) => [id % D[0], Math.floor(id / D[0]) % D[1], Math.floor(id / (D[0] * D[1]))];
const encode = (c) => c[0] + D[0] * (c[1] + D[1] * c[2]);

export class CastleDDGI {
  static async create(device) {
    const shaders = await Promise.all([
      compute(device, 'DDGI 64-ray sweep', updateWGSL, 'update'),
      compute(device, 'DDGI commit', commitWGSL, 'commit'),
      compute(device, 'DDGI incoming slices', commitWGSL, 'invalidate'),
    ]);
    return new CastleDDGI(device, ...shaders);
  }
  constructor(device, update, commit, invalidate) {
    Object.assign(this, { device, update, commit, invalidate });
    const U = GPUBufferUsage,
      T = GPUTextureUsage;
    this.texture = device.createTexture({
      label: 'Live near and far probe irradiance + visibility',
      size: [D[0] * 12, D[1] * D[2] * 2],
      format: 'rgba16float',
      usage: T.STORAGE_BINDING | T.TEXTURE_BINDING | T.COPY_SRC,
    });
    this.atlas = this.texture.createView();
    this.params = gpuBuffer(device, 'probe clipmaps', 64, U.UNIFORM);
    this.tasks = gpuBuffer(device, 'sweep tasks', BATCH * 16, U.STORAGE);
    this.invalid = gpuBuffer(device, 'new slice tasks', COUNT * 2 * 16, U.STORAGE);
    this.result = gpuBuffer(device, 'probe batch radiance and depths', BATCH * 6 * 32, U.STORAGE);
    this.levels = [2, 12].map((spacing) => ({ spacing, base: null }));
    this.priority = new Map();
    this.cursor = 0;
    this.remaining = COUNT * 2 * 4;
    this.doCommit = bind(device, commit, 0, this.tasks, this.result, this.atlas, this.params);
    this.doClear = bind(device, invalidate, 0, this.invalid, [2, this.atlas], [3, this.params]);
    this.traceOutput = bind(device, update, 1, this.tasks, this.result);
  }
  refresh() {
    this.remaining = COUNT * 2 * 4;
  }
  encode(encoder, forest, eye, anchor) {
    const f = new Float32Array(16),
      i32 = new Int32Array(f.buffer),
      clear = [];
    for (const [l, g] of this.levels.entries()) {
      const base = eye.map((v, k) => Math.floor((v + anchor[k]) / g.spacing) - D[k] / 2);
      const old = g.base;
      if (!old || base.some((v, k) => v !== old[k])) {
        for (let i = 0; i < COUNT; i++) {
          const c = decode(i);
          const w = c.map((v, k) => v + base[k]);
          if (old && w.every((v, k) => v >= old[k] && v < old[k] + D[k])) continue;
          const slot = encode(w.map((v, k) => mod(v, D[k])));
           this.priority.set(l * COUNT + slot, 4);
          clear.push(...c, l);
        }
        g.base = base;
      }
      f.set(
        base.map((v, k) => v * g.spacing - anchor[k]),
        l * 8
      );
      f[l * 8 + 3] = g.spacing;
      i32.set(
        base.map((v, k) => mod(v, D[k])),
        l * 8 + 4
      );
    }
    this.device.queue.writeBuffer(this.params, 0, f);
    this.invalidated = clear.length / 4;
    if (clear.length) {
      this.device.queue.writeBuffer(this.invalid, 0, Int32Array.from(clear));
      dispatch(encoder, this.invalidate, [this.doClear], this.invalidated);
      // Scrolling only schedules new world cells. It is not a scene change:
      // do not restart a full sweep or overwrite the overlap's accumulated GI.
      if (this.invalidated === COUNT * 2) this.remaining = 0;
    }
    if (!forest.entries.size) return false;
    const tasks = [];
    const added = new Set(), retries = [];
    const append = (idx) => {
      added.add(idx);
      const l = Math.floor(idx / COUNT);
      const g = this.levels[l];
      tasks.push(...decode(idx % COUNT).map((v, k) => mod(v - mod(g.base[k], D[k]), D[k])), l);
    };
    for (const [idx, left] of this.priority) {
      append(idx); this.priority.delete(idx);
      if (left > 1) retries.push([idx, left - 1]);
      if (added.size === BATCH) break;
    }
    for (const [idx, left] of retries) this.priority.set(idx, left);
    while (added.size < BATCH && this.remaining > 0) {
      const idx = this.cursor++ % (COUNT * 2); this.remaining--;
      if (!added.has(idx)) append(idx);
    }
    const count = added.size;
    if (!count) return false;
    this.device.queue.writeBuffer(this.tasks, 0, Int32Array.from(tasks));
    const trace = bind(this.device, this.update, 0, forest.nodes, forest.tris, forest.desc, this.params, this.atlas);
    dispatch(encoder, this.update, [trace, this.traceOutput], count);
    dispatch(encoder, this.commit, [this.doCommit], count);
    return this.remaining > 0 || this.priority.size > 0;
  }
  dispose() {
    for (const b of [this.params, this.tasks, this.invalid, this.result, this.texture]) b.destroy();
  }
}

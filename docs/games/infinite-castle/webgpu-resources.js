export function gpuBuffer(device, label, dataOrSize, usage) {
  const data = typeof dataOrSize === 'number' ? null : dataOrSize;
  const size = Math.max(4, Math.ceil((data?.byteLength ?? dataOrSize) / 4) * 4);
  const buffer = device.createBuffer({
    label,
    size,
    usage: usage | GPUBufferUsage.COPY_DST,
    mappedAtCreation: !!data,
  });
  if (data) {
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    buffer.unmap();
  }
  return buffer;
}
export function bind(device, pipeline, index, ...items) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(index),
    entries: items.map((item, k) => ({
      binding: Array.isArray(item) ? item[0] : k,
      resource: ((v) => (v instanceof GPUBuffer ? { buffer: v } : v))(Array.isArray(item) ? item[1] : item),
    })),
  });
}
export async function compute(device, label, code, entryPoint) {
  return device.createComputePipelineAsync({
    label,
    layout: 'auto',
    compute: { module: device.createShaderModule({ label, code }), entryPoint },
  });
}
export function dispatch(encoder, pipeline, groups, x, y = 1, z = 1) {
  if (!x) return;
  const pass = encoder.beginComputePass({ label: pipeline.label });
  pass.setPipeline(pipeline);
  groups.forEach((g, i) => pass.setBindGroup(i, g));
  pass.dispatchWorkgroups(x, y, z);
  pass.end();
}
// RGBA32Uint texels preserve all four IEEE-754 / integer words. Using array
// layers removes the 128 MB minimum storage-binding ceiling from the forest.
// Resident blocks never keep a second staging buffer. Only growth/compaction
// copies existing pages; streaming into a free span uploads just that packet.
const ROW = 1024,
  PAGE = 512,
  ROW_BYTES = ROW * 16;
class SceneAtlas {
  constructor(device, label) {
    this.device = device;
    this.label = label;
    this.slots = new Set();
    this.capacity = 0;
    this.allocate(1);
  }
  allocate(layers) {
    const t = this.device.createTexture({
      label: this.label,
      size: [ROW, PAGE, layers],
      format: 'rgba32uint',
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    this.texture = t;
    this.view = t.createView({ dimension: '2d-array' });
    this.capacity = layers * PAGE;
  }
  ordered() {
    return [...this.slots].sort((a, b) => a.row - b.row);
  }
  put(data) {
    const rows = Math.ceil(data.byteLength / ROW_BYTES),
      ordered = this.ordered();
    let row = 0;
    for (const s of ordered) {
      if (s.row - row >= rows) break;
      row = s.row + s.rows;
    }
    if (row + rows > this.capacity) {
      const live = ordered.reduce((sum, s) => sum + s.rows, 0);
      const required = Math.ceil((live + rows) / PAGE);
      const max = this.device.limits.maxTextureArrayLayers;
      if (required > max)
        throw new RangeError(`${this.label} needs ${required} array layers; device supports ${max}`);
      const old = this.texture;
      this.allocate(Math.min(max, Math.max(required, Math.ceil((this.capacity / PAGE) * 1.25))));
      const enc = this.device.createCommandEncoder({ label: 'compact resident acceleration pages' });
      row = 0;
      for (const s of ordered) {
        let src = s.row,
          dst = row,
          left = s.rows;
        while (left) {
          const n = Math.min(left, PAGE - (src % PAGE), PAGE - (dst % PAGE));
          enc.copyTextureToTexture(
            { texture: old, origin: [0, src % PAGE, Math.floor(src / PAGE)] },
            { texture: this.texture, origin: [0, dst % PAGE, Math.floor(dst / PAGE)] },
            [ROW, n, 1]
          );
          src += n;
          dst += n;
          left -= n;
        }
        s.row = row;
        row += s.rows;
      }
      this.device.queue.submit([enc.finish()]);
      old.destroy();
    }
    const slot = { row, rows };
    this.slots.add(slot);
    let offset = 0;
    let left = data.byteLength;
    while (left) {
      const y = row % PAGE,
        z = Math.floor(row / PAGE);
      const h = Math.min(Math.floor(left / ROW_BYTES), PAGE - y);
      const width = h ? ROW : left / 16;
      const height = h || 1;
      this.device.queue.writeTexture(
        { texture: this.texture, origin: [0, y, z] },
        data,
        { offset, bytesPerRow: width * 16 },
        [width, height, 1]
      );
      const bytes = width * height * 16;
      offset += bytes;
      left -= bytes;
      row += height;
    }
    return slot;
  }
  free(slot) {
    this.slots.delete(slot);
    if (!this.slots.size && this.capacity > PAGE) {
      this.texture.destroy();
      this.allocate(1);
    }
  }
  dispose() {
    this.texture.destroy();
  }
}
export class Forest {
  constructor(device) {
    this.device = device;
    this.entries = new Map();
    this.nodeAtlas = new SceneAtlas(device, 'threaded Morton nodes');
    this.triAtlas = new SceneAtlas(device, 'packed ray triangles');
  }
  get nodes() {
    return this.nodeAtlas.view;
  }
  get tris() {
    return this.triAtlas.view;
  }
  install(chunk, bvh) {
    if (!bvh?.nodes?.length || !bvh.triangles?.length) return;
    this.entries.set(chunk, {
      a: this.nodeAtlas.put(bvh.nodes),
      b: this.triAtlas.put(bvh.triangles),
      count: bvh.nodes.length / 8,
      low: bvh.nodes.slice(0,3),high:bvh.nodes.slice(4,7),
    });
  }
  drop(chunk) {
    const v = this.entries.get(chunk);
    if (v) {
      this.nodeAtlas.free(v.a);
      this.triAtlas.free(v.b);
      this.entries.delete(chunk);
    }
  }
  update(eye) {
    const d = this.device;
    const size = Math.max(1, this.entries.size) * 64;
    if (this.desc?.size !== size) {
      this.desc?.destroy();
      this.desc = gpuBuffer(d, 'forest district roots', size, GPUBufferUsage.STORAGE);
    }
    const f = new Float32Array(this.desc.size / 4),
      u = new Uint32Array(f.buffer);
    let i = 0;
    // Visit the closest district first; its hit distance clips distant roots.
    const distance=([chunk,e])=>{const p=chunk.view.pos;return [p.x,p.y,p.z].reduce((r,x,k)=>r+Math.max(0,e.low[k]+x-eye[k],eye[k]-x-e.high[k])**2,0);};
    const entries=Array.from(this.entries,entry=>[distance(entry),entry]);entries.sort((a,b)=>a[0]-b[0]);
    for (const [, [chunk, e]] of entries) {
      const p = chunk.view.pos;
      f.set([p.x, p.y, p.z], i);
      u.set([e.a.row * ROW, e.b.row * ROW, e.count], i + 3);
      f.set(e.low,i+8);f.set(e.high,i+12);i += 16;
    }
    d.queue.writeBuffer(this.desc, 0, f);
  }
  dispose() {
    this.entries.clear();
    this.nodeAtlas.dispose();
    this.triAtlas.dispose();
    this.desc?.destroy();
  }
}

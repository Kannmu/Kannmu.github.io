import { DataTexture, FloatType, NearestFilter, RGBAFormat, Vector3 } from '../../assets/vendor/three/three.module.js';
import { BAND_BOTTOM, BAND_LEVELS, LEVEL, SIZE, TILE } from '../foldlight/grid.js';
import { buildMortonLBVH, MAX_TRIANGLES } from './ddgi-bvh.js';
import { ddgiCompute } from './ddgi-compute.js';

// GL and compute use the same probe-major layout: [+X,-X,+Y,-Y,+Z,-Z],
// with one RGBA32F texel for diffuse irradiance/pi and one for distance moments.
export const ddgiGLSL = /* glsl */`
#ifndef CASTLE_DDGI
#define CASTLE_DDGI 1
uniform highp sampler2D uDdgiAtlas;
uniform float uDdgiReady;
uniform float uDdgiClipped;
uniform vec3 uDdgiOrigin, uDdgiSpacing, uDdgiDims;
vec3 sampleCastleDDGI(vec3 p, vec3 n, vec3 voxelGI) {
  if (uDdgiReady < .5) return voxelGI;
  vec3 q = (p - uDdgiOrigin) / uDdgiSpacing;
  vec3 edge = min(q, uDdgiDims - 1. - q) + .5;
  float cover = smoothstep(0., .65, min(edge.x, min(edge.y, edge.z)));
  if(uDdgiClipped>.5) {
    vec3 margin=edge*uDdgiSpacing;
    cover*=smoothstep(2.,8.,min(margin.x,min(margin.y,margin.z)));
  }
  if (cover <= 0.) return voxelGI;
  vec3 g = clamp(q, vec3(0.), uDdgiDims - 1.);
  ivec3 cell = ivec3(floor(g)), dims = ivec3(uDdgiDims);
  vec3 frac = fract(g), weights = n * n;
  ivec3 face = ivec3(0, 2, 4) + ivec3(lessThan(n, vec3(0.)));
  vec3 sum = vec3(0.); float total = 0.;
  for (int i = 0; i < 8; i++) {
    ivec3 off = ivec3(i & 1, (i >> 1) & 1, i >> 2);
    ivec3 c = min(cell + off, dims - 1);
    vec3 trilinear = mix(1. - frac, frac, vec3(off));
    float w = trilinear.x * trilinear.y * trilinear.z;
    if (w <= 0.) continue;
    ivec2 uv = ivec2(c.x * 12, c.y + dims.y * c.z);
    vec3 d = p + n * .12 - (uDdgiOrigin + vec3(c) * uDdgiSpacing);
    vec3 a = abs(d);
    int k = a.x >= max(a.y,a.z) ? 0 : (a.y >= a.z ? 1 : 2);
    int side = k * 2 + (d[k] < 0. ? 1 : 0);
    vec2 mom = texelFetch(uDdgiAtlas, uv + ivec2(side * 2 + 1, 0), 0).rg;
    float variance = max(mom.y - mom.x * mom.x, .006);
    float behind = max(length(d) - mom.x - .10, 0.);
    float visibility = variance / (variance + behind * behind);
    w *= visibility * visibility * visibility;
    vec4 lx=texelFetch(uDdgiAtlas,uv+ivec2(face.x*2,0),0), ly=texelFetch(uDdgiAtlas,uv+ivec2(face.y*2,0),0), lz=texelFetch(uDdgiAtlas,uv+ivec2(face.z*2,0),0);
    vec3 trusted=weights*vec3(lx.a,ly.a,lz.a);
    sum += (trusted.x*lx.rgb+trusted.y*ly.rgb+trusted.z*lz.rgb)*w;
    total += dot(trusted,vec3(1.))*w;
  }
  return mix(voxelGI, sum / max(total, .00001), cover * clamp(total,0.,1.));
}
#endif`;

const uniform = value => ({ value });
const key = (x, y, z) => `${x},${y},${z}`;
const yieldTask = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
const vec3 = (v, test) => v?.length === 3 && Array.from(v).every(test);

export class CastleDDGI {
  constructor({ enabled = true, directions = 48, onUpdate } = {}) {
    this.directions = Math.min(64, Math.max(32, Math.round(directions) || 48));
    this.uniforms = {
      uDdgiAtlas: uniform(null), uDdgiReady: uniform(0), uDdgiOrigin: uniform(new Vector3()),
      uDdgiSpacing: uniform(new Vector3(1, 1, 1)), uDdgiDims: uniform(new Vector3(1, 1, 1)), uDdgiClipped:uniform(0),
    };
    this.onUpdate = onUpdate;
    this.chunks = new Map();
    this.anchor = key(0, 0, 0);
    this.status = enabled ? 'initializing' : 'voxel';
    this.sweeps = 0;
    this.ready = enabled ? this._init() : Promise.resolve(false);
  }

  async _init() {
    try {
      if (!globalThis.isSecureContext || !globalThis.navigator?.gpu) throw new Error('WebGPU unavailable');
      const adapter = await navigator.gpu.requestAdapter();
      if (this.status === 'disposed') return false;
      if (!adapter) throw new Error('No WebGPU adapter');
      const device = await adapter.requestDevice({ label: 'Castle DDGI' });
      if (this.status === 'disposed') { device.destroy(); return false; }
      this.adapterInfo = adapter.info;
      this.device = device;
      this._gpuError = e => this._fallback(e.error?.message || 'WebGPU error');
      device.addEventListener('uncapturederror', this._gpuError);
      device.lost.then(info => { if (this.device === device) this._fallback(info.message || 'WebGPU device lost'); });
      const module = device.createShaderModule({ label: 'Castle DDGI ray tracing', code: ddgiCompute });
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'updateProbe' } });
      if (this.device !== device) return false;
      this.pipeline = pipeline;
      this.status = 'ready';
      if (this.scene) void this._prepare(this.scene);
      return true;
    } catch (error) { this._fallback(error.message); return false; }
  }

  // Stream packets stay chunk-local. Only the camera's active district owns GPU resources;
  // crossing a floating-origin boundary invalidates both temporal history and pending maps.
  setChunk(cx, cy, cz, triangles) {
    if (this.status === 'voxel' || this.status === 'disposed') return;
    const id = key(cx, cy, cz);
    if (!triangles?.length) { this.dropChunk(cx, cy, cz); return; }
    if (this.chunks.get(id) === triangles) return;
    this.chunks.set(id, triangles);
    if (id === this.anchor) this._selectChunk();
  }

  dropChunk(cx, cy, cz) {
    const id = key(cx, cy, cz);
    if (this.chunks.delete(id) && this.anchor === id) this.setScene(null);
  }

  setAnchor(cx, cy, cz) {
    const id = key(cx, cy, cz);
    if (this.anchor === id) return;
    this.anchor = id;
    this._selectChunk();
  }

  _selectChunk() {
    const triangles = this.chunks.get(this.anchor);
    this.setScene(triangles ? { triangles, origin: [TILE / 2, BAND_BOTTOM + LEVEL / 2, TILE / 2],
      spacing: [TILE, LEVEL, TILE], dims: [SIZE, BAND_LEVELS, SIZE],clipToDistrict:true } : null);
  }

  // Lower-level API for other relative-coordinate lattices. origin is the center of
  // probe (0,0,0); XYZ vary in that order. Do not mutate triangles after submission.
  setScene(scene) {
    this._releaseScene();
    if (!scene || this.status === 'voxel' || this.status === 'disposed') return;
    const { triangles, origin, dims, spacing } = scene;
    if (!(triangles instanceof Float32Array) || !triangles.length || triangles.length % 12 || triangles.length > MAX_TRIANGLES * 12 ||
        !vec3(origin, Number.isFinite) || !vec3(dims, n => Number.isInteger(n) && n > 0 && n <= 64) ||
        dims[0] * dims[1] * dims[2] > 4096 || dims[1] * dims[2] > 2048 || !vec3(spacing, n => Number.isFinite(n) && n > 0)) {
      this.lastError = 'Invalid DDGI scene'; return;
    }
    this.scene = { triangles, origin: [...origin], dims: [...dims], spacing: [...spacing],clipToDistrict:!!scene.clipToDistrict };
    if (this.pipeline) void this._prepare(this.scene);
  }

  async _prepare(scene) {
    try {
      const limits=this.device.limits;
      const maxBytes=Math.min(limits.maxBufferSize,limits.maxStorageBufferBindingSize);
      if(scene.triangles.byteLength>maxBytes) throw new RangeError('DDGI triangles exceed GPU storage limit');
      const steps = buildMortonLBVH(scene.triangles);
      let step;
      do {
        await yieldTask();
        if (this.scene !== scene) return;
        const until = performance.now() + 4;
        do { step = steps.next(); } while (!step.done && performance.now() < until);
      } while (!step.done);
      const { nodes, triangles } = step.value;
      if(nodes.byteLength>maxBytes) throw new RangeError('DDGI tree exceeds GPU storage limit');
      const device = this.device, U = GPUBufferUsage;
      const [x,y,z] = scene.dims, count = x*y*z, bytes = count * 6 * 32;
      const r = this.resources = { buffers: [], count, bytes, cursor: 0, frame: 0, due: 0, busy: false };
      const make = (label, size, usage, data) => {
        const b = device.createBuffer({ label: `DDGI ${label}`, size, usage });
        r.buffers.push(b);
        if (data) device.queue.writeBuffer(b, 0, data);
        return b;
      };
      const storage = U.STORAGE | U.COPY_DST;
      r.params = make('params', 64, U.UNIFORM | U.COPY_DST);
      const tree = make('LBVH', nodes.byteLength, storage, nodes);
      const mesh = make('triangles', triangles.byteLength, storage, triangles);
      r.history = [0,1].map(i => make(`history ${i}`, bytes, U.STORAGE | U.COPY_SRC));
      r.staging = make('readback', bytes, U.COPY_DST | U.MAP_READ);
      r.groups = [0,1].map(i => device.createBindGroup({ layout: this.pipeline.getBindGroupLayout(0),
        entries: [r.params, tree, mesh, r.history[i], r.history[1-i]].map((buffer,binding) => ({ binding, resource: { buffer } })) }));
      r.f32 = new Float32Array(16); r.u32 = new Uint32Array(r.f32.buffer);
      r.f32.set(scene.origin); r.f32[3] = 4 * Math.max(...scene.spacing);
      r.f32.set(scene.spacing, 4); r.u32[7] = this.directions;
      r.u32.set(scene.dims, 8); r.u32[13] = nodes.length / 8;
      r.u32[14]=Number(scene.clipToDistrict);
      this.uniforms.uDdgiClipped.value=r.u32[14];
      r.atlas = new DataTexture(new Float32Array(bytes / 4), x * 12, y * z, RGBAFormat, FloatType);
      r.atlas.magFilter = r.atlas.minFilter = NearestFilter;
      r.atlas.generateMipmaps = false;
      this.uniforms.uDdgiDims.value.fromArray(scene.dims);
      this.uniforms.uDdgiOrigin.value.fromArray(scene.origin);
      this.uniforms.uDdgiSpacing.value.fromArray(scene.spacing);
      this.onUpdate?.();
    } catch (error) {
      if (this.scene === scene) { this.lastError = String(error); this._releaseScene(); }
    }
  }

  // Call from the existing frame loop. Only one bounded GPU submission is pending.
  // Partial sweeps stay private; GL receives one coherent atlas via an async map.
  get warming() {
    return !!this.scene && this.status!=='voxel' && this.status!=='disposed' && this.sweeps<4;
  }

  update(nowMs = performance.now()) {
    const r = this.resources;
    if (!r?.atlas || r.busy || nowMs < r.due || globalThis.document?.hidden) return;
    r.busy = true;
    void this._dispatch(r, nowMs);
  }

  async _dispatch(r, nowMs) {
    try {
      const device = this.device;
      const batch = Math.min(r.count - r.cursor, 48);
      const full = r.cursor + batch === r.count, side = r.frame % 2;
      r.u32[11] = r.frame; r.u32[12] = r.cursor;
      device.queue.writeBuffer(r.params, 0, r.u32);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline); pass.setBindGroup(0, r.groups[side]);
      pass.dispatchWorkgroups(batch); pass.end();
      if (full) encoder.copyBufferToBuffer(r.history[1-side], 0, r.staging, 0, r.bytes);
      device.queue.submit([encoder.finish()]);
      if (full) {
        await r.staging.mapAsync(GPUMapMode.READ);
        if (this.resources !== r) return;
        r.atlas.image.data.set(new Float32Array(r.staging.getMappedRange()));
        r.staging.unmap();
        r.atlas.needsUpdate = true;
        this.uniforms.uDdgiAtlas.value = r.atlas;
        this.uniforms.uDdgiReady.value = 1;
        this.sweeps = ++r.frame;
        r.cursor = 0;
        r.due = nowMs + (r.frame < 4 ? 60 : 550);
        this.onUpdate?.();
      } else {
        await device.queue.onSubmittedWorkDone();
        r.cursor += batch;
      }
    } catch (error) {
      if (this.resources === r) this._fallback(String(error));
    } finally { r.busy = false; }
  }

  _releaseScene() {
    const r = this.resources;
    this.scene = this.resources = null;
    this.uniforms.uDdgiReady.value = 0;
    this.uniforms.uDdgiAtlas.value = null;
    this.sweeps = 0;
    if (!r) return;
    for (const b of r.buffers) b.destroy();
    r.atlas?.dispose();
    this.onUpdate?.();
  }

  _fallback(reason) {
    if (this.status === 'disposed') return;
    this.lastError = reason;
    this.status = 'voxel';
    this._close();
  }

  _close() {
    this._releaseScene(); this.chunks.clear();
    const device = this.device;
    this.device = this.pipeline = null;
    if (device) {
      device.removeEventListener('uncapturederror', this._gpuError);
      device.destroy();
    }
  }

  dispose() {
    this.status = 'disposed'; this.onUpdate = null;
    this._close();
  }
}

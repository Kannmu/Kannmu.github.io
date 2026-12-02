import { bind, compute, dispatch, gpuBuffer } from './webgpu-resources.js';
import { voxelHeightOffset } from './district-light.js';

const shader = /* wgsl */ `
struct Params {origin:vec3f,scale:f32,offset:vec3f,count:u32};
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var<storage,read> packet:array<vec2u>;
@group(0) @binding(2) var<storage,read_write> flags:array<atomic<u32>>;
@group(0) @binding(3) var src:texture_3d<f32>;
@group(0) @binding(4) var dst:texture_storage_3d<rgba16float,write>;
fn signed16(v:u32)->i32 {return i32(v<<16u)>>16;}
@compute @workgroup_size(64) fn inject(@builtin(global_invocation_id) id:vec3u){if(id.x>=p.count){return;}let v=packet[id.x];
 let local=vec3f(f32(signed16(v.x)),f32(signed16(v.x>>16u)),f32(signed16(v.y)));let c=vec3i(floor((local+.5+p.offset-p.origin)/p.scale));
 if(all(c>=vec3i(0))&&all(c<vec3i(64))){atomicOr(&flags[c.x+64*(c.y+64*c.z)],v.y>>16u);}}
fn source(f:u32)->vec3f{return select(select(select(vec3f(0.),vec3f(.06,.029,.012),(f&8u)!=0u),vec3f(1.05,.55,.23),(f&2u)!=0u),vec3f(3.8,1.8,.72),(f&4u)!=0u);}
@compute @workgroup_size(4,4,4) fn seed(@builtin(global_invocation_id) id:vec3u){let f=atomicLoad(&flags[id.x+64u*(id.y+64u*id.z)]);textureStore(dst,id,vec4f(source(f),f32(f&1u)));}
const AXES=array<vec3i,6>(vec3i(-1,0,0),vec3i(1,0,0),vec3i(0,-1,0),vec3i(0,1,0),vec3i(0,0,-1),vec3i(0,0,1));
@compute @workgroup_size(4,4,4) fn propagate(@builtin(global_invocation_id) id:vec3u){let f=atomicLoad(&flags[id.x+64u*(id.y+64u*id.z)]);let p0=vec3i(id);let here=textureLoad(src,p0,0);var rgb=source(f);
 if((f&1u)==0u){for(var a=0;a<6;a++){let q=p0+AXES[a];if(all(q>=vec3i(0))&&all(q<vec3i(64))){let v=textureLoad(src,q,0);rgb+=.15*(v.rgb+v.a*here.rgb*vec3f(.44,.27,.16));}}}
 textureStore(dst,id,vec4f(rgb,here.a));}`;

export class GPUVoxels {
  static async create(device) {
    return new GPUVoxels(
      device,
      ...(await Promise.all(['inject', 'seed', 'propagate'].map((s) => compute(device, 'voxel ' + s, shader, s))))
    );
  }
  constructor(device, inject, seed, propagate) {
    Object.assign(this, { device, inject, seed, propagate });
    this.chunks = new Map();
    this.dirty = true;
    this.levels = [1, 4].map((scale) => {
      const make = () =>
        device.createTexture({
          label: `${scale}m voxel radiance + opacity`,
          dimension: '3d',
          size: [64, 64, 64],
          format: 'rgba16float',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
      const textures = [make(), make()],
        v = textures.map((t) => t.createView()),
        flags = gpuBuffer(device, 'voxel occupancy', 64 ** 3 * 4, GPUBufferUsage.STORAGE);
      return {
        scale,
        texture: textures[1],
        textures,
        view: v[1],
        flags,
        seedGroup: bind(device, seed, 0, [2, flags], [4, v[0]]),
        steps: [0, 1].map((i) => bind(device, propagate, 0, [2, flags], [3, v[i]], [4, v[1 - i]])),
      };
    });
  }
  install(chunk, p) {
    if (!p.lightVoxels?.length) return;
    const d = this.device;
    this.chunks.set(chunk, {
      count: p.lightVoxels.length / 4,
      packet: gpuBuffer(d, 'worker macro voxels', p.lightVoxels, GPUBufferUsage.STORAGE),
      params: this.levels.map(() => gpuBuffer(d, 'district voxel transform', 32, GPUBufferUsage.UNIFORM)),
    });
    this.dirty = true;
  }
  drop(chunk) {
    const v = this.chunks.get(chunk);
    if (v) {
      v.packet.destroy();
      v.params.forEach((b) => b.destroy());
      this.chunks.delete(chunk);
      this.dirty = true;
    }
  }
  encode(encoder, eye, world) {
    for (const [i, l] of this.levels.entries()) {
      const snap = l.scale * 8;
      const cell = eye.map((v, k) => Math.floor((v + world[k]) / snap));
      l.origin = cell.map((v, k) => v * snap - world[k] - 32 * l.scale);
      if (!this.dirty && l.cell?.every((v, k) => v === cell[k])) continue;
      l.cell = cell;
      encoder.clearBuffer(l.flags);
      for (const [chunk, v] of this.chunks) {
        const pos = chunk.view.pos,
          b = chunk.view.bounds;
        if (
          b &&
          [pos.x, pos.y, pos.z].some((d, k) => b[k + 3] + d < l.origin[k] || b[k] + d > l.origin[k] + 64 * l.scale)
        )
          continue;
        const f = new Float32Array([...l.origin, l.scale, pos.x, pos.y - voxelHeightOffset(chunk.cy), pos.z, 0]);
        new Uint32Array(f.buffer)[7] = v.count;
        this.device.queue.writeBuffer(v.params[i], 0, f);
        dispatch(
          encoder,
          this.inject,
          [bind(this.device, this.inject, 0, v.params[i], v.packet, l.flags)],
          Math.ceil(v.count / 64)
        );
      }
      dispatch(encoder, this.seed, [l.seedGroup], 16, 16, 16);
      for (let n = 0; n < 3; n++) dispatch(encoder, this.propagate, [l.steps[n % 2]], 16, 16, 16);
    }
    this.dirty = false;
  }
  dispose() {
    for (const c of this.chunks.keys()) this.drop(c);
    for (const l of this.levels) {
      l.flags.destroy();
      l.textures.forEach((t) => t.destroy());
    }
  }
}

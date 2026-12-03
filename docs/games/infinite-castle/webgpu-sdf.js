import { BAND_BOTTOM, BAND_LEVELS, LEVEL, SIZE, TILE } from './legacy/grid.js';
import { ModuleSdfIndex, moduleSdfAtlas, SDF_DIMENSIONS, SDF_HALF, SDF_RESOLUTION } from './module-sdf.js';
import { gpuBuffer } from './webgpu-resources.js';

export class GPUModuleSdf extends ModuleSdfIndex {
  constructor(device) {
    super();
    this.device = device;
    const { width, height, depth, data, lobes } = moduleSdfAtlas();
    const usage = GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING;
    this.atlas = device.createTexture({ label: 'Palace module SDF and materials', dimension: '3d', size: [width, height, depth], format: 'rgba8uint', usage });
    this.table = device.createTexture({ label: 'Resident WFC module IDs and poses', dimension: '3d', size: SDF_DIMENSIONS, format: 'r16uint', usage });
    this.params = gpuBuffer(device, 'WFC lookup origin', 32, GPUBufferUsage.UNIFORM);
    this.lobes = gpuBuffer(device, 'Directional module material averages', lobes, GPUBufferUsage.STORAGE);
    this.atlasView = this.atlas.createView();
    this.tableView = this.table.createView();
    device.queue.writeTexture({ texture: this.atlas }, data, { bytesPerRow: width * 4, rowsPerImage: height }, [width, height, depth]);
  }
  upload(anchor) {
    const queue = this.device.queue;
    this.update(anchor, (origin, packet) => {
      queue.writeTexture({ texture: this.table, origin }, packet,
        { bytesPerRow: SIZE * 2, rowsPerImage: BAND_LEVELS }, [SIZE, BAND_LEVELS, SIZE]);
    }, ring => queue.writeBuffer(this.params, 0, Int32Array.of(...ring, 0, 0, 0, 0, 0)));
  }
  dispose() {
    for (const resource of [this.atlas, this.table, this.params, this.lobes]) resource.destroy();
    this.entries.clear();
  }
}

export const sdfWGSL = /* wgsl */ `
const SDF_CELL=vec3f(${TILE}.,${LEVEL},${TILE}.);
const SDF_SHIFT=vec3f(0.,${-BAND_BOTTOM},0.);
const SDF_DIM=vec3i(${SDF_DIMENSIONS.join(',')});
const SDF_DISTRICT=vec3i(${SIZE},${BAND_LEVELS},${SIZE});
const SDF_HALF=SDF_DISTRICT*${SDF_HALF};
const SDF_RES=${SDF_RESOLUTION};
struct SdfOrigin {ring:vec4i,pad:vec4i};
@group(0) @binding(0) var sdfAtlas:texture_3d<u32>;
@group(0) @binding(1) var sdfCells:texture_3d<u32>;
@group(0) @binding(2) var<uniform> sdfOrigin:SdfOrigin;
@group(0) @binding(5) var<storage,read> sdfLobes:array<vec4f>;
struct SdfHit {length:f32,cell:u32,material:u32};
fn sdfLocal(p:vec3f,face:u32)->vec3f {
 switch face {
  case 0u:{return vec3f(p.x,-p.z,p.y);}
  case 1u:{return vec3f(-p.y,p.x,p.z);}
  case 2u:{return vec3f(p.x,p.z,-p.y);}
  case 3u:{return vec3f(p.y,-p.x,p.z);}
  case 5u:{return vec3f(p.x,-p.y,-p.z);}
  default:{return p;}
 }
}
fn sdfMaterial(hit:SdfHit, direction:vec3f)->vec4f {
 let v=sdfLocal(direction,(hit.cell>>6u)&7u);let a=abs(v);
 let axis=select(select(2u,1u,a.y>=a.z),0u,a.x>=max(a.y,a.z));
 return sdfLobes[(hit.cell&63u)*6u+axis*2u+u32(v[axis]<0.)];
}
fn sdfTrace(p:vec3f,d:vec3f,reach:f32)->SdfHit {
 let inv=1./max(abs(d),vec3f(.0001));var t=.10;
 for(var i=0u;i<6u;i++) {
  if(t>reach){break;}
  let q=(p+d*t+SDF_SHIFT)/SDF_CELL;let c=vec3i(floor(q));
  if(any(c < -SDF_HALF)||any(c >= SDF_HALF)){break;}
  let grid=(c+sdfOrigin.ring.xyz*SDF_DISTRICT+SDF_DIM)%SDF_DIM;
  let word=textureLoad(sdfCells,grid,0).r;let id=word&63u;
  let f=fract(q);let walls=select(f,1.-f,d>=vec3f(0.))*SDF_CELL*inv;
  let exit=min(walls.x,min(walls.y,walls.z))+.025;
  if(id==0u){t+=exit;continue;}
  let local=sdfLocal((f-.5)*SDF_CELL,(word>>6u)&7u)/SDF_CELL+.5;
  if(any(abs(local-.5)>=vec3f(.5))){t+=min(exit,.75);continue;}
  var uvw=clamp(vec3i(local*f32(SDF_RES)),vec3i(0),vec3i(SDF_RES-1));
  uvw+=vec3i(i32(id&7u),i32(id>>3u),0)*SDF_RES;
  let s=textureLoad(sdfAtlas,uvw,0);
  let along=select(local.z,local.x,(s.a&5u)!=0u);
  let open=(((word>>9u)&s.a)!=0u)&&abs(along-.5)<.19;
  let distance=(f32(select(s.r,s.g,open))-128.)/30.;
  if(distance<.03){return SdfHit(t,word,select(s.b,1u,open));}
  t+=min(exit,max(.13,distance*.75));
 }
 return SdfHit(reach,0u,0u);
}
fn sdfShadow(origin:vec3f,direction:vec3f,reach:f32)->f32 {
 let hit=sdfTrace(origin,direction,reach);
 return select(1.,mix(.36,.79,smoothstep(.35,max(.36,reach),hit.length)),hit.cell!=0u);
}
`;

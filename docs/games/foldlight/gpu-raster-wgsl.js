export const common = `
struct Frame {
  eye: vec4f, right: vec4f, up: vec4f, forward: vec4f,
  // tanX, tanY, near, far
  lens: vec4f, size: vec4f, flags: vec4u, style: vec4f,
}
@group(0) @binding(0) var<uniform> cam: Frame;
@group(0) @binding(1) var<storage, read> tiles: array<u32>;
@group(0) @binding(2) var<storage, read> chunks: array<vec4f>;
fn tileAt(i:u32)->u32 { return (tiles[i>>1u] >> ((i&1u)*16u)) & 65535u; }
fn anchor(i: u32) -> vec3f {
  return chunks[i >> 9u].xyz + vec3f(f32(i & 7u), f32((i >> 6u) & 7u), f32((i >> 3u) & 7u)) * 4.;
}
fn cameraSpace(p: vec3f) -> vec3f {
  let d = p - cam.eye.xyz;
  return vec3f(dot(d,cam.right.xyz), dot(d,cam.up.xyz), dot(d,cam.forward.xyz));
}
fn clipZ(z: f32) -> f32 { return cam.lens.w * (z-cam.lens.z)/(cam.lens.w-cam.lens.z); }
fn quarter(p: vec3f, r: u32) -> vec3f {
  switch r {
    case 1u: { return vec3f(-p.z,p.y,p.x); }
    case 2u: { return vec3f(-p.x,p.y,-p.z); }
    case 3u: { return vec3f(p.z,p.y,-p.x); }
    default: { return p; }
  }
}`;

export const cull = common + `
@group(0) @binding(3) var<storage, read> lods: array<vec4u>;
@group(0) @binding(4) var<storage, read_write> visible: array<vec2u>;
struct Args { vertices:u32, count:atomic<u32>, first:u32, base:u32 }
@group(0) @binding(5) var<storage, read_write> draws: array<Args>;
@group(0) @binding(6) var<storage, read_write> stats: array<atomic<u32>>;
@group(0) @binding(7) var hiz: texture_2d<f32>;
@group(0) @binding(8) var<storage,read> bounds:array<vec4f>;
@group(0) @binding(9) var<storage,read> cones:array<vec4f>;
fn cameraExtent(e:vec3f)->vec3f {
  return vec3f(dot(abs(cam.right.xyz),e),dot(abs(cam.up.xyz),e),dot(abs(cam.forward.xyz),e));
}
fn hidden(c: vec3f, e: vec3f) -> bool {
  let z = c.z - e.z;
  if z <= cam.lens.z { return false; }
  // Enclose a camera-space sphere by a box. Both near and far corners matter
  // for off-axis boxes. Cover every intersected pixel and every mip tile.
  let a = (c.xy - e.xy) / cam.lens.xy;
  let b = (c.xy + e.xy) / cam.lens.xy;
  let lo = max(vec2f(-1), min(a/z,a/(c.z+e.z)));
  let hi = min(vec2f(1), max(b/z,b/(c.z+e.z)));
  if any(hi<lo) {return true;}
  let p = max(vec2f(0), (vec2f(lo.x,-hi.y)*.5+.5)*cam.size.xy-1.);
  let q = min(cam.size.xy-1., (vec2f(hi.x,-lo.y)*.5+.5)*cam.size.xy+1.);
  let box = max(q-p,vec2f(1));
  let m = clamp(i32(ceil(log2(max(box.x,box.y)/(4.*cam.size.w)))),0,i32(textureNumLevels(hiz))-1);
  let unit = f32(u32(cam.size.w) << u32(m));
  let l = vec2i(p/unit); let h = vec2i(q/unit);
  let nearest=clipZ(z)/z-0.000015;
  for(var y=l.y;y<=h.y;y++){for(var x=l.x;x<=h.x;x++){
    if textureLoad(hiz,vec2i(x,y),m).x>=nearest{return false;}
  }}return true;
}
@compute @workgroup_size(64) fn collect(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if i >= cam.flags.x { return; }
  let code = tileAt(i);
  if (code & 255u) <= 1u { return; }
  let center=anchor(i)+vec3f(2);let c=cameraSpace(center);
  let distance = length(c);
  // Includes all three authored LODs, even at quarter turns.
  let radius = cam.style.w;
  if c.z+radius < cam.lens.z || c.z-radius > cam.lens.w || distance-radius > cam.style.z ||
    any(abs(c.xy) > c.z * cam.lens.xy + radius * sqrt(1.+cam.lens.xy*cam.lens.xy)) {
    atomicAdd(&stats[1],1u); return;
  }
  if hidden(c,cameraExtent(vec3f(2.07))) { atomicAdd(&stats[2],1u); return; }
  // A 4 m bay projects onto 'pixels' samples along its face. At 60 px the
  // distant LOD still resolves a ~7 cm feature. Preserve full local geometry.
  let pixels = 4. * cam.size.y / (2.*cam.lens.y*max(distance-2.,1.));
  let lod = select(select(2u,1u,pixels>66.*cam.right.w),0u,pixels>154.*cam.right.w || distance<15.);
  let info = lods[((code & 255u)-1u)*3u+lod];
  let turn=(code>>8u)&3u;var triangles=0u;var padded=0u;var inFrustum=0u;var facing=0u;
  for(var k=0u;k<info.y+info.z;k++){
    let page=info.x+k;let a=bounds[2u*page];let b=bounds[2u*page+1u];
    let p=center+quarter((a.xyz+b.xyz)*.5-2.,turn);let halfSize=abs(quarter((b.xyz-a.xyz)*.5,turn))+.001;
    let pc=cameraSpace(p);let e=cameraExtent(halfSize);
    if pc.z+e.z<cam.lens.z || any(abs(pc.xy)-e.xy>(pc.z+e.z)*cam.lens.xy){continue;}
    inFrustum++;
    let cone=cones[page];
    if cone.w>0. && cam.flags.z==0u {
      let dir=cam.eye.xyz-p; let axial=dot(quarter(cone.xyz,turn),dir);
      let radial=sqrt(max(0.,dot(dir,dir)-axial*axial));
      if axial<0. && axial*cone.w+radial*sqrt(max(0.,1.-cone.w*cone.w))+length(halfSize)<-.001{continue;}
    }
    facing++;
    if hidden(pc,e){continue;}
    let small=k>=info.y;let bucket=select(0u,1u,small);
    let dest=atomicAdd(&draws[bucket].count,1u);
    if dest==0u {atomicAdd(&stats[8],1u);}
    visible[select(0u,cam.flags.y,small)+dest]=vec2u(i,page);
    triangles+=u32(a.w);padded+=select(64u,16u,small);
  }
  if triangles==0u{if inFrustum==0u {atomicAdd(&stats[1],1u);}
    else if facing==0u {atomicAdd(&stats[9],1u);} else {atomicAdd(&stats[2],1u);} return;}
  atomicAdd(&stats[0],1u);atomicAdd(&stats[3u+lod],1u);atomicAdd(&stats[6],triangles);atomicAdd(&stats[7],padded);
}`;

export const vertex = common + `
override PRIMER:bool=false;
@group(0) @binding(3) var<storage,read> visible:array<vec2u>;
@group(0) @binding(4) var<storage,read> pages:array<vec2u>;
@group(0) @binding(5) var<storage,read> indices:array<u32>;
@group(0) @binding(6) var<storage,read> vertices:array<vec4u>;
struct Surface {
  @builtin(position) clip:vec4f,
  @location(0) n:vec3f, @location(1) local:vec3f, @location(2) bary:vec3f,
  @location(3) @interpolate(flat) material:u32,
}
@vertex fn pull(@builtin(vertex_index) v:u32,@builtin(instance_index) inst:u32)->Surface {
  var s:Surface;
  if PRIMER && v>=240u {
    let k=v-240u;
    s.clip=vec4f(vec2f(f32((k<<1u)&2u),f32(k&2u))*2.-1.,1.,1.);
    s.material=255u;return s;
  }
  let small = v>=192u;
  let pageInstance=visible[inst + select(0u,cam.flags.y,small)];
  let desc=pages[pageInstance.y]; let k=v%192u;
  // Explicitly clip padding, without reading beyond this meshlet's indices.
  if k>=desc.y {s.clip=vec4f(0,0,-1,1); return s;}
  let vert=vertices[indices[desc.x+k]];
  let code=tileAt(pageInstance.x); let r=(code>>8u)&3u;
  let p=quarter(bitcast<vec3f>(vert.xyz)-vec3f(2),r)+vec3f(2);
  let world=anchor(pageInstance.x)+p;
  let c=cameraSpace(world);
  s.clip=vec4f(c.xy/cam.lens.xy,clipZ(c.z),c.z);
  s.n=quarter(unpack4x8snorm(vert.w).xyz,r); s.local=world;
  s.bary=select(vec3f(0),vec3f(1),vec3u(k%3u)==vec3u(0,1,2));
  s.material=vert.w>>24u;
  return s;
}`;

export function reduceShader(base) {
  return `@group(0) @binding(0) var src:${base?'texture_depth_2d':'texture_2d<f32>'};
  @group(0) @binding(1) var dst:texture_storage_2d<r32float,write>;
  @compute @workgroup_size(8,8) fn reduce(@builtin(global_invocation_id) id:vec3u) {
    let outSize=textureDimensions(dst); if any(id.xy>=outSize) {return;}
    let dim=textureDimensions(src); let step=${base?'8u':'2u'};
    let start=id.xy*step; var d=0.;
    for(var y=0u;y<step;y++){for(var x=0u;x<step;x++){
      let p=start+vec2u(x,y);
      ${base?'if any(p>=dim) {d=1.;continue;}':''}
      d=max(d,textureLoad(src,min(p,dim-1u),0)${base?'':'.x'});
    }}
    textureStore(dst,id.xy,vec4f(d));
  }`;
}

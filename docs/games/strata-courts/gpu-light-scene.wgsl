// All geometric math uses metres relative to the camera's 32 m chunk. Absolute
// cache coordinates use integer chunk origins, preserving precision far from spawn.
struct Camera { eyeNear: vec4f, rightTanX: vec4f, upTanY: vec4f, forwardFar: vec4f }
struct Frame {
  camera: Camera, previous: Camera,
  origin: vec4i, // origin in chunks, mobile flag
  tick: vec4u,   // frame, history valid, world revision, stationary frames
  haze: vec4f,   // visibility range, sky exposure, warmup, time
  delta: vec4f,  // elapsed seconds since the previous frame
}
@group(0) @binding(0) var<uniform> u: Frame;
@group(0) @binding(1) var tiles: texture_3d<u32>;
@group(0) @binding(2) var field: texture_3d<f32>;
@group(0) @binding(3) var fieldSampler: sampler;
struct PrototypeLight { centerRole:vec4f, halfSize:vec4f }
@group(0) @binding(4) var<storage,read> roles: array<PrototypeLight>;
@group(0) @binding(5) var<storage,read_write> occupancyOut: array<u32>;
@group(0) @binding(6) var<storage,read> changedSlots: array<u32>;
@group(0) @binding(7) var<storage,read> occupancy: array<u32>;
const SUN=normalize(vec3f(.52,.81,.28));
const PI=3.141592654;
fn hash32(value:u32)->u32 {
  var x=value^(value>>16); x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; return x^(x>>16);
}
// Laine-Karras fast nested uniform scramble of a base-two Sobol net. The
// second dimension's direction numbers satisfy v[i+1]=v[i]^(v[i]>>1).
fn owen(bits:u32,seed:u32)->f32 {
  var x=reverseBits(bits); x^=x*0x3d20adeau; x+=seed; x*=((seed>>16)|1u);
  x^=x*0x05526c56u; x^=x*0x53a22864u;
  return f32(reverseBits(x)>>8)*0.000000059604644775390625;
}
fn sample2(pixel:vec2u,stream:u32)->vec2f {
  let seed=hash32(pixel.x+65537u*pixel.y+stream*0x9e3779b9u);
  let i=u.tick.x & 1023u; var y=0u; var v=0x80000000u;
  for(var b=0u;b<10u;b++){ if ((i>>b)&1u)!=0u { y^=v; } v^=v>>1; }
  return fract(vec2f(owen(reverseBits(i),seed),owen(y,hash32(seed)))+f32(i)*vec2f(.618033989,.381966011));
}
fn safeUnit(v:vec3f,fallback:vec3f)->vec3f { return select(fallback,v*inverseSqrt(max(dot(v,v),1e-12)),dot(v,v)>1e-10); }
fn tangent(n:vec3f)->vec3f { return normalize(cross(select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>.9),n)); }
fn cosineRay(n:vec3f,xi:vec2f)->vec3f {
  let t=tangent(n); let a=2.*PI*xi.x; return n*sqrt(1.-xi.y)+sqrt(xi.y)*(cos(a)*t+sin(a)*cross(n,t));
}
fn sunRay(xi:vec2f)->vec3f {
  let t=tangent(SUN); let a=2.*PI*xi.x;
  return normalize(SUN+.009*sqrt(xi.y)*(cos(a)*t+sin(a)*cross(SUN,t)));
}
fn skyLight(d:vec3f)->f32 {
  let day=mix(.76,.44,smoothstep(-.04,.88,d.y));
  return mix(.12,day+.08*pow(max(dot(d,SUN),0.),26.),u.haze.y);
}
fn octEncode(n:vec3f)->vec2f {
  let v=n/(abs(n.x)+abs(n.y)+abs(n.z));
  return select(v.xy,(1.-abs(v.yx))*select(vec2f(-1),vec2f(1),v.xy>=vec2f(0)),v.z<0.);
}
fn octDecode(v:vec2f)->vec3f {
  let n=vec3f(v,1.-abs(v.x)-abs(v.y));
  return normalize(vec3f(n.xy+clamp(-n.z,0.,1.)*select(vec2f(1),vec2f(-1),n.xy>=vec2f(0)),n.z));
}
fn rotateQuarter(p:vec3f,r:u32)->vec3f {
  switch r&3u { case 1u:{return vec3f(-p.z,p.y,p.x);} case 2u:{return vec3f(-p.x,p.y,-p.z);}
    case 3u:{return vec3f(p.z,p.y,-p.x);} default:{return p;} }
}
fn canonical(p:vec3f,code:u32)->vec3f {return rotateQuarter(p-2.,0u-(code>>8u))+2.;}
fn torus(chunk:vec3i)->vec3i { return ((chunk+u.origin.xyz)%9+9)%9; }
fn slot(c:vec3i)->u32 { return u32(c.x+9*(c.z+9*c.y)); }
fn tileAt(cell:vec3i)->u32 {
  let chunk=cell>>vec3u(3); if any(abs(chunk)>vec3i(4)){return 0u;}
  return textureLoad(tiles,(torus(chunk)*8+(cell&vec3i(7))).xzy,0).x;
}
// One workgroup owns a changed physical chunk. The eight occupancy bits record
// its 16 m children. Their OR is the 32 m parent occupancy.
var<workgroup> childMask:atomic<u32>;
@compute @workgroup_size(64) fn rebuildOccupancy(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
  let s=changedSlots[group.x]; let origin=vec3u(s%9u,(s/9u)%9u,s/81u)*8u;
  if lane==0u {atomicStore(&childMask,0u);} workgroupBarrier();
  let within=vec3u(lane&3u,(lane>>2)&3u,lane>>4);
  var mask=0u;
  for(var child=0u;child<8u;child++) {
    let base=vec3u(child&1u,(child>>1)&1u,child>>2)*4u;
    if (textureLoad(tiles,vec3i(origin+base+within),0).x&255u)>1u {mask|=1u<<child;}
  }
  atomicOr(&childMask,mask); workgroupBarrier();
  if lane==0u {occupancyOut[s]=atomicLoad(&childMask);}
}
fn spanCells(cell:vec3i)->i32 {
  let chunk=cell>>vec3u(3); if any(abs(chunk)>vec3i(4)){return 8;}
  let mask=occupancy[slot(torus(chunk))]; if mask==0u {return 8;}
  let h=(cell>>vec3u(2))&vec3i(1); let bit=u32(h.x+2*h.z+4*h.y);
  return select(4,1,(mask&(1u<<bit))!=0u);
}
fn distanceLocal(p:vec3f,code:u32)->f32 {
  let id=(code&255u)-1u; let brick=vec3u(id%8u,(id/8u)%4u,id/32u);
  let q=vec3f(brick*32u)+.5+clamp(canonical(p,code)*.25,vec3f(0),vec3f(1))*31.;
  return 2.*textureSampleLevel(field,fieldSampler,q/vec3f(textureDimensions(field)),0.).x;
}
fn biased(p:vec3f,n:vec3f,d:vec3f)->vec3f {
  let angle=abs(dot(n,d)); return p+n*mix(.105,.024,angle)+d*.006;
}

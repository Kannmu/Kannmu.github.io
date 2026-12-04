import {shapeWGSL} from './sdf-shape.js';
import {intersections} from './sdf-intersections.js';
import {atlasGrid} from './sdf-assembly.js';
export const D=32,L=7,BOUNCE_LEVELS=3;
export const common=`
struct Scene {
  eye:vec4f, right:vec4f, top:vec4f, forward:vec4f,
  prevEye:vec4f, prevRight:vec4f, prevTop:vec4f, prevForward:vec4f,
  screen:vec4f, tick:vec4u, origins:array<vec4i,7>, fieldOffsets:array<vec4f,3>
};
@group(0) @binding(0) var<uniform> sc:Scene;
@group(0) @binding(3) var<storage,read> bases:array<vec4f>;
fn toLocal(r:u32,p:vec3f)->vec3f{return vec3f(dot(bases[r*3].xyz,p),dot(bases[r*3+1].xyz,p),dot(bases[r*3+2].xyz,p));}
fn toWorld(r:u32,p:vec3f)->vec3f{return bases[r*3].xyz*p.x+bases[r*3+1].xyz*p.y+bases[r*3+2].xyz*p.z;}
fn spatialHash(c:vec3i,seed:u32)->u32 {
  let p=vec3u(c);
  var h=(p.x*0x1f123bb5u)^(p.y*0x5f356495u)^(p.z*0x2c1b3c6du)^seed;
  h=(h^(h>>16))*0x7feb352du;
  h=(h^(h>>15))*0x846ca68bu;
  return h^(h>>16);
}
fn hash3(c:vec3i)->u32 { return spatialHash(c,sc.tick.y); }
fn noiseCorner(cell:vec3i)->f32 {
  return f32(spatialHash(cell,0u)>>8)*(1./8388608.)-1.;
}
fn valueNoise(p:vec3f)->f32 {
  let cell=vec3i(floor(p));
  let t=fract(p);
  let blend=t*t*(3.-2.*t);
  let z0=mix(mix(noiseCorner(cell),noiseCorner(cell+vec3i(1,0,0)),blend.x),
    mix(noiseCorner(cell+vec3i(0,1,0)),noiseCorner(cell+vec3i(1,1,0)),blend.x),blend.y);
  let z1=mix(mix(noiseCorner(cell+vec3i(0,0,1)),noiseCorner(cell+vec3i(1,0,1)),blend.x),
    mix(noiseCorner(cell+vec3i(0,1,1)),noiseCorner(cell+vec3i(1,1,1)),blend.x),blend.y);
  return mix(z0,z1,blend.z);
}
fn broad(p:vec3f)->f32 {
  let main=sc.fieldOffsets[0].xyz;
  let detail=sc.fieldOffsets[1].xyz;
  let warp=sc.fieldOffsets[2].xyz;
  let bend=valueNoise(p*vec3f(.028,.018,.035)+warp);
  let mass=valueNoise((p+vec3f(7.,0.,-9.)*bend)*vec3f(.066,.022,.058)+main);
  let style=valueNoise(p*vec3f(.16,.091,.13)+detail);
  let ledge=valueNoise(p*vec3f(.082,.21,.089)+warp.zxy);
  return .12+.79*mass+.22*style+.16*ledge;
}
fn estimate(c:vec3i)->vec2u {
  let h=hash3(c);
  let density=broad(vec3f(c));
  if(density<0.){return vec2u(0);}
  let id=select(7u+(h%5u),13u+(h%20u),density>.29);
  let light=select(0u,96u+((h>>11)&127u),(h&7u)<3u);
  return vec2u(id|(((h>>22)&3u)<<16),(light<<11)|(h&0xfff80000u));
}
fn face(i:u32)->vec3i{var a=vec3i(0);a[i/2]=select(1,-1,(i&1)==1);return a;}
fn faceId(n:vec3f)->u32{var a=0u;if(abs(n.y)>.5){a=1;}if(abs(n.z)>.5){a=2;}return 2*a+u32(n[a]<0.);}
fn valid(q:vec3i)->bool{return all(q>=vec3i(0))&&all(q<vec3i(32));}
fn address(c:vec3i,l:u32)->u32{let q=vec3u(c)&vec3u(31);return l*32768+q.x+32*q.y+1024*q.z;}
fn bytePair(n:vec4u,i:u32)->vec2f{let word=n[1+i/2]>>((i&1)*16);return vec2f(f32(word&255),f32((word>>8)&255))/255.;}
fn packPair(a:vec2f)->u32{let b=vec2u(round(clamp(a,vec2f(0.),vec2f(1.))*255.));return b.x|(b.y<<8);}
const brickX=${atlasGrid[0]}u;const brickY=${atlasGrid[1]}u;
fn atlasBase(id:u32)->vec3i{return vec3i(vec3u(id%brickX,(id/brickX)%brickY,id/(brickX*brickY)))*32;}
`;
export const bake=common+shapeWGSL+`
@group(0) @binding(8) var brick:texture_storage_3d<rgba8unorm,write>;
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) g:vec3u){let id=g.x/32+brickX*(g.y/32)+brickX*brickY*(g.z/32);if(id>=arrayLength(&spans)){return;}let p=(vec3f(g%32)+.5)*.1875-3.;let a=shape(id,p);let d=u32(round(clamp((a.x+3.)/12.,0.,1.)*65535.));
 textureStore(brick,g,vec4f(f32(d>>8),f32(d&255),prims[u32(a.y)].m.x,f32(u32(a.y)-spans[id].x))/255.);}`;
export const profile=common+shapeWGSL+intersections+`
@group(0) @binding(7) var<storage,read_write> profiles:array<u32>;
var<workgroup> integrals:array<vec2u,64>;
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) v:u32){
  let axis=g.y/2u;let dir=vec3f(face(g.y));var sums=vec2u(0);
  for(var u=0u;u<64u;u++){
    // Both marginal projections visit 4096 distinct strata, not 64 lines.
    let ix=64u*u+((37u*v+19u*u)&63u);let iy=64u*v+((29u*u+13u*v)&63u);
    var p=dir*3.01;p[(axis+1u)%3u]=(f32(ix)+.5)*6./4096.-3.;p[(axis+2u)%3u]=(f32(iy)+.5)*6./4096.-3.;
    let h=intersectModule(g.x,p,-dir,0.,6.02,true);
    if(h.y>=0.){let m=u32(prims[u32(h.y)].m.x);sums+=vec2u(1u,u32(m==3u||m==6u));}
  }
  integrals[v]=sums;workgroupBarrier();
  if(v==0u){var total=vec2u(0);for(var j=0u;j<64u;j++){total+=integrals[j];}
    profiles[g.x*6u+g.y]=packPair(vec2f(total)/4096.);}
}`;
const pages=`
@group(0) @binding(4) var<storage,read> cells:array<vec2u>;
@group(0) @binding(5) var<storage,read> tags:array<vec4i>;
fn pageSlot(page:vec3i)->u32 {
  let wrapped=vec3u(((page%7)+7)%7);
  return wrapped.x+7u*wrapped.y+49u*wrapped.z;
}
fn resident(c:vec3i)->vec2u {
  let page=c>>vec3u(3);
  let slot=pageSlot(page);
  let tag=tags[slot];
  if(tag.w==0||any(tag.xyz!=page)){return vec2u(0xffffffffu,0u);}
  let q=vec3u(c)&vec3u(7);
  return cells[slot*512u+q.x+8u*q.y+64u*q.z];
}
fn emptyBlockSize(c:vec3i)->f32 {
  let page=c>>vec3u(3);
  let tag=tags[pageSlot(page)];
  if(tag.w==0||any(tag.xyz!=page)){return 0.;}
  if(tag.w==1){return 48.;}
  let halfPage=(vec3u(c)>>vec3u(2))&vec3u(1);
  let octant=halfPage.x+2u*halfPage.y+4u*halfPage.z;
  return select(0.,24.,(u32(tag.w)&(2u<<octant))==0u);
}
`;
export const reduce=common+pages+`
@group(0) @binding(6) var<storage,read_write> nodes:array<vec4u>;
@group(0) @binding(7) var<storage,read> profiles:array<u32>;
@group(0) @binding(12) var<uniform> level:vec4u;
@group(0) @binding(19) var distantField:texture_storage_3d<rgba8unorm,write>;
fn storeNode(cell:vec3i,l:u32,n:vec4u){
  nodes[address(cell,l)]=n;
  let x=.5*(bytePair(n,0u)+bytePair(n,1u));
  let y=.5*(bytePair(n,2u)+bytePair(n,3u));
  let z=.5*(bytePair(n,4u)+bytePair(n,5u));
  // A level is rebuilt atomically: store in logical (not toroidal) order so
  // the sampler can filter all eight neighbours with one texture lookup.
  let texel=cell-sc.origins[l].xyz+vec3i(0,0,i32(l)*32);
  textureStore(distantField,texel,vec4f(x.x,y.x,z.x,(x.y+y.y+z.y)/3.));
}
fn sampleWord(word:vec2u)->vec4u{var n=vec4u(word.x,0,0,0);if(word.x==0){return n;}let id=word.x&65535u;let r=(word.x>>16)&31u;
 for(var f=0u;f<6;f++){let i=faceId(toLocal(r,vec3f(face(f))));let pr=profiles[id*6+i];let light=f32((word.y>>11)&255)/255.;let pair=(pr&255)|(u32(f32(pr>>8)*(.35+.65*light))<<8);n[1+f/2]|=pair<<((f&1)*16);}return n;}
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) g:vec3u){let l=level.x;let c=vec3i(g)+sc.origins[l].xyz;if(l==0){var w=resident(c);if(w.x==0xffffffffu){w=estimate(c);}storeNode(c,l,sampleWord(w));return;}
 var n=vec4u(0);var sums:array<vec2f,6>;
 for(var k=0u;k<8;k++){let child=c*2+vec3i(i32(k&1),i32((k>>1)&1),i32(k>>2));var v=vec4u(0);
 if(valid(child-sc.origins[l-1].xyz)){v=nodes[address(child,l-1)];}else{
 let step=1u<<(l-1);let h=hash3(child);let sampleCell=child*i32(step)+vec3i(vec3u(h,h>>8,h>>16)%step);v=sampleWord(estimate(sampleCell));}
 if(v.x!=0){n.x|=1u<<k;}for(var f=0u;f<6;f++){sums[f]+=bytePair(v,f);}}
 for(var f=0u;f<6;f++){let mean=sums[f]/8.;let opacity=1.-(1.-mean.x)*(1.-mean.x);let val=vec2f(opacity,mean.y*(2.-mean.x));n[1+f/2]|=packPair(val)<<((f&1)*16);}storeNode(c,l,n);}`;
export const bounce=common+`
@group(0) @binding(6) var<storage,read> nodes:array<vec4u>;
@group(0) @binding(10) var<storage,read> old:array<u32>;
@group(0) @binding(11) var<storage,read_write> next:array<u32>;
@group(0) @binding(20) var radiance:texture_storage_3d<rgba8unorm,write>;
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) g:vec3u){
  let level=g.z/32;let cell=vec3i(vec3u(g.x,g.y,g.z%32))+sc.origins[level].xyz;
  var energy=vec3f(0.);
  for(var f=0u;f<6;f++){
    let q=cell+face(f);if(!valid(q-sc.origins[level].xyz)){continue;}
    let j=address(q,level);let node=nodes[j];let surface=bytePair(node,f^1u);
    let temperature=mix(vec3f(1.,.44,.17),vec3f(1.,.77,.49),f32(hash3(q)&255u)/255.);
    let reflected=unpack4x8unorm(old[j]).rgb*4.*(.77-.35*surface.x)*vec3f(.98,.92,.84);
    energy+=surface.y*3.*temperature+reflected;
  }
  let flux=clamp(energy/24.,vec3f(0.),vec3f(1.));
  next[address(cell,level)]=pack4x8unorm(vec4f(flux,0.));
  textureStore(radiance,vec3i(g),vec4f(flux,0.));
}`;
export {pages as pagesWGSL};

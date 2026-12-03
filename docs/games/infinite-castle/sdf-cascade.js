import {shapeWGSL} from './sdf-shape.js';
export const D=32,L=7;
export const common=`
struct Scene { eye:vec4f, right:vec4f, top:vec4f, forward:vec4f, prevEye:vec4f, prevRight:vec4f, prevTop:vec4f, prevForward:vec4f, screen:vec4f, tick:vec4u, origins:array<vec4i,7>, waves:array<vec4f,12> };
@group(0) @binding(0) var<uniform> sc:Scene;
@group(0) @binding(3) var<storage,read> bases:array<vec4f>;
fn toLocal(r:u32,p:vec3f)->vec3f{return vec3f(dot(bases[r*3].xyz,p),dot(bases[r*3+1].xyz,p),dot(bases[r*3+2].xyz,p));}
fn toWorld(r:u32,p:vec3f)->vec3f{return bases[r*3].xyz*p.x+bases[r*3+1].xyz*p.y+bases[r*3+2].xyz*p.z;}
fn hash3(c:vec3i)->u32{let p=vec3u(c);var h=(p.x*0x1f123bb5u)^(p.y*0x5f356495u)^(p.z*0x2c1b3c6du)^sc.tick.y;h=(h^(h>>16))*0x7feb352du;h=(h^(h>>15))*0x846ca68bu;return h^(h>>16);}
fn wave(p:vec3f,i:u32)->f32{return sin(dot(sc.waves[i].xyz,p)+sc.waves[i].w);}
fn broad(p:vec3f)->f32 {
  let vein=.55*wave(p,0)+.34*wave(p,1)+.22*wave(p,2);
  let rib=max(cos(.91*p.x+.87*wave(p,4)+p.y*.57),cos(.86*p.z+.94*wave(p,5)-p.y*.48));
  return .34-abs(vein)+.19*cos(p.y*1.67+.8*wave(p,3))+.19*rib;
}
fn estimate(c:vec3i)->u32 {
  let h=hash3(c);let density=broad(vec3f(c));
  if(density<0.){return 0;}
  let id=select(7u+(h%5u),13u+(h%20u),density>.29);
  return id|(((h>>22)&3u)<<6)|(h&0xfffff800u);
}
fn face(i:u32)->vec3i{var a=vec3i(0);a[i/2]=select(1,-1,(i&1)==1);return a;}
fn faceId(n:vec3f)->u32{var a=0u;if(abs(n.y)>.5){a=1;}if(abs(n.z)>.5){a=2;}return 2*a+u32(n[a]<0.);}
fn valid(q:vec3i)->bool{return all(q>=vec3i(0))&&all(q<vec3i(32));}
fn address(c:vec3i,l:u32)->u32{let q=vec3u(c)&vec3u(31);return l*32768+q.x+32*q.y+1024*q.z;}
fn bytePair(n:vec4u,i:u32)->vec2f{let word=n[1+i/2]>>((i&1)*16);return vec2f(f32(word&255),f32((word>>8)&255))/255.;}
fn packPair(a:vec2f)->u32{let b=vec2u(round(clamp(a,vec2f(0.),vec2f(1.))*255.));return b.x|(b.y<<8);}
fn atlasBase(id:u32)->vec3i{return vec3i(i32(id%5)*32,i32(id/5)*32,0);}
`;
export const bake=common+shapeWGSL+`
@group(0) @binding(8) var brick:texture_storage_3d<rgba8unorm,write>;
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) g:vec3u){let id=g.x/32+5*(g.y/32);if(id>=arrayLength(&spans)){return;}let p=(vec3f(g%32)+.5)*.1875-3.;let a=shape(id,p);let d=u32(round(clamp((a.x+3.)/12.,0.,1.)*65535.));
 textureStore(brick,g,vec4f(f32(d>>8),f32(d&255),prims[u32(a.y)].m.x,f32(u32(a.y)-spans[id].x))/255.);}`;
export const profile=common+`
@group(0) @binding(7) var<storage,read_write> profiles:array<u32>;
@group(0) @binding(8) var brick:texture_3d<f32>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) gid:vec3u){let id=gid.x;let f=gid.y;var hits=0.;var emission=0.;
 for(var u=0;u<32;u+=2){for(var v=0;v<32;v+=2){for(var k=0;k<32;k++){var pos=vec3i(0);pos[f/2]=select(k,31-k,(f&1)==0);pos[(f/2+1)%3]=u;pos[(f/2+2)%3]=v;
 let s=textureLoad(brick,atlasBase(id)+pos,0);if(dot(s.rg,vec2f(65280.,255.))*12./65535.-3.<.085){hits+=1.;let m=u32(round(s.b*255.));emission+=select(0.,1.,m==3||m==6);break;}}}}
 profiles[id*6+f]=packPair(vec2f(hits,emission)/256.);}`;
const pages=`
@group(0) @binding(4) var<storage,read> cells:array<u32>;
@group(0) @binding(5) var<storage,read> tags:array<vec4i>;
fn resident(c:vec3i)->u32{let b=c>>vec3u(3);let s=vec3u(((b%7)+7)%7);let slot=s.x+7*s.y+49*s.z;let tag=tags[slot];if(tag.w==0||any(tag.xyz!=b)){return 0xffffffffu;}let q=vec3u(c)&vec3u(7);return cells[slot*512+q.x+8*q.y+64*q.z];}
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
fn sampleWord(word:u32)->vec4u{var n=vec4u(word,0,0,0);if(word==0){return n;}let id=word&63;let r=(word>>6)&31;
 for(var f=0u;f<6;f++){let i=faceId(toLocal(r,vec3f(face(f))));let pr=profiles[id*6+i];let light=f32((word>>11)&255)/255.;let pair=(pr&255)|(u32(f32(pr>>8)*(.35+.65*light))<<8);n[1+f/2]|=pair<<((f&1)*16);}return n;}
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) g:vec3u){let l=level.x;let c=vec3i(g)+sc.origins[l].xyz;if(l==0){var w=resident(c);if(w==0xffffffffu){w=estimate(c);}storeNode(c,l,sampleWord(w));return;}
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
  next[address(cell,level)]=pack4x8unorm(vec4f(energy/24.,0.));
}`;
export {pages as pagesWGSL};

import { cameraWGSL, fullscreen } from './webgpu-shading.js';

export const effectsWGSL =
  cameraWGSL +
  /* wgsl */ `
@group(0) @binding(0) var<uniform> cam:Camera;
@group(0) @binding(1) var<storage,read> lights:array<vec4f>;
@group(0) @binding(2) var cluster:texture_3d<u32>;
@group(0) @binding(3) var depthTex:texture_2d<f32>;
struct Particle {@builtin(position) clip:vec4f,@location(0) offset:vec2f,@location(1) rgb:vec3f,@location(2) distance:f32};
fn random(i:u32)->f32{var x=i*747796405u+2891336453u;x=((x>>((x>>28u)+4u))^x)*277803737u;return f32((x>>22u)^x)/4294967296.;}
@vertex fn particle(@builtin(vertex_index) v:u32,@builtin(instance_index) i:u32)->Particle {let count=u32(cam.cluster.w);let corner=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(-1,1),vec2f(1,-1),vec2f(1,1))[v];var world=vec3f(0.);var size=1.;var rgb=vec3f(0.);
 if(i<count){let lamp=lights[i];world=lamp.xyz;let d=length(world-cam.eye.xyz);size=min(32.,cam.screen.y*.65*lamp.w/max(d,.6));rgb=vec3f(.99,.50,.23)*(.25*smoothstep(.6,2.,d)*(1.-smoothstep(80.,132.,d)));}
 else {let j=(i-count)*3u;let seed=24.*vec3f(random(j),random(j+1u),random(j+2u));let t=cam.screen.z;let drift=vec3f(sin(seed.y+.25*t)*.37,.095*t,cos(seed.x+.29*t)*.25);
 let rel=fract((seed+drift-cam.shift.xyz-cam.eye.xyz+12.)/24.)*24.-12.;world=cam.eye.xyz+rel;let c=clamp(vec3i(floor((world-cam.cluster.xyz)/4.)),vec3i(0),vec3i(31,15,31));let id=textureLoad(cluster,c,0).x;var lit=.028;if(id!=65535u){let lamp=lights[id];let d=lamp.xyz-world;lit+=.86*lamp.w/(1.+.38*dot(d,d));}let d=length(rel);rgb=vec3f(1.,.73,.41)*lit*smoothstep(.6,2.,d)*(1.-smoothstep(8.,12.,d));size=clamp(.006*cam.screen.y/max(d,.1),.7,1.8);}
 let clip=cam.vp*vec4f(world,1.);return Particle(vec4f(clip.xy+corner*size*2./cam.screen.xy*clip.w,clip.zw),corner,rgb,length(world-cam.eye.xyz));}
@fragment fn glow(p:Particle)->@location(0) vec4f{let depth=textureLoad(depthTex,vec2i(p.clip.xy),0).w;if(depth>0.&&p.distance>depth+.3){discard;}return vec4f(p.rgb*pow(max(0.,1.-dot(p.offset,p.offset)),3.),0.);}`;

export const postWGSL =
  fullscreen +
  /* wgsl */ `
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var extra:texture_2d<f32>;
@group(0) @binding(2) var linear:sampler;
@group(0) @binding(3) var<uniform> param:vec4f;
fn tap(uv:vec2f)->vec3f {let c=textureSampleLevel(src,linear,uv,0.).rgb;return c*select(1.,smoothstep(.59,1.10,max(c.x,max(c.y,c.z))),param.z>0.);}
@fragment fn down(@builtin(position) p:vec4f)->@location(0) vec4f{let uv=p.xy*param.xy;let d=.85/vec2f(textureDimensions(src));return vec4f((4.*tap(uv)+tap(uv+d)+tap(uv-d)+tap(uv+vec2f(d.x,-d.y))+tap(uv+vec2f(-d.x,d.y)))*.125,1.);}
@fragment fn up(@builtin(position) p:vec4f)->@location(0) vec4f{let uv=p.xy*param.xy;let d=.7/vec2f(textureDimensions(src));let blur=(tap(uv+d)+tap(uv-d)+tap(uv+vec2f(d.x,-d.y))+tap(uv+vec2f(-d.x,d.y)))*.25;return vec4f(mix(textureSampleLevel(extra,linear,uv,0.).rgb,blur,.68),1.);}
fn agx(c:vec3f)->vec3f{
 let rec=mat3x3f(vec3f(.6274,.0691,.0164),vec3f(.3293,.9195,.0880),vec3f(.0433,.0113,.8956));
 let inset=mat3x3f(vec3f(.856627,.137319,.111898),vec3f(.095121,.761242,.076800),vec3f(.048252,.101439,.811302));
 let outset=mat3x3f(vec3f(1.12710,-.14133,-.14133),vec3f(-.11061,1.15782,-.11061),vec3f(-.01649,-.01649,1.25194));
 let srgb=mat3x3f(vec3f(1.6605,-.1246,-.0182),vec3f(-.5876,1.1329,-.1006),vec3f(-.0728,-.0083,1.1187));
 let x=clamp((log2(max(inset*rec*c,vec3f(1e-10)))+12.47393)/16.5,vec3f(0),vec3f(1));let x2=x*x;let x4=x2*x2;
 let v=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 let y=clamp(srgb*pow(max(vec3f(0),outset*v),vec3f(2.2)),vec3f(0),vec3f(1));return select(1.055*pow(y,vec3f(1./2.4))-.055,12.92*y,y<vec3f(.0031308));}
@fragment fn resolve(@builtin(position) p:vec4f)->@location(0) vec4f{let uv=p.xy*param.xy;let hdr=tap(uv)+.24*textureSampleLevel(extra,linear,uv,0.).rgb;
 let peak=max(hdr.x,max(hdr.y,hdr.z));let c=hdr/(1.+max(0.,peak-1.6)*.18);return vec4f(agx(c*1.08),1.);}`;

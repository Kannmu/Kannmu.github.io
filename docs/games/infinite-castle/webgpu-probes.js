import { materialWGSL, probesWGSL } from './webgpu-trace.js';
import { sdfWGSL } from './webgpu-sdf.js';

// Probe compute writes a short scratch batch. A separate GPU pass commits its
// six lobes to the SAME sampled texture used by the next bounce and by pixels.
export const updateWGSL =
  materialWGSL +
  sdfWGSL +
  probesWGSL +
  /* wgsl */ `
struct Task {cell:vec3i,level:u32};
struct Face {light:vec4f,moments:vec4f};
@group(1) @binding(0) var<storage,read> tasks:array<Task>;
@group(1) @binding(1) var<storage,read_write> batch:array<Face>;
var<workgroup> samples:array<vec4f,24>;var<workgroup> rays:array<vec3f,24>;
@compute @workgroup_size(24) fn update(@builtin(workgroup_id) job:vec3u,@builtin(local_invocation_index) lane:u32){
 let task=tasks[job.x];let l=task.level;let grid=grids.levels[l];let pos=grid.origin+vec3f(task.cell)*grid.spacing;
 let s=slot(task.cell,l);let uv=address(s,l,0u);let step=textureLoad(probes,uv+vec2i(1,0),0).z;
 let spin=fract(dot(vec3f(s),vec3f(.293,.577,.179))+step*.75487766);let z=1.-(f32(lane)+.5)/12.;let a=6.2831853*fract(f32(lane)*.618034+spin);
 let radius=sqrt(max(0.,1.-z*z));let x=radius*cos(a);let tilt=spin*4.77;
 let d=vec3f(x*cos(tilt)-z*sin(tilt),x*sin(tilt)+z*cos(tilt),radius*sin(a));let hit=sdfTrace(pos,d,grid.spacing*6.);
 var light=sky(d)*.8;if(hit.cell!=0u){let p=pos+d*hit.length;let n=-d;let average=sdfMaterial(hit,n);
   let warm=select(.075,.55,(hit.cell&8192u)!=0u);let emit=vec3f(1.,.51,.18)*warm*select(average.a*.18,1.,hit.material==4u);
   light=emit+mix(average.rgb,ALBEDO[hit.material],.6)*probeLight(p+n*.35,n,vec3f(.08,.069,.083));
 }
 rays[lane]=d;samples[lane]=vec4f(light,hit.length);workgroupBarrier();if(lane>=6u){return;}
 var sum=vec3f(0.);var depth=vec2f(0.);var weight=vec2f(0.);
 for(var j=0u;j<24u;j++){let w=max(0.,rays[j][lane/2u]*select(1.,-1.,(lane&1u)!=0u));let w2=pow(w,16.);
   sum+=samples[j].rgb*w;depth+=vec2f(samples[j].w,samples[j].w*samples[j].w)*w2;weight+=vec2f(w,w2);}
 let addr=address(s,l,lane);let blend=1./min(step+1.,12.);
 batch[job.x*6u+lane]=Face(vec4f(mix(textureLoad(probes,addr,0).rgb,sum/max(weight.x,.0001),blend),1.),
 vec4f(mix(textureLoad(probes,addr+vec2i(1,0),0).xy,depth/max(weight.y,.0001),blend),min(1024.,step+1.),1.));
}`;
export const commitWGSL = /* wgsl */ `
struct Task {cell:vec3i,level:u32};struct Face {light:vec4f,moments:vec4f};
struct Grid {origin:vec3f,spacing:f32,ring:vec3i,unused:i32};struct Clipmaps {levels:array<Grid,2>};
@group(0) @binding(0) var<storage,read> tasks:array<Task>;
@group(0) @binding(1) var<storage,read> batch:array<Face>;
@group(0) @binding(2) var atlas:texture_storage_2d<rgba16float,write>;
@group(0) @binding(3) var<uniform> grids:Clipmaps;
fn addr(t:Task,f:u32)->vec2i {let dim=vec3i(12,8,12);let s=(t.cell+grids.levels[t.level].ring+dim)%dim;
return vec2i(s.x*12+i32(f)*2,s.y+8*(s.z+12*i32(t.level)));}
@compute @workgroup_size(6) fn commit(@builtin(workgroup_id) job:vec3u,@builtin(local_invocation_index) f:u32){let p=addr(tasks[job.x],f);let v=batch[job.x*6u+f];textureStore(atlas,p,v.light);textureStore(atlas,p+vec2i(1,0),v.moments);}
@compute @workgroup_size(6) fn invalidate(@builtin(workgroup_id) job:vec3u,@builtin(local_invocation_index) f:u32){let p=addr(tasks[job.x],f);textureStore(atlas,p,vec4f(0.));textureStore(atlas,p+vec2i(1,0),vec4f(0.));}`;

import {shapeWGSL} from '../../../public/games/infinite-castle/sdf-shape.js';
import {intersections} from '../../../public/games/infinite-castle/sdf-intersections.js';
import {common, transferWGSL} from '../../../public/games/infinite-castle/sdf-cascade.js';

// Offline only. Regenerate transport.bin with infinite-castle-bake-transport.py.
export const profileAlgorithm=`
@group(0) @binding(7) var<storage,read_write> profiles:array<u32>;
@group(0) @binding(23) var<storage,read_write> patches:array<DiffusePatch>;
var<workgroup> integrals:array<vec2u,64>;
var<workgroup> samples:array<DiffusePatch,64>;
// First diffuse bounce from the lamp: integrate equal strata of a cube face
// with its solid-angle Jacobian. Use an actual hit as the representative, not
// a centroid floating in a wall. Every rotated instance reuses this transport.
fn patchSample(id:u32,f:u32,v:u32)->DiffusePatch {
  let uv=(vec2f(vec2u(v&7u,v>>3u))+.5)*.25-1.;let axis=f/2u;var ray=vec3f(face(f));
  ray[(axis+1u)%3u]=uv.x;ray[(axis+2u)%3u]=uv.y;let inv=inverseSqrt(dot(ray,ray));ray*=inv;
  let hit=intersectModule(id,lampPosition,ray,0.,10.,false);var sample:DiffusePatch;
  if(hit.y>=0.){let i=u32(hit.y);let p=lampPosition+hit.x*ray;let h=vec2f(.0004,-.0004);
    let grad=h.xyy*expression(i,p+h.xyy)+h.yyx*expression(i,p+h.yyx)+h.yxy*expression(i,p+h.yxy)+h.xxx*expression(i,p+h.xxx);
    let normal=grad*inverseSqrt(max(1e-24,dot(grad,grad)));let cosIn=-dot(normal,ray);
    if(cosIn>0.){let omega=(4./64.)*inv*inv*inv;let area=omega*hit.x*hit.x/max(.05,cosIn);
      sample=DiffusePatch(vec4f(p,omega),vec4f(normal,area),vec4f(reflectance[u32(prims[i].m.x)]*omega,0.));}
  }return sample;
}
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) v:u32){
  let axis=g.y/2u;let dir=vec3f(face(g.y));var sums=vec2u(0);
  for(var u=0u;u<64u;u++){
    // Both marginal projections visit 4096 distinct strata, not 64 lines.
    let ix=64u*u+((37u*v+19u*u)&63u);let iy=64u*v+((29u*u+13u*v)&63u);
    var p=dir*3.01;p[(axis+1u)%3u]=(f32(ix)+.5)*6./4096.-3.;p[(axis+2u)%3u]=(f32(iy)+.5)*6./4096.-3.;
    let h=intersectModule(g.x,p,-dir,0.,6.02,true);
    if(h.y>=0.){let m=u32(prims[u32(h.y)].m.x);sums+=vec2u(1u,u32(m==3u||m==6u));}
  }
  integrals[v]=sums;samples[v]=patchSample(g.x,g.y,v);workgroupBarrier();
  if(v==0u){var total=vec2u(0);var mean=vec4f(0.);var flux=vec3f(0.);var area=0.;
    for(var j=0u;j<64u;j++){total+=integrals[j];let p=samples[j];mean+=vec4f(p.position.xyz,1.)*p.position.w;flux+=p.flux.rgb;area+=p.normal.w;}
    let slot=g.x*6u+g.y;profiles[slot]=packPair(vec2f(total)/4096.);var rep:DiffusePatch;
    if(mean.w>0.){var best=1e10;let center=mean.xyz/mean.w;
      for(var j=0u;j<64u;j++){let p=samples[j];let d=distance(center,p.position.xyz);if(p.position.w>0.&&d<best){best=d;rep=p;}}
      rep.position.w=area/3.14159265;rep.flux=vec4f(flux/3.14159265,1.);
    }patches[slot]=rep;
  }
}`;

export const profile=common+shapeWGSL+intersections+transferWGSL+profileAlgorithm;

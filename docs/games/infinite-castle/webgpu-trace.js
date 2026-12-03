// Palace surface materials and directional irradiance sampling.
export const materialWGSL = /* wgsl */ `
const ALBEDO = array<vec3f,13>(vec3f(.069,.034,.022),vec3f(.130,.066,.037),vec3f(.153,.035,.025),
 vec3f(.039,.035,.043),vec3f(.116,.073,.043),vec3f(.116,.073,.043),vec3f(.18,.077,.029),
 vec3f(.228,.107,.041),vec3f(.105,.080,.066),vec3f(.188,.126,.069),vec3f(.09,.047,.029),vec3f(.55,.38,.20),vec3f(.077,.035,.022));
fn albedo(id:u32) -> vec3f { return ALBEDO[min(12u,id>>3u)]*(.73+.056*f32(id&7u)); }
fn emission(mat:u32,shade:f32,p:vec3f,n:vec3f) -> vec3f {
 let wall=vec2f(select(p.x,p.z,abs(n.x)>.5),p.y);
 switch mat {
 case 4u,5u: {
   let q=wall*vec2f(2.5,2.38);let grid=abs(fract(q+.5)-.5);
   let pane=smoothstep(.04,.09,min(grid.x,grid.y));
   let candle=exp(-3.2*dot(fract(wall*vec2f(.83,.47))-.5,fract(wall*vec2f(.83,.47))-.5));
   return vec3f(1.02,.52,.18)*pane*(.32+.68*candle)*select(.034,.96,mat==4u);
 }
 case 6u:{return mix(vec3f(.48,.225,.040),vec3f(3.35,1.05,.20),smoothstep(0.,7.,shade));}
 case 11u:{return vec3f(.11,.072,.036);} default:{return vec3f(0.);} }
}
fn sky(d:vec3f)->vec3f {
 let depth=smoothstep(.07,.93,-d.y); let a=pow(max(0.,dot(d,vec3f(.89,-.34,-.306))),6.);
 return mix(vec3f(.010,.007,.008),vec3f(.018,.026,.045),smoothstep(.04,.82,d.y))+depth*(vec3f(.047,.017,.008)+vec3f(.145,.044,.014)*a);
}`;

export const probesWGSL = /* wgsl */ `
struct Grid {origin:vec3f,spacing:f32,ring:vec3i,unused:i32};
struct Clipmaps {levels:array<Grid,2>};
@group(0) @binding(3) var<uniform> grids:Clipmaps;
@group(0) @binding(4) var probes:texture_2d<f32>;
const D=vec3i(12,8,12); const SIZE=1152u;
fn slot(c:vec3i,l:u32)->vec3i{return (c+grids.levels[l].ring+D)%D;}
fn address(s:vec3i,l:u32,face:u32)->vec2i{return vec2i(s.x*12+i32(face)*2,s.y+D.y*(s.z+D.z*i32(l)));}
fn side(v:vec3f)->u32 {let a=abs(v);let k=select(select(2u,1u,a.y>=a.z),0u,a.x>=max(a.y,a.z));return k*2u+u32(v[k]<0.);}
fn probeLight(p:vec3f,n:vec3f,fallback:vec3f)->vec3f {
 var result=fallback;
 for(var layer=1;layer>=0;layer--){let l=u32(layer);let g=grids.levels[l];let q=(p-g.origin)/g.spacing;
   let edge=min(q,vec3f(D-1)-q);let cover=smoothstep(-.25,1.25,min(edge.x,min(edge.y,edge.z)));if(cover<=0.){continue;}
   let base=vec3i(floor(q));let f=fract(q);var sum=vec3f(0.);var total=0.;
   for(var k=0;k<8;k++){let off=vec3i(k&1,(k>>1)&1,k>>2);let c=clamp(base+off,vec3i(0),D-1);let s=slot(c,l);
     let weights=mix(1.-f,f,vec3f(off));let rel=p+n*.075-(g.origin+vec3f(c)*g.spacing);
     let addr=address(s,l,side(rel));let moment=textureLoad(probes,addr+vec2i(1,0),0).xy;
     let variance=max(moment.y-moment.x*moment.x,.02);let excess=max(0.,length(rel)-moment.x-.1);
     let weight=weights.x*weights.y*weights.z*pow(variance/(variance+excess*excess),3.);
     for(var a=0u;a<3u;a++){let light=textureLoad(probes,address(s,l,2u*a+u32(n[a]<0.)),0);let w=weight*n[a]*n[a]*light.a;sum+=w*light.rgb;total+=w;}
   }
   result=mix(result,sum/max(total,.000001),cover*min(total,1.));
 }
 return result;
}`;

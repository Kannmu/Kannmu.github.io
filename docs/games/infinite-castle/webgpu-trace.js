// Spatial and material functions shared verbatim by probe tracing and reflection.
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

export const sceneWGSL = /* wgsl */ `
struct Node {low:vec3f,escape:u32,high:vec3f,leaf:u32};
struct Tri {a:vec3f,material:u32,e1:vec4f,e2:vec4f};
struct District {offset:vec3f,root:u32,first:u32,count:u32,pad:vec2u,low:vec4f,high:vec4f};
struct Hit {distance:f32,id:u32,index:u32,pad:u32};
@group(0) @binding(0) var nodes:texture_2d_array<u32>;
@group(0) @binding(1) var tris:texture_2d_array<u32>;
@group(0) @binding(2) var<storage,read> districts:array<District>;
fn texel(v:texture_2d_array<u32>,i:u32)->vec4u{return textureLoad(v,vec2u(i%1024u,(i/1024u)%512u),i/(1024u*512u),0);}
fn getNode(i:u32)->Node{let a=texel(nodes,i);let b=texel(nodes,i+1u);return Node(bitcast<vec3f>(a.xyz),a.w,bitcast<vec3f>(b.xyz),b.w);}
fn triangle(i:u32)->Tri{let a=texel(tris,i);return Tri(bitcast<vec3f>(a.xyz),a.w,bitcast<vec4f>(texel(tris,i+1u)),bitcast<vec4f>(texel(tris,i+2u)));}
fn castRay(o:vec3f,d:vec3f,reach:f32)->Hit {
 var hit=Hit(reach,0xffffffffu,0u,0u);
 if(!(dot(d,d)>.9&&dot(d,d)<1.1&&all(abs(o)<vec3f(1e8)))){return hit;}
 let inv=select(vec3f(-1.),vec3f(1.),d>=vec3f(0.))/max(abs(d),vec3f(1e-8));
 for(var k=0u;k<arrayLength(&districts);k++) {
   let s=districts[k]; let origin=o-s.offset; var i=0u;
   let a0=(s.low.xyz-origin)*inv;let b0=(s.high.xyz-origin)*inv;let lo0=min(a0,b0);let hi0=max(a0,b0);
   if(max(0.,max(lo0.x,max(lo0.y,lo0.z)))>min(hit.distance,min(hi0.x,min(hi0.y,hi0.z)))){continue;}
   while(i<s.count){let node=getNode(s.root+2u*i); let a=(node.low-origin)*inv;let b=(node.high-origin)*inv;
     let lo=min(a,b);let hi=max(a,b);
     if(max(0.,max(lo.x,max(lo.y,lo.z)))>min(hit.distance,min(hi.x,min(hi.y,hi.z)))){i=max(i+1u,node.escape);continue;}
     i++;if(node.leaf==0xffffffffu){continue;}
     let first=s.first+3u*(node.leaf&0xffffffu);let last=first+3u*(node.leaf>>24u);
     for(var j=first;j<=last;j+=3u){let t=triangle(j);let h=cross(d,t.e2.xyz);let det=dot(t.e1.xyz,h);
       if(abs(det)<1e-8){continue;} let rel=origin-t.a;let u=dot(rel,h)/det;let q=cross(rel,t.e1.xyz);
       let v=dot(d,q)/det;let distance=dot(t.e2.xyz,q)/det;
       if(u>=0.&&v>=0.&&u+v<=1.&&distance>.015&&distance<hit.distance){hit=Hit(distance,t.material&255u,j,k);}
     }
   }
 }
 return hit;
}
fn hitNormal(hit:Hit,d:vec3f)->vec3f {let t=triangle(hit.index);let n=normalize(cross(t.e1.xyz,t.e2.xyz));return select(n,-n,dot(n,d)>0.);}
`;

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

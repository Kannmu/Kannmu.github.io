import {FACE,modules,cross,global,local,unit} from './sdf-lattice.js';
// Five vec4 rows per primitive. Bounded repetition folds a lattice into one
// rounded solid, so a paper screen need not allocate forty individual laths.
export const WOOD=1,LACQUER=2,PAPER=3,TILE=4,BRASS=5,LAMP=6;
const I=[[1,0,0],[0,1,0],[0,0,1]];
export const spans=[],primitives=[];
for(const {family,ports} of modules){
  const start=primitives.length;
  function solid(basis,c,h,m,r=.035,rep=0,count=0,kind=0){
    primitives.push([...global(basis,c),kind,...basis[0],h[0],...basis[1],h[1],...basis[2],h[2],m,r,rep,count]);
  }
  const box=(c,h,m,r,rep,count,kind)=>solid(I,c,h,m,r,rep,count,kind);
  if(ports.length){
    if(ports.every(([,up])=>up===2))box([0,-1.69,0],[1.22,.16,1.22],WOOD,.025);
    // All exits have the same section at +/-3. Their interiors can vary.
    for(const [f,u] of ports){const b=[cross(FACE[u],FACE[f]),FACE[u],FACE[f]];
      solid(b,[0,-1.69,2.1],[1.22,.16,.925],WOOD,.022);
      for(const x of [-1.14,1.14]){
        solid(b,[x,-.60,2.1],[.076,.071,.93],LACQUER,.038);
        solid(b,[x,-1.08,2.1],[.037,.041,.93],WOOD,.017);
        solid(b,[x,-1.09,2.44],[.068,.49,.068],LACQUER,.025);
      }
    }
    if(['turnstair','twist','inversion'].includes(family)){
      const [inlet,outlet]=ports;const n0=FACE[inlet[1]],n1=FACE[outlet[1]],d0=FACE[inlet[0]],d1=FACE[outlet[0]];
      // A sequence of overlapping treads parallel-transports the deck across
      // the turn. Opposite ups turn around the corridor axis, not world Y.
      const opposite=n0.every((v,k)=>v===-n1[k]);const normal=t=>opposite?n0.map((v,k)=>v*Math.cos(t*Math.PI)+cross(d1,n0)[k]*Math.sin(t*Math.PI)):n0.map((v,k)=>v*Math.cos(t*Math.PI/2)+n1[k]*Math.sin(t*Math.PI/2));
      for(let j=0;j<=16;j++){const t=j/16,up=normal(t),inward=d0.map((v,k)=>-v*(1-t)+d1[k]*t),side=unit(cross(up,inward)),along=cross(side,up),basis=[side,up,along];
        const centre=up.map((v,k)=>-1.69*v+1.23*((1-t)*d0[k]+t*d1[k]));
        solid(basis,local(basis,centre),[1.20,.135,.26],WOOD,.022);
      }
    }else{
      const taller=['shoji','tea-room','roofed','colonnade','gallery'].includes(family);
      const roof=['shoji','tea-room','roofed','gallery'].includes(family);
      for(const x of [-1.13,1.13])for(const z of [-1.13,1.13]){
        box([x,-1.45,z],[.16,.14,.16],BRASS,.032);
        box([x,taller?.24:-1.04,z],[taller?.13:.079,taller?1.83:.53,taller?.13:.079],LACQUER,.036);
        if(taller)box([x,1.83,z],[.23,.14,.23],WOOD,.028);
      }
      for(const f of [0,1,4,5]){const b=[cross(I[1],FACE[f]),I[1],FACE[f]],open=ports.some(([a])=>a===f);
        if(!open){
          solid(b,[0,-1.07,1.15],[1.16,.049,.048],WOOD);
          solid(b,[0,-.60,1.15],[1.18,.075,.075],LACQUER);
          if(family==='gallery'){
            solid(b,[0,1.45,1.15],[1.11,.046,.071],WOOD,.016);
            solid(b,[0,1.72,1.15],[.032,.22,.049],WOOD,.015,.25,4);
          }
          if(['shoji','tea-room'].includes(family)){
            solid(b,[0,.38,1.15],[1.07,1.31,.048],PAPER,.018);
            solid(b,[0,.38,1.15],[.026,1.33,.069],WOOD,.012,.345,3);
            for(const y of [-.85,-.35,.17,.69,1.22,1.68])solid(b,[0,y,1.15],[1.09,.028,.072],WOOD,.01);
          }
        }
        if(taller)solid(b,[0,1.96,1.13],[1.48,.13,.14],WOOD,.025);
      }
      if(roof){
        box([0,2.12,0],[2.25,.093,2.16],LACQUER,.04);
        solid(I,[0,2.015,0],[.043,.056,2.20],WOOD,.016,.32,6);
        for(const sign of [-1,1]){
          for(let band=0;band<3;band++){const a=sign*(.39-band*.15),c=Math.cos(a),s=Math.sin(a),b=[[1,0,0],[0,c,s],[0,-s,c]];
            const z=.38+band*.73,y=[2.67,2.44,2.33][band];solid(b,local(b,[0,y,sign*z]),[2.30+band*.055,.08,.42],TILE,.05);
            solid(b,local(b,[0,y+.078,sign*z]),[.044,.034,.42],TILE,.027,.265,8);
          }
        }box([0,2.85,0],[2.41,.096,.112],TILE,.075);
      }
      if(family==='tea-room'){
        box([0,-1.498,0],[1.04,.032,1.04],WOOD,.019);
        for(const z of [-.54,.54])box([.83,-1.27,z],[.19,.18,.30],LACQUER,.025);
      }
      if(taller||family==='veranda'){
        const x=1.12,z=1.12;box([x,1.43,z],[.48,.063,.071],WOOD);
        box([.72,1.13,z],[.026,.28,.026],BRASS,.014);
        box([.72,.79,z],[.193,.29,.193],LAMP,.13,0,0,1);
        for(const y of [.5,.63,.94,1.07])box([.72,y,z],[.192,.022,.192],WOOD,.015,0,0,1);
        if(!taller)box([x,-.03,z],[.081,1.54,.081],LACQUER,.03);
      }
    }
  }
  spans.push([start,primitives.length-start]);
}
export const primitiveBuffer=Float32Array.from(primitives.flat());
export function primitiveDistance(a,x,y,z){
  x-=a[0];y-=a[1];z-=a[2];let u=x*a[4]+y*a[5]+z*a[6];const v=x*a[8]+y*a[9]+z*a[10],w=x*a[12]+y*a[13]+z*a[14];
  if(a[18])u-=Math.max(-a[19],Math.min(a[19],Math.round(u/a[18])))*a[18];
  const r=a[17],dx=(a[3]?Math.hypot(u,w):Math.abs(u))-a[7]+r,dy=Math.abs(v)-a[11]+r,dz=a[3]?-1e3:Math.abs(w)-a[15]+r;
  return Math.hypot(Math.max(0,dx),Math.max(0,dy),Math.max(0,dz))+Math.min(0,Math.max(dx,dy,dz))-r;
}
export function moduleDistance(id,x,y,z){let d=1e3;const [first,n]=spans[id];for(let j=first;j<first+n;j++)d=Math.min(d,primitiveDistance(primitives[j],x,y,z));return d;}
export const shapeWGSL=`
struct Prim { c:vec4f, x:vec4f, y:vec4f, z:vec4f, m:vec4f };
@group(0) @binding(1) var<storage,read> prims:array<Prim>;
@group(0) @binding(2) var<storage,read> spans:array<vec2u>;
fn oneShape(a:Prim,p:vec3f)->f32 {let q=p-a.c.xyz;
 var u=dot(q,a.x.xyz);let v=dot(q,a.y.xyz);let w=dot(q,a.z.xyz);
 if(a.m.z>0.){u-=clamp(round(u/a.m.z),-a.m.w,a.m.w)*a.m.z;}
 var h=abs(vec3f(u,v,w))-vec3f(a.x.w,a.y.w,a.z.w)+a.m.y;
 if(a.c.w>0.){h.x=length(vec2f(u,w))-a.x.w+a.m.y;h.z=-1000.;}
 return length(max(h,vec3f(0.)))+min(0.,max(h.x,max(h.y,h.z)))-a.m.y;}
fn shape(id:u32,p:vec3f)->vec2f {
 var best=vec2f(1000.,0.);let span=spans[id];
 for(var j=span.x;j<span.x+span.y;j++){let d=oneShape(prims[j],p);
 if(d<best.x){best=vec2f(d,f32(j));}}
 return best;}
`;

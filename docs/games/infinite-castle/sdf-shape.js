import {FACE, modules, horizontal, FLOOR, WALK, HALL, cross, global} from './sdf-lattice.js';

export const WOOD=1,LACQUER=2,PAPER=3,TILE=4,BRASS=5,LAMP=6,STONE=7,TATAMI=8;
const axes=[[1,0,0],[0,1,0],[0,0,1]];
export const spans=[],primitives=[];
const collisionOnly=[],visualTreads=new Set();
function primitive(center,half,material,bevel,basis=axes,pitch=0,count=0,cylinder=0){
  return [...center,cylinder,...basis[0],half[0],...basis[1],half[1],...basis[2],half[2],material,bevel,pitch,count];
}
for(const {family,sockets} of modules){
  const start=primitives.length,ramps=[];
  const box=(c,h,m,r=.008,b=axes,rep=0,n=0,kind=0)=>primitives.push(primitive(c,h,m,r,b,rep,n,kind));
  if(family==='pillar'){
    box([0,0,0],[.49,3,.49],LACQUER,.018);
    for(const y of [-1.7,1.8])box([0,y,0],[.56,.055,.56],BRASS);
    for(const sign of [-1,1]){
      box([sign*.50,0,0],[.045,3,.33],WOOD);
      box([0,0,sign*.50],[.33,3,.045],WOOD);
    }
  }else if(family.startsWith('stair')){
    // Two flights and a common landing climb one storey. Split both the
    // visible treads and their continuous collision envelopes at the cell lid.
    const base=family==='stair-foot'?0:6;
    function plank(x,z,top,width,depth,tread=false){
      const hi=Math.min(3,top-base),lo=Math.max(-3,top-base-.18);
      if(hi<=lo)return;
      if(tread)visualTreads.add(primitives.length);
      box([x,(lo+hi)/2,z],[width,(hi-lo)/2,depth],WOOD,.004);
    }
    for(const sign of [-1,1]){
      const startHeight=sign<0?FLOOR:FLOOR+3;
      const zAt=t=>sign<0?-2.25+4.5*t:2.25-4.5*t;
      for(let j=0;j<16;j++)plank(sign*.82,zAt((j+.5)/16),startHeight+3*(j+.5)/16,.80,4.5/32,true);
      const t0=Math.max(0,(-3+base-startHeight)/3),t1=Math.min(1,(3+base-startHeight)/3);
      if(t1>t0){
        const middle=(t0+t1)*.5,angle=Math.atan2(3,4.5)*-sign,c=Math.cos(angle),s=Math.sin(angle);
        const basis=[[1,0,0],[0,c,-s],[0,s,c]];
        ramps.push(primitive([sign*.82,startHeight+3*middle-base-.09/c,zAt(middle)], [.8,.09,Math.hypot(4.5,3)*(t1-t0)/2+.06],WOOD,.003,basis));
      }
    }
    plank(0,2.625,FLOOR+3,1.62,.375);
    plank(0,-2.625,FLOOR+base,1.64,.375);
    for(const x of [-1.69,1.69])box([x,0,2.64],[.105,3,.105],LACQUER);
  }else if(family!=='void'){
    const court=family.startsWith('atrium-');
    const upperWalk=family==='atrium-ring';
    const hall=family==='hall'||court;
    const covered=family!=='bridge',half=hall?3:1.42;
    if(!upperWalk)box([0,FLOOR-.105,0],[half,.105,half],hall?TATAMI:WOOD,.004);
    else for(const face of horizontal){
      const basis=[cross(axes[1],FACE[face]),axes[1],FACE[face]];
      const border=(c,h,m)=>box(global(basis,c),h,m,.008,basis);
      border([0,FLOOR-.105,2.38],[3,.105,.62],WOOD);
      border([0,FLOOR+.99,1.79],[1.84,.048,.045],LACQUER);
      border([0,FLOOR+.49,1.79],[1.84,.031,.033],WOOD);
      for(const x of [-1.77,0,1.77])border([x,FLOOR+.51,1.79],[.047,.51,.047],LACQUER);
    }
    for(const f of horizontal){
      const b=[cross(axes[1],FACE[f]),axes[1],FACE[f]];
      const timber=(c,h,m,r=.008,rep=0,n=0)=>box(global(b,c),h,m,r,b,rep,n);
      const label=sockets[f];
      if(!hall&&label){
        timber([0,FLOOR-.105,2.21],[half,.105,.79],WOOD,.003);
        for(const x of [-1.36,1.36]){
          timber([x,-.55,2.2],[.045,.055,.80],LACQUER);
          timber([x,-1.06,2.2],[.032,.035,.80],WOOD);
          timber([x,-1.0,2.58],[.056,.51,.056],LACQUER);
        }
      }
      if(!label||hall&&label===WALK){
        const z=half-.085;
        if(hall && label===WALK){
          for(const side of [-1,1]){
            timber([side*2.18,.18,z],[.78,1.66,.044],PAPER,.003);
            timber([side*2.18,.18,z],[.019,1.68,.065],WOOD,.003,.26,2);
            timber([side*2.18,.37,z],[.78,.033,.068],WOOD);
          }
        }else if(covered){
          timber([0,.16,z],[half-.13,1.64,.045],PAPER,.003);
          const count=hall?10:4;
          timber([0,.16,z],[.019,1.66,.067],WOOD,.003,(half-.24)/count,count);
          for(const y of [-1.18,-.50,.24,.98,1.72])timber([0,y,z],[half-.12,.028,.069],WOOD,.004);
        }else{
          timber([0,-.55,z],[half,.052,.045],LACQUER);
          timber([0,-.99,z],[half,.031,.034],WOOD);
        }
      }
      if(covered && label!==HALL)timber([0,1.93,half-.16],[half,.125,.11],WOOD);
      if(hall && label!==HALL){
        for(const x of [-1.48,1.48]){
          timber([x,-1.409,half-.19],[.16,.091,.15],STONE,.012);
          timber([x,.27,half-.19],[.108,1.67,.10],LACQUER,.008);
          timber([x,1.76,half-.19],[.22,.085,.19],WOOD);
        }
      }
    }
    const post=half-.19;
    if(!hall)for(const x of [-post,post])for(const z of [-post,post]){
      box([x,-1.409,z],[.143,.091,.143],STONE,.012);
      box([x,covered?.27:-.98,z],[.096,covered?1.67:.45,.096],LACQUER,.008);
      if(covered)box([x,1.76,z],[.21,.085,.20],WOOD);
    }
    if(covered && family!=='atrium-floor'){
      const straight=!hall&&sockets[0]===WALK&&sockets[1]===WALK&&!sockets[4]&&!sockets[5];
      const width=hall?3:2.26;
      box([0,2.13,0],[straight?3:width,.095,width],WOOD,.008);
      if(!hall){
        const ridge=straight?3:2.36;
        for(const side of [-1,1]){
          const angle=side*.205,cosine=Math.cos(angle),sine=Math.sin(angle);
          const basis=[[1,0,0],[0,cosine,sine],[0,-sine,cosine]];
          box([0,2.50,side*1.14],[straight?3:2.32,.066,1.18],TILE,.013,basis);
          box([0,2.56,side*1.14],[.039,.031,1.18],TILE,.015,basis,straight?.246:.248,straight?12:9);
        }
        box([0,2.81,0],[ridge,.063,.078],TILE,.015);
      }
    }
    if(court){
      spans.push([start,primitives.length-start]);
      collisionOnly.push(ramps);
      continue;
    }
    // Bit zero marks cylinders; bit one marks optional fixture geometry.
    const fixture=(c,h,m,bevel=.008,cylinder=false)=>box(c,h,m,bevel,axes,0,0,cylinder?3:2);
    if(!covered){
      fixture([1.18,.03,1.18],[.052,1.50,.052],LACQUER);
      fixture([1.05,1.53,1.18],[.16,.045,.045],WOOD);
    }
    fixture([.92,1.54,1.18],[.035,.035,.29],BRASS);
    fixture([.92,1.28,1.0],[.012,.26,.012],BRASS,.003);
    fixture([.92,.74,1.0],[.194,.30,.194],LAMP,.016,true);
    for(const y of [.445,.49,1.015,1.045])fixture([.92,y,1.0],[.20,.018,.20],WOOD,.005,true);
  }
  spans.push([start,primitives.length-start]);collisionOnly.push(ramps);
}
export const primitiveBuffer=Float32Array.from(primitives.flat());
export function primitiveDistance(a,x,y,z){
  x-=a[0];y-=a[1];z-=a[2];let u=x*a[4]+y*a[5]+z*a[6];const v=x*a[8]+y*a[9]+z*a[10],w=x*a[12]+y*a[13]+z*a[14];
  if(a[18])u-=Math.max(-a[19],Math.min(a[19],Math.round(u/a[18])))*a[18];
  const cylinder=(a[3]&1)!==0;
  const r=a[17],dx=(cylinder?Math.hypot(u,w):Math.abs(u))-a[7]+r,dy=Math.abs(v)-a[11]+r,dz=cylinder?-1e3:Math.abs(w)-a[15]+r;
  return Math.hypot(Math.max(0,dx),Math.max(0,dy),Math.max(0,dz))+Math.min(0,Math.max(dx,dy,dz))-r;
}
// Threaded AABB tree: miss -> first node after subtree, hit -> next node.
// Headers occupy one node per module; no GPU stack or per-ray allocation.
const nodes=modules.map(()=>Array(8).fill(0));
const bounds=primitives.map(a=>{
  const extent=[0,1,2].map(k=>Math.abs(a[4+k])*(a[7]+a[18]*a[19])+Math.abs(a[8+k])*a[11]+Math.abs(a[12+k])*a[15]+.00003);
  return [...extent.map((v,k)=>a[k]-v),...extent.map((v,k)=>a[k]+v)];
});
function build(indices){
  const index=nodes.length, lo=[0,1,2].map(k=>Math.min(...indices.map(i=>bounds[i][k]))),hi=[0,1,2].map(k=>Math.max(...indices.map(i=>bounds[i][k+3])));
  const row=[...lo,indices.length===1?indices[0]+1:0,...hi,0];nodes.push(row);
  if(indices.length>1){
    const span=hi.map((v,k)=>v-lo[k]),axis=span.indexOf(Math.max(...span));
    indices.sort((a,b)=>primitives[a][axis]-primitives[b][axis]);
    const split=indices.length>>1;build(indices.slice(0,split));build(indices.slice(split));
  }
  row[7]=nodes.length;return index;
}
spans.forEach(([start,n],id)=>{nodes[id][3]=nodes.length;if(n)build(Array.from({length:n},(_,i)=>start+i));nodes[id][7]=nodes.length;});
export const bvhBuffer=Float32Array.from(nodes.flat());
export function moduleDistance(id,x,y,z,limit=1e3,fixtures=true){
  let best=limit;
  for(let j=nodes[id][3];j<nodes[id][7];){
    const node=nodes[j];
    if(Math.max(node[0]-x,node[1]-y,node[2]-z,x-node[4],y-node[5],z-node[6])>=best){j=node[7];continue;}
    const i=node[3]-1;
    if(i>=0&&!visualTreads.has(i)&&(fixtures||(primitives[i][3]&2)===0))best=Math.min(best,primitiveDistance(primitives[i],x,y,z));
    j++;
  }
  for(const a of collisionOnly[id])best=Math.min(best,primitiveDistance(a,x,y,z));
  return best;
}
export const shapeWGSL=`
struct Prim { c:vec4f, x:vec4f, y:vec4f, z:vec4f, m:vec4f };
@group(0) @binding(1) var<storage,read> prims:array<Prim>;
@group(0) @binding(2) var<storage,read> spans:array<vec2u>;
fn oneShape(a:Prim,p:vec3f)->f32 {
  let q=p-a.c.xyz;
  var u=dot(q,a.x.xyz);let v=dot(q,a.y.xyz);let w=dot(q,a.z.xyz);
  if(a.m.z>0.){u-=clamp(round(u/a.m.z),-a.m.w,a.m.w)*a.m.z;}
  var h=abs(vec3f(u,v,w))-vec3f(a.x.w,a.y.w,a.z.w)+a.m.y;
  if((u32(a.c.w)&1u)!=0u){h.x=length(vec2f(u,w))-a.x.w+a.m.y;h.z=-1000.;}
  return length(max(h,vec3f(0.)))+min(0.,max(h.x,max(h.y,h.z)))-a.m.y;
}
fn shape(id:u32,p:vec3f)->vec2f {
  var best=vec2f(1000.,0.);let span=spans[id];
  for(var j=span.x;j<span.x+span.y;j++){
    let distance=oneShape(prims[j],p);
    if(distance<best.x){best=vec2f(distance,f32(j));}
  }
  return best;
}`;

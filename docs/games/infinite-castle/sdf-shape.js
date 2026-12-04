import {FACE, horizontal, FLOOR, WALK, HALL, cross, global} from './sdf-lattice.js';
import {atriumGuard, walkGuard, boxDistance, frameDistance, WALK_HALF, WALK_RAILS, RAIL_AXIS, SCREEN_INSET, CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE, TREAD_RISE, TREAD_RUN, TREAD_HALF} from './sdf-joinery.js';
import { shapes } from './sdf-assembly.js';

export const WOOD=1,LACQUER=2,PAPER=3,TILE=4,BRASS=5,LAMP=6,STONE=7,TATAMI=8;
const axes=[[1,0,0],[0,1,0],[0,0,1]];
export const spans=[],primitives=[];
const collisionOnly=[],visualTreads=new Set();
function primitive(center,half,material,bevel,basis=axes,pitch=0,count=0,cylinder=0){
  return [...center,cylinder,...basis[0],half[0],...basis[1],half[1],...basis[2],half[2],material,bevel,pitch,count];
}
for(const {family,sockets,cap,base:soffit} of shapes){
  const start=primitives.length,ramps=[];
  const box=(c,h,m,r=.008,b=axes,rep=0,n=0,kind=0)=>primitives.push(primitive(c,h,m,r,b,rep,n,kind));
  const frame=(y,hy,axis,width,end,m)=>box([0,y,0],[end,hy,end],m,0,axes,axis,width,FRAME);
  // A half-integer repeat extent is a mirrored pair with no centre copy.
  const pair=(basis,offset,y,z,h,m)=>box(global(basis,[0,y,z]),h,m,0,basis,2*offset,.5);
  const railPost=(basis,z,width,paired)=>{
    const top=WALK_RAILS[0][0]-WALK_RAILS[0][1],y=(top+FLOOR)/2;
    const h=[width,(top-FLOOR)/2,width];
    if(paired)pair(basis,RAIL_AXIS,y,z,h,LACQUER);
    else box(global(basis,[0,y,z]),h,LACQUER,0,basis);
  };
  if(family==='pillar'){
    if(horizontal.some(f=>sockets[f]===WALK)){
      const core=.49;
      frame(FLOOR-.105,.105,(WALK_HALF+core)*.5,(WALK_HALF-core)*.5,WALK_HALF,WOOD);
      for(const f of horizontal){
        const basis=[cross(axes[1],FACE[f]),axes[1],FACE[f]];
        const beam=(c,h,m)=>box(global(basis,c),h,m,0,basis);
        if(sockets[f]===WALK){
          beam([0,FLOOR-.105,2.21],[WALK_HALF,.105,.79],WOOD);
          beam([0,FLOOR-.33,1.67],[.25,.12,1.11],LACQUER);
          beam([0,FLOOR-.55,1.14],[.29,.10,.58],WOOD);
          railPost(basis,2.58,.045,true);
        }else railPost(basis,RAIL_AXIS,.045,false);
      }
      walkGuard(sockets,box);
    }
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
      const hi=Math.min(3,top-base),lo=Math.max(-3,top-base-(tread?2*TREAD_HALF:.21));
      if(hi<=lo)return;
      if(tread)visualTreads.add(primitives.length);
      box([x,(lo+hi)/2,z],[width,(hi-lo)/2,depth],WOOD,.004);
    }
    for(const sign of [-1,1]){
      const startHeight=sign<0?FLOOR:FLOOR+3;
      const zAt=t=>sign<0?-2.25+4.5*t:2.25-4.5*t;
      const full=[];
      for(let j=0;j<16;j++){
        const t=(j+.5)/16,top=startHeight+3*t;
        if(top-base-2*TREAD_HALF>=-3 && top-base<=3)full.push(t);
        else plank(sign*.82,zAt(t),top,.80,TREAD_RUN/2,true);
      }
      if(full.length){
        const t=(full[0]+full.at(-1))*.5;
        visualTreads.add(primitives.length);
        box([sign*.82,startHeight+3*t-base-TREAD_HALF,zAt(t)],
           [.80,TREAD_HALF+(full.length-1)*TREAD_RISE/2,full.length*TREAD_RUN/2],WOOD,0,axes,-sign,full.length,FLIGHT);
      }
      const mid=startHeight+1.5-base,slope=-sign*3/4.5;
      for(const [x,y,hw,hy,m] of [[1.36,mid+.95,.045,.055,LACQUER],[1.58,mid-.27,.045,.09,WOOD]]){
        if(y+1.5+hy>=-3 && y-1.5-hy<=3)
          box([sign*x,y,0],[hw,1.5+hy,2.25],m,0,axes,slope,hy,HANDRAIL);
      }
      for(const j of [1,5,10,14]){
        const t=(j+.5)/16,z=zAt(t),lo=Math.max(-3,startHeight+3*t-base);
        // Bury the high corner of the post in the rail, not its low corner.
        const hi=Math.min(3,startHeight+3*t-base+.95-.055+Math.abs(slope)*.032);
        if(hi>lo)box([sign*1.36,(lo+hi)*.5,z],[.032,(hi-lo)*.5,.032],LACQUER,0);
      }
      const t0=Math.max(0,(-3+base-startHeight)/3),t1=Math.min(1,(3+base-startHeight)/3);
      if(t1>t0){
        const middle=(t0+t1)*.5,angle=Math.atan2(3,4.5)*-sign,c=Math.cos(angle),s=Math.sin(angle);
        const basis=[[1,0,0],[0,c,-s],[0,s,c]];
        ramps.push(primitive([sign*.82,startHeight+3*middle-base-.09/c,zAt(middle)], [.8,.09,Math.hypot(4.5,3)*(t1-t0)/2+.06],WOOD,.003,basis));
      }
    }
    plank(0,2.625,FLOOR+3,1.62,.375);
    box([0,FLOOR-.105,-2.625],[WALK_HALF,.105,.375],WOOD,0);
    for(const [y,hy,w,m] of WALK_RAILS)pair(axes,RAIL_AXIS,y,-2.625,[w,hy,.375],m);
    railPost(axes,-2.30,.055,true);
    if(!base){
      // The return guard belongs to the half-landing, not to the shaft lid.
      const [y,hy,w,m]=WALK_RAILS[0];
      const newel=.105,back=3-newel,inner=back-newel;
      const foot=FLOOR+3-.21,head=y+3+hy;
      pair(axes,RAIL_AXIS,(foot+head)/2,back,[newel,(head-foot)/2,newel],LACQUER);
      pair(axes,RAIL_AXIS,y+3,(2.25+inner)/2,[w,hy,(inner-2.25)/2],m);
      box([0,y+3,back],[RAIL_AXIS-newel,hy,w],m,0);
    }
  }else if(family!=='void'){
    const court=family.startsWith('atrium-');
    const upperWalk=family==='atrium-ring';
    const hall=family==='hall'||court;
    const covered=family!=='bridge',half=hall?3:WALK_HALF;
    if(!upperWalk){
      const underside=soffit?-3:FLOOR-.21;
      box([0,(FLOOR+underside)/2,0],[half,(FLOOR-underside)/2,half],hall?TATAMI:WOOD,0);
      if(hall&&!soffit)box([0,FLOOR-.32,0],[.115,.11,3],WOOD,0,axes,2.7,1);
      if(!hall)walkGuard(sockets,box,covered);
    }else{
      frame(FLOOR-.105,.105,2.38,.62,3,WOOD);
      atriumGuard(frame,(c,h)=>box(c,h,LACQUER,0),FLOOR);
    }
    for(const f of horizontal){
      const b=[cross(axes[1],FACE[f]),axes[1],FACE[f]];
      const timber=(c,h,m,r=.008,rep=0,n=0)=>box(global(b,c),h,m,r,b,rep,n);
      const label=sockets[f];
      if(!hall&&label){
        timber([0,FLOOR-.105,2.21],[half,.105,.79],WOOD,.003);
        railPost(b,2.58,.056,true);
      }
      if(!label||hall&&label===WALK){
        const z=half-.085;
        const sillTop=FLOOR+.09, lintel=1.93-.125;
        const screen=(x,hw,depth,pitch,count)=>{
          timber([x,(FLOOR+sillTop)/2,z],[hw,.045,.069],WOOD,0);
          const y=(sillTop+lintel)/2,hy=(lintel-sillTop)/2;
          timber([x,y,z],[hw,hy,depth],PAPER);
          timber([x,y,z],[.019,hy,.067],WOOD,.003,pitch,count);
        };
        if(hall && label===WALK){
          for(const [y,hy,w,m] of WALK_RAILS)pair(b,RAIL_AXIS,y,2.955,[w,hy,.045],m);
          for(const side of [-1,1]){
            screen(side*2.18,.78,.044,.26,2);
            timber([side*2.18,.37,z],[.78,.033,.068],WOOD);
          }
        }else if(covered){
          const count=hall?10:4;
          const edge=half-(hall?.10:SCREEN_INSET);
          screen(0,edge,.045,(edge-.019)/count,count);
          for(const y of [-1.18,-.50,.24,.98,1.72])timber([0,y,z],[hall?edge:half-.12,.028,.069],WOOD,.004);
        }
        if(hall){
          // At an open HALL edge a half stile terminates the screen and its
          // mirror in the next cell can complete it. Closed returns share
          // a single square corner stile; neither screen leaves a slit.
          const y=(FLOOR+lintel)/2,hy=(lintel-FLOOR)/2;
          for(const side of [-1,1]){
            const corner=horizontal.find(g=>FACE[g].every((v,k)=>v===side*b[0][k]));
            if(sockets[corner]===HALL){
              timber([side*(half-.055),y,z],[.055,hy,.069],WOOD,0);
            }else if(f<corner){
              timber([side*z,y,z],[.085,hy,.085],WOOD,0);
            }
          }
        }
      }
      if(covered && label!==HALL)timber([0,1.93,half-.16],[half,.125,.11],WOOD);
      if(hall && label!==HALL){
        pair(b,1.48,-1.409,half-.19,[.16,.091,.15],STONE);
        pair(b,1.48,.27,half-.19,[.108,1.67,.10],LACQUER);
        pair(b,1.48,1.76,half-.19,[.22,.085,.19],WOOD);
      }
    }
    const post=half-.19;
    if(!hall)for(const x of [-post,post])for(const z of [-post,post]){
      box([x,-1.409,z],[.143,.091,.143],STONE,.012,axes,0,0,CHAMFER);
      box([x,covered?.27:-.98,z],[.096,covered?1.67:.45,.096],LACQUER,.008,axes,0,0,CHAMFER);
      if(covered)box([x,1.76,z],[.21,.085,.20],WOOD);
    }
    if(covered && family!=='atrium-floor'){
      const straight=!hall&&sockets[0]===WALK&&sockets[1]===WALK&&!sockets[4]&&!sockets[5];
      const width=hall?3:2.26;
      box([0,2.13,0],[straight?3:width,.095,width],WOOD,.008);
      if(cap)box([0,(2.225+3)*.5,0],[half,(3-2.225)*.5,half],WOOD,0);
      else if(!hall){
        const ridge=straight?3:2.36,panelEnd=straight?3:2.32;
        const slope=Math.tan(.205),gableTop=2.50+slope*1.14-.045/Math.cos(.205),bottom=2.18;
        for(const side of [-1,1]){
          const angle=side*.205,cosine=Math.cos(angle),sine=Math.sin(angle);
          const basis=[[1,0,0],[0,cosine,sine],[0,-sine,cosine]];
          box([0,2.50,side*1.14],[panelEnd,.066,1.18],TILE,.013,basis);
          box([0,2.56,side*1.14],[.039,.031,1.18],TILE,.015,basis,straight?.246:.248,straight?12:9);
        }
        box([0,2.81,0],[ridge,.063,.078],TILE,.015);
        // House each end in the eave and close it against both tile plates.
        for(const side of [-1,1])box([side*(panelEnd-.07),(gableTop+bottom)/2,0],
          [.045,(gableTop-bottom)/2,2.20],WOOD,0,axes,slope,0,GABLE);
      }
    }
    if(court){
      spans.push([start,primitives.length-start]);
      collisionOnly.push(ramps);
      continue;
    }
    // Bit zero marks cylinders; bit one marks optional fixture geometry.
    const fixture=(c,h,m,bevel=.008,cylinder=false)=>box(c,h,m,bevel,axes,0,0,cylinder?3:2);
    const hook=covered?2.13-.095:1.54,collar=1.045+.018;
    if(!covered){
      fixture([1.18,(1.53+FLOOR)/2,1.18],[.052,(1.53-FLOOR)/2,.052],LACQUER);
      fixture([1.05,1.53,1.18],[.16,.045,.045],WOOD);
      fixture([.92,hook,1.18],[.035,.035,.29],BRASS);
    }
    fixture([.92,(hook+collar)/2,1.0],[.012,(hook-collar)/2,.012],BRASS,.003);
    fixture([.92,.74,1.0],[.194,.30,.194],LAMP,.016,true);
    for(const y of [.445,.49,1.015,1.045])fixture([.92,y,1.0],[.20,.018,.20],WOOD,.005,true);
  }
  spans.push([start,primitives.length-start]);collisionOnly.push(ramps);
}
export const primitiveBuffer=Float32Array.from(primitives.flat());
export function primitiveDistance(a,x,y,z){
  x-=a[0];y-=a[1];z-=a[2];let u=x*a[4]+y*a[5]+z*a[6];const v=x*a[8]+y*a[9]+z*a[10],w=x*a[12]+y*a[13]+z*a[14];
  const kind=a[3];
  if(kind===FRAME)return frameDistance(u,v,w,a[7],a[11],a[18],a[19]);
  if(kind===FLIGHT){
    let best=Infinity;
    for(let i=0;i<a[19];i++){
      const j=i-(a[19]-1)*.5;
      best=Math.min(best,boxDistance(Math.abs(u)-a[7],Math.abs(v-j*TREAD_RISE)-TREAD_HALF,Math.abs(w-a[18]*j*TREAD_RUN)-TREAD_RUN/2));
    }
    return best;
  }
  if(kind===HANDRAIL)return Math.max(Math.abs(u)-a[7],Math.abs(w)-a[15],Math.abs(v+a[1])-3,
    (Math.abs(v-a[18]*w)-a[19])/Math.hypot(1,a[18]));
  if(kind===GABLE)return Math.max(boxDistance(Math.abs(u)-a[7],Math.abs(v)-a[11],Math.abs(w)-a[15]),
    (v+a[18]*Math.abs(w)-a[11])/Math.hypot(1,a[18]));
  if(a[18]>0)u-=(Math.max(0,Math.min(2*a[19],Math.round(u/a[18]+a[19])))-a[19])*a[18];
  if(kind===CHAMFER)return Math.max(boxDistance(Math.abs(u)-a[7],Math.abs(v)-a[11],Math.abs(w)-a[15]),
    (Math.abs(u)+Math.abs(w)-a[7]-a[15]+a[17])*Math.SQRT1_2);
  const cylinder=(a[3]&1)!==0;
  return boxDistance((cylinder?Math.hypot(u,w):Math.abs(u))-a[7],Math.abs(v)-a[11],cylinder?-1e3:Math.abs(w)-a[15]);
}
// Threaded AABB tree: miss -> first node after subtree, hit -> next node.
// Headers occupy one node per module; no GPU stack or per-ray allocation.
const nodes=shapes.map(()=>Array(8).fill(0));
const bounds=primitives.map(a=>{
  const repeat=a[3]<4?a[18]*a[19]:0;
  const extent=[0,1,2].map(k=>Math.abs(a[4+k])*(a[7]+repeat)+Math.abs(a[8+k])*a[11]+Math.abs(a[12+k])*a[15]+.00003);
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
fn boxD(e:vec3f)->f32{return length(max(e,vec3f(0.)))+min(0.,max(e.x,max(e.y,e.z)));}
fn repeatLocal(u:f32,pitch:f32,extent:f32)->f32 {
  return u-(clamp(round(u/pitch+extent),0.,2.*extent)-extent)*pitch;
}
fn oneShape(a:Prim,p:vec3f)->f32 {
  let q=p-a.c.xyz;
  var u=dot(q,a.x.xyz);let v=dot(q,a.y.xyz);let w=dot(q,a.z.xyz);
  let k=u32(a.c.w);
  if(k==${FRAME}u){
    let b=abs(vec2f(u,w));let y=abs(v)-a.y.w;
    return min(boxD(vec3f(b.x-a.x.w,y,abs(b.y-a.m.z)-a.m.w)),boxD(vec3f(abs(b.x-a.m.z)-a.m.w,y,b.y-a.x.w)));
  }
  if(k==${FLIGHT}u){var best=1000.;for(var i=0u;i<u32(a.m.w);i++){
    let j=f32(i)-(a.m.w-1.)*.5;
    best=min(best,boxD(abs(vec3f(u,v-j*${TREAD_RISE},w-a.m.z*j*${TREAD_RUN}))-vec3f(a.x.w,${TREAD_HALF},${TREAD_RUN/2})));
  }return best;}
  if(k==${HANDRAIL}u){return max(max(abs(u)-a.x.w,abs(w)-a.z.w),max(abs(v+a.c.y)-3.,(abs(v-a.m.z*w)-a.m.w)*inverseSqrt(1.+a.m.z*a.m.z)));}
  if(a.m.z>0.){u=repeatLocal(u,a.m.z,a.m.w);}
  var h=abs(vec3f(u,v,w))-vec3f(a.x.w,a.y.w,a.z.w);
  if(k==${CHAMFER}u){return max(boxD(h),(h.x+h.z+a.m.y)*.70710678);}
  if((k&1u)!=0u){h.x=length(vec2f(u,w))-a.x.w;h.z=-1000.;}
  if(k==${GABLE}u){return max(boxD(abs(vec3f(u,v,w))-vec3f(a.x.w,a.y.w,a.z.w)),
    (v+a.m.z*abs(w)-a.y.w)*inverseSqrt(1.+a.m.z*a.m.z));}
  return boxD(h);
}
fn shape(id:u32,p:vec3f)->vec2f {
  var best=vec2f(1000.,0.);let span=spans[id];
  for(var j=span.x;j<span.x+span.y;j++){
    let distance=oneShape(prims[j],p);
    if(distance<best.x){best=vec2f(distance,f32(j));}
  }
  return best;
}`;

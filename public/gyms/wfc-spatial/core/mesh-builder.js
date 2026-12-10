import {UNIT as T,FLOOR_H as H} from './wfc3d.js';
import {hash32} from './rng.js';
import {raycast,canStand} from './physics.js';

// One metric solid description feeds triangle rendering, LOS, occupancy and movement.
// Named semantics deliberately differ from materials: a limestone wall is not a limestone pier.
const FLOOR=1,WALL=2,CEILING=3,RAMP=4,PILLAR=5,MONOLITH=6,MARKER=7,RAIL=10,PLATFORM=12,BEAM=16,BRIDGE=18;
const STONE=0,PAVING=1,CAP=2,BASALT=3,BRONZE=4,PATINA=5,EMBER=6,CARBON=7,ICE=8,CHALK=10;
const SLAB=.28,WALL_T=.24,GUARD=1.05;
const p=(x,y,z)=>[x,y,z], key=(...v)=>v.map(n=>Math.round(n*10000)).join(',');
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
const center=(x,y,z)=>({x,y,z});
function surfaceNormal(a,b,c){const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],X=c[0]-a[0],Y=c[1]-a[1],Z=c[2]-a[2];const n=[y*Z-z*Y,z*X-x*Z,x*Y-y*X],l=Math.hypot(...n);return n.map(v=>v/l);}

// Subtract actual convex polygons, not just exact-face duplicates. Each signed face
// is clipped against opposing interfaces and any earlier same-facing material in its
// plane. A planar five-metre spatial hash keeps the work local to a module. This also
// handles inclined quadrilaterals, clipped triangles, and apertures with partial contact.
function exposedFaces(faces, origin){
  const planes=new Map(),output=[],eps=1e-7;
  const cleaned=poly=>{
    const out=[];for(const p of poly)if(!out.length||p.some((v,i)=>Math.abs(v-out.at(-1)[i])>eps))out.push(p);
    if(out.length>1&&out[0].every((v,i)=>Math.abs(v-out.at(-1)[i])<eps))out.pop();
    let changed=true;while(changed&&out.length>2){changed=false;for(let i=0;i<out.length;i++){
      const a=out[(i+out.length-1)%out.length],b=out[i],c=out[(i+1)%out.length],n=surfaceNormal(a,b,c);
      if(!Number.isFinite(n[0])||Math.hypot((b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<eps){out.splice(i,1);changed=true;break;}}
    }return out.length>=3?out:[];
  };
  for(const f of faces)if(f){const axis=f.n.map(Math.abs).indexOf(Math.max(...f.n.map(Math.abs))),sign=Math.sign(f.n[axis]),d=(axis+1)%3,e=(axis+2)%3,n=f.n.map(v=>v*sign),v=f.v[0];
    const plane=key(...n,n.reduce((s,n,i)=>s+n*(v[i]-origin[i]),0));if(!planes.has(plane))planes.set(plane,[]);
    const a=Math.min(...f.v.map(v=>v[d])),b=Math.max(...f.v.map(v=>v[d])),c=Math.min(...f.v.map(v=>v[e])),u=Math.max(...f.v.map(v=>v[e]));planes.get(plane).push({f,sign,d,e,a,b,c,u,cover:[]});}
  for(const entries of planes.values()){
    const bins=new Map();
    for(const cur of entries){const candidates=new Set();for(let x=Math.floor(cur.a/5);x<=Math.floor(cur.b/5);x++)for(let y=Math.floor(cur.c/5);y<=Math.floor(cur.u/5);y++){
      const k=x+','+y,list=bins.get(k);if(list){for(const prev of list)candidates.add(prev);list.push(cur);}else bins.set(k,[cur]);}
      for(const prev of candidates)if(Math.min(cur.b,prev.b)-Math.max(cur.a,prev.a)>eps&&Math.min(cur.u,prev.u)-Math.max(cur.c,prev.c)>eps){cur.cover.push(prev);if(cur.sign!==prev.sign)prev.cover.push(cur);}
    }
    for(const {f,cover,d,e} of entries){if(!cover.length){output.push(f);continue;}
      let pieces=[f.v];for(const g of cover){const keep=[];
        for(const initial of pieces){let inside=initial;const outside=[];
          for(let j=0;j<g.f.v.length&&inside.length;j++){
            const a=g.f.v[j],b=g.f.v[(j+1)%g.f.v.length],dx=b[d]-a[d],dy=b[e]-a[e];
            const ds=inside.map(p=>g.sign*(dx*(p[e]-a[e])-dy*(p[d]-a[d])));
            if(ds.every(v=>v>=-eps))continue;
            if(ds.every(v=>v<=eps)){outside.push(inside);inside=[];break;}
            const inn=[],out=[];for(let k=0;k<inside.length;k++){
              const m=(k+1)%inside.length,A=inside[k],B=inside[m],da=ds[k],db=ds[m];
              if(da>=-eps)inn.push(A);if(da<=eps)out.push(A);
              if(da>eps&&db< -eps||da< -eps&&db>eps){const t=da/(da-db),q=A.map((v,i)=>v+(B[i]-v)*t);inn.push(q);out.push(q);}
            }
            const piece=cleaned(out);if(piece.length)outside.push(piece);inside=cleaned(inn);
          }keep.push(...outside);
        }pieces=keep;if(!pieces.length)break;
      }for(const v of pieces)output.push({...f,v});
    }
  }return output;
}

// The bake uses a genuine three-dimensional occupancy field, not a directional tint.
// A cosine-weighted, fixed hemisphere and distance-weighted horizon march remain deterministic.
function bake(faces,solids,ramps,bounds){
  const step=.5, ox=bounds.minX-1,oy=bounds.minY-1,oz=bounds.minZ-1;
  const nx=Math.ceil((bounds.maxX-ox+1)/step),ny=Math.ceil((bounds.maxY-oy+1)/step),nz=Math.ceil((bounds.maxZ-oz+1)/step),plane=nx*nz;
  const grid=new Uint8Array(plane*ny);
  function raster(b,ramp=false){
    const x0=clamp(Math.floor((b.minX-ox)/step),0,nx-1),x1=clamp(Math.ceil((b.maxX-ox)/step)-1,0,nx-1),z0=clamp(Math.floor((b.minZ-oz)/step),0,nz-1),z1=clamp(Math.ceil((b.maxZ-oz)/step)-1,0,nz-1);
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      let low=b.minY,high=b.maxY;
      if(ramp){const t=b.axis==='x'?((x+.5)*step+ox-b.minX)/(b.maxX-b.minX):((z+.5)*step+oz-b.minZ)/(b.maxZ-b.minZ);high=b.lowY+(b.highY-b.lowY)*clamp(b.sign>0?t:1-t,0,1);low=high-b.thickness;}
      const y0=clamp(Math.floor((low-oy)/step),0,ny-1),y1=clamp(Math.ceil((high-oy)/step)-1,0,ny-1);
      for(let y=y0;y<=y1;y++)grid[y*plane+z*nx+x]=1;
    }
  }
  for(const s of solids)raster(s);for(const r of ramps)raster(r,true);
  const pos=[],norm=[],ao=[],mat=[],sem=[],inst=[],ind=[];
  const kernel=[],num=9; for(let i=0;i<num;i++){const r=Math.sqrt((i+.5)/num),a=i*2.39996323;kernel.push([r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-r*r)]);}
  const frames=new Map(),cache=new Map();
  function frame(n){const k=key(...n);if(frames.has(k))return frames.get(k);const [x,y,z]=n;
    let t=Math.abs(y)>.92?[1,0,0]:[z,0,-x];const l=Math.hypot(...t);t=t.map(v=>v/l);const b=[y*t[2]-z*t[1],z*t[0]-x*t[2],x*t[1]-y*t[0]];
    const result={id:frames.size,rays:kernel.map(([u,v,w])=>[t[0]*u+b[0]*v+x*w,t[1]*u+b[1]*v+y*w,t[2]*u+b[2]*v+z*w])};frames.set(k,result);return result;}
  function ambient(v,n,frame,c){
    // Start just outside the conservative half-metre occupancy voxel, nudged into the face.
    const x=v[0]+n[0]*.53+clamp(c[0]-v[0],-.12,.12),y=v[1]+n[1]*.53+clamp(c[1]-v[1],-.12,.12),z=v[2]+n[2]*.53+clamp(c[2]-v[2],-.12,.12);
    const id=(((Math.floor((y-oy)*4)*nz*2+Math.floor((z-oz)*4))*nx*2+Math.floor((x-ox)*4))*64)+frame.id;
    if(cache.has(id))return cache.get(id);let occ=0;
    for(const d of frame.rays)for(let k=1;k<=6;k++){const dist=k*.48,ix=Math.floor((x+d[0]*dist-ox)*2),iz=Math.floor((z+d[2]*dist-oz)*2),iy=Math.floor((y+d[1]*dist-oy)*2);
      if(ix>=0&&ix<nx&&iz>=0&&iz<nz&&iy>=0&&iy<ny&&grid[iy*plane+iz*nx+ix]){occ+=1-(k-1)/7;break;}}
    const result=1-.61*occ/num;cache.set(id,result);return result;
  }
  function emit(v,n,m,s,id,f){const base=pos.length/3,c=[0,0,0];for(const a of v)for(let i=0;i<3;i++)c[i]+=a[i]/v.length;
    for(const a of v){pos.push(...a);norm.push(...n);ao.push(ambient(a,n,f,c));mat.push(m);sem.push(s);inst.push(id);}
    for(let i=1;i<v.length-1;i++)ind.push(base,base+i,base+i+1);
  }
  for(const face of faces)if(face){const {v,n,m,s,id}=face,f=frame(n);
    // Broad concrete planes need interior samples, not just four equally dark corners.
    if(v.length===4&&v[0].every((x,i)=>Math.abs(x+v[2][i]-v[1][i]-v[3][i])<1e-6)){
      const u=v[1].map((x,i)=>x-v[0][i]),t=v[3].map((x,i)=>x-v[0][i]),U=Math.hypot(...u),V=Math.hypot(...t);
      if(Math.min(U,V)>1.45&&Math.max(U,V)>2.7){const a=Math.ceil(U/2.5),b=Math.ceil(V/2.5),pt=(x,y)=>v[0].map((q,i)=>q+x*u[i]/a+y*t[i]/b);
        for(let x=0;x<a;x++)for(let y=0;y<b;y++)emit([pt(x,y),pt(x+1,y),pt(x+1,y+1),pt(x,y+1)],n,m,s,id,f);continue;}
    }emit(v,n,m,s,id,f);
  }
  return {positions:new Float32Array(pos),normals:new Float32Array(norm),ao:new Float32Array(ao),materials:new Uint8Array(mat),semantics:new Uint8Array(sem),instances:new Uint32Array(inst),indices:new Uint32Array(ind)};
}

export function buildScene(world){
  const w=world,{width,depth,floors,originX:ox,originZ:oz}=w,maxX=ox+width*T,maxZ=oz+depth*T;
  const boxes=[],ramps=[],walkables=[],lights=[],navSeeds=[],faces=[],posts=new Set(),boxSet=new Map();
  const bounds={minX:ox,maxX,minZ:oz,maxZ,minY:-H/2-SLAB,maxY:floors*H+1.15};
  const chunkClass=((w.chunkX%4+4)%4)+4*((w.chunkZ%4+4)%4);
  const serialBase=((hash32(w.seed,w.chunkX,w.chunkZ,'solid')%3500)*16+chunkClass)*65536;let serial=1;
  const id=()=>serialBase+serial++;
  function face(v,m,s,i){const n=surfaceNormal(v[0],v[1],v[2]);if(!Number.isFinite(n[0]))return;
    if(w.unbounded&&((Math.abs(n[0])>.999999&&v.every(a=>Math.abs(a[0]-(n[0]>0?maxX:ox))<1e-8))||(Math.abs(n[2])>.999999&&v.every(a=>Math.abs(a[2]-(n[2]>0?maxZ:oz))<1e-8))))return;
    faces.push({v,n,m,s,id:i});}
  function block(x,X,y,Y,z,Z,m=STONE,s=WALL,opt={}){
    if(X-x<.001||Y-y<.001||Z-z<.001)return;
    const k=key(x,X,y,Y,z,Z),prior=boxSet.get(k);if(prior)return prior;
    const instanceId=opt.id??id(),b={minX:x,maxX:X,minY:y,maxY:Y,minZ:z,maxZ:Z,walkable:!!opt.walk,semantic:s,instanceId,floor:opt.floor??Math.max(0,Math.round(y/H))};
    boxSet.set(k,b);if(opt.solid!==false)boxes.push(b);
    if(opt.walk){b.y=Y;walkables.push(b);}
    const a=p(x,y,z),e=p(X,y,z),c=p(X,y,Z),d=p(x,y,Z),A=p(x,Y,z),E=p(X,Y,z),C=p(X,Y,Z),D=p(x,Y,Z);
    const merge=!!opt.merge;face([A,D,C,E],m,s,instanceId,merge);face([a,e,c,d],opt.walk?STONE:m,opt.walk?CEILING:s,instanceId,merge);
    face([a,A,E,e],m,s,instanceId,merge);face([d,c,C,D],m,s,instanceId,merge);face([a,d,D,A],m,s,instanceId,merge);face([e,E,C,c],m,s,instanceId,merge);return b;
  }
  const slab=(x,X,z,Z,y,f,m=PAVING,s=FLOOR)=>block(x,X,y-SLAB,y,z,Z,m,s,{walk:true,floor:f,merge:true});
  const at=(x,z,f)=>x>=0&&x<width&&z>=0&&z<depth&&f>=0&&f<floors?w.cells[(f*depth+z)*width+x]:null;
  function seed(x,y,z){navSeeds.push({x,y,z});}
  function post(x,z,f,tall=H,wide=.53){const k=key(x,z,f,tall,wide);if(posts.has(k))return;posts.add(k);const y=f*H,h=wide/2;
    block(x-h,x+h,y,y+tall-.21,z-h,z+h,STONE,PILLAR);
    block(x-h-.085,x+h+.085,y+tall-.21,y+tall,z-h-.085,z+h+.085,STONE,PILLAR);}
  // Horizontal edge in local coordinates; t runs along the wall and u across its depth.
  function edge(c,d,seam=false){const x=ox+c.x*T,z=oz+c.z*T,vertical=d%2===0,coord=(vertical?x+(d===0?T:0):z+(d===1?T:0))+(seam?(d>=2?1:-1)*WALL_T/4:0),start=vertical?z:x;
    return (t,T1,y,Y,h,m,s,opt={})=>vertical?block(coord-h/2,coord+h/2,y,Y,start+t,start+T1,m,s,opt):block(start+t,start+T1,y,Y,coord-h/2,coord+h/2,m,s,opt);}
  function guard(line,y,span=T,opt={}){const {m=STONE,height=GUARD,open=false,belvedere=false}=opt;
    if(!open){line(0,span,y,y+height,.16,m,RAIL);return;}
    const sill=belvedere?.15:.52;
    line(0,span,y,y+sill,.16,m,RAIL);line(0,span,y+height-.075,y+height,.115,CAP,RAIL);
    for(const s of [.14,span/2,span-.14])line(s-.037,s+.037,y+sill,y+height-.075,.073,CAP,RAIL);
  }
  function floorCell(c){const x=ox+c.x*T,z=oz+c.z*T,y=c.f*H;
    if(c.kind.startsWith('ramp_')||c.kind==='sunken_ramp'||c.kind==='void')return;
    if(c.kind==='sunken'){slab(x,x+T,z,z+T,-H/2,0,CAP);seed(x+T/2,-H/2,z+T/2);return;}
    if(c.kind==='skybridge'){
      const a=1.46,b=T-a;const alongX=c.axis==='x';
      slab(alongX?x:x+a,alongX?x+T:x+b,alongX?z+a:z,alongX?z+b:z+T,y,c.f,PAVING,BRIDGE);
      for(const u of [a+.03,b-.03]){const l=(s,e,h,H1,t,m,se)=>alongX?block(x+s,x+e,h,H1,z+u-t/2,z+u+t/2,m,se):block(x+u-t/2,x+u+t/2,h,H1,z+s,z+e,m,se);guard(l,y,T,{open:true,m:CAP});}
      seed(x+T/2,y,z+T/2);return;
    }
    if(c.kind==='lightwell'){
      // Offset, daylight-transmitting puncture; a 2.85m-wide clear path remains on two sides.
      const a=.48,b=1.72;slab(x,x+a,z,z+T,y,c.f);slab(x+b,x+T,z,z+T,y,c.f);slab(x+a,x+b,z,z+a,y,c.f);slab(x+a,x+b,z+b,z+T,y,c.f);
      block(x+a-.07,x+a+.07,y,y+GUARD,z+a,z+b,CAP,RAIL);block(x+b-.07,x+b+.07,y,y+GUARD,z+a,z+b,CAP,RAIL);
      block(x+a,x+b,y,y+GUARD,z+a-.07,z+a+.07,CAP,RAIL);block(x+a,x+b,y,y+GUARD,z+b-.07,z+b+.07,CAP,RAIL);
    }else slab(x,x+T,z,z+T,y,c.f);
    seed(x+T/2,y,z+T/2);
  }
  for(const c of w.cells)floorCell(c);
  for(const c of w.cells){const x=ox+c.x*T,z=oz+c.z*T,y=c.f*H;
    for(let d=0;d<4;d++){
      const b=at(c.x+dirs[d][0],c.z+dirs[d][1],c.f);if(b&&d>=2)continue;
      // Every inter-chunk envelope supplies one visible inner skin and exactly half
      // its thickness. The join plane is not emitted. Thus either chunk works alone.
      const seam=!b&&w.unbounded,t=c.sockets[d],l=edge(c,d,seam);
      if(t==='SOLID'){
        l(0,T,y,y+H-SLAB,seam?WALL_T/2:WALL_T,STONE,WALL,{merge:true});
      }else if(t==='ARCH'){
        // Deep corbel portal: three receding shoulders carry the lintel without a fake texture.
        for(const [a,b] of [[0,.45],[T-.45,T]])l(a,b,y,y+H-SLAB,.47,STONE,PILLAR);
        for(const [a,b] of [[.45,.65],[T-.65,T-.45]])l(a,b,y+2.55,y+H-SLAB,.44,STONE,BEAM);
        for(const [a,b] of [[.65,.91],[T-.91,T-.65]])l(a,b,y+2.81,y+H-SLAB,.41,STONE,BEAM);
        l(.91,T-.91,y+3.09,y+H-SLAB,.39,STONE,BEAM);
      }else if(t==='COLONNADE'){
        for(const a of [.28,T-.28])l(a-.19,a+.19,y,y+H-.52,.46,STONE,PILLAR);
        l(0,T,y+H-.52,y+H-SLAB,.52,STONE,BEAM);
      }else if(t==='PARAPET'){
        const hs=[c,b].filter(Boolean),normalFloor=hs.find(t=>!t.ramp&&!['void','skybridge','sunken'].includes(t.kind));
        if(normalFloor){const belvedere=normalFloor.kind==='belvedere';guard(l,y,T,{open:belvedere||normalFloor.f>0&&(normalFloor.x+normalFloor.z)%3!==0,belvedere});}
        if(hs.some(c=>c.kind==='sunken'))l(0,T,-H/2,y,.19,STONE,WALL);
      }else if(t==='BRIDGE'&&b&&(c.kind==='skybridge')!==(b.kind==='skybridge')){
        // The narrow bridge opens only onto its real width, not a five-metre hole.
        l(0,1.43,y,y+GUARD,.16,STONE,RAIL);l(T-1.43,T,y,y+GUARD,.16,STONE,RAIL);
      }
    }
    // Roofs are emitted only at the top interface. Each lower storey sees the underside
    // of the actual slab above, including the openings cut by the wave.
    if(c.f===floors-1&&c.zone!=='court'){
      const Y=floors*H;
      if(c.sockets[4]==='SLAB')block(x,x+T,Y-SLAB,Y,z,z+T,STONE,CEILING,{merge:true});
      else {block(x,x+T,Y-SLAB,Y,z,z+.43,STONE,CEILING,{merge:true});block(x,x+T,Y-SLAB,Y,z+T-.43,z+T,STONE,CEILING,{merge:true});
        for(const dx of [.65,2.52,4.4])block(x+dx-.09,x+dx+.09,Y-.16,Y+.15,z+.43,z+T-.43,CAP,BEAM);}
    }
  }
  function rampGeometry(r){const x=ox+r.x*T,z=oz+r.z*T,alongX=r.axis==='x',len=T*r.length,inset=r.kind==='sunken_ramp'?0:.18;
    const a=alongX?x:x+inset,A=alongX?x+len:x+T-inset,b=alongX?z+inset:z,B=alongX?z+T-inset:z+len;
    const i=id(),s={minX:a,maxX:A,minZ:b,maxZ:B,minY:r.lowY-SLAB,maxY:r.highY,lowY:r.lowY,highY:r.highY,axis:r.axis,sign:r.sign,thickness:SLAB,walkable:true,semantic:RAMP,instanceId:i,floor:r.f};ramps.push(s);walkables.push(s);
    const h=(x,z)=>{let t=alongX?(x-a)/(A-a):(z-b)/(B-b);return r.lowY+(r.sign>0?t:1-t)*(r.highY-r.lowY);};
    const top=[p(a,h(a,b),b),p(a,h(a,B),B),p(A,h(A,B),B),p(A,h(A,b),b)],bottom=top.map(([x,y,z])=>p(x,y-SLAB,z));face(top,PAVING,RAMP,i);face([...bottom].reverse(),STONE,CEILING,i);
    for(let j=0;j<4;j++){let k=(j+1)%4;face([bottom[j],bottom[k],top[k],top[j]],CAP,BEAM,i);}
    for(let k=0;k<=8;k++){const t=k/8,X=alongX?a+t*(A-a):(a+A)/2,Z=alongX?(b+B)/2:b+t*(B-b);seed(X,h(X,Z),Z);}
    // A continuous inclined shoe and handrail are cut from the same analytic prism as
    // the floor. No floating stair-stepped fragments, and LOS retains the sloped underside.
    for(const side of [0,1]){
      const X=side?A-.08:a+.08,Z=side?B-.08:b+.08;
      function inclined(wide,lo,hi,m){const x0=alongX?a:X-wide/2,x1=alongX?A:X+wide/2,z0=alongX?Z-wide/2:b,z1=alongX?Z+wide/2:B;
        const top=[p(x0,h(x0,z0)+hi,z0),p(x0,h(x0,z1)+hi,z1),p(x1,h(x1,z1)+hi,z1),p(x1,h(x1,z0)+hi,z0)];
        const base=top.map(([x,y,z])=>p(x,y-hi+lo,z)),i=id();face(top,m,RAIL,i);face([...base].reverse(),m,RAIL,i);
        for(let j=0;j<4;j++){const k=(j+1)%4;face([base[j],base[k],top[k],top[j]],m,RAIL,i);}
        ramps.push({...s,minX:x0,maxX:x1,minZ:z0,maxZ:z1,minY:r.lowY+lo,maxY:r.highY+hi,lowY:r.lowY+hi,highY:r.highY+hi,thickness:hi-lo,walkable:false,semantic:RAIL,instanceId:i});
      }
      inclined(.15,-.10,.47,STONE);inclined(.105,.95,GUARD,CAP);
      for(let k=0;k<=r.length*3;k++){
        const t=clamp(k/(r.length*3),.015,.985),cx=alongX?a+t*(A-a):X,cz=alongX?Z:b+t*(B-b),Y=h(cx,cz);
        block(cx-.039,cx+.039,Y+.45,Y+.975,cz-.039,cz+.039,CAP,RAIL);
      }
    }
  }
  for(const r of w.ramps)rampGeometry(r);
  const {x0,x1,z0,z1}=w.court;
  // Tall order of piers ties the entire section together. Raised roof blades draw a comb
  // of real shadows; the forum remains open to the sky rather than roofed with a decal.
  for(const gx of [x0,x1+1])for(let gz=z0;gz<=z1+1;gz+=2)post(ox+gx*T,oz+gz*T,0,floors*H,.68);
  for(let gx=x0;gx<=x1;gx++){
    const x=ox+gx*T,z=oz+z0*T,Y=floors*H;
    block(x,x+T,Y-.42,Y+.12,z-.56,z+1.12,STONE,BEAM,{merge:true});
    // A broad rooftop lantern with deeply recessed ribbons of daylight; no loose fins.
    if(gx>x0&&gx<x1){block(x,x+T,Y+.12,Y+.37,z-.43,z-.04,STONE,WALL);block(x,x+T,Y+.79,Y+1.04,z-.43,z-.04,STONE,BEAM);
      block(x,x+1.07,Y+.37,Y+.79,z-.43,z-.04,STONE,PILLAR);block(x+T-.38,x+T,Y+.37,Y+.79,z-.43,z-.04,STONE,PILLAR);}
  }
  // A single cast-in-place brise-soleil fronts the far gallery. Its feet straddle a
  // generous portal. Only choose a bay where every storey above is already a void:
  // the screen filters sun without sealing a bridge, an approach ring, or a promenade.
  const farZ=w.composition.m1[1],farX=w.composition.m1[0],north=farZ===z0,west=farX===x0;
  const screenBays=[];
  for(const [alongX,fixed,lo,hi,outward] of [[true,farZ,x0,x1,north?-1:1],[false,farX,z0,z1,west?-1:1]]){
    for(let k=lo+1;k<hi;k++){const x=alongX?k:fixed,z=alongX?fixed:k;
      if(at(x,z,0).kind!=='forum'||Array.from({length:floors-1},(_,i)=>at(x,z,i+1)).some(c=>c.kind!=='void'))continue;
      const neighbour=at(x+(alongX?0:outward),z+(alongX?outward:0),0);if(neighbour.ramp)continue;
      screenBays.push({alongX,x,z,outward,order:(alongX?0:2)+Math.hypot(x-farX,z-farZ)});
    }
  }
  const screen=screenBays.sort((a,b)=>a.order-b.order)[0];
  if(screen){const {alongX,x,z,outward}=screen,yTop=floors*H+.41;
    const q=(alongX?oz+z*T:ox+x*T)+(outward>0?T:0)-outward*.40,t=(alongX?ox+x*T:oz+z*T);
    const stone=(a,b,y,Y,thick=.46)=>alongX?block(t+a,t+b,y,Y,q-thick/2,q+thick/2,STONE,WALL):block(q-thick/2,q+thick/2,y,Y,t+a,t+b,STONE,WALL);
    stone(.15,.83,0,2.77);stone(4.21,4.85,0,2.77);stone(.15,4.85,2.77,3.31);
    // Asymmetrical, metre-deep reveals produce real alternating bands of direct light.
    stone(.15,1.53,3.31,yTop-.48,.55);stone(1.86,2.23,3.31,yTop-.48,.7);stone(2.95,3.35,3.31,yTop-.48,.64);stone(4.17,4.85,3.31,yTop-.48,.54);
    stone(.15,4.85,yTop-.48,yTop,.72);
  }
  // Elevated crossing carries one central downstand rather than a floating bare plane.
  for(const b of w.bridgeLines){const y=b.f*H-SLAB,alongX=b.axis==='x';
    block(ox+(alongX?x0*T:(b.line+.5)*T-.16),ox+(alongX?(x1+1)*T:(b.line+.5)*T+.16),y-.26,y,oz+(alongX?(b.line+.5)*T-.16:z0*T),oz+(alongX?(b.line+.5)*T+.16:(z1+1)*T),CAP,BEAM);}

  const {home:[hx,hz],m1:[tx,tz],m2:[mx,mz,mf],awayZ}=w.composition;
  const intended=center(ox+(hx+.5)*T,0,oz+(hz+.5)*T);
  const target1=center(ox+(tx+.5)*T+Math.sign(hx-tx)*.64,H,oz+(tz+.5)*T+awayZ*.70),target2=center(ox+(mx+.5)*T,mf*H,oz+(mz+.5)*T);
  // Select an architectural view with real, unoccluded rays to the raised digit, not
  // just the centroid of the chunk. The gate is built at the chosen site afterwards.
  const physical={collision:{boxes,ramps},walkables},origin=w.chunkX===0&&w.chunkZ===0;
  let foreground=intended,score=-Infinity;
  if(origin)for(const c of w.cells)if(c.f===0&&c.kind==='forum')for(const [dx,dz] of [[0,0],[-.56,.60],[.56,-.60]]){
    const a=center(ox+(c.x+.5)*T+dx,0,oz+(c.z+.5)*T+dz),vx=target1.x-a.x,vz=target1.z-a.z,dist=Math.hypot(vx,vz);
    if(dist<8||Math.abs(vz)/dist<.34)continue;
    const eye=center(a.x+.88*vx/dist,1.56,a.z+.88*vz/dist);if(!canStand(physical,{...eye,y:0}))continue;
    let visible=0;for(const h of [.99,1.35,1.68,2.01])if(!raycast(physical,eye,center(target1.x,target1.y+h,target1.z-.32*Math.sign(vz))))visible++;
    const merit=visible*12+Math.abs(vz)/dist*2-Math.abs(dist-21)*.11-Math.hypot(a.x-intended.x,a.z-intended.z)*.07;
    if(merit>score){score=merit;foreground=a;}
  }
  const yaw=Math.atan2(target1.x-foreground.x,foreground.z-target1.z)*180/Math.PI;
  const home={...foreground,yaw,pitch:6,id:'S',instanceId:id(),radius:1.4,color:'cyan'};
  const monoliths=[];
  // Draw flat rings as annuli, never as discs which could masquerade as goals in LOS.
  function ring(x,y,z,r,thick,m,instanceId){const n=48;for(let k=0;k<n;k++){const a=2*Math.PI*k/n,b=2*Math.PI*(k+1)/n,pt=(a,r)=>p(x+r*Math.cos(a),y,z+r*Math.sin(a));face([pt(b,r),pt(a,r),pt(a,r-thick),pt(b,r-thick)],m,MARKER,instanceId);}}
  const digits={'1':['010','110','010','010','111'],'2':['111','001','111','100','111'],'S':['111','100','111','001','111']};
  function glyph(x,y,z,char,scale,instanceId,m,semantic,double=false){const rows=digits[char];
    for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(rows[r][c]==='1'){
      const X=x+(c-1.5)*scale,Y=y+(4-r)*scale;
      block(X,X+scale,Y,Y+scale,z-.023,z+.023,m,semantic,{id:instanceId});
      if(double){const B=x+(.5-c)*scale;block(B,B+scale,Y,Y+scale,z-.631,z-.585,m,semantic,{id:instanceId});}
    }}
  if(origin){
    [target1,target2].forEach((a,k)=>{
      const instanceId=id(),x=a.x,y=a.y,z=a.z,num=String(k+1),target={...a,id:`M${k+1}`,number:k+1,instanceId,radius:1.4,yaw:0,pitch:0,color:'orange',body:center(x,y+1.1,z)};monoliths.push(target);
      block(x-.35,x+.35,y,y+2.2,z-.30,z+.30,CARBON,MONOLITH,{id:instanceId});
      block(x-.371,x+.371,y+1.96,y+2.047,z-.32,z+.32,EMBER,MONOLITH,{id:instanceId});
      glyph(x,y+.97,z+.314,num,.186,instanceId,CHALK,MONOLITH,true);
      ring(a.x,y+.012,a.z,1.4,.064,EMBER,instanceId);seed(a.x,y,a.z);
      lights.push({...center(x,y+1.98,z),color:[1,.22,.06],radius:3.5,intensity:.65});
    });
    const x=home.x,z=home.z,y=0,i=home.instanceId;
    for(const side of [-1,1]){const X=x+side*1.12;block(X-.12,X+.12,y,y+2.78,z-.15,z+.15,CAP,MARKER,{id:i});block(X-.055,X+.055,y+.02,y+2.78,z-.169,z-.143,ICE,MARKER,{id:i});}
    block(x-1.24,x+1.24,y+2.78,y+3.17,z-.15,z+.15,CAP,MARKER,{id:i});
    block(x-1.21,x+1.21,y+2.78,y+2.82,z-.169,z-.143,ICE,MARKER,{id:i});
    block(x-.37,x+.37,y+2.72,y+3.49,z-.19,z+.19,CARBON,MARKER,{id:i});
    glyph(x,y+2.77,z+.204,'S',.13,i,ICE,MARKER);
    // Rear inscription is mirrored in model coordinates to read correctly from the north.
    for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(digits.S[r][c]==='1'){
      const X=x+(.5-c)*.13,Y=y+2.77+(4-r)*.13;block(X,X+.13,Y,Y+.13,z-.227,z-.181,ICE,MARKER,{id:i});}
    home.body=center(x,y+3.10,z);
    ring(x,y+.012,home.z,1.4,.04,ICE,i);lights.push({...center(x,2.8,z),color:[.42,.93,1],radius:3,intensity:.5});
  }
  const spawn={...home,x:home.x+.88*Math.sin(yaw*Math.PI/180),z:home.z-.88*Math.cos(yaw*Math.PI/180)};
  const mesh=bake(exposedFaces(faces,[ox,0,oz]),boxes,ramps,bounds),stats={...world.stats,vertices:mesh.ao.length,triangles:mesh.indices.length/3,aoVoxelSize:.5,aoRays:9};
  return {world,mesh,geometry:mesh,bounds,spawn,home,monoliths,landmarks:origin?[home,...monoliths]:[],lights,colliders:boxes,collision:{boxes,ramps},walkables,navSeeds,floorHeight:H,stats};
}

import {UNIT, FLOOR_H} from './wfc3d.js';

// All coordinates are world metres. The pose is the centre of the feet, not the eye.
export const PLAYER_RADIUS = .28, PLAYER_HEIGHT = 1.70, EYE_HEIGHT = 1.56, MAX_SUBSTEP = .05;
const EPS = 1e-8, SKIN = 1e-5, JOIN = .002, BUCKET = UNIT;
const cache = new WeakMap();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const finitePoint = p => [p?.x, p?.y, p?.z].every(Number.isFinite);
const ramp = s => Number.isFinite(s.highY) && Number.isFinite(s.lowY);
const tops = s => ramp(s) ? s.highY : s.y ?? s.maxY;
const slope = s => s.sign * (s.highY - s.lowY) / (s.axis === 'x' ? s.maxX - s.minX : s.maxZ - s.minZ);
const inside = (s,x,z) => x >= s.minX-EPS && x <= s.maxX+EPS && z >= s.minZ-EPS && z <= s.maxZ+EPS;
export function surfaceHeight(s,x,z) {
  if (!ramp(s)) return tops(s);
  return (s.sign > 0 ? s.lowY : s.highY) + slope(s) * (s.axis === 'x' ? x-s.minX : z-s.minZ);
}
function foot(x,y,z,s) {
  const floor = (ramp(s) ? Math.round(y/FLOOR_H) : s.floor ?? Math.round(y/FLOOR_H)) || 0;
  // At an unloaded seam the supporting piece still belongs to the loaded chunk.
  const gx=Math.floor(clamp(x,s.minX+EPS,s.maxX-EPS)/UNIT),gz=Math.floor(clamp(z,s.minZ+EPS,s.maxZ-EPS)/UNIT);
  return {x,y,z,floor,cellId:`${gx},${floor},${gz}`};
}
function add(index,s) {
  for(let i=Math.floor((s.minX-EPS)/BUCKET);i<=Math.floor((s.maxX+EPS)/BUCKET);i++) for(let j=Math.floor((s.minZ-EPS)/BUCKET);j<=Math.floor((s.maxZ+EPS)/BUCKET);j++) {
    const k=`${i},${j}`;
    if (!index.has(k)) index.set(k,[]);
    index.get(k).push(s);
  }
}
function lookup(index,x0,z0,x1,z1,pad=0) {
  const a=Math.floor((Math.min(x0,x1)-pad)/BUCKET), b=Math.floor((Math.max(x0,x1)+pad)/BUCKET);
  const c=Math.floor((Math.min(z0,z1)-pad)/BUCKET), d=Math.floor((Math.max(z0,z1)+pad)/BUCKET);
  if(a===b && c===d) return index.get(`${a},${c}`)??[];
  const items=new Set();
  for(let i=a;i<=b;i++) for(let j=c;j<=d;j++) for(const s of index.get(`${i},${j}`)??[]) items.add(s);
  return items;
}
// Scene inputs (including arrays of loaded chunks) are immutable. Replacing the array
// on a stream update gives the solver, visibility and navigation the same new geometry.
export function spatialIndex(scene) {
  if (cache.has(scene)) return cache.get(scene);
  const solids=new Map(), walks=new Map(), rayBins=new Map(), surfaces=[], scenes=Array.isArray(scene)?scene:[scene];
  const bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,minY:Infinity,maxY:-Infinity};
  for(const s of scenes) {
    for(const shape of [...s.collision.boxes,...s.collision.ramps]) {
      add(solids,shape);
      bounds.minX=Math.min(bounds.minX,shape.minX);bounds.maxX=Math.max(bounds.maxX,shape.maxX);
      bounds.minZ=Math.min(bounds.minZ,shape.minZ);bounds.maxZ=Math.max(bounds.maxZ,shape.maxZ);
      bounds.minY=Math.min(bounds.minY,shape.minY??shape.lowY);bounds.maxY=Math.max(bounds.maxY,tops(shape));
      for(let x=Math.floor((shape.minX-EPS)/BUCKET);x<=Math.floor((shape.maxX+EPS)/BUCKET);x++)
        for(let z=Math.floor((shape.minZ-EPS)/BUCKET);z<=Math.floor((shape.maxZ+EPS)/BUCKET);z++)
          for(let y=Math.floor(((shape.minY??shape.lowY)-EPS)/FLOOR_H);y<=Math.floor((tops(shape)+EPS)/FLOOR_H);y++) {
            const k=`${x},${y},${z}`; if(!rayBins.has(k)) rayBins.set(k,[]);rayBins.get(k).push(shape);
          }
    }
    for(const shape of s.walkables) { add(walks,shape); surfaces.push(shape); }
  }
  const index={solids,walks,rayBins,surfaces,bounds}; cache.set(scene,index); return index;
}
export function supportAt(scene,x,z,y) {
  if(![x,y,z].every(Number.isFinite)) return null;
  let nearest=null, gap=Infinity;
  for(const s of lookup(spatialIndex(scene).walks,x,z,x,z)) if(inside(s,x,z)) {
    const h=surfaceHeight(s,x,z), d=Math.abs(y-h);
    if(d<gap) {gap=d; nearest=foot(x,h,z,s);}
  }
  return gap<.15 ? nearest : null;
}
const planeCache=new WeakMap();
function planes(s) {
  const cached=planeCache.get(s);if(cached) return cached;
  const p=[[1,0,0,s.maxX],[-1,0,0,-s.minX],[0,0,1,s.maxZ],[0,0,-1,-s.minZ]];
  if(!ramp(s)) p.push([0,1,0,s.maxY],[0,-1,0,-s.minY]);
  else {
    const sx=s.axis==='x'?slope(s):0, sz=s.axis==='z'?slope(s):0, intercept=surfaceHeight(s,0,0);
    p.push([-sx,1,-sz,intercept],Number.isFinite(s.thickness)?[sx,-1,sz,s.thickness-intercept]:[0,-1,0,-(s.minY??s.lowY)]);
  }
  for(const a of p) a.push(Math.hypot(a[0],a[1],a[2]));
  planeCache.set(s,p);return p;
}
// Clip a segment to the actual six half-spaces, including the inclined underside.
function clip(from,dx,dy,dz,s,capsule=false) {
  let enter=-Infinity, exit=Infinity, en=null, ex=null;
  for(const [x,y,z,b,norm] of planes(s)) {
    const offset=capsule ? PLAYER_RADIUS*norm - y*(y>=0?PLAYER_RADIUS:PLAYER_HEIGHT-PLAYER_RADIUS) : 0;
    const dist=b+offset-x*from.x-y*from.y-z*from.z, v=x*dx+y*dy+z*dz;
    if(Math.abs(v)<EPS) {if(dist < -EPS) return null; continue;}
    const t=dist/v;
    if(v<0 && t>enter) {enter=t; en={x:x/norm,y:y/norm,z:z/norm};}
    if(v>0 && t<exit) {exit=t; ex={x:x/norm,y:y/norm,z:z/norm};}
    if(exit<enter-EPS) return null;
  }
  return exit>=-EPS && enter<=1+EPS ? {enter,exit,en,ex} : null;
}
export function raycast(scene,from,to) {
  if(!finitePoint(from)||!finitePoint(to)) return null;
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,len=Math.hypot(dx,dy,dz);
  if(len<EPS) return null;
  let best=null;
  const {x:ox,y:oy,z:oz}=from, ix=1/dx,iy=1/dy,iz=1/dz;
  const visit=s=>{
    let t,normal;
    if(!ramp(s)) {
      // Most solids are boxes. Resolve cheap scalar slabs before allocating hit data.
      if(!dx&&(ox<s.minX||ox>s.maxX)||!dy&&(oy<s.minY||oy>s.maxY)||!dz&&(oz<s.minZ||oz>s.maxZ)) return;
      const x0=dx?((dx>0?s.minX:s.maxX)-ox)*ix:-Infinity,x1=dx?((dx>0?s.maxX:s.minX)-ox)*ix:Infinity;
      const y0=dy?((dy>0?s.minY:s.maxY)-oy)*iy:-Infinity,y1=dy?((dy>0?s.maxY:s.minY)-oy)*iy:Infinity;
      const z0=dz?((dz>0?s.minZ:s.maxZ)-oz)*iz:-Infinity,z1=dz?((dz>0?s.maxZ:s.minZ)-oz)*iz:Infinity;
      const enter=Math.max(x0,y0,z0),exit=Math.min(x1,y1,z1);if(enter>exit+EPS||exit<0) return;
      const outside=enter>=-EPS;t=outside?Math.max(0,enter):exit;
      if(t>1+EPS||best&&t>best.t+EPS||!outside&&t<=EPS) return;
      const v=outside?enter:exit,axis=v===(outside?x0:x1)?'x':v===(outside?y0:y1)?'y':'z';
      normal={x:0,y:0,z:0};normal[axis]=(outside?-1:1)*Math.sign(axis==='x'?dx:axis==='y'?dy:dz);
    } else {
      const i=clip(from,dx,dy,dz,s);if(!i) return;
      const outside=i.enter>=-EPS;t=Math.max(0,outside?i.enter:i.exit);normal=outside?i.en:i.ex;
      if(t>1+EPS||!outside&&t<=EPS) return;
    }
    if(best&&(t>best.t+EPS||Math.abs(t-best.t)<=EPS&&(s.instanceId??0)>=(best.instanceId??0))) return;
    const point={x:ox+t*dx,y:oy+t*dy,z:oz+t*dz};
    best={t,point,distance:t*len,normal,instanceId:s.instanceId??null,semantic:s.semantic??s.kind,cellId:s.cellId??foot(point.x,point.y,point.z,s).cellId};
  };
  // Amanatides–Woo traversal. Small geometry is tested once; stop as soon as the
  // next voxel starts beyond our nearest hit. No AABB-sized scan for diagonal rays.
  const {rayBins,bounds}=spatialIndex(scene),seen=new Set();
  if(!rayBins.size) return null;
  let first=0,limit=1;
  for(const [o,d,l,h] of [[ox,dx,bounds.minX,bounds.maxX],[oy,dy,bounds.minY,bounds.maxY],[oz,dz,bounds.minZ,bounds.maxZ]]) {
    if(!d){if(o<l-EPS||o>h+EPS) return null;continue;}
    const a=(l-o)/d,b=(h-o)/d;first=Math.max(first,Math.min(a,b));limit=Math.min(limit,Math.max(a,b));
    if(first>limit+EPS) return null;
  }
  let x=Math.floor((ox+dx*first)/BUCKET), y=Math.floor((oy+dy*first)/FLOOR_H), z=Math.floor((oz+dz*first)/BUCKET);
  const sx=Math.sign(dx),sy=Math.sign(dy),sz=Math.sign(dz);
  const tx=sx?Math.abs(BUCKET/dx):Infinity,ty=sy?Math.abs(FLOOR_H/dy):Infinity,tz=sz?Math.abs(BUCKET/dz):Infinity;
  let nx=sx?((x+(sx>0?1:0))*BUCKET-from.x)/dx:Infinity;
  let ny=sy?((y+(sy>0?1:0))*FLOOR_H-from.y)/dy:Infinity;
  let nz=sz?((z+(sz>0?1:0))*BUCKET-from.z)/dz:Infinity;
  for(;;) {
    const bin=rayBins.get(`${x},${y},${z}`);
    if(bin) for(const s of bin) if(!seen.has(s)) {seen.add(s);visit(s);}
    const next=Math.min(nx,ny,nz);if(next>limit+EPS || best && next>best.t+EPS) break;
    if(nx===next){x+=sx;nx+=tx;}if(ny===next){y+=sy;ny+=ty;}if(nz===next){z+=sz;nz+=tz;}
  }
  return best;
}
export function lineOfSight(scene,from,to) {const h=raycast(scene,from,to);return !h||h.t>=1-EPS;}

// A vertical capsule against an AABB: distance between the moving spine and the box
// is a piecewise quadratic. Solve its first inward crossing, including rounded ends
// and corners. A short ray or endpoint overlap check would tunnel through thin rails.
function sweepBox(p,dx,dy,dz,s) {
  const r=PLAYER_RADIUS;
  const lo=[s.minX,s.minY-PLAYER_HEIGHT+r,s.minZ], hi=[s.maxX,s.maxY-r,s.maxZ];
  const pos=[p.x,p.y,p.z], v=[dx,dy,dz], cuts=[0,1];
  for(let i=0;i<3;i++) if(Math.abs(v[i])>EPS) for(const b of [lo[i],hi[i]]) {const t=(b-pos[i])/v[i];if(t>0&&t<1) cuts.push(t);}
  cuts.sort((a,b)=>a-b);
  for(let j=1;j<cuts.length;j++) {
    const a=cuts[j-1],b=cuts[j]; if(b-a<EPS) continue;
    const mid=(a+b)/2,c=[0,0,0],d=[0,0,0]; let A=0,B=0,C=-r*r;
    for(let i=0;i<3;i++) {
      const val=pos[i]+v[i]*mid, bound=val<lo[i]?lo[i]:val>hi[i]?hi[i]:null;
      if(bound===null) continue;
      c[i]=pos[i]-bound; d[i]=v[i]; A+=d[i]*d[i]; B+=2*c[i]*d[i]; C+=c[i]*c[i];
    }
    if(A<EPS*EPS) continue;
    const disc=B*B-4*A*C;
    if(disc<=EPS*EPS) continue;
    const t=Math.max(a,(-B-Math.sqrt(disc))/(2*A));
    if(t>b+EPS || t>(-B+Math.sqrt(disc))/(2*A)+EPS || 2*A*t+B>=-EPS*EPS) continue;
    const n=c.map((u,i)=>u+d[i]*t), len=Math.hypot(...n);
    if(len>EPS) return {t:clamp(t,0,1),normal:{x:n[0]/len,y:n[1]/len,z:n[2]/len},shape:s};
  }
  return null;
}
// Extrude the ramp by the capsule's vertical spine. Its cross-section is a
// convex quadrilateral in (incline axis, y); the other horizontal coordinate
// is an independent interval. The squared distance to this prism is convex.
const sectionCache=new WeakMap();
function prismGap(s,x,y,z) {
  const alongX=s.axis==='x',u=alongX?x:z,v=alongX?z:x;
  let vertices=sectionCache.get(s);
  if(!vertices) {
    const u0=alongX?s.minX:s.minZ,u1=alongX?s.maxX:s.maxZ;
    const h0=s.sign>0?s.lowY:s.highY,h1=s.sign>0?s.highY:s.lowY;
    const b0=s.thickness==null?s.minY??s.lowY:h0-s.thickness,b1=s.thickness==null?s.minY??s.lowY:h1-s.thickness;
    vertices=[[u0,b0-PLAYER_HEIGHT+PLAYER_RADIUS],[u1,b1-PLAYER_HEIGHT+PLAYER_RADIUS],[u1,h1-PLAYER_RADIUS],[u0,h0-PLAYER_RADIUS]];
    sectionCache.set(s,vertices);
  }
  let inSection=true,du=0,dy=0,min=Infinity;
  for(let i=0;i<4;i++) {
    const a=vertices[i],b=vertices[(i+1)%4],eu=b[0]-a[0],ey=b[1]-a[1],au=u-a[0],ay=y-a[1];
    if(eu*ay-ey*au<0) inSection=false;
    const t=clamp((au*eu+ay*ey)/(eu*eu+ey*ey),0,1),hu=au-t*eu,hy=ay-t*ey,d=hu*hu+hy*hy;
    if(d<min){min=d;du=hu;dy=hy;}
  }
  if(inSection){du=0;dy=0;min=0;}
  const dv=v-clamp(v,alongX?s.minZ:s.minX,alongX?s.maxZ:s.maxX);
  return {d:min+dv*dv,x:alongX?du:dv,y:dy,z:alongX?dv:du};
}
function sweepRamp(p,dx,dy,dz,s) {
  const c=clip(p,dx,dy,dz,s,true);if(!c) return null;
  const left=Math.max(0,c.enter),right=Math.min(1,c.exit),r2=PLAYER_RADIUS**2;
  if(left>right) return null;
  const gap=t=>prismGap(s,p.x+t*dx,p.y+t*dy,p.z+t*dz);
  let t=left,n=gap(t);
  if(n.d>r2+EPS*EPS) {
    // Half-space dilation is exact on faces, conservative at a bevel. Only
    // those rare candidates need the convex minimum and first contact search.
    let lo=left,hi=right;
    for(let i=0;i<34;i++){const a=(2*lo+hi)/3,b=(lo+2*hi)/3;if(gap(a).d<gap(b).d) hi=b;else lo=a;}
    let end=(lo+hi)/2;if(gap(end).d>=r2-EPS*EPS) return null;
    let start=left;for(let i=0;i<30;i++){const mid=(start+end)/2;if(gap(mid).d>r2) start=mid;else end=mid;}
    t=end;n=gap(t);
  }
  const l=Math.sqrt(n.d);if(l<EPS || dx*n.x+dy*n.y+dz*n.z>=-EPS*EPS) return null;
  return {t,normal:{x:n.x/l,y:n.y/l,z:n.z/l},shape:s};
}
function supportedContact(s,support,p,q) {
  // At a convex ramp/landing seam the player's rounded sole straddles both
  // pieces. Exempt the joined supporting surfaces, never a slab above this floor.
  if(!support || s===support) return s===support;
  if(s.walkable===false || !ramp(s) && !ramp(support)) return false;
  for(const a of [p,q]) {
    const x=clamp(a.x,s.minX,s.maxX), z=clamp(a.z,s.minZ,s.maxZ);
    if(Math.hypot(a.x-x,a.z-z)>PLAYER_RADIUS+EPS) continue;
    if(Math.abs(surfaceHeight(s,x,z)-surfaceHeight(support,x,z))<JOIN &&
       Math.abs(surfaceHeight(s,x,z)-a.y)<PLAYER_RADIUS+.015) return true;
  }
  return false;
}
function contact(p,q,support,solids) {
  const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z,r=PLAYER_RADIUS;
  let best=null;
  function visit(s) {
    if(s.maxX+r<Math.min(p.x,q.x)||s.minX-r>Math.max(p.x,q.x)||s.maxZ+r<Math.min(p.z,q.z)||s.minZ-r>Math.max(p.z,q.z)||
       tops(s)<=Math.min(p.y,q.y)+EPS || s.minY>=Math.max(p.y,q.y)+PLAYER_HEIGHT-EPS || supportedContact(s,support,p,q)) return;
    const hit=ramp(s)?sweepRamp(p,dx,dy,dz,s):sweepBox(p,dx,dy,dz,s);
    if(hit && (!best || hit.t<best.t)) best=hit;
  }
  for(const s of solids) visit(s);
  return best;
}
function span(s,p,dx,dz) {
  let lo=0, hi=1;
  for(const [v,d,a,b] of [[p.x,dx,s.minX,s.maxX],[p.z,dz,s.minZ,s.maxZ]]) {
    if(Math.abs(d)<EPS) {if(v<a-EPS || v>b+EPS) return null; continue;}
    let t=(a-v)/d,u=(b-v)/d;
    if(t>u) [t,u]=[u,t]; lo=Math.max(lo,t);hi=Math.min(hi,u);
  }
  return hi-lo>EPS ? [lo,hi] : null;
}
function ledgeNormal(last,p,dx,dz,len) {
  if(last) {
    if(dx>EPS&&Math.abs(p.x-last.maxX)<JOIN) return {x:-1,y:0,z:0};
    if(dx<-EPS&&Math.abs(p.x-last.minX)<JOIN) return {x:1,y:0,z:0};
    if(dz>EPS&&Math.abs(p.z-last.maxZ)<JOIN) return {x:0,y:0,z:-1};
    if(dz<-EPS&&Math.abs(p.z-last.minZ)<JOIN) return {x:0,y:0,z:1};
  }
  return {x:-dx/len,y:0,z:-dz/len};
}
// Both movement and the fine graph use this primitive. Split at every support
// boundary so a narrow void, a thin slab, or a storey directly overhead cannot
// produce a shortcut. Each piece lies on one plane: its Euclidean length is exact.
function traverse(index,p,x,z,emit) {
  const dx=x-p.x,dz=z-p.z,len=Math.hypot(dx,dz);
  if(len<EPS) return {pose:p,length:0,fraction:1};
  const spans=[], cuts=[0,1];
  for(const s of lookup(index.walks,p.x,p.z,x,z)) {
    const range=span(s,p,dx,dz); if(!range) continue;
    spans.push([s,...range]); if(range[0]>EPS) cuts.push(range[0]); if(range[1]<1-EPS) cuts.push(range[1]);
  }
  cuts.sort((a,b)=>a-b);
  const solids=lookup(index.solids,p.x,p.z,x,z,PLAYER_RADIUS);
  let a=p,length=0,last=null;
  for(let i=1;i<cuts.length;i++) {
    const t=cuts[i-1],u=cuts[i]; if(u-t<=EPS) continue;
    const endX=p.x+u*dx,endZ=p.z+u*dz; let support=null,h=-Infinity;
    for(const [s,lo,hi] of spans) if(t>=lo-EPS && u<=hi+EPS && Math.abs(surfaceHeight(s,a.x,a.z)-a.y)<=JOIN) {
      const endY=surfaceHeight(s,endX,endZ); if(endY>h) {support=s;h=endY;}
    }
    if(!support) {
      if(!last) for(const s of lookup(index.walks,a.x,a.z,a.x,a.z)) if(inside(s,a.x,a.z)&&Math.abs(surfaceHeight(s,a.x,a.z)-a.y)<JOIN){last=s;break;}
      return {pose:a,length,fraction:t,normal:ledgeNormal(last,a,dx,dz,len)};
    }
    let b=foot(endX,h,endZ,support);
    const hit=contact(a,b,support,solids);
    if(hit) {
      const f=Math.max(0,hit.t-SKIN/((u-t)*len));
      b=foot(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f,a.z+(b.z-a.z)*f,support);
      length+=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
      if(f>EPS && emit?.(b,length)===true) return {pose:b,length,fraction:t+(u-t)*f,stopped:true};
      return {pose:b,length,fraction:t+(u-t)*f,normal:hit.normal,shape:hit.shape};
    }
    length+=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
    if(emit?.(b,length)===true) return {pose:b,length,fraction:u,stopped:true};
    a=b; last=support;
  }
  return {pose:a,length,fraction:1};
}
export function canStand(scene,p) {
  if(!finitePoint(p)) return false;
  const index=spatialIndex(scene),r=PLAYER_RADIUS;
  const support=Array.from(lookup(index.walks,p.x,p.z,p.x,p.z)).find(s=>inside(s,p.x,p.z)&&Math.abs(surfaceHeight(s,p.x,p.z)-p.y)<JOIN);
  if(!support) return false;
  const blocked=s=>{
    if(tops(s)<=p.y+EPS || s.minY>=p.y+PLAYER_HEIGHT-EPS || supportedContact(s,support,p,p)) return false;
    const x=clamp(p.x,s.minX,s.maxX),z=clamp(p.z,s.minZ,s.maxZ),d=(p.x-x)**2+(p.z-z)**2;
    if(d>=r*r-EPS) return false;
    if(ramp(s)) return prismGap(s,p.x,p.y,p.z).d<r*r-EPS;
    const dy=Math.max(0,s.minY-(p.y+PLAYER_HEIGHT-r),(p.y+r)-s.maxY);
    return d+dy*dy<r*r-EPS;
  };
  for(const s of lookup(index.solids,p.x,p.z,p.x,p.z,r)) if(blocked(s)) return false;
  return true;
}
export function walkDistance(scene,a,b,onPlaneEnd) {
  const result=traverse(spatialIndex(scene),a,b.x,b.z,onPlaneEnd);
  return !result.normal && Math.abs(result.pose.y-b.y)<JOIN ? result.length : Infinity;
}
export function move(scene,pose,{distance=0,strafe=0,slide=true,onSample,stopWhen}={}) {
  const yaw=pose.yaw??0,rad=yaw*Math.PI/180;
  if(!finitePoint(pose)||![distance,strafe,yaw].every(Number.isFinite)) throw new TypeError('Expected finite pose and motion');
  let dx=Math.sin(rad)*distance+Math.cos(rad)*strafe,dz=-Math.cos(rad)*distance+Math.sin(rad)*strafe;
  let p=supportAt(scene,pose.x,pose.z,pose.y), travel3d=0,contacts=0;
  const requested=Math.hypot(dx,dz), index=spatialIndex(scene);
  const k={requested_dist:requested,actual_dist:0,collided:!p&&requested>0,collision_normal:null,collision_point:null,floor_changed:false,entered_cells:[]};
  while(p && contacts<6) {
    const len=Math.hypot(dx,dz); if(len<SKIN) break;
    const ratio=Math.min(1,MAX_SUBSTEP/len),sx=dx*ratio,sz=dz*ratio;
    let last=p;
    const result=traverse(index,p,p.x+sx,p.z+sz,(q,length)=>{
      if(q.cellId!==last.cellId) k.entered_cells.push(q.cellId);
      if(q.floor!==last.floor) k.floor_changed=true;
      onSample?.(q,travel3d+length); last=q;
      return stopWhen?.(q,travel3d+length)===true;
    });
    k.actual_dist+=Math.hypot(result.pose.x-p.x,result.pose.z-p.z); travel3d+=result.length;
    p=result.pose; dx-=sx*result.fraction; dz-=sz*result.fraction;
    if(result.stopped) break;
    if(!result.normal) continue;
    let {x:nx,z:nz}=result.normal;
    if(!k.collided) {
      k.collided=true;k.collision_normal=result.normal;
      const s=result.shape;
      if(s) {
        const x=clamp(p.x-nx*PLAYER_RADIUS,s.minX,s.maxX),z=clamp(p.z-nz*PLAYER_RADIUS,s.minZ,s.maxZ);
        const top=surfaceHeight(s,x,z),bottom=ramp(s)&&s.thickness!=null?top-s.thickness:s.minY;
        const ny=result.normal.y,spine=p.y+(ny>EPS?PLAYER_RADIUS:ny<-EPS?PLAYER_HEIGHT-PLAYER_RADIUS:PLAYER_HEIGHT/2);
        k.collision_point={x,y:clamp(spine-ny*PLAYER_RADIUS,bottom,top),z};
      } else k.collision_point={x:p.x,y:p.y,z:p.z};
    }
    if(!slide) break;
    const n=Math.hypot(nx,nz);if(n<EPS) break;
    nx/=n; nz/=n; const inward=dx*nx+dz*nz;if(inward>=-EPS) break;
    dx-=nx*inward; dz-=nz*inward;contacts++;
  }
  return {pose:{...pose,...(p??{}),yaw,pitch:pose.pitch??0},kinematics:k,travel3d};
}

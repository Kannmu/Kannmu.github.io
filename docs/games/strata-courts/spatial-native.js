import { SIZE, WIDTH, cellAt, cellBase, bandBase, cellIndex, coord, tileId } from './world-native-grid.js';
import { modules, ops, primitives, primitiveDistance, distance, recipeXZ, stairTop, clamp } from './sdf-kit.js';
import { KIT_WATER, ARCH_RING, ARCH_SHOULDER } from './kit-catalog.js';
import { WalkingLand, Explorer, RADIUS } from './walking.js';
export { EYE } from './walking.js';
export { Explorer as NativeExplorer };
const chunk=v=>Math.floor(v/SIZE), EPS=.00001;
const offsets=[[0,0],...Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])];
// Collapse an upright segment before dilating by the capsule radius. Do not
// skip a thin diagonal slab between the two hemispheres or count water as stone.
function spineField(op,x,z,lo,hi,w){
  const n=op*8,k=primitives[n+3],cy=primitives[n+1],half=primitives[n+5];
  if(k===0||k===9||k===8||k===3||k===1||k===2||k===14||k===15)return primitiveDistance(op,x,(lo+hi)/2,z,w,(hi-lo)/2);
  const at=y=>primitiveDistance(op,x,clamp(y,lo,hi),z,w);
  if(k===4||k===18){
    const shift=primitives[n+7],top=k===4?stairTop(z,shift):shift+4-z+.80;
    const base=shift+4-z-.42,middle=(Math.min(top,cy+half)+Math.max(base,cy-half))*.5;
    return Math.min(at(middle),at(lo),at(hi));
  }
  const L=clamp(cy-half,lo,hi),H=clamp(cy+half,lo,hi);
  let value=Math.min(at(L),at(H),at(cy));
  if(k===11)return Math.min(value,at(cy-half+.003));
  if(k===13)return Math.min(value,at(cy+half-.055));
  return value;
}
// Match archSpan in WGSL: a semi-infinite vertical slot union a disk.
// Return the untruncated interval to distinguish a ray origin in the hole
// from one precisely on its masonry edge.
function archSpan(x,y,dx,dy,r,inner){
  const vv=dx*dx+dy*dy,rr=r*r,miss=[Infinity,-Infinity];
  if(vv<1e-16){const d=x*x+Math.max(0,y)**2;return d<rr||!inner&&d===rr?[-Infinity,Infinity]:miss;}
  if(inner&&!dx&&Math.abs(x)===r)return miss;
  let l=-Infinity,h=Infinity;
  if(Math.abs(dx)<1e-8){if(Math.abs(x)>r)h=-Infinity;}else{const a=(-r-x)/dx,b=(r-x)/dx;l=Math.min(a,b);h=Math.max(a,b);}
  if(Math.abs(dy)<1e-8){if(y>0)l=Infinity;}else if(dy>0)h=Math.min(h,-y/dy);else l=Math.max(l,-y/dy);
  const det=x*dy-y*dx,disc=rr*vv-det*det;
  if(disc>=0){const t=-(x*dx+y*dy),s=Math.sqrt(disc),a=(t-s)/vv,b=(t+s)/vv;
    if(l>h||l===Infinity||h===-Infinity)return [a,b];l=Math.min(l,a);h=Math.max(h,b);}
  return [l,h];
}
const leaveHole=(t,[l,h])=>t>l&&t<h?h:t;
// Clip the ray directly against each tread, including the inclined soffit.
// A ray 0.1 mm beside a riser must not take millimetre steps for its entire height.
function recipeHit(w,X,Y,Z,dx,dy,dz,limit,skipPiers){
  const [x,z]=recipeXZ(X,Z,w),[sx,sz]=recipeXZ(2+dx,2+dz,w),vx=sx-2,vz=sz-2;
  const id=tileId(w)*4;let best=Infinity;
  for(let n=modules[id],end=n+modules[id+1];n<end;n++){
    const op=ops[n],i=8*op,k=primitives[i+3];if(k===7||skipPiers&&k===3)continue;
    let L=0,H=Math.min(limit,best);const under=(v,d)=>{if(Math.abs(d)<1e-10){if(v>1e-10)H=-Infinity;}else if(d>0)H=Math.min(H,-v/d);else L=Math.max(L,-v/d);};
    const Qx=x-primitives[i],Qy=Y-primitives[i+1],Qz=z-primitives[i+2];
    for(const [q,d,h] of [[Qx,vx,primitives[i+4]],[Qy,dy,primitives[i+5]],[Qz,vz,primitives[i+6]]]){under(q-h,d);under(-q-h,-d);}
    if(H<L-1e-10)continue;
    if(k===0){best=Math.min(best,L);continue;}
    if(k===4||k===18){
      const base=primitives[i+7],slope=Y-base-4+z,d=dy+vz;
      under(-slope-.42,-d);
      if(k===18){under(slope-.80,d);if(L<=H+1e-10)best=Math.min(best,L);continue;}
      if(L>H+1e-10)continue;const l=L,h=H;
      const first=clamp(Math.floor((4-z-vz*l)*6.25),0,24),last=clamp(Math.floor((4-z-vz*h)*6.25),0,24);
      for(let j=Math.min(first,last);j<=Math.max(first,last);j++){
        L=l;H=h;under(4-(j+1)*.16-z,-vz);under(z-4+j*.16,vz);under(Y-base-j/6,dy);
        if(L<=H+1e-10)best=Math.min(best,L);
      }
      continue;
    }
    if(k===1||k===2||k===14||k===15){
      const rib=k>=14,zx=k===2||k===15,r=primitives[i+7],y=Qy-primitives[i+5]+(rib?ARCH_RING:ARCH_SHOULDER)+r;
      const x=zx?Qz:Qx,d=zx?vz:vx;
      if(rib){const [l,h]=archSpan(x,y,d,dy,r+ARCH_RING,false);L=Math.max(l,L);H=Math.min(h,H);}
      const hole=archSpan(x,y,d,dy,r,true);L=leaveHole(L,hole);
      if(!rib&&primitives[i+4]===2&&primitives[i+6]===2)L=leaveHole(leaveHole(L,archSpan(zx?Qx:Qz,y,zx?vx:vz,dy,r,true)),hole);
      if(L<=H)best=Math.min(best,L);continue;
    }
    let t=L;for(let it=0;it<160&&t<=H+1e-10;it++){
      const d=primitiveDistance(op,x+vx*t,Y+dy*t,z+vz*t,w);if(d<=EPS){best=Math.min(best,t);break;}t+=d;
    }
  }return best;
}
export class NativeLand extends WalkingLand {
  install(c){if(!(c.tiles instanceof Uint16Array)||c.tiles.length!==SIZE**3)throw RangeError('Invalid tile volume');return super.install(c);}
  word(x,y,z,detail){const c=this.chunks.get(coord(chunk(x),chunk(z),chunk(y)));return c&&(!detail||c.detail)?c.tiles[cellIndex(x&7,y&7,z&7)]:-1;}
  waterSurface(x,foot,z){
    const i=cellAt(x),j=cellAt(foot+EPS),k=cellAt(z),w=this.word(i,j,k,true),surface=cellBase(j)+KIT_WATER;
    if(w>0&&foot<surface&&distance(w,x-cellBase(i),KIT_WATER-.001,z-cellBase(k),1)<=0)return surface;
  }
  raycast(x,y,z,dx,dy,dz,range,stopAtMissing=false,skipPiers=false){
    const len=Math.hypot(dx,dy,dz);if(!len||!Number.isFinite(range)||range<0)return;
    dx/=len;dy/=len;dz/=len;let t=0;
    const owner=(p,d)=>d<0?Math.ceil(p*.25+.5)-1:cellAt(p);
    let i=owner(x,dx),j=owner(y,dy),k=owner(z,dz);
    for(let hop=0;hop<2048&&t<=range+EPS;hop++){
      const word=this.word(i,j,k,!stopAtMissing);if(word<0)return stopAtMissing?{distance:t,unknown:true}:undefined;
      const x0=cellBase(i),y0=cellBase(j),z0=cellBase(k),
        tx=dx?((dx>0?4:0)+x0-x)/dx:Infinity,ty=dy?((dy>0?4:0)+y0-y)/dy:Infinity,tz=dz?((dz>0?4:0)+z0-z)/dz:Infinity;
      const exit=Math.min(tx,ty,tz),end=Math.min(range,exit);
      if(word){const d=recipeHit(word,x-x0+t*dx,y-y0+t*dy,z-z0+t*dz,dx,dy,dz,end-t,skipPiers);
        if(Number.isFinite(d))return {distance:t+d,gx:i,gy:j,gz:k,word};}
      if(exit>range)break;t=exit;
      if(tx===exit)i+=Math.sign(dx);if(ty===exit)j+=Math.sign(dy);if(tz===exit)k+=Math.sign(dz);
    }
  }
  floor(x,z,high=Infinity,r=0,low=-Infinity,walkable=false){
    let best=-Infinity;
    for(let s=0;s<(r?offsets.length:1);s++){
      const u=x+r*offsets[s][0],v=z+r*offsets[s][1],i=cellAt(u),k=cellAt(v);
      const stack=this.columns.get(coord(chunk(i),chunk(k)));if(!stack)continue;
      for(const c of stack.values()){
        if(!c.detail)continue;const base=bandBase(c.cy??0),a=Math.min(high+EPS*4,base+WIDTH-EPS),b=Math.max(low-EPS*4,base,best);
        if(b>a)continue;const w=this.word(i,cellAt(a),k,true);
        if(w>0&&distance(w,u-cellBase(i),a-cellBase(cellAt(a)),v-cellBase(k),0,walkable)<-EPS)continue;
        const h=this.raycast(u,a,v,0,-1,0,a-b,false,walkable);
        if(h){const height=a-h.distance,lx=u-cellBase(h.gx),lz=v-cellBase(h.gz);
          const up=height+.001,down=height-.001;
          const sample=y=>{const j=cellAt(y),w=this.word(h.gx,j,h.gz,true);
            return w<=0?Infinity:distance(w,lx,y-cellBase(j),lz,0,walkable);};
          if(sample(up)-sample(down)>.0005)best=Math.max(best,height);}
      }
    }return best===-Infinity?undefined:best;
  }
  support(x,z,lo,hi){return this.floor(x,z,hi,RADIUS-.001,lo)??-Infinity;}
  stepFloor(x,z,high,low){return this.floor(x,z,high,0,low,true);}
  depenetrate(x,z,lo,hi){
    let d=this.clearance(x,z,lo,hi);
    for(let n=0;n<6&&d<-.00008;n++){
      const e=.001,nx=this.clearance(x+e,z,lo,hi)-this.clearance(x-e,z,lo,hi),nz=this.clearance(x,z+e,lo,hi)-this.clearance(x,z-e,lo,hi),l=Math.hypot(nx,nz);
      const step=Math.min(.35,-d+.0004);let best=d,bx=x,bz=z;
      // A perfectly centred post, or two opposing contacts, has zero gradient.
      // Sample alternative escape directions only when the gradient cannot help.
      const directions=l>1e-7?[[nx/l,nz/l],...offsets.slice(1)]:offsets.slice(1);
      for(const [u,v] of directions){const X=x+step*u,Z=z+step*v,value=this.clearance(X,Z,lo,hi);
        if(value>best){best=value;bx=X;bz=Z;if(value>=0)break;}}
      if(best<=d+1e-7)break;x=bx;z=bz;d=best;
    }
    return {x,z,clearance:d};
  }
  clearance(x,z,lo,hi,reach=RADIUS+.04){
    const r=Math.min(RADIUS,(hi-lo)/2),bottom=lo+r,top=hi-r;let best=reach;
    for(let j=cellAt(lo+EPS);j<=cellAt(hi-EPS);j++)for(let k=cellAt(z-reach);k<=cellAt(z+reach);k++)for(let i=cellAt(x-reach);i<=cellAt(x+reach);i++){
      const w=this.word(i,j,k,true),X=x-cellBase(i),Z=z-cellBase(k),base=cellBase(j),l=bottom-base,h=top-base;
      if(w<0){const d=Math.hypot(Math.max(-X,X-4,0),Math.max(-Z,Z-4,0),Math.max(-h,l-4,0));best=Math.min(best,d);continue;}
      if(!w)continue;const id=tileId(w)*4,[u,v]=recipeXZ(X,Z,w);
      for(let n=modules[id],end=n+modules[id+1];n<end;n++){
        const op=ops[n],a=op*8,type=primitives[a+3],cy=primitives[a+1],half=primitives[a+5];
        if(type===7||Math.abs(u-primitives[a])-primitives[a+4]>best||Math.abs(v-primitives[a+2])-primitives[a+6]>best)continue;
        // A tangent floor or ceiling does not constrain a horizontal sweep.
        if(cy+half<=lo-base+EPS*8||cy-half>=hi-base-EPS*8)continue;
        best=Math.min(best,spineField(op,u,v,l,h,w));
      }
    }return best-r;
  }
  trace(x,z,dx,dz,lo,hi,vertical=0){
    if(vertical<0)return this.support(x,z,lo,hi);
    if(vertical>0){const h=this.raycast(x,lo,z,0,1,0,hi-lo);return h?lo+h.distance:Infinity;}
    const len=Math.hypot(dx,dz);if(!len)return this.clearance(x,z,lo,hi)>=-.00008?1:0;
    const sample=t=>this.clearance(x+dx*t,z+dz*t,lo,hi,Math.min(4,RADIUS+.04+len*(1-t)));
    let t=0;
    for(let n=0;n<256;n++){
      const d=sample(t);if(1-t<=1e-10)return 1;
      if(d<.0001){
        const next=Math.min(1,t+Math.min(.02,Math.max(.001,-d))/len),ahead=sample(next);
        if(ahead<Math.min(d,-.00008)-EPS||d<-.00008&&ahead<=d+EPS)return t;
        t=next;
      }else t=Math.min(1,t+d/len);
    }return t;
  }
}

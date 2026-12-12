// Ray intervals are measured along a unit ray in canonical recipe space. AABB
// clipping, hole subtraction and motional sweeps use the same metre parameters.
import { SIZE,WIDTH,cellAt,cellBase,bandBase,cellIndex,coord,tileId } from './world-native-grid.js';
import { modules,ops,primitives,chordLocal,primitiveDistance,distance,recipeXZ,clamp,BEVEL,TREAD,RISE,SOFFIT,POCKET_DEPTH,BASE_HEIGHT,CAPITAL_HEIGHT,FILLET } from './sdf-kit.js';
import { octantBit } from './world-native-summary.js';
import { KIT_WATER,PARAPET } from './kit-catalog.js';
import { WalkingLand,Explorer,RADIUS } from './walking.js';
export { EYE } from './walking.js';export { Explorer as NativeExplorer };
const chunk=v=>Math.floor(v/SIZE),EPS=.00001,INF=Infinity;
const offsets=[[0,0],...Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])];
const under=(q,d)=>d>0?[-INF,-q/d]:d<0?[-q/d,INF]:q<=0?[-INF,INF]:[INF,-INF];
const join=(a,b)=>[Math.max(a[0],b[0]),Math.min(a[1],b[1])];
const slab=(q,d,h)=>d===0?(Math.abs(q)<=h?[-INF,INF]:[INF,-INF]):[(-h*Math.sign(d)-q)/d,(h*Math.sign(d)-q)/d];
const interval=(q,d,lo,hi)=>slab(q-(lo+hi)*.5,d,(hi-lo)*.5);
const first=a=>a[0]<=a[1]?a[0]:INF;
function archSpan(x,y,dx,dy,r){
  const vv=dx*dx+dy*dy;if(!vv)return x*x+Math.max(0,y)**2<r*r?[-INF,INF]:[INF,-INF];
  if(!dx&&Math.abs(x)>=r)return [INF,-INF];
  let [l,h]=join(slab(x,dx,r),under(y,dy));const det=x*dy-y*dx,disc=r*r*vv-det*det;
  if(disc>0){const t=-(x*dx+y*dy),s=Math.sqrt(disc),a=(t-s)/vv,b=(t+s)/vv;if(h<l)return [a,b];l=Math.min(l,a);h=Math.max(h,b);}
  return [l,h];
}
function diskSpan(x,y,dx,dy,r){
  const A=dx*dx+dy*dy;if(!A)return x*x+y*y<r*r?[-INF,INF]:[INF,-INF];
  const det=r*r*A-(x*dy-y*dx)**2;if(det<=0)return [INF,-INF];
  const root=Math.sqrt(det),mid=-x*dx-y*dy;return [(mid-root)/A,(mid+root)/A];
}
const leaveHole=(t,[l,h])=>t>l&&t<h?h:t;
// Smallest root within a clipped interval, including tangent hits. Using the
// larger numerator for the first root avoids subtracting nearly equal numbers.
function quadratic(a,b,c,ab){const [lo,hi]=ab;if(lo>hi)return INF;
  if((a*lo+b)*lo+c<=1e-12)return lo;if(Math.abs(a)<1e-13)return first(join(ab,under(c,b)));
  const disc=b*b-4*a*c;if(disc<0)return INF;const q=-.5*(b+(b<0?-1:1)*Math.sqrt(disc));
  const x=q/a,y=q===0?x:c/q,l=Math.min(x,y),h=Math.max(x,y);return l>=lo&&l<=hi?l:h>=lo&&h<=hi?h:INF;
}
export function primitiveHit(op,q,v,limit=INF,rows=primitives){
  const n=8*op,p=rows,k=p[n+3],c=[p[n],p[n+1],p[n+2]],h=[p[n+4],p[n+5],p[n+6]],r=p[n+7];
  if(k>=32){q=chordLocal(q,k);v=chordLocal(v,k);}
  let ab=[0,limit];for(let i=0;i<3;i++){ab=join(ab,slab(q[i],v[i],h[i]));if(ab[1]<ab[0])return INF;}
  const [X,Y,Z]=q,[dx,dy,dz]=v,[a,b,e]=h;
  if(k===7&&r>0)return quadratic(dx*dx+dz*dz,2*(X*dx+Z*dz),X*X+Z*Z-r*r,ab);
  if(k===7||k===8||k===17)return ab[0];
  if(k===22||k===23){
    const u=k===22?X:Z,du=k===22?dx:dz;
    const vault=archSpan(u,Y-b+.16+r,du,dy,r),slot=slab(u,du,.56*r);
    const t=leaveHole(leaveHole(leaveHole(ab[0],vault),slot),vault);return t<=ab[1]?t:INF;
  }
  if(k===24||k===25){
    const u=k===24?X:Z,du=k===24?dx:dz,R=k===24?a:e;
    ab=join(ab,diskSpan(u,Y+b,du,dy,R));const hole=diskSpan(u,Y+b,du,dy,Math.abs(r));
    let t=leaveHole(ab[0],hole);if(r<0)t=leaveHole(leaveHole(t,slab(u,du,-.46*r)),hole);
    return t<=ab[1]?t:INF;
  }
  if(k===21){
    const squash=a/(2*b),py=(Y+b)*squash,vy=dy*squash;
    const A=dx*dx+vy*vy+dz*dz,B=X*dx+py*vy+Z*dz,C=X*X+py*py+Z*Z;
    const shell=radius=>{const det=B*B-A*(C-radius*radius);if(det<=0)return [INF,-INF];const q=Math.sqrt(det);return [(-B-q)/A,(-B+q)/A];};
    ab=join(ab,shell(a));let t=leaveHole(ab[0],shell(a-.52));
    const v=dx*dx+dz*dz,det=r*r*v-(X*dz-Z*dx)**2;
    if(!v&&X*X+Z*Z<r*r)return INF;
    if(det>0){const q=Math.sqrt(det),mid=-X*dx-Z*dz;t=leaveHole(t,[(mid-q)/v,(mid+q)/v]);t=leaveHole(t,shell(a-.52));}
    return t<=ab[1]?t:INF;
  }
  if(k===19||k===20){
    const disk=radius=>diskSpan(X,Z,dx,dz,radius);
    if(k===19)ab=join(ab,disk(a));
    const t=r>0?leaveHole(ab[0],disk(r)):ab[0];return t<=ab[1]?t:INF;
  }
  if(k===0||k===9){
    const t=ab[0],near=[];
    for(let i=0;i<3;i++){const u=q[i]+t*v[i],sign=u>=0?1:-1;near[i]=Math.abs(u)>h[i]-BEVEL&&(sign<0?c[i]-h[i]>1e-6:c[i]+h[i]<4-1e-6);}
    if(near.filter(Boolean).length<2)return t;
    for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)for(const u of [-1,1])for(const w of [-1,1]){
      if((u<0?c[i]-h[i]<=1e-6:c[i]+h[i]>=4-1e-6)||(w<0?c[j]-h[j]<=1e-6:c[j]+h[j]>=4-1e-6))continue;
      ab=join(ab,under(u*q[i]+w*q[j]-h[i]-h[j]+BEVEL,u*v[i]+w*v[j]));
    }return first(ab);
  }
  if(k===3){
    const R=.42,A=dx*dx+dz*dz,B=2*(X*dx+Z*dz),C=X*X+Z*Z-R*R;
    let t=Math.min((r&1)?first(join(ab,under(Y+b-BASE_HEIGHT,dy))):INF,quadratic(A,B,C,ab));if(!(r&2))return t;
    const y0=b-CAPITAL_HEIGHT+.07,s=.55*(Y-y0),ds=.55*dy;
    const blend=join(ab,slab(s,ds,FILLET)),u=(s+FILLET),f=R/(2*FILLET);
    t=Math.min(t,quadratic(A-f*ds*ds,B-2*f*u*ds,C-f*u*u,blend));
    return Math.min(t,quadratic(A,B-2*R*ds,C-2*R*s,join(ab,under(FILLET-s,-ds))));
  }
  if(k===11){
    // One DDA event suffices: after entering a pocket, its next x/z exit is
    // necessarily solid rib, never another pocket (.22 m of separating stone).
    const x=X+c[0],z=Z+c[2],t=ab[0],i=Math.floor(x+t*dx),j=Math.floor(z+t*dz);
    const hole=join(join(slab(x-i-.5,dx,.39),slab(z-j-.5,dz,.39)),under(Y+b-POCKET_DEPTH,dy));
    const y=leaveHole(t,hole);return y<=ab[1]?y:INF;
  }
  if(k===4||k===18){const y=Y+c[1],z=Z+c[2],slope=y-r-.5*(4-z),d=dy+.5*dz;
    ab=join(ab,under(-slope-SOFFIT,-d));if(k===18)return first(join(ab,under(slope-PARAPET,d)));if(ab[1]<ab[0])return INF;
    const idx=t=>clamp(Math.floor((4-z-dz*t)/TREAD),0,11),i=idx(ab[0]),j=idx(ab[1]);let best=INF;
    for(let n=Math.min(i,j);n<=Math.max(i,j);n++){const step=join(interval(z,dz,4-(n+1)*TREAD,4-n*TREAD),under(y-r-(n+1)*RISE,dy));best=Math.min(best,first(join(ab,step)));}return best;
  }
  const zx=k===2||k===6||k===13,ac=zx?Z:X,vac=zx?dz:dx,tr=zx?X:Z,vtr=zx?dx:dz,half=zx?a:e,sy=Y-b+(k===12||k===13?.32:.16)+r;
  if(k===12||k===13){let best=INF;
    for(let j=0;j<3;j++){const hole=archSpan(ac,sy,vac,dy,r+.1*j);
      for(const sign of [-1,1]){const cut=join(ab,interval(sign*tr,sign*vtr,j*half/3,(j+1)*half/3));const t=leaveHole(cut[0],hole);if(t<=cut[1])best=Math.min(best,t);}}
    return best;
  }
  const hx=archSpan(ac,sy,vac,dy,r);let t=leaveHole(ab[0],hx);
  if(k===10||k===14){const hz=archSpan(Z,sy,dz,dy,r);t=leaveHole(leaveHole(t,hz),hx);
    if(k===14){const shaft=join(slab(X,dx,.98),slab(Z,dz,.98));t=leaveHole(leaveHole(leaveHole(t,shaft),hx),hz);}}
  return t<=ab[1]?t:INF;
}
export function raycastTile(w,x,y,z,dx,dy,dz,limit,skipPiers=false,includeWater=false){
  const [u,v]=recipeXZ(x,z,w),[sx,sz]=recipeXZ(2+dx,2+dz,w),dir=[sx-2,dy,sz-2];
  const id=tileId(w)*4,start=modules[id],count=modules[id+1],end=start+count;let best=limit,found=-1;
  let bits=count===32?0xffffffff:(2**count-1);
  if(count>=4&&Number.isFinite(limit)){
    const begin=[u,y,v];for(let j=0;j<3;j++){const a=clamp(Math.floor(begin[j]),0,3),b=clamp(Math.floor(begin[j]+limit*dir[j]),0,3),hi=Math.max(a,b);
      bits&=ops[end+10*j+hi*(hi+1)/2+Math.min(a,b)];}
  }
  while(bits){const op=ops[start+31-Math.clz32(bits&-bits)],i=8*op,k=primitives[i+3];bits&=bits-1;if(!includeWater&&k===7||skipPiers&&k===3)continue;
    const t=primitiveHit(op,[u-primitives[i],y-primitives[i+1],v-primitives[i+2]],dir,best);
    if(t<best||found===-1&&t===best){best=t;found=op;}
  }return found<0?undefined:{distance:best,op:found,kind:primitives[found*8+3]};
}
const owner=(p,d)=>d<0?Math.ceil(p*.25+.5)-1:cellAt(p);
export class NativeLand extends WalkingLand {
  install(c){if(!(c.tiles instanceof Uint16Array)||c.tiles.length!==SIZE**3)throw RangeError('Invalid tile volume');return super.install(c);}
  word(x,y,z,detail){const c=this.chunks.get(coord(chunk(x),chunk(z),chunk(y)));return c&&(!detail||c.detail)?c.tiles[cellIndex(x&7,y&7,z&7)]:-1;}
  waterSurface(x,foot,z){
    const page=this.at(x,z,foot);
    if(page?.heads){const i=cellAt(x),k=cellAt(z);
      for(let j=cellAt(foot);j<=cellAt(foot+2);j++){
        const c=this.chunks.get(coord(chunk(i),chunk(k),chunk(j)));if(!c?.heads)continue;
        const h=4*cellIndex(i&7,j&7,k&7),wet=c.heads[h+3];if(!wet)continue;
        for(let op=wet-1;op<wet-1+Math.max(1,c.heads[h+2]);op++){
        const a=op*8,p=c.rows,surface=cellBase(j)+p[a+1]+p[a+5];
        const dx=x-cellBase(i)-p[a],dz=z-cellBase(k)-p[a+2];
        if(foot<surface && surface-foot<=2 && Math.abs(dx)<=p[a+4] && Math.abs(dz)<=p[a+6] &&
             (!p[a+7]||dx*dx+dz*dz<=p[a+7]**2) && !this.raycast(x,foot+.008,z,0,1,0,surface-foot-.008))return surface;
        }
      }return;
    }
    const i=cellAt(x),j=cellAt(foot+EPS),k=cellAt(z),w=this.word(i,j,k,true),surface=cellBase(j)+KIT_WATER;
    if(w>0&&foot<surface&&distance(w,x-cellBase(i),KIT_WATER-.001,z-cellBase(k),1)<=0)return surface;
  }
  raycast(x,y,z,dx,dy,dz,range,stopAtMissing=false,skipPiers=false,includeWater=false){
    const len=Math.hypot(dx,dy,dz);if(!len||!Number.isFinite(range)||range<0)return;
    const d=[dx/len,dy/len,dz/len],p=[x,y,z];let g=p.map((v,i)=>owner(v,d[i])),t=0,steps=0;
    while(t<=range){const [i,j,k]=g,c=this.chunks.get(coord(chunk(i),chunk(k),chunk(j)));steps++;
      if(!c||!stopAtMissing&&!c.detail)return stopAtMissing?{distance:t,unknown:true,steps}:undefined;
      const bit=octantBit(i,j,k),mask=c.octants??255;
      const width=!mask?8:!(mask&bit)?4:1,base=g.map(v=>Math.floor(v/width)*width),o=base.map(cellBase);
      const edges=d.map((v,i)=>v?(o[i]+(v>0?width*4:0)-p[i])/v:INF),exit=Math.min(...edges);
      const word=width===1?c.tiles[cellIndex(i&7,j&7,k&7)]:0;
      if(word){const local=p.map((v,i)=>clamp((v-o[i])+d[i]*t,0,4));
        const limit=Math.min(range,exit)-t;
        let h;
        if(c.heads){
          const n=4*cellIndex(i&7,j&7,k&7),end=c.heads[n]+c.heads[n+1],p=c.rows;
          for(let op=c.heads[n];op<end;op++){
            const a=op*8,kind=p[a+3];if(kind===7&&!includeWater)continue;
            const dist=primitiveHit(op,local.map((v,j)=>v-p[a+j]),d,h?.distance??limit,p);
            if(Number.isFinite(dist)&&(!h||dist<h.distance))h={distance:dist,op,kind,rows:p};
          }
        }else h=raycastTile(word,...local,...d,limit,skipPiers,includeWater);
        if(h)return {...h,distance:t+h.distance,gx:i,gy:j,gz:k,word,steps};}
      if(exit>range)break;t=exit;
      g=g.map((_,i)=>edges[i]===exit?base[i]+(d[i]>0?width:-1):clamp(owner(p[i]+t*d[i],d[i]),base[i],base[i]+width-1));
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
        if(!c.heads&&w>0&&distance(w,u-cellBase(i),a-cellBase(cellAt(a)),v-cellBase(k),0,walkable)<-EPS)continue;
        const h=this.raycast(u,a,v,0,-1,0,a-b,false,walkable);
        if(h){const height=a-h.distance,[X,Z]=h.rows?[u-cellBase(i),v-cellBase(k)]:recipeXZ(u-cellBase(i),v-cellBase(k),h.word),Y=height-cellBase(h.gy);
          if(primitiveDistance(h.op,X,Y+.001,Z,0,0,h.rows)-primitiveDistance(h.op,X,Y-.001,Z,0,0,h.rows)>.0005)best=Math.max(best,height);}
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
      const directions=l>1e-7?[[nx/l,nz/l],...offsets.slice(1)]:offsets.slice(1);
      for(const [u,v] of directions){const X=x+step*u,Z=z+step*v,value=this.clearance(X,Z,lo,hi);
        if(value>best){best=value;bx=X;bz=Z;if(value>=0)break;}}
      if(best<=d+1e-7)break;x=bx;z=bz;d=best;
    }return {x,z,clearance:d};
  }
  clearance(x,z,lo,hi,reach=RADIUS+.04){
    const r=Math.min(RADIUS,(hi-lo)/2),bottom=lo+r,top=hi-r;let best=reach;
    for(let j=cellAt(lo+EPS);j<=cellAt(hi-EPS);j++)for(let k=cellAt(z-reach);k<=cellAt(z+reach);k++)for(let i=cellAt(x-reach);i<=cellAt(x+reach);i++){
      const w=this.word(i,j,k,true),X=x-cellBase(i),Z=z-cellBase(k),base=cellBase(j),l=bottom-base,h=top-base;
      if(w<0){const d=Math.hypot(Math.max(-X,X-4,0),Math.max(-Z,Z-4,0),Math.max(-h,l-4,0));best=Math.min(best,d);continue;}
      if(!w)continue;
      const page=this.chunks.get(coord(chunk(i),chunk(k),chunk(j)));
      if(page.heads){
        const n=4*cellIndex(i&7,j&7,k&7),p=page.rows;
        for(let op=page.heads[n],end=op+page.heads[n+1];op<end;op++){
          const a=8*op;if(p[a+3]===7||p[a+1]+p[a+5]<=lo-base+EPS*8||p[a+1]-p[a+5]>=hi-base-EPS*8)continue;
          best=Math.min(best,primitiveDistance(op,X,(l+h)/2,Z,0,(h-l)/2,p));
        }continue;
      }const id=tileId(w)*4,[u,v]=recipeXZ(X,Z,w);
      for(let n=modules[id],end=n+modules[id+1];n<end;n++){
        const op=ops[n],a=op*8,type=primitives[a+3],cy=primitives[a+1],half=primitives[a+5];
        if(type===7||Math.abs(u-primitives[a])-primitives[a+4]>best||Math.abs(v-primitives[a+2])-primitives[a+6]>best)continue;
        if(cy+half<=lo-base+EPS*8||cy-half>=hi-base-EPS*8)continue;
        best=Math.min(best,primitiveDistance(op,u,(l+h)/2,v,w,(h-l)/2));
      }
    }return best-r;
  }
  trace(x,z,dx,dz,lo,hi,vertical=0){
    if(vertical<0)return this.support(x,z,lo,hi);
    if(vertical>0){const h=this.raycast(x,lo,z,0,1,0,hi-lo);return h?lo+h.distance:Infinity;}
    const len=Math.hypot(dx,dz);if(!len)return this.clearance(x,z,lo,hi)>=-.00008?1:0;
    const sample=t=>this.clearance(x+dx*t,z+dz*t,lo,hi,Math.min(4,RADIUS+.04+len*(1-t)));let t=0;
    for(let n=0;n<256;n++){
      const d=sample(t);if(1-t<=1e-10)return 1;
      if(d<.0001){const next=Math.min(1,t+Math.min(.02,Math.max(.001,-d))/len),ahead=sample(next);
        if(ahead<Math.min(d-EPS,-.00008))return t;t=next;
      }else t=Math.min(1,t+d/len);
    }return t;
  }
}

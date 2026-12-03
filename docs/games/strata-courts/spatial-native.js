import { SIZE, cellIndex, coord } from './world-native-grid.js';
import { modules, ops, primitives, primitiveDistance, distance } from './sdf-kit.js';
import { KIT_WATER } from './kit-catalog.js';
import { WalkingLand, Explorer, RADIUS } from './walking.js';
export { EYE } from './walking.js';
export { Explorer as NativeExplorer };
const cell=v=>Math.floor(v/4), chunk=v=>Math.floor(v/8), EPS=.00001;
const offsets=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]];
export class NativeLand extends WalkingLand {
  install(c){if(!(c.tiles instanceof Uint16Array)||c.tiles.length!==SIZE**3)throw RangeError('Invalid tile volume');return super.install(c);}
  word(x,y,z,detail){const c=this.chunks.get(coord(chunk(x),chunk(z),chunk(y)));return c&&(!detail||c.detail)?c.tiles[cellIndex(x&7,y&7,z&7)]:-1;}
  waterSurface(x,foot,z){const i=cell(x),j=cell(foot+EPS),k=cell(z),word=this.word(i,j,k,true),surface=j*4+KIT_WATER;
    if(word>0&&foot<surface&&distance(word,x-i*4,KIT_WATER-.001,z-k*4,1)<=0)return surface;}
  // Walk tile faces in ray order. Inside a tile, only the shared analytic field advances t.
  raycast(x,y,z,dx,dy,dz,range,stopAtMissing=false){
    const len=Math.hypot(dx,dy,dz);if(!len||!Number.isFinite(range))return;
    dx/=len;dy/=len;dz/=len;let t=0;
    for(let n=0;n<2048&&t<=range+EPS;n++){
      const a=x+t*dx,b=y+t*dy,c=z+t*dz,i=cell(a+dx*EPS),j=cell(b+dy*EPS),k=cell(c+dz*EPS);
      const word=this.word(i,j,k,!stopAtMissing);if(word<0)return stopAtMissing?{distance:t,unknown:true}:undefined;
      const u=a-i*4,v=b-j*4,w=c-k*4;
      const f=word?distance(word,u,v,w):Infinity;
      if(f<EPS)return {distance:t,gx:i,gy:j,gz:k,word};
      const edge=Math.min(dx?((dx>0?4:0)-u)/dx:Infinity,dy?((dy>0?4:0)-v)/dy:Infinity,dz?((dz>0?4:0)-w)/dz:Infinity);
      t+=Math.max(EPS,Math.min(f,edge));
    }
  }
  floor(x,z,high=Infinity,r=0,low=-Infinity){
    let best=-Infinity;
    for(let s=0;s<(r?offsets.length:1);s++){
      const u=x+r*offsets[s][0],v=z+r*offsets[s][1],i=cell(u),k=cell(v);
      const stack=this.columns.get(coord(chunk(i),chunk(k)));if(!stack)continue;
      for(const c of stack.values()){
        if(!c.detail)continue;const a=Math.min(high+EPS*4,(c.cy??0)*32+32-EPS),b=Math.max(low-EPS*4,(c.cy??0)*32,best);
        if(b>a)continue;const w=this.word(i,cell(a),k,true);
        if(w>0&&distance(w,u-i*4,a-cell(a)*4,v-k*4)<-EPS)continue;
        const h=this.raycast(u,a,v,0,-1,0,a-b);
        if(h){const height=a-h.distance;
          // Reject grazing vertical sides: a floor must have an upward gradient.
          const ly=height-h.gy*4,lx=u-h.gx*4,lz=v-h.gz*4;
          if(distance(h.word,lx,ly+.001,lz)-distance(h.word,lx,ly-.001,lz)>.0005)best=Math.max(best,height);}
      }
    }return best===-Infinity?undefined:best;
  }
  support(x,z,lo,hi){return this.floor(x,z,hi,RADIUS-.001,lo)??-Infinity;}
  // Distance from the upright capsule's spine to nearby instructions. Clip the
  // spine to each primitive's vertical extent before measuring its radial clearance.
  clearance(x,z,lo,hi,reach=RADIUS+.04){
    const r=Math.min(RADIUS,(hi-lo)/2),bottom=lo+r,top=hi-r;let best=reach;
    for(let y=cell(lo);y<=cell(hi);y++)for(let k=cell(z-reach);k<=cell(z+reach);k++)for(let i=cell(x-reach);i<=cell(x+reach);i++){
      const word=this.word(i,y,k,true),X=x-4*i,Z=z-4*k;
      if(word<0){const d=Math.hypot(Math.max(-X,X-4,0),Math.max(-Z,Z-4,0));best=Math.min(best,d);continue;}
      if(!word)continue;const id=((word&255)-1)*4,t=word>>8&3,u=t===1?Z:t===2?4-X:t===3?4-Z:X,v=t===1?4-X:t===2?4-Z:t===3?X:Z;
      const l=bottom-4*y,h=top-4*y;
      for(let n=modules[id],end=n+modules[id+1];n<end;n++){
        const op=ops[n],a=op*8,type=primitives[a+3],cy=primitives[a+1],half=primitives[a+5];
        if(type===7||Math.abs(u-primitives[a])-primitives[a+4]>best||Math.abs(v-primitives[a+2])-primitives[a+6]>best)continue;
        // A tangent floor/ceiling should not consume the horizontal sweep budget.
        if(cy+half<=lo-4*y+EPS*8||cy-half>=hi-4*y-EPS*8)continue;
        const q=Math.max(l,Math.min(h,cy));let d=primitiveDistance(op,u,q,v);
        if(type!==0&&type!==8&&type!==9)d=Math.min(d,primitiveDistance(op,u,l,v),primitiveDistance(op,u,h,v));
        best=Math.min(best,d);
      }
    }return best-r;
  }
  trace(x,z,dx,dz,lo,hi,vertical=0){
    if(vertical<0)return this.support(x,z,lo,hi);
    if(vertical>0){const h=this.raycast(x,lo,z,0,1,0,hi-lo);return h?lo+h.distance:Infinity;}
    const len=Math.hypot(dx,dz);let t=0;
    for(let n=0;n<256;n++){
      const d=this.clearance(x+dx*t,z+dz*t,lo,hi,Math.min(4,RADIUS+.04+len*(1-t)));
      if(d<-.00008)return t;
      if(!len||t>=1)return 1;
      const next=Math.min(1,t+Math.max(.0001,d)/len);
      if(d<.0001&&this.clearance(x+dx*next,z+dz*next,lo,hi)<d-EPS)return t;
      t=next;
    }return t;
  }
}

import {at} from './world-native-hash.js';
import {integerCache,regionCache} from './world-native-cache.js';
import {V_VOID,V_MASS,V_BUILT,V_CISTERN,V_UNDERCROFT} from './kit-catalog.js';
// Actual habitable envelope: below the base is masonry, above the roof is sky.
export const FOUNDATION=-4,ROOF=5;
const PITCH=8.5,ROW=PITCH*Math.sqrt(.75),TAU=2*Math.PI;
export const MACRO_NAMES=['enclosure','verticality','hydro','axiality'];
const fade=t=>t*t*t*(t*(t*6-15)+10),clamp=x=>Math.max(0,Math.min(1,x));
// Twelve gradient directions, selected with a full-width signed-coordinate hash.
// This is an infinite lattice, not a shuffled permutation table modulo 256.
const grad=[[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
export function macroField(seed){
  const cache=integerCache(13,Uint32Array),sample=cache.memo((x,y,z)=>at(seed,x,y,z,42919));
  function gradient(x,y,z){
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz,u=fade(fx),v=fade(fy),w=fade(fz),f=[0,0,0,0];
    for(let i=0;i<8;i++){
      const a=i&1,b=i>>2,c=i>>1&1,h=sample(ix+a,iy+b,iz+c),weight=(a?u:1-u)*(b?v:1-v)*(c?w:1-w),dx=fx-a,dy=fy-b,dz=fz-c;
      for(let k=0;k<4;k++){const g=grad[((h>>>(8*k))&255)%12];f[k]+=weight*(g[0]*dx+g[1]*dy+g[2]*dz);}
    }return f;
  }
  const phase=Array.from({length:3},(_,k)=>.19+11.7*(at(seed,0,k,0,35729)/2**32));
  // 4 m lattice; wavelengths 28, 56, 112 metres. A common low-frequency
  // displacement bends the strata in XYZ. No floor indices or parcel repeats.
  function latent(x,y,z){
    const low=gradient(x/28+phase[0],y/28+phase[1],z/28+phase[2]);
    const X=x+4.4*low[1],Y=y+3.1*low[2],Z=z+4.4*low[0];
    const mid=gradient(X/14+17.3,Y/14-4.1,Z/14+11.7),high=gradient(X/7-8.3,Y/7+14.2,Z/7-21.1);
    const f=low.map((a,k)=>clamp(.5+.41*a+.50*mid[k]+.28*high[k]));
    return f;
  }
  function styleField(x,y,z){const f=latent(x,y,z);f[2]=clamp(f[2]-.16*Math.tanh(y/10));return f;}
  const bands=integerCache(14,Uint8Array),band=f=>f.reduce((n,k)=>4*n+Math.min(3,Math.floor(k*4)),0);
  const styleBand=bands.memo((x,y,z)=>band(styleField(x,y,z)));
  // A bounded jitter around a rotated triangular covering, then a smooth shear.
  // The shear's derivative is < .041; distortion < 5%, including its inverse.
  // After centre snapping the NN bounds are 24.74..43.46 m, coverage <=24.50 m.
  // The Y coordinate and axes of the Voronoi sites are independent of this
  // horizontal certificate: the section is NOT the extrusion of the covering.
  const nodes=regionCache(2048),columns=regionCache(8192),phaseAt=k=>TAU*at(seed,0,0,k,9)/2**32;
  const rot=phaseAt(1),cs=Math.cos(rot),sn=Math.sin(rot),pa=phaseAt(2),pb=phaseAt(3);
  const shear=z=>2.1*Math.sin(z/97+pa)+1.2*Math.sin(z/63.97+pb);
  function site(i,j){
    const key=i+':'+j,found=nodes.get(key);if(found)return found;
    const u=k=>at(seed,i,k,j,83)/2**32,r=.25*Math.sqrt(u(0)),angle=TAU*u(1);
    const p=(i+(j&1)*.5)*PITCH+r*Math.cos(angle),q=j*ROW+r*Math.sin(angle),Z=sn*p+cs*q;
    const x=Math.round(cs*p-sn*q+shear(Z)),z=Math.round(Z),depth=3+Math.floor(u(2)*5),az=u(3)*Math.PI;
    const n={i,j,x,z,depth,cy:ROOF+.5-depth/2,cos:Math.cos(az),sin:Math.sin(az),width:1.55+1.6*u(4),length:2.55+1.05*u(5),lift:(u(6)-.5)*1.3,rank:u(7)};
    const hyd=styleField(x,n.cy,z);
    if(u(8)<.4+.48*hyd[2]){const angle=TAU*u(9)+hyd[3],ca=Math.cos(angle),sa=Math.sin(angle),a=2.56+1.12*u(10),b=1.12+.90*u(11),offset=b+1.12;
      n.lens={cx:x-offset*sa,cz:z+offset*ca,a,b,ca,sa,y:ROOF-depth-(hyd[2]>.69?1:0)};}
    nodes.put(key,n);return n;
  }
  function nearby(x,z,reach=1){const X=x-shear(z),q=(-sn*X+cs*z)/ROW,p=(cs*X+sn*z)/PITCH,j=Math.round(q),arr=[];
    for(let b=j-reach;b<=j+reach;b++){const i=Math.round(p-(b&1)*.5);for(let a=i-reach;a<=i+reach;a++)arr.push(site(a,b));}return arr;}
  function basin(n){
    if(n.pool!==undefined)return n.pool;if(!n.lens)return n.pool=null;
    const {cx,cz,a,b,ca,sa,y}=n.lens;
    // These are integration bounds ONLY. Membership is the sublevel set of a
    // smooth 3-D displaced potential at one gravitational water elevation.
    const x0=Math.floor(cx-a-2),z0=Math.floor(cz-a-2),side=Math.ceil(2*a+5),wet=new Uint8Array(side*side);
    let first=-1,count=0,l=side,r=-1,f=side,g=-1;
    for(let j=0;j<side;j++)for(let i=0;i<side;i++){const X=x0+i,Z=z0+j,low=gradient(X/19+phase[2],y/17+.76,Z/19+phase[0]),mid=gradient(X/10-.33,y/13+phase[1],Z/10+1.93);
      const dx=X-cx+.82*low[0]+.30*mid[1],dz=Z-cz+.82*low[1]+.30*mid[0],u=(ca*dx+sa*dz)/a,v=(-sa*dx+ca*dz)/b;
      if(u*u+v*v>1+.23*low[2]+.12*mid[3])continue;
      first=i+j*side;wet[first]=1;count++;l=Math.min(l,i);r=Math.max(r,i);f=Math.min(f,j);g=Math.max(g,j);}
    // An undersampled or disconnected contour is not a basin. Never fill a
    // rejected pixel, join two ponds with fake water, or clip at a page edge.
    const span=1+Math.max(r-l,g-f);if(count<2||span<4||span>8||!l||!f||r===side-1||g===side-1)return n.pool=null;
    const seen=new Uint8Array(wet.length),q=[first];seen[first]=1;
    for(let h=0;h<q.length;h++)for(const d of [-1,1,-side,side]){const k=q[h]+d;if(wet[k]&&!seen[k]){seen[k]=1;q.push(k);}}
    if(q.length!==count)return n.pool=null;
    const has=(x,z)=>{const i=x-x0,j=z-z0;return i>=0&&j>=0&&i<side&&j<side&&!!wet[i+side*j];};
    return n.pool={y,x:x0+l,z:z0+f,w:r-l+1,h:g-f+1,has};}
  const overlaps=(a,b)=>a.x<=b.x+b.w&&b.x<=a.x+a.w&&a.z<=b.z+b.h&&b.z<=a.z+a.h;
  function viable(n){if(n.allowed!==undefined)return n.allowed;const p=basin(n);if(!p||p.has(n.x,n.z))return n.allowed=false;
    // Compare whole sublevel sets against close competitors before collapse.
    // The test is deliberately conservative between ponds, never within one.
    for(let j=n.j-2;j<=n.j+2;j++)for(let i=n.i-2;i<=n.i+2;i++){if(i===n.i&&j===n.j)continue;const k=site(i,j);
      if(p.has(k.x,k.z))return n.allowed=false;
      if(k.lens?.y===p.y&&(k.rank<n.rank||k.rank===n.rank&&(i<n.i||i===n.i&&j<n.j))){const b=basin(k);if(b&&overlaps(p,b))return n.allowed=false;}
    }return n.allowed=true;}
  function poolAt(n,x,z){return n.lens&&Math.abs(n.lens.cx-x)<6&&Math.abs(n.lens.cz-z)<6&&basin(n)?.has(x,z)&&viable(n);}
  function column(x,z){const key=x+':'+z,hit=columns.get(key);if(hit)return hit;
    const near=nearby(x,z),nearest=near.reduce((a,b)=>(a.x-x)**2+(a.z-z)**2<=(b.x-x)**2+(b.z-z)**2?a:b),core=nearest.x===x&&nearest.z===z;
    const pools=nearby(x,z,2).filter(n=>poolAt(n,x,z)),layers=new Uint8Array(ROOF-FOUNDATION+1);let overhead=false;
    for(let y=ROOF;y>=FOUNDATION;y--){const f=styleField(x,y,z);bands.put(x,y,z,band(f));
      const X=x+1.55*(f[0]-.5),Z=z+1.55*(f[1]-.5),Y=y+.85*(f[3]-.5);let first=Infinity,second=Infinity,owner;
      for(const s of near){const dx=X-s.x,dz=Z-s.z,dy=(Y-s.cy)*.66,d=dx*dx+dz*dz+dy*dy;if(d<first){second=first;first=d;owner=s;}else if(d<second)second=d;}
      const dx=X-owner.x,dz=Z-owner.z,t=(y-owner.cy)/owner.depth,ax=(dx*owner.cos+dz*owner.sin+owner.lift*t)/owner.length,bx=(-dx*owner.sin+dz*owner.cos)/owner.width;
      const d1=Math.sqrt(first),d2=Math.sqrt(second),interior=(d2-d1)/(d2+d1+.00001);
      const hollow=y>ROOF-owner.depth&&interior>.14&&ax*ax+bx*bx+.48*t*t<.62+.82*interior+.49*(f[3]-.5);
      let v=V_BUILT;
      if(core&&y>FOUNDATION)v=V_VOID;
      else if(pools.some(n=>y===n.pool.y))v=V_CISTERN;
      // A varying masonry shoulder above the water supports two-storey vaults
      // and pierced third courses, but never chooses their individual recipes.
      else if(pools.some(n=>y>n.pool.y&&y<=n.pool.y+2)&&f[0]+.37*f[3]>.61)v=V_BUILT;
      else if(hollow){const colonnade=y===ROOF-owner.depth+1&&f[0]+.5*f[3]>.66;
        v=overhead||colonnade?V_UNDERCROFT:V_VOID;}
      else if(!pools.length&&f[0]>.77&&f[1]<.5)v=V_MASS;
      // A reopened hollow underneath an occupied storey is a stack of real
      // corner columns with an open centre, all the way down to a footing.
      if(v!==V_VOID)overhead=true;layers[y-FOUNDATION]=v;
    }
    const result={layers,core,nearest};columns.put(key,result);return result;}
  const volumeAt=(x,y,z)=>y<FOUNDATION?V_MASS:y>ROOF?V_VOID:column(x,z).layers[y-FOUNDATION];
  const clearAt=(x,y,z)=>y>ROOF||y>FOUNDATION&&column(x,z).core;
  // At least the dominant inward facade of each bay facing a real air shaft
  // must transmit daylight above its guard. Other faces may remain blind.
  // Higher, daylight-exposed storeys retain their independent facade choices.
  const apertureAt=(x,y,z)=>{if(y<FOUNDATION||y>ROOF)return 0;const n=column(x,z).nearest;
    if(y>ROOF-Math.max(2,Math.floor(n.depth/2)))return 0;
    const dx=n.x-x,dz=n.z-z;let mask=0,best=-1;
    for(const [d,a,b] of [[0,0,-1],[1,1,0],[2,0,1],[3,-1,0]]){const score=a*dx+b*dz;
      if(score<=0||score<best||volumeAt(x+a,y,z+b)!==V_VOID)continue;
      mask=score===best?mask|1<<d:1<<d;best=score;}
    return mask;};
  return {cache,volumeAt,clearAt,apertureAt,nodeAt:(x,z)=>column(x,z).nearest,styleField,styleBand,get:(x,y,z)=>styleField(8*x,8*y,8*z)};
}

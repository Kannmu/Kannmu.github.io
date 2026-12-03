import { at, unit, mod } from './world-native-hash.js';
import { integerCache } from './world-native-cache.js';
import { FACE, OPPOSITE } from './world-native-grid.js';
import { STATES, CERTIFICATE, COMPOUNDS, MOTIFS } from './world-native-rules.js';

const AIR=0,BAY=1,BRACE=2,DECK=6,PART=16;
const masks=Array.from({length:16},(_,p)=>p ? STATES.find(s=>s.role==='terrace' && s.ports===p).id : CERTIFICATE);
const braces=FACE.slice(0,4).map((_,d)=>STATES.find(s=>s.anchor===d).id);
const range=8;
const rank=(x,y,z)=>mod(mod(x,7)+2*mod(y,7)+3*mod(z,7),7);
export function scaffold(seed,macro) {
  const offsetX=at(seed,0,0,0,1981)%range, offsetZ=at(seed,0,0,0,7123)%range;
  const rx=x=>Math.floor((x-offsetX)/range),rz=z=>Math.floor((z-offsetZ)/range);
  const peak=integerCache(13,Uint8Array).memo((x,y,z)=>{
    const h=at(seed,x,y,z,5621);
    for(let d=-3;d<=3;d++) if(d && at(seed,x,y+d,z,5621)>=h) return 0;
    return 1;
  });
  // A compound's vertical register comes from a 3D local maximum, without a
  // periodic floor schedule. Spacing leaves room for two storeys and support.
  const age=integerCache(14,Uint8Array).memo((x,y,z)=>{
    for(let h=0;h<=3;h++) if(peak(x,y-h,z)) return h;
    return 7;
  });
  const band=(x,y,z)=>{const a=age(x,y,z);return (y-(a===7?0:a))*8+a;};
  const column=integerCache(13,Uint8Array,true).memo((x,_,z)=>{
    const bx=rx(x),bz=rz(z);
    // Shared row and column observations keep routes reciprocal at district edges.
    const u=x-offsetX-range*bx+2*(at(seed,bx,0,0,3413)&1),v=z-offsetZ-range*bz+2*(at(seed,0,0,bz,8317)&1);
    return u+16*v;
  });
  const u=c=>c&15,v=c=>c>>4;
  const inCore=c=>u(c)>=4&&u(c)<=5&&v(c)>=4&&v(c)<=5;
  const inRing=c=>u(c)>=3&&u(c)<=6&&v(c)>=3&&v(c)<=6;
  const street=c=>u(c)===3||v(c)===3;
  const promenade=(x,y,z,c)=>street(c)||(inRing(c)&&age(rx(x),y,rz(z))<=2);
  const pinned=(x,y,z)=>{const c=column(x,0,z);return Number(inCore(c)||promenade(x,y,z,c));};
  const decision=integerCache(12,Uint8Array).memo((x,y,z)=>{
    const h=at(seed,x,y,z,7717),m=macro.get(Math.floor(x*range/8),Math.floor(y/8),Math.floor(z*range/8));
    const color=rank(x,y,z);let vault=1,flight=1;
    // Whole-stamp horizontal/vertical constraints are observed in the same
    // seven-rank order as cell propagation. Wells always remain an extension.
    for(let d=0;d<6;d++) {
      const step=FACE[d],a=x+step[0],b=y+step[1],c=z+step[2];
      if(rank(a,b,c)>=color) continue;
      const other=decision(a,b,c)&3;
      if(d>=4&&other===1) flight=0;
      if(d<4&&other===0) vault=0;
    }
    const wv=vault*(m===3?.7:1.8),wf=flight*(m===4?6:3.8),ww=m===0?1.5:.85,wc=m===3?.7:.32,p=unit(h)*(wv+wf+ww+wc);
    return (p<wv?0:p<wv+wf?1:p<wv+wf+ww?2:3)|(((h>>>11)&3)<<2);
  });
  // Every pair keeps a bearing bay. Its location changes with 3D macro and
  // local observations. At each change, the new bay is seated on a transfer
  // corbel whose butt is anchored to the other bay one storey below.
  const seat=integerCache(15,Uint8Array).memo((x,y,z)=>{
    const c=column(x,0,z);
    if(inCore(c)) return 0;
    if(promenade(x,y,z,c))return 1;
    const half=mod(x-offsetX,2), px=x-half;
    const offset=mod(Math.floor((px-offsetX)/2)+z,2);
    const height=y-mod(y+offset,2);
    if(inRing(c)||inRing(column(px+1-half,0,z))) {
      const a=rx(x), b=rz(z);
      for(let d=-3;d<=4;d++) if(peak(a,height+d,b)) return 1;
    }
    const m=macro.get(Math.floor(px/8),Math.floor(height/8),Math.floor(z/8));
    const h=unit(at(seed,px,height,z,48521));
    return Number(h<.19 || half===Number(h<(.54+.025*(m-2))));
  });
  const anchor=(x,y,z)=>mod(x-offsetX,2) ? 3 : 1;
  const shape=integerCache(16).memo((x,y,z)=>{
    const c=column(x,0,z);
    if(!inCore(c)) {
      if(seat(x,y,z)) return BAY;
      return seat(x,y+1,z)?BRACE+anchor(x,y,z):AIR;
    }
    const bx=rx(x),bz=rz(z),raw=band(bx,y,bz),level=mod(raw,8),n=Math.floor(raw/8);
    const pick=decision(bx,n,bz),kind=pick&3,turn=pick>>2;
    const x0=u(c)-4,z0=v(c)-4,early=x0===z0;
    if(level>2 && early && mod(band(bx,y+1,bz),8)===0 && (decision(bx,y+1,bz)&3)!==2) return BRACE+(x0?1:3);
    if(kind===2 || level>3) return AIR;
    if(level===0) return early?DECK:BRACE+(x0?1:3);
    if(level>2) return AIR;
    const quadrant=z0?3-x0:x0;
    return PART+COMPOUNDS[kind][turn][(level-1)*4+quadrant].state;
  });
  const open=(s,d)=>s===BAY||s===DECK||(s>=PART && (STATES[s-PART].ports&(1<<d)));
  const cert=integerCache(16).memo((x,y,z)=>{
    const s=shape(x,y,z);
    if(s>=PART) return s-PART;
    if(s===AIR) return 0;
    if(s>=BRACE&&s<DECK) return braces[s-BRACE];
    let ports=0;
    for(let d=0;d<4;d++) {
      const f=FACE[d],nx=x+f[0],nz=z+f[2],other=shape(nx,y,nz);
      if(!open(other,OPPOSITE[d])) continue;
       if(s===DECK||other!==BAY||street(column(x,0,z))&&street(column(nx,0,nz))||inRing(column(x,0,z))||inRing(column(nx,0,nz))||
        (Math.floor(x/2)===Math.floor(nx/2)&&Math.floor(z/2)===Math.floor(nz/2))||
        unit(at(seed,Math.min(x,nx),y,Math.min(z,nz),f[0]?59813:89521))<.68) ports|=1<<d;
    }
    return masks[ports];
  });
  function layout(x,y,z) {
    const c=column(x,0,z);if(!inCore(c)) return null;
    const bx=rx(x),bz=rz(z),raw=band(bx,y,bz),n=Math.floor(raw/8),pick=decision(bx,n,bz);
    return {kind:MOTIFS[pick&3],turn:pick>>2,x:x-(u(c)-4),z:z-(v(c)-4),y:y-mod(raw,8)+1,level:mod(raw,8)};
  }
  return {cert,pinned,layout,shape,band,decision,seat};
}

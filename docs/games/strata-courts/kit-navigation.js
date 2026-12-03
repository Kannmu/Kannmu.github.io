import { KIT_MODULES, KIT_DECK, waterHalfFor, KIT_WATER_BED, KIT_WATER_BANK } from './kit-catalog.js';

// Also consumed by the offline solid modeller. Coordinates are metres, not texels.
export const LANDING_END = .72;
export const STAIR_X = .52;
export const stairInset = () => STAIR_X;
export const HALF_FLIGHT_N = 10;
export function halfFlightTreads(high) {
  const base = high ? 2.25 : KIT_DECK, rise = high ? 4 - base : 2.25 - base;
  const run = 4 / HALF_FLIGHT_N;
  return Array.from({length: HALF_FLIGHT_N}, (_, i) => ({
    z0: run * (HALF_FLIGHT_N - 1 - i),
    z1: run * (HALF_FLIGHT_N - i),
    y: base + rise * i / (HALF_FLIGHT_N - 1),
  }));
}
export const STAIR_N = 18;
export function stairTreads() {
  const treads = [], run = (4 - LANDING_END) / (STAIR_N + 1);
  for (let i = 0; i <= STAIR_N; i++) {
    treads.push({ z0: 4 - (i + 1) * run, z1: 4 - i * run, y: KIT_DECK + (4 - KIT_DECK) * i / STAIR_N });
  }
  return treads;
}
// A socket has a single physical cross-section in every architectural style.
const socketProfile = Object.freeze({ jamb: .82, spring: 2.18, rise: .76, column: .22,
  ceiling: 3.75, wall: .28, rail: .97 });
export const profileFor = () => socketProfile;
// The production crown is a square sail with its apex at the southeast corner.
export function vaultCrownHeight(x, z) {
  const u = (x - 4) / 4, v = (z - 4) / 4;
  return .50 + 3.24 * Math.sqrt(Math.max(0, 1-u*u) * Math.max(0, 1-v*v));
}
export function bracketProfile(n = 16) {
  return Array.from({length: n + 1}, (_, i) => [3.88 * i / n, .54 + 3.13 * (1 - (1 - i / n) ** 1.8)]);
}
export const VAULT_SHELL = .26;
export function turnPoint(x,z,r) {
  switch (r & 3) { case 1:return [4-z,x]; case 2:return [4-x,4-z]; case 3:return [z,4-x]; default:return [x,z]; }
}
function footprint(x0,z0,x1,z1,r) {
  const [a,b]=turnPoint(x0,z0,r), [c,d]=turnPoint(x1,z1,r);
  return [Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)];
}
// One shared slot per module and quarter turn. Populate only prototypes queried
// by the player, keeping empty and distant districts free of startup work.
const profiles = new Array(KIT_MODULES.length * 4);
export function kitNavigation(id, turn=0) {
  const r = turn & 3, key=id*4+r;
  if (profiles[key]) return profiles[key];
  const a=KIT_MODULES[id];
  if (!a) throw new RangeError(`Unknown Strata Courts module ${id}`);
  const floors=[], boxes=[], p=profileFor(a), f=KIT_DECK;
  const floor=(x0,z0,x1,z1,y)=>floors.push(...footprint(x0,z0,x1,z1,r),y,y,0);
  const box=(x0,y0,z0,x1,y1,z1,d=0)=>{
    const [l,n,h,s]=footprint(x0,z0,x1,z1,r+d);
    boxes.push(l,y0,n,h,y1,s);
  };
  const slab=(x0,z0,x1,z1,y0,y1)=>{floor(x0,z0,x1,z1,y1);box(x0,y0,z0,x1,y1,z1);};
  const edge=(d,y0,y1,x0=0,x1=4,z0=0,z1=p.wall)=>box(x0,y0,z0,x1,y1,z1,d);
  const columns=()=>{
    for(const x of [.4,3.6]) for(const z of [.4,3.6]) {
      box(x-.28,f,z-.28,x+.28,.55,z+.28);
      box(x-p.column,.55,z-p.column,x+p.column,3.31,z+p.column);
      box(x-.28,3.31,z-.28,x+.28,4,z+.28);
    }
  };
  const portal=(d,base,jamb=p.jamb,spring=p.spring,rise=p.rise)=>{
    const radius=2-jamb;
    edge(d,base,4,0,jamb);edge(d,base,4,4-jamb,4);
    // Use the LOD0 intrados subdivision; conservatively enclose the curve per column.
    for(let i=0;i<24;i++){
      const a=i*Math.PI/24,b=(i+1)*Math.PI/24;
      edge(d,spring+rise*Math.min(Math.sin(a),Math.sin(b)),4,
        2+radius*Math.cos(b),2+radius*Math.cos(a));
    }
  };
  if (a.role==='stair' || a.role==='landing') {
    const high=a.role==='landing';
    if (high) {
      slab(STAIR_X,0,4-STAIR_X,LANDING_END,0,f);
      for(const x of [STAIR_X-.15,4-STAIR_X]) box(x,0,0,x+.15,1.24,LANDING_END);
    } else {
      for (const t of stairTreads()) slab(STAIR_X,t.z0,4-STAIR_X,t.z1,Math.max(0,t.y-.56),t.y);
      edge(0,0,4);
      for(const col of [.5,3.5]) {
        box(col-.23,0,.24,col+.23,3.59,.66);
        box(col-.23,0,3.27,col+.23,.30,3.73);
      }
    }
    for (const t of stairTreads()) {
      const shift=high?4:0, top=Math.min(4,t.y+1-shift), base=Math.max(0,t.y-.56-shift);
      if(top<=base) continue;
      for(const x of [STAIR_X-.15,4-STAIR_X]) box(x,base,t.z0,x+.15,top,t.z1);
    }
    if(a.style%2===0) {
      edge(1,0,4);edge(3,0,4);portal(high?0:2,0);
      if(high){edge(2,0,4);box(0,3.75,0,4,4,4);}
    }
  } else if (a.role==='bridge') {
    slab(.48,0,3.52,4,0,f);
    for(const x of [.48,3.35]) box(x,f,0,x+.17,f+p.rail,4);
  } else if (a.role==='flight-low' || a.role==='flight-high') {
    const high = a.role==='flight-high';
    const treads = halfFlightTreads(high);
    for (const tread of treads) {
      const {y,z0,z1}=tread, bottom=Math.max(0,y-.24);
      slab(STAIR_X,z0,4-STAIR_X,z1,bottom,y);
      for(const x of [STAIR_X-.12,4-STAIR_X]) box(x,bottom,z0,x+.12,Math.min(4,y+.75),z1);
    }
    for(const x of [.5,3.5]) for(const z of [.5,3.5]) {
      const tread = treads.find(t=>z>=t.z0 && z<=t.z1);
      box(x-.14,0,z-.14,x+.14,Math.max(.22,tread.y-.03),z+.14);
    }
  } else if (a.role==='flight-mid') {
    slab(0,0,4,4,2.01,2.25);
    for(const d of [0,3]) edge(d,2.25,2.25+p.rail,.08,3.92,.08,.26);
    for(const x of [.5,3.5]) for(const z of [.5,3.5]) box(x-.14,0,z-.14,x+.14,2.01,z+.14);
  } else if (a.role==='flight-cap') {
    slab(STAIR_X,0,4-STAIR_X,.20,0,f);
  } else if (a.role==='vault-bay') {
    slab(0,0,4,4,0,f);
    box(.12,f,.12,.68,4,.68);
    portal(0,f);portal(3,f);
  } else if (a.role==='vault-crown') {
    box(.12,0,.12,.68,1.05,.68);
    // More samples near the springing edges where the sail is steep. Both
    // heights increase monotonically toward its southeast apex.
    const subdivisions=24;
    const station=i=>4*(1-Math.cos(i*Math.PI/(2*subdivisions)));
    for(let j=0;j<subdivisions;j++) for(let i=0;i<subdivisions;i++) {
      const x0=station(i),z0=station(j),x1=station(i+1),z1=station(j+1);
      box(x0,vaultCrownHeight(x0,z0)-VAULT_SHELL,z0,x1,vaultCrownHeight(x1,z1),z1);
    }
  } else if (a.ports && a.role!=='water' || a.role==='room') {
    slab(0,0,4,4,0,f);
    const enclosed=['hall','room','gallery','arcade'].includes(a.role);
    if (a.role!=='hall' && a.role!=='room') columns();
    for(let d=0;d<4;d++) {
      const open=Boolean(a.ports & 1<<d);
      if (enclosed) {
        if(open) portal(d,f);
        else if(a.lookout && d===2) {
          edge(d,f,1.38);portal(d,1.38,.86,2.52,.65);
        } else edge(d,f,4);
      } else if(!open) edge(d,f,f+p.rail,0,4,.04,.22);
    }
    if(a.hand){
      const left=a.hand==='left', x0=left?.80:4-1.68,x1=left?1.68:4-.80;
      box(0,3.56,0,4,4,.81);box(0,3.56,2.02,4,4,4);
      box(0,3.56,.81,x0,4,2.02);box(x1,3.56,.81,4,4,2.02);
    }
    if (a.role==='room') box(0,p.ceiling,0,4,4,4);
    else if (enclosed) for(let d=0;d<4;d++) edge(d,3.75,4,0,4,0,.62);
  } else if (a.role==='mass') box(0,0,0,4,4,4);
  else if (a.role==='roof') {
    if(a.style===5){
      box(0,0,0,1.90,.25,4);box(2.10,0,0,4,.25,4);
      box(1.90,0,0,2.10,.25,.32);box(1.90,0,3.68,2.10,.25,4);
    } else if(a.style!==3) box(0,0,0,4,.25,4);
    else for(let j=0;j<12;j++) for(let i=0;i<12;i++){
      // Conservative narrow boxes around the real skylit intrados leave the central aperture open.
      const x0=i/3,z0=j/3,x1=(i+1)/3,z1=(j+1)/3;
      const radius=Math.hypot(Math.max(Math.abs(x0-2),Math.abs(x1-2)),Math.max(Math.abs(z0-2),Math.abs(z1-2)));
      if(radius>=1.13) box(x0,0,z0,x1,.25,z1);
      else {
        const y=.77+1.23*Math.sqrt(1-(radius/1.13)**2);
        box(x0,y,z0,x1,2.2,z1);
      }
    }
  }
  else if (a.role==='support') {
    if(a.style===0) box(0,0,0,4,4,4);
    else if(a.style===1) {
      columns();box(0,3.75,0,4,4,4);
      for(const x of [.4,3.6]) for(const z of [.4,3.6]) box(x-.28,0,z-.28,x+.28,.3,z+.28);
    } else if(a.style===2){
      for(const z of [.04,3.18]) {
        box(0,0,z,.78,3.75,z+.67);box(3.22,0,z,4,3.75,z+.67);
        for(let i=0;i<24;i++){
          const l=i*Math.PI/24,h=(i+1)*Math.PI/24;
          box(2+1.22*Math.cos(h),1.87+1.29*Math.min(Math.sin(l),Math.sin(h)),z,2+1.22*Math.cos(l),3.75,z+.67);
        }
      }
      box(0,3.75,0,4,4,4);
    } else {
      box(0,.19,0,4,3.76,.19);box(0,3.65,0,4,4,4);
      const brackets=bracketProfile();
      for(const x of [.31,2.96]) for(let i=1;i<brackets.length;i++) {
        const [z0,y0]=brackets[i-1],[z1]=brackets[i];box(x,y0,z0,x+.73,3.82,z1);
      }
    }
  } else if (a.role==='water') {
    const half=waterHalfFor(a),cuts=[0,2-half,2+half,4];
    slab(0,0,4,4,0,KIT_WATER_BED);
    for(let z=0;z<3;z++) for(let x=0;x<3;x++) {
      if(x===1 && z===1) continue;
      if((x===1 && (a.water & (z===0?1:4))) || (z===1 && (a.water & (x===0?8:2)))) continue;
      slab(cuts[x],cuts[z],cuts[x+1],cuts[z+1],KIT_WATER_BED,KIT_WATER_BANK);
    }
  }
  const result={ floors:new Float32Array(floors), boxes:new Float32Array(boxes) };
  profiles[key]=result;
  return result;
}
export const collisionForAsset=kitNavigation;

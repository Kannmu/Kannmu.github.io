import { KIT_MODULES, KIT_DECK } from './kit-catalog.js';

// Also consumed by the offline solid modeller. Coordinates are metres, not texels.
export const LANDING_END = .72;
export const STAIR_X = .52;
export const stairInset = style => [.52,.575,.44,.645][style];
export const STAIR_N = 18;
export function stairTreads() {
  const treads = [], run = (4 - LANDING_END) / (STAIR_N + 1);
  for (let i = 0; i <= STAIR_N; i++) {
    treads.push({ z0: 4 - (i + 1) * run, z1: 4 - i * run, y: KIT_DECK + (4 - KIT_DECK) * i / STAIR_N });
  }
  return treads;
}
export function profileFor(asset) {
  const {role}=asset,style=asset.hand?0:asset.style;
  return { jamb: [.88,.82,.77][style % 3], spring: [2.01,2.18,2.31][style % 3],
    rise: [1.01,.76,.62][style % 3], column: [.24,.28,.21][style % 3],
    ceiling: role === 'room' && style === 2 ? 3.58 : 3.73,
    wall: [.27,.32,.24][style % 3], rail: .93 + .04 * (style % 3) };
}
export function turnPoint(x,z,r) {
  switch (r & 3) { case 1:return [4-z,x]; case 2:return [4-x,4-z]; case 3:return [z,4-x]; default:return [x,z]; }
}
function footprint(x0,z0,x1,z1,r) {
  const [a,b]=turnPoint(x0,z0,r), [c,d]=turnPoint(x1,z1,r);
  return [Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)];
}
const cache = new Map();
export function kitNavigation(id, turn=0) {
  const r = turn & 3, key=id*4+r;
  if (cache.has(key)) return cache.get(key);
  const a=KIT_MODULES[id];
  if (!a) throw new RangeError(`Unknown Foldlight module ${id}`);
  const floors=[], boxes=[], p=profileFor(a), f=KIT_DECK;
  const floor=(x0,z0,x1,z1,y)=>floors.push(...footprint(x0,z0,x1,z1,r),y,y,0);
  const box=(x0,y0,z0,x1,y1,z1,d=0)=>{
    const [l,n,h,s]=footprint(x0,z0,x1,z1,r+d);
    boxes.push(l,y0,n,h,y1,s);
  };
  const slab=(x0,z0,x1,z1,y0,y1)=>{floor(x0,z0,x1,z1,y1);box(x0,y0,z0,x1,y1,z1);};
  const edge=(d,y0,y1,x0=0,x1=4,z0=0,z1=p.wall)=>box(x0,y0,z0,x1,y1,z1,d);
  const columns=()=>{ for(const x of [.43,3.57]) for(const z of [.43,3.57]) box(x-p.column,f,z-p.column,x+p.column,4,z+p.column); };
  const portal=(d,base)=>{
    const radius=2-p.jamb;
    edge(d,base,4,0,p.jamb);edge(d,base,4,4-p.jamb,4);
    // Use the LOD0 intrados subdivision; conservatively enclose the curve per column.
    for(let i=0;i<16;i++){
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
      edge(d,p.spring+p.rise*Math.min(Math.sin(a),Math.sin(b)),4,
        2+radius*Math.cos(b),2+radius*Math.cos(a));
    }
  };
  if (a.role==='stair' || a.role==='landing') {
    const high=a.role==='landing', STAIR_X=stairInset(a.style);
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
  } else if (a.ports) {
    slab(0,0,4,4,0,f);
    const enclosed=['hall','room','gallery','arcade'].includes(a.role);
    if (a.role!=='hall' && a.role!=='room') columns();
    for(let d=0;d<4;d++) {
      const open=Boolean(a.ports & 1<<d);
      if (enclosed) {
        if(open) portal(d,f);
        else edge(d,f,4);
      } else if(!open) edge(d,f,f+p.rail,0,4,.04,.22);
    }
    if(a.hand){
      const left=a.hand==='left', x0=left?.80:4-1.68,x1=left?1.68:4-.80;
      box(0,3.56,0,4,4,.81);box(0,3.56,2.02,4,4,4);
      box(0,3.56,.81,x0,4,2.02);box(x1,3.56,.81,4,4,2.02);
    }
    if (a.role==='room') box(0,p.ceiling,0,4,4,4);
    else if (enclosed) for(let d=0;d<4;d++) edge(d,3.74,4,0,4,0,.62);
  } else if (a.role==='mass') box(0,0,0,4,4,4);
  else if (a.role==='roof') {
    if(a.style!==3) box(0,0,0,4,.25,4);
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
      columns();box(0,3.59,0,4,4,4);
      for(const x of [.43,3.57]) for(const z of [.43,3.57]) box(x-.35,0,z-.35,x+.35,.3,z+.35);
    } else if(a.style===2){
      for(const z of [.04,3.18]) {
        box(0,0,z,.78,3.59,z+.67);box(3.22,0,z,4,3.59,z+.67);
        for(let i=0;i<16;i++){
          const l=i*Math.PI/16,h=(i+1)*Math.PI/16;
          box(2+1.22*Math.cos(h),1.87+1.29*Math.min(Math.sin(l),Math.sin(h)),z,2+1.22*Math.cos(l),3.59,z+.67);
        }
      }
      box(0,3.59,0,4,4,4);
    } else {
      box(0,.19,0,4,3.76,.19);box(0,3.65,0,4,4,4);
      const brackets=[[0,.54],[.22,.64],[.58,1.73],[1.28,2.62],[2.51,3.30],[3.88,3.67]];
      for(const x of [.31,2.96]) for(let i=1;i<brackets.length;i++) {
        const [z0,y0]=brackets[i-1],[z1]=brackets[i];box(x,y0,z0,x+.73,3.82,z1);
      }
    }
  } else if (a.role==='water') box(0,0,0,4,.23,4);
  const result={ floors:new Float32Array(floors), boxes:new Float32Array(boxes) };
  cache.set(key,result);
  return result;
}
export const collisionForAsset=kitNavigation;

// Recipes live in [0,4]^3. Their origin in metres is (cell - 1/2) * 4.
// A Shape is two vec4s on both sides: centre + kind, half extent + argument.
import { tileId,tileTurn,tileMirror,tileMicro,TILE_TURN_SHIFT } from './world-native-grid.js';
import { KIT_RECIPES, KIT_WATER, KIT_WATER_BED, KIT_DECK, ARCH_RADIUS, BROAD_RADIUS, ARCH_SHOULDER, ARCH_RING, PARAPET, WALL_THICK, FLIGHT_WIDTH, FLIGHT_CHEEK } from './kit-catalog.js';

export const SHAPE = Object.freeze({BOX:0, ARCH_X:1, ARCH_Z:2, COLUMN:3, STAIR:4, WATER:7, LAMP:8, SLAB:9, WALL:11, RAIL:13, RIB_X:14, RIB_Z:15, CHEEK:18});
export const PRIMITIVE_NAMES = Object.freeze(['mass','transverse arch','longitudinal arch','whole column','stair flight',null,null,'water','luminaire','dressed slab',null,'wall cove',null,'coped balustrade','transverse archivolt','longitudinal archivolt',null,null,'stair cheek']);
export const BEVEL=.024, COLUMN_CAP=.32, COLUMN_RINGS=[[.15,COLUMN_CAP],[.27,.255]];
const P=[], O=[], H=[], intern=new Map();
const snap=n=>Math.round(n*65536)/65536;
function box(k,x0,y0,z0,x1,y1,z1,arg=0){
  const ends=[x0,y0,z0,x1,y1,z1].map(snap);
  const half=ends.slice(3).map((v,i)=>(v-ends[i])/2);
  if(half.some(v=>v<=0))return;
  // If two axes clip both ends, at most one axis can bevel. Its rounded
  // field is exactly the box (1-Lipschitz), so use the analytic section.
  if(k===9&&half.filter(h=>h===2).length>=2)k=0;
  const row=[...half.map((v,i)=>ends[i]+v),k,...half,arg],key=row.join(':');
  if(!intern.has(key)){intern.set(key,P.length/8);P.push(...row);}
  O.push(intern.get(key));
}
const D=KIT_DECK,B=KIT_WATER_BED,W=KIT_WATER,soffit=4-D;
// A face frame uses u along the wall and v into the room. Reverse u for
// the far faces so a left-hand jamb keeps the same meaning after rotation.
function edge(d,kind,u,U,v,V,y,Y,arg=0){
  if(d===0)box(kind,u,y,v,U,Y,V,arg);else if(d===1)box(kind,4-V,y,u,4-v,Y,U,arg);
  else if(d===2)box(kind,4-U,y,4-V,4-u,Y,4-v,arg);else box(kind,v,y,4-U,V,Y,4-u,arg);
}
// A return owns the entire perpendicular corner. Trim the other wall,
// preserving the centre of its circular bore even for unequal returns.
function aperture(d,form,thick,lo,hi,sill=false,l=0,r=0){
  if(form==='wall')edge(d,0,l,4-r,0,thick,lo,hi);
  else{if(form==='arch'){const t=Math.max(l,r);edge(d,d%2?2:1,t,4-t,0,thick,lo,hi,ARCH_RADIUS);
      if(l<t)edge(d,0,l,t,0,thick,lo,hi);if(r<t)edge(d,0,4-t,4-r,0,thick,lo,hi);
    }else{edge(d,0,l,2-ARCH_RADIUS,0,thick,lo,hi);edge(d,0,2+ARCH_RADIUS,4-r,0,thick,lo,hi);edge(d,0,2-ARCH_RADIUS,2+ARCH_RADIUS,0,thick,hi-.48,hi);}
    if(sill)edge(d,0,2-ARCH_RADIUS,2+ARCH_RADIUS,0,WALL_THICK,lo,lo+PARAPET);
  }
}
function deck(mask,k,lo,hi){while(mask){const q=31-Math.clz32(mask&-mask),x=q&1,z=q>>1,w=!x&&(mask&(2<<q))?2:1,line=((1<<w)-1)<<q,h=!z&&(mask&(line<<2))===(line<<2)?2:1;
  box(k,2*x,lo,2*z,2*(x+w),hi,2*(z+h));mask&=~(line|(h===2?line<<2:0));}}
function oculus(){for(const [x,z,X,Z] of [[0,0,1.15,4],[2.85,0,4,4],[1.15,0,2.85,1.15],[1.15,2.85,2.85,4]])box(9,x,soffit,z,X,4,Z);}
function flight(a){const hi=a.role.endsWith('hi'),ct=a.volume===0,base=D-(hi?4:0),left=(4-FLIGHT_WIDTH)/2,right=4-left;
  box(4,left,0,0,right,hi?D:4,4,base);
  for(const x of [left-FLIGHT_CHEEK,right])box(18,x,0,0,x+FLIGHT_CHEEK,hi?D+.8:4,4,base);
  if(!ct){for(const d of [1,3]){if(a.faces[d]<=1)edge(d,0,0,4,0,left-FLIGHT_CHEEK,0,hi?soffit:4);else edge(d,0,0,4,0,left-FLIGHT_CHEEK,0,D);}if(a.faces[hi?2:0]===1)edge(hi?2:0,0,left-FLIGHT_CHEEK,4-left+FLIGHT_CHEEK,0,.32,hi?D+.96:0,hi?soffit:soffit-1.6);if(hi)box(0,0,soffit,0,4,4,4);}
}
for(const a of KIT_RECIPES){const first=O.length,r=a.role,v=a.volume,wet=v===4||v===5,building=v===2||v===5,hi=r.endsWith('_hi')||r==='cistern_lantern',lo=r.endsWith('_lo');let lamp=0;
  if(r==='solid')box(0,0,0,0,4,4,4);
  else if(r.startsWith('stair_'))flight(a);
  else if(r!=='air'){
    const foot=hi?0:wet?B:D,ceil=lo?4:soffit;
    if(!hi){box(0,0,0,0,4,foot,4);if(wet)box(7,0,W-.004,0,4,W,4);}
    if(building&&!lo){if(a.requiresSky)oculus();else box(0,0,soffit,0,4,4,4);}
    // Both transverse arches of the upper cistern extend to the outer faces.
    // Their solid jambs already contain the four full-height corner boxes.
    const vaultedCap=r==='cistern_tall_hi'||r==='cistern_lantern';
    let jambs=vaultedCap?15:0;
    const returnDepth=d=>{const f=a.faces[d];return f===1?.35:f===0||f===9?.55:f===2&&!['rect_hall','corridor','court_wall','court_lintel','court_arch'].includes(r)?.35:0;};
    for(let d=0;d<4;d++){
      const f=a.faces[d];let form=null,depth=.35,sill=false;
      if(building){if(f===1)form='wall';else if(f===0||f===9){depth=.55;form=r==='court_wall'?'wall':r==='court_lintel'?'lintel':'arch';sill=f===0;}
        else if(f===2&&r!=='rect_hall'&&r!=='corridor'&&r!=='court_wall'&&r!=='court_lintel'&&r!=='court_arch')form=r==='rect_hall'?'lintel':'arch';
        if(lo&&r==='tall_arcade_lo'&&d===0){for(const u of [0,2+ARCH_RADIUS])edge(d,0,u,u+2-ARCH_RADIUS,0,.55,foot,ceil);edge(d,9,2-ARCH_RADIUS,2+ARCH_RADIUS,0,WALL_THICK,foot,foot+PARAPET);}
        else if(form)aperture(d,form,depth,foot,ceil,sill&&!hi,d%2?returnDepth((d+3)&3):0,d%2?returnDepth((d+1)&3):0);
        if(form)jambs|=[3,10,12,5][d];
      }else if(f===0||f===3)edge(d,9,0,4,0,WALL_THICK,foot,Math.max(foot,W)+PARAPET);
    }
    // The broad rectangular portals share corner jambs and roof lintels.
    if(building)for(let q=0;q<4;q++)if(!(jambs&1<<q)){const x=q&1?3.65:0,z=q&2?3.65:0;box(0,x,foot,z,x+.35,ceil,z+.35);}
    if(r==='cistern_tall_lo'||r==='cistern_tall_hi'||r==='cistern_lantern')for(const x of [.68,3.32])for(const z of [.68,3.32]){
      if(!hi)box(0,x-.42,B,z-.42,x+.42,D,z+.42);box(3,x-.36,hi?0:D,z-.36,x+.36,ceil,z+.36,.33);}
    if(vaultedCap){aperture(0,'arch',.55,0,ceil);aperture(2,'arch',.55,0,ceil);}
  }H.push(first,O.length-first,lamp,Number(wet&&!hi));
}
export const primitives=new Float32Array(P),ops=new Uint32Array(O),modules=new Uint32Array(H);
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const len3=(a,b,c)=>Math.sqrt(a*a+b*b+c*c);
const boxD=(a,b,c)=>len3(Math.max(a,0),Math.max(b,0),Math.max(c,0))+Math.min(Math.max(a,b,c),0);
export const smoothUnion=(a,b,k)=>Math.min(a,b)-Math.max(k-Math.abs(a-b),0)**2/(4*k);
const cyl=(a,b)=>Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0);
export function recipeXZ(x,z,word){
  const turn=tileTurn(word),u=turn===1?z:turn===2?4-x:turn===3?4-z:x;
  return [tileMirror(word)?4-u:u,turn===1?4-x:turn===2?4-z:turn===3?x:z];
}
export const inverseWord=w=>tileMirror(w)?w:((4-tileTurn(w))&3)<<TILE_TURN_SHIFT;
// Exact distance from the vertical spine to each rounded band before blending.
function columnField(X,Z,lo,hi,b,rad){
  const r=Math.hypot(X,Z);
  const band=(y,h,R)=>cyl(r-R+BEVEL,Math.max(lo-y,y-hi)-h+BEVEL)-BEVEL;
  let d=band(0,b,rad);
  for(const [end,R] of COLUMN_RINGS){const h=end*.5;
    d=smoothUnion(d,Math.min(band(-b+h,h,R),band(b-h,h,R)),BEVEL);
  }
  const abacus=boxD(Math.abs(X)-COLUMN_CAP+BEVEL,Math.max(lo-b+.055,b-.055-hi)-.055+BEVEL,Math.abs(Z)-COLUMN_CAP+BEVEL)-BEVEL;
  return Math.max(smoothUnion(d,abacus,BEVEL),Math.max(lo,-hi)-b);
}
export const stairTop=(z,base=D)=>base+clamp(Math.floor((4-z)*6.25),0,24)/6;
// Nearest point on the sawtooth, not a discontinuous height difference.
function stairField(x,y,z,base){
  const k=4-z,w=4/25,h=1/6;
  const j=clamp(Math.round((k*w+(y-base)*h)/(w*w+h*h)),0,24);
  let d=Infinity;
  for(let m=Math.max(0,j-1);m<=Math.min(24,j+1);m++){
    const u=k-m*w,v=y-base-m*h;
    d=Math.min(d,Math.hypot(u-clamp(u,0,w),v));
    if(m)d=Math.min(d,Math.hypot(u,v-clamp(v,-h,0)));
  }
  return Math.max((y>stairTop(z,base)?1:-1)*d,(base+k-.42-y)*Math.SQRT1_2);
}
// Suppress the bevel on clipped lattice planes, not on their neighbours. A run
// of upper decks therefore has a flat surface all the way through a cell face.
function clipRound(k,c,h,t){return (t>=0?c+h>=4:c-h<=0)?0:k;}
export function primitiveDistance(op,x,y,z,word=0,spine=0){
  const n=8*op,cx=P32[n],cy=P32[n+1],cz=P32[n+2],kind=P32[n+3],a=P32[n+4],b=P32[n+5],c=P32[n+6],v=P32[n+7];
  const X=x-cx,Y=y-cy,Z=z-cz,ax=Math.abs(X)-a,ay=Math.abs(Y)-b-spine,az=Math.abs(Z)-c;
  const outer=boxD(ax,ay,az);
  if(kind===3)return Math.max(outer,columnField(X,Z,Y-spine,Y+spine,b,v+.006*(tileMicro(word)&3)));
  if(kind===4||kind===18){
    if(kind===4)return Math.max(outer,stairField(X,y,z,v));
    const rise=v+4-z;
    return Math.max(outer,(y-rise-.80)*Math.SQRT1_2,(rise-.42-y)*Math.SQRT1_2);
  }
  if(kind===0||kind===7)return outer;
  if(kind===11)return Math.max(outer,smoothUnion((Math.abs(v)>1.5?Z:X)*Math.sign(v)+BEVEL*.5,Y+BEVEL*.5,BEVEL));
  if(kind===1||kind===2||kind===14||kind===15){
    const rib=kind>=14,zx=kind===2||kind===15,rise=Y-b+(rib?ARCH_RING:ARCH_SHOULDER)+v;
    const across=zx?Z:X,far=Math.max(0,rise+spine),near=Math.max(0,rise-spine);
    let d=v-Math.hypot(across,far);
    if(rib)d=Math.max(d,Math.hypot(across,near)-v-ARCH_RING);
    else if(a===2&&c===2)d=Math.max(d,v-Math.hypot(zx?X:Z,far));
    return Math.max(outer,d);
  }
  const bevel=kind===8?.015:BEVEL;
  const rounded=Math.max(outer,boxD(ax+clipRound(bevel,cx,a,X),ay+clipRound(bevel,cy,b,Y),az+clipRound(bevel,cz,c,Z))-bevel);
  if(kind===13){
    const body=boxD(ax+(a<c?.032:0),ay,az+(a<c?0:.032));
    const cap=Math.max(rounded,cy+b-.11-y);
    return Math.max(rounded,smoothUnion(body,cap,BEVEL));
  }
  return rounded;
}
const P32=primitives;
export function distance(word,x,y,z,water=0,skipPiers=false){
  const id=tileId(word);if(id<1)return Infinity;
  const [u,v]=recipeXZ(x,z,word),h=id*4,end=modules[h]+modules[h+1];let d=Infinity;
  for(let n=modules[h];n<end;n++){
    const op=ops[n],k=P32[op*8+3];if((k===7)!==!!water||skipPiers&&k===3)continue;
    d=Math.min(d,primitiveDistance(op,u,y,v,word));
  }
  return d;
}

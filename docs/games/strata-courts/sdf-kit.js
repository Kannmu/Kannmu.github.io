// Recipes live in [0,4]^3. Their origin in metres is (cell - 1/2) * 4.
// A Shape is two vec4s on both sides: centre + kind, half extent + argument.
import { tileId,tileTurn,tileMirror,tileMicro,TILE_TURN_SHIFT } from './world-native-grid.js';
import { KIT_MODULES, KIT_WATER, KIT_WATER_BED, KIT_DECK, ARCH_RADIUS, BROAD_RADIUS, ARCH_SHOULDER, ARCH_RING, PARAPET, WALL_THICK, FLIGHT_WIDTH, FLIGHT_CHEEK, bayAxis } from './kit-catalog.js';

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
// Greedy two-by-two rectangles: adjoining octants of one material have no
// coincident caps inside a pool, continuous deck or massive wall.
function rects(mask,draw){
  for(let i=0;i<4;i++)if(mask&(1<<i)){
    const x=i&1,z=i>>1,w=!x&&(mask&(2<<i))?2:1,strip=((1<<w)-1)<<i;
    const h=!z&&(mask&(strip<<2))===(strip<<2)?2:1;
    draw(2*x,2*z,2*(x+w),2*(z+h));mask&=~(strip|(h===2?strip<<2:0));
  }
}
const mask=(a,pred)=>[0,1,2,3].reduce((bits,q)=>bits|(Number(pred(a.corners[q],a.corners[q+4],q))<<q),0);
const plane=(bits,k,lo,hi)=>rects(bits,(x,z,X,Z)=>box(k,x,lo,z,X,hi,Z));
function wellPlane(bits,k,lo,hi){
  rects(bits,(x,z,X,Z)=>{
    for(const [x0,z0,x1,z1] of [[0,0,1.22,4],[2.78,0,4,4],[1.22,0,2.78,1.22],[1.22,2.78,2.78,4]])
      box(k,Math.max(x,x0),lo,Math.max(z,z0),Math.min(X,x1),hi,Math.min(Z,z1));
  });
}
function column(x,z,base,top,r=.185){box(3,x-COLUMN_CAP,base,z-COLUMN_CAP,x+COLUMN_CAP,top,z+COLUMN_CAP,r);}
const D=KIT_DECK, B=KIT_WATER_BED, W=KIT_WATER;
const roofY=3.78;
function flight(a){
  const upper=a.role==='landing',base=D-(upper?4:0);
  const left=(4-FLIGHT_WIDTH)/2,right=4-left,cheek=FLIGHT_CHEEK,aisle=left-cheek,farAisle=right+cheek;
  box(4,left,0,0,right,upper?D:4,4,base);
  for(const x of [aisle,right]){
    box(18,x,0,upper?.72:0,x+cheek,upper?D+.80:4,upper?4:3.28,base);
    // At the head the landing returns over the top treads on both sides.
    // Leave an .80 m clear central approach and join each wing to its aisle.
    const wing=upper?.23:0;
    box(9,x-(x===right?wing:0),0,upper?0:3.28,x+cheek+(x===aisle?wing:0),D,upper?.72:4);
  }
  const sides=(bits,k,lo,hi)=>rects(bits,(x,z,X,Z)=>{
    box(k,x,lo,z,Math.min(X,aisle),hi,Z);box(k,Math.max(x,farAisle),lo,z,X,hi,Z);
  });
  sides(a.floorMask&~a.wetMask,9,0,D);sides(a.wetMask,9,0,B);sides(a.wetMask,7,W-.004,W);
  const stoneFoot=mask(a,b=>b===2),stoneHead=mask(a,(_,t)=>t===2);
  if(!upper)plane(stoneFoot,0,0,D);else sides(stoneFoot,0,0,D);
  if(upper)plane(stoneHead,0,3.06,4);
  sides(stoneHead,0,0,4);sides(mask(a,(_,t)=>t===1),9,roofY,4);
  // The receiving portal can be deep above the upper landing; the lower
  // lintel stays over the threshold and does not roof the first riser.
  box(1,0,D,upper?0:3.85,4,4,upper?.48:4,BROAD_RADIUS);
}
function abutments(mask){
  // Opposite bearings have a through beam; adjacent bearings meet on the
  // return. Stop the unseated ends short of the other two lattice faces.
  for(const s of [.37,3.23]){
    if(mask&5)box(9,s,D-.32,mask&1?0:.37,s+.40,D-.015,mask&4?4:3.63);
    if(mask&10)box(9,mask&8?0:.37,D-.32,s,mask&2?4:3.63,D-.015,s+.40);
  }
}
// In a bay, u follows the arcade and v crosses its wall or bank.
function bayBox(axis,k,u,y,v,U,Y,V,arg=0){
  if(axis)box(k,u,y,v,U,Y,V,arg);else box(k,v,y,u,V,Y,U,arg);
}
function architecture(a,roof){
  const r=a.role,axis=r==='arcade'?0:bayAxis(roof),arch=axis?1:2,across=axis?2:1;
  const put=(...args)=>bayBox(axis,...args);
  const high=roof===10||roof===12,near=high?2:0;
  if(r==='vault'){box(1,0,D,0,4,4,4,BROAD_RADIUS);return;}
  if(!['arcade','enfilade','loggia','waterhall'].includes(r))return;
  const transverse=r==='arcade'||r==='enfilade',wet=r==='waterhall';
  const k=transverse?across:arch,lo=r==='enfilade'?near:0,hi=r==='enfilade'?near+2:4;
  const radius=r==='enfilade'?.74:wet?BROAD_RADIUS:ARCH_RADIUS;
  // The vault carries the ceiling; the concentric ring projects beyond both
  // faces. The extrados is a real curve, not another rectangular spandrel.
  const spring=4-ARCH_SHOULDER-radius-.12,foot=wet?B:D;
  const frame=(kind,depth,top,R)=>transverse?put(kind,2-depth,foot,lo,2+depth,top,hi,R):put(kind,lo,foot,2-depth,hi,top,2+depth,R);
  frame(k,.34,4,radius+.12);frame(k+13,.50,spring+radius+ARCH_RING,radius);
  if(wet){const edge=2+(high?-.26:.26);put(0,0,B,Math.min(2,edge),4,(D+B)/2,Math.max(2,edge));}
}
for(const a of KIT_MODULES){
  const first=O.length,r=a.role,wet=a.wetMask,dry=a.floorMask&~wet;
  const solidHi=mask(a,(_,t)=>t===2),inside=mask(a,(_,t)=>t===1);
  let lamp=0;
  if(r==='stair'||r==='landing')flight(a);
  else {
    const deck=r==='lantern'?wellPlane:plane;
    // Dry foot patches transfer through a common plinth; a receiving beam
    // carries the roof patches. A load bit does not mean 'add a column'.
    deck(dry&a.loadFoot,9,0,D);deck(dry&~a.loadFoot,9,D-.20,D);
    deck(wet,9,0,B);deck(wet,7,W-.004,W);
    plane(solidHi&a.loadFoot,0,0,4);plane(solidHi&~a.loadFoot,0,D,4);
    if(r==='skylight'||r==='lantern')wellPlane(inside,9,roofY,4);
    else plane(inside,9,roofY,4);
    if(r==='room'||r==='arcade'){
      // Two ribs divide the soffit into four recessed coffers.
      box(0,0,roofY-.16,1.88,4,roofY,2.12);box(0,1.88,roofY-.16,0,2.12,roofY,4);
    }
    if(r==='room'&&a.loadFoot&&!(a.loadFoot&(a.loadFoot-1))){
      const q=31-Math.clz32(a.loadFoot);column(q&1?3.46:.54,q&2?3.46:.54,D,roofY,.20);
    }
    if(r==='skylight'){box(8,1.38,roofY-.056,1.10,2.62,roofY+.004,1.20);lamp=O.at(-1)+1;}

    for(let q=0;q<4;q++)if(dry&(1<<q)){
      const x=(q&1)*2,z=(q>>1)*2;
      if(solidHi&(1<<(q^1))){const s=x?1:-1;box(11,2+(s<0?-BEVEL:0),D,z,2+(s>0?BEVEL:0),D+BEVEL,z+2,s);}
      if(solidHi&(1<<(q^2))){const s=z?1:-1;box(11,x,D,2+(s<0?-BEVEL:0),x+2,D+BEVEL,2+(s>0?BEVEL:0),2*s);}
      const voids=15&~(a.floorMask|solidHi);
      if(voids&(1<<(q^1)))box(0,x?2:2-WALL_THICK,D,z,x?2+WALL_THICK:2,D+PARAPET,z+2);
      if(voids&(1<<(q^2)))box(0,x,D,z?2:2-WALL_THICK,x+2,D+PARAPET,z?2+WALL_THICK:2);
    }
    if((a.floorMask===6||a.floorMask===9)&&a.floorComponents.length===1){
      for(let q=0;q<4;q++)if(!((solidHi|a.floorMask)&(1<<q))){
        const x=(q&1)?2:1.52,z=(q&2)?2:1.52;box(9,x,D-.20,z,x+.48,D,z+.48);
      }
    }
    architecture(a,inside);
  }
  if(a.anchorMask)abutments(a.anchorMask);
  H.push(first,O.length-first,lamp,Number(!!wet));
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

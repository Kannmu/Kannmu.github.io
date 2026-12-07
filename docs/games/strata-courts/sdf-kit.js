// A prototype is a list of analytic solids in a 4 m cube. Both processors consume
// these exact f32 rows: (centre.xyz, kind), (AABB half-size.xyz, parameter).
import { appendCandidateMasks } from './sdf-masks.js';
import { tileId,tileTurn,tileMirror,TILE_TURN_SHIFT } from './world-native-grid.js';
import { KIT_RECIPES,KIT_DECK as D,KIT_WATER as W,ARCH_RADIUS,PARAPET,FLIGHT_WIDTH,FLIGHT_CHEEK } from './kit-catalog.js';

export const SHAPE=Object.freeze({BOX:0,ARCH_X:1,ARCH_Z:2,MONOLITH_PIER:3,STAIR_GENTLE:4,BARREL_X:5,BARREL_Z:6,WATER:7,SPRING_DRUM:8,DRESSED_SLAB:9,GROIN_VAULT:10,COFFERED_SLAB:11,STEPPED_ARCH_X:12,STEPPED_ARCH_Z:13,OCULUS_VAULT:14,DOME_VAULT:15,OCULUS_DOME:16,BED:17,STAIR_PARAPET:18,BLIND_ARCH_X:19,BLIND_ARCH_Z:20});
export const PRIMITIVE_NAMES=Object.freeze(['ashlar','arch (X section)','arch (Z section)','monolith pier','gentle flight','barrel (X section)','barrel (Z section)','water','annular spring course','dressed slab','groin vault','coffered soffit','stepped arch (X)','stepped arch (Z)','pierced groin vault','hemispherical shell','round oculus dome','pool bed','stair parapet','blind arch (X)','blind arch (Z)']);
export const BEVEL=.018, PIER_RADIUS=.42, COLUMN_CAP=.58, BASE_HEIGHT=.24, CAPITAL_HEIGHT=.26, FILLET=.035;
export const TREAD=4/12, RISE=2/12, SOFFIT=.36, BANK_WIDTH=.95, BANK_HEIGHT=.55, RIB_WIDTH=.22, POCKET_DEPTH=.30;
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export const smoothUnion=(a,b,k)=>Math.min(a,b)-Math.max(k-Math.abs(a-b),0)**2/(4*k);
const P=[],O=[],H=[],intern=new Map(),programs=new Map();
function shape(k,x,y,z,X,Y,Z,arg=0){
  if(X<=x||Z<=z||Y<y||Y===y&&k!==17)return;
  const row=[(x+X)/2,(y+Y)/2,(z+Z)/2,k,(X-x)/2,(Y-y)/2,(Z-z)/2,arg].map(Math.fround),key=row.join(':');
  if(!intern.has(key)){intern.set(key,P.length/8);P.push(...row);}const op=intern.get(key);O.push(op);return op;
}
function edge(d,k,u,U,v,V,y,Y,arg=0){
  if(d===0)return shape(k,u,y,v,U,Y,V,arg);if(d===1)return shape(k,4-V,y,u,4-v,Y,U,arg);
  if(d===2)return shape(k,4-U,y,4-V,4-u,Y,4-v,arg);return shape(k,v,y,4-U,V,Y,4-u,arg);
}
function guard(d){edge(d,9,0,4,0,.4,0,D+PARAPET);edge(d,d%2?2:1,0,4,0,.4,0,4,ARCH_RADIUS);}
function blind(d,thick,foot,top){edge(d,d%2?20:19,0,4,0,thick,foot,top,(d===0||d===3?1:-1)*ARCH_RADIUS);}
function facade(d,f,foot,top,deck){
  if(f===27)blind(d,.58,foot,top);
  if(f===28)edge(d,9,0,4,0,.36,foot,deck+PARAPET);
  if(f===29){
    // Three masonry piers carry two upper archivolts. Four smaller upright
    // stones pass loads from the handrail to its bottom course; gaps are air.
    for(const [u,U] of [[0,.24],[1.76,2.24],[3.76,4]])edge(d,9,u,U,0,.58,foot,top);
    edge(d,9,0,4,0,.38,foot,foot+.12);edge(d,9,0,4,0,.38,foot+PARAPET-.12,foot+PARAPET);
    for(const u of [.64,1.31,2.69,3.36])edge(d,9,u-.075,u+.075,.065,.315,foot+.12,foot+PARAPET-.12);
  }
  if(f===30)for(const u of [0,2])edge(d,d%2?13:12,u,u+2,0,.58,foot,top-.30,.76);
}
function flight(a){
  const phase=a.flight,head=phase>2,back=phase===2||phase===4;
  const base=D+(back?2:0)-(head?4:0),l=(4-FLIGHT_WIDTH)/2,r=a.wide?4:4-l;
  // Clip only at actual ownership planes. Phase four contains the last few
  // treads and both parapets; phase three is overhead clearance, not a landing.
  const ymin=Math.max(0,base-SOFFIT),tmax=Math.min(4,base+2),pmax=Math.min(4,base+2+PARAPET);
  shape(4,l,ymin,0,r,tmax,4,base);
  for(const x of (a.wide?[l-FLIGHT_CHEEK]:[l-FLIGHT_CHEEK,r]))shape(18,x,ymin,0,x+FLIGHT_CHEEK,pmax,4,base);
  if(a.wide&&phase===1)edge(2,0,0,4,0,.40,3.40,4);
  if(head&&!a.outdoor)shape(9,0,3.60,0,4,4,4);
  for(let d=0;d<4;d++){
    const f=a.faces[d];facade(d,f,0,4,D);if(f===1)blind(d,.4,0,4);if(f===24)guard(d);
    if(f===0){edge(d,d%2?13:12,0,4,0,.58,0,4,ARCH_RADIUS);edge(d,9,0,4,0,.30,0,D+PARAPET);}
  }
}
// Each axial boundary owns HALF of the transverse pier/arch. Two adjoining
// solved bays make one structural frame, not two freestanding column rows.
// A blind side returns into its recessed side arch; the axial passage remains
// 2.64 m clear throughout both storeys, with a stepped spring capital at 6 m.
function naveFrame(d,upper){
  const radius=1.32,depth=.32;
  if(upper)edge(d,d%2?13:12,0,4,0,depth,0,3.54,radius);
  for(const right of [false,true]){
    const band=(k,width,thickness,y,Y)=>edge(d,k,right?4-width:0,right?4:width,0,thickness,y,Y);
    if(upper){band(9,.59,.39,0,1.76);band(9,.64,.44,1.75,1.85);band(9,.70,.49,1.84,1.94);}
    else{band(9,.59,.39,D,4);band(9,.70,.51,D,D+.17);band(9,.65,.45,D+.16,D+.27);}
  }
}
function roof(s,uncapped){
  if(s==='cistern_oculus'||s==='cistern_vault'&&uncapped){shape(14,0,1.82,0,4,4,4,1.94);return;}
  if(s==='dome'||s==='dome_oculus'){
    for(const x of [0,3.54])for(const z of [0,3.54])shape(0,x,0,z,x+.46,1.72,z+.46);
    shape(8,0,1.72,0,4,2,4,1.78);shape(s==='dome'?15:16,0,2,0,4,4,4,2);return;
  }
  if(s==='skylight'){
    shape(9,0,3.54,0,1.55,4,4);shape(9,2.45,3.54,0,4,4,4);return;
  }
  if(s==='cistern_vault'){shape(10,0,1.82,0,4,4,4,1.94);return;}
  if(s==='nave_hi'){shape(11,0,3.43,0,4,4,4);return;}
  shape(9,0,3.60,0,4,4,4);
}
for(const a of KIT_RECIPES){
  const first=O.length,s=a.section,r=a.role,wet=a.volume===4||a.volume===5;
  const upper=s==='dome'||s==='dome_oculus'||/(?:_mid|_hi|_vault|_oculus)$/.test(s??'')&&s!=='water',openTop=/(?:_lo|_mid)$/.test(s??'');
  const indoor=a.volume===2||a.volume===5;let water=0;
  if(s==='mass')shape(0,0,0,0,4,4,4);
  else if(s==='undercroft'){
    for(const x of [0,3.52])for(const z of [0,3.52])shape(0,x,0,z,x+.48,4,z+.48);
    for(const x of [0,3.38])for(const z of [0,3.38])shape(9,x,0,z,x+.62,.25,z+.62);
    for(let d=0;d<4;d++)edge(d,9,0,4,0,.48,3.66,4);
  }else if(s==='bridge_arch'){
    // The full-width barrel spans longitudinally (Z); its two heavy spring
    // piers descend to the bottom joint. The next deck sits directly on its back.
    shape(6,0,0,0,4,4,4,1.35);
    for(const z of [0,3.38])shape(9,0,0,z,4,.34,z+.62);
  }
  else if(a.flight)flight(a);
  else if(r!=='air'&&s!=='air'){
    if(!upper){if(wet){const margin=d=>[6,17].includes(a.faces[d])?0:BANK_WIDTH;
      shape(17,0,0,0,4,0,4);water=1+shape(7,margin(3),W-.002,margin(0),4-margin(1),W,4-margin(2));
    }else shape(9,0,0,0,4,D,4);}
    if(indoor&&!openTop)roof(s,a.uncapped);
    for(let d=0;d<4;d++){
      const f=a.faces[d],foot=upper?0:wet?0:D,y1=openTop||upper?4:3.60;
      facade(d,f,foot,y1,D);
      if(wet&&!upper&&f!==6&&f!==17){edge(d,9,0,4,0,BANK_WIDTH,0,BANK_HEIGHT);edge(d,9,0,4,BANK_WIDTH,BANK_WIDTH+TREAD,0,BANK_HEIGHT/2);}
      if(indoor){
        if((s==='nave_lo'||s==='nave_hi')&&(f===16||f===23)){naveFrame(d,upper);continue;}
        if(s==='platform'&&f===15&&!a.outdoor)edge(d,d%2?13:12,0,4,0,.58,D,3.60,1.26);
        if(f===24)guard(d);if(a.seatFace===d||((a.seats??0)&(1<<d))&&f===2)edge(d,d%2?2:1,0,4,0,.4,0,y1,ARCH_RADIUS);
        if(f===1)blind(d,.40,foot,y1);
        if([0,5,9,23,163].includes(f)){
          const exterior=f===0||f===9||f===163,stepped=exterior||f===23;
          const thick=exterior?.58:.40;
          if((s==='nave_lo'||s==='atrium_lo'||s==='atrium_mid')&&(f===0||f===23)){
            // Tall stacked mouths have no floating mid-storey lintel. Their
            // keyed upper module supplies the spring and the concentric crown.
            edge(d,0,0,2-ARCH_RADIUS,0,thick,foot,4);edge(d,0,2+ARCH_RADIUS,4,0,thick,foot,4);
          }else edge(d,stepped?(d%2?13:12):(d%2?2:1),0,4,0,thick,foot,y1,ARCH_RADIUS);
          if(f===0&&!upper)edge(d,9,0,4,0,.30,foot,Math.max(foot,wet?BANK_HEIGHT:0)+PARAPET);
        }
      }else if(a.archDeck&&f===3)edge(d,9,0,4,0,.42,D,D+PARAPET);
      else if(f===0||(s==='bridge'||a.bridgeLanding)&&f===3)edge(d,9,0,4,0,.28,foot,Math.max(foot,wet?BANK_HEIGHT:0)+PARAPET);
    }
    if(a.pier){const x=.72,z=.72,ends=(upper?0:1)|(openTop||a.uncapped?0:2);shape(3,x-COLUMN_CAP,0,z-COLUMN_CAP,x+COLUMN_CAP,ends&2?(s==='cistern_oculus'?3.57:3.52):4,z+COLUMN_CAP,ends);}
    if((s==='gallery'||r==='cloister')&&a.axis!=null){
      // A crossing has perpendicular vaults: the transverse bore preserves
      // headroom through its side opening rather than sealing a declared port.
      const side=a.axis?0:1,cross=a.faces[side]!==1||a.faces[side+2]!==1;
      shape(r!=='cloister'&&cross?10:a.axis?6:5,0,r==='cloister'&&cross?2.48:1.82,0,4,3.60,4,1.73);
    }
  }
  const count=O.length-first,key=O.slice(first).join(':');
  // Many topologically distinct sockets bind exactly the same geometry. Share
  // the interned opcode range AND its derived masks, never duplicate both.
  const shared=programs.get(key);if(shared){O.length=first;H.push(shared.first,count,shared.flags,water);continue;}
  if(count>32)throw RangeError('Analytic prototype exceeds the candidate bitset');
  appendCandidateMasks(O,first,count,P);
  let certificate=0;for(let axis=0;axis<3;axis++){
    for(let side=0;side<2;side++){const plane=side?3.98:.02;
      for(let j=0;j<count;j++){const i=8*O[first+j],kind=P[i+3];if(![0,9].includes(kind)&&!(axis===1&&side===1&&[10,11].includes(kind)))continue;
        if(P[i+axis]-P[i+4+axis]>plane||P[i+axis]+P[i+4+axis]<plane)continue;
        if([0,1,2].filter(a=>a!==axis).every(a=>P[i+a]===2&&P[i+4+a]===2)){certificate|=1<<(2*axis+side);break;}
      }
    }
  }
  const flags=(0x80000000|certificate|(s==='mass'?64:0))>>>0;
  programs.set(key,{first,flags});H.push(first,count,flags,water);
}
export const primitives=new Float32Array(P),ops=new Uint32Array(O),modules=new Uint32Array(H);
export function recipeXZ(x,z,word){const turn=tileTurn(word),u=turn===1?z:turn===2?4-x:turn===3?4-z:x;
  return [tileMirror(word)?4-u:u,turn===1?4-x:turn===2?4-z:turn===3?x:z];}
export const inverseWord=w=>tileMirror(w)?w:((4-tileTurn(w))&3)<<TILE_TURN_SHIFT;
const sdBox=(x,y,z)=>Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(Math.max(x,y,z),0);
const sdSection=(r,y)=>Math.hypot(Math.max(r,0),Math.max(y,0))+Math.min(Math.max(r,y),0);
const cut=(c,h,sign)=>sign<0?c-h>1e-6:c+h<4-1e-6;
// The bevel is an 18 mm mitre. Only real edges are cut; a clipped shared
// plane is neither an edge nor a reason to interrupt a flat neighbouring deck.
function bevelField(c,h,q,spine,outer){
  const d=q.map((v,i)=>cut(c[i],h[i],v<0?-1:1)?Math.abs(v)-h[i]-(i===1?spine:0):-Infinity);
  return Math.max(outer,(Math.max(d[0]+d[1],d[1]+d[2],d[0]+d[2])+BEVEL)*Math.SQRT1_2);
}
export const stairTop=(z,base=D)=>base+(clamp(Math.floor((4-z)/TREAD),0,11)+1)*RISE;
function treadD(y,z,base){
  const k=4-z,j=clamp(Math.round((k*TREAD+(y-base-RISE)*RISE)/(TREAD*TREAD+RISE*RISE)),0,11);let d=Infinity;
  for(let m=Math.max(0,j-1);m<=Math.min(11,j+1);m++){
    const u=k-m*TREAD,v=y-base-(m+1)*RISE;
    d=Math.min(d,Math.hypot(u-clamp(u,0,TREAD),v));if(m)d=Math.min(d,Math.hypot(u,v-clamp(v,-RISE,0)));
  }return (y>stairTop(z,base)?1:-1)*d;
}
const openRadius=(x,y,r)=>r-Math.hypot(x,Math.max(0,y));
const capStart=top=>top-CAPITAL_HEIGHT+.07;
// Smooth union of two *quadratic radial* fields. Their difference depends
// only on y: even inside the tiny blended collar the ray equation is quadratic.
const flare=(y,top)=>-smoothUnion(0,-.55*(y-capStart(top)),FILLET);
function pierField(X,Z,lo,hi,b,ends){
  const r=PIER_RADIUS,radius=Math.hypot(X,Z),shaft=sdSection(radius-r,Math.max(lo-b,-b-hi));
  const plinth=ends&1?sdBox(Math.abs(X)-COLUMN_CAP,Math.max(-b-hi,lo-(-b+BASE_HEIGHT)),Math.abs(Z)-COLUMN_CAP):Infinity;
  if(!(ends&2))return Math.min(shaft,plinth);
  const top=b,collar=sdSection((radius-Math.sqrt(r*r+2*r*flare(clamp(hi,b-CAPITAL_HEIGHT,b),top)))/1.15,Math.max(b-CAPITAL_HEIGHT-hi,lo-b));
  return Math.min(shaft,plinth,collar);
}
export function primitiveDistance(op,x,y,z,word=0,spine=0){
  const i=op*8,p=primitives,c=[p[i],p[i+1],p[i+2]],h=[p[i+4],p[i+5],p[i+6]],q=[x-c[0],y-c[1],z-c[2]],k=p[i+3],r=p[i+7];
  const [X,Y,Z]=q,[a,b,e]=h,lo=Y-spine,hi=Y+spine,outer=sdBox(Math.abs(X)-a,Math.abs(Y)-b-spine,Math.abs(Z)-e);
  if(k===0||k===9)return bevelField(c,h,q,spine,outer);
  if(k===17)return Math.max(Math.abs(X)-a,Math.abs(Z)-e,y-spine);
  if(k===7)return outer;
  if(k===19||k===20){const ac=k===19?X:Z,tr=k===19?Z:X,h=k===19?e:a,R=Math.abs(r);
    const depth=(h>.25?Math.abs(tr):Math.sign(r)*tr)-h+.18;
    return Math.max(outer,Math.min(depth,openRadius(ac,hi-b+.16+R,R)));
  }
  if(k===8)return Math.max(outer,r-Math.hypot(X,Z));
  if(k===15||k===16){const low=lo+b,high=hi+b,rad=Math.hypot(X,Z);
    // Min/max spherical radius over the vertical capsule spine. For a point
    // both radii coincide: max(r-R, Ri-r) is the true signed spherical shell.
    const near=Math.hypot(rad,Math.max(low,-high,0)),far=Math.hypot(rad,Math.max(Math.abs(low),Math.abs(high)));
    return Math.max(outer,near-r,r-.22-far,k===16?.56-rad:-Infinity);
  }
  if(k===3)return pierField(X,Z,lo,hi,b,r);
  if(k===4||k===18){const slope=y-(r+.5*(4-z));return Math.max(outer,(-slope-spine-SOFFIT)/Math.sqrt(1.25),k===4?treadD(y-spine,z,r):(slope-spine-PARAPET)/Math.sqrt(1.25));}
  if(k===11){const slot=Math.max(Math.abs(x-Math.floor(x)-.5)-.39,Math.abs(z-Math.floor(z)-.5)-.39,y+spine-(c[1]-b+POCKET_DEPTH));return Math.max(outer,-slot);}
  const across=[2,6,13].includes(k)?Z:X,thru=[2,6,13].includes(k)?X:Z,half=[2,6,13].includes(k)?a:e;
  const sy=hi-b+(k===12||k===13?.32:.16)+r;
  if(k===12||k===13){let d=Infinity;
    for(let j=0;j<3;j++){const h0=half*j/3,h1=half*(j+1)/3;d=Math.min(d,Math.max(j===0?-Infinity:h0-Math.abs(thru),Math.abs(thru)-h1,openRadius(across,sy,r+.10*j)));}
    return Math.max(outer,d);
  }
  return Math.max(outer,openRadius(across,sy,r),k===10||k===14?openRadius(Z,sy,r):-Infinity,k===14?.98-Math.max(Math.abs(X),Math.abs(Z)):-Infinity);
}
export function distance(word,x,y,z,water=0,skipPiers=false){
  const id=tileId(word);if(id<1)return Infinity;const [u,v]=recipeXZ(x,z,word),h=id*4,end=modules[h]+modules[h+1];let d=Infinity;
  for(let n=modules[h];n<end;n++){const op=ops[n],k=primitives[op*8+3];if((k===7)!==!!water||skipPiers&&k===3)continue;d=Math.min(d,primitiveDistance(op,u,y,v,word));}return d;
}

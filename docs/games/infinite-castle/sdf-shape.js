import {FACE, CELL, horizontal, FLOOR, COVERED_WALK, HALL, TIMBER, ATRIUM, FLOOR_JOIN, cross, global} from './sdf-lattice.js';
import {sectionFor, stockSize, stockBounds, walkGuard, walkPort, WALK_HALF, WALK_RAILS, RAIL_AXIS,
  HALL_HALF, WELL_HALF, SCREEN_AXIS, DECK_DEPTH, HEADER_BOTTOM, HEADER_TOP, ROOF_Y, ROOF_HALF, ROOF_PITCH,
  ROOF_THICK, CHAMFER, FLIGHT, HANDRAIL,
  TREAD_RISE, TREAD_RUN, TREAD_HALF, FLIGHT_HALF, FLIGHT_AXIS, RUN_HALF, STAIR_INNER, STAIR_OUTER, STAIR_RAIL_RISE,
  STAIR_RAIL_HALF, STAIR_RAIL_WIDTH, STAIR_POSTS, STAIR_POST_HALF, STAIR_STRINGER_DROP, STAIR_STRINGER_X, STAIR_STRINGER_HALF,
  STAIR_STRINGER_WIDTH, STAIR_SLOPE} from './sdf-joinery.js';
import {ROOF, EAVE, TURNED, DIFFERENCE, SMOOTH_UNION} from './sdf-kernel.js';
import { shapes } from './sdf-assembly.js';

export const WOOD=1,LACQUER=2,PAPER=3,TILE=4,BRASS=5,LAMP=6,STONE=7,TATAMI=8;
const HALF=CELL/2;
const axes=FACE.filter((_,i)=>!(i&1));
const sideBasis=f=>[cross(axes[1],FACE[f]),axes[1],FACE[f]];
const finishRadius=(h,limit=.026)=>Math.min(limit,.24*Math.min(...h));
const mat={deck:WOOD,header:WOOD,'cap-rail':LACQUER,'mid-rail':WOOD,core:LACQUER,rib:WOOD,bearing:LACQUER};
export const spans=[],primitives=[];
function primitive(c,h,m,r=0,b=axes,p=0,n=0,k=0){
  return [...c,k,...b[0],h[0],...b[1],h[1],...b[2],h[2],m,r,p,n];
}
function compound(root,...children){
  root[3]|=children.length<<8;
  primitives.push(root,...children);
}

for(const {family,sockets} of shapes){
  const start=primitives.length,owned=[],columns=[];
  const box=(...args)=>primitives.push(primitive(...args));
  const pitched=(c,h,m,k,p=0,n=0,b=axes)=>primitive(global(b,c),h,m,0,b,p,n,k);
  const stock=(c,h,m,b=axes,r=0)=>{
    const worldH=axes.map((_,k)=>h.reduce((sum,v,i)=>sum+Math.abs(b[i][k])*v,0));
    const volume=stockBounds(global(b,c),worldH),cuts=[];
    for(const {volume:cutter,row} of owned){
      if(cutter[0].some((v,k)=>v>=volume[1][k]-1e-8||cutter[1][k]<=volume[0][k]+1e-8))continue;
      if(!row[17]&&cutter[0].every((v,k)=>v<=volume[0][k]+1e-8&&cutter[1][k]>=volume[1][k]-1e-8))return;
      const cut=[...row];cut[3]=DIFFERENCE;cuts.push(cut);
    }
    const row=primitive(global(b,c),h,m,r,b);
    owned.push({volume,row});
    compound([...row],...cuts);
  };
  const finish=(lo,hi,m,b=axes,limit)=>{
    const [c,h]=stockSize([lo,hi]);
    box(global(b,c),h,m,finishRadius(h,limit),b);
  };
  const range=(lo,hi,m,b=axes)=>stock(...stockSize([lo,hi]),m,b);
  const prism=(part,lo,hi,b=axes)=>range([part.u0,part.v0,lo],[part.u1,part.v1,hi],mat[part.role],b);
  const vertical=(label,lo,hi)=>{
    for(const part of sectionFor(label))range([part.u0,lo,part.v0],[part.u1,hi,part.v1],mat[part.role]);
  };
  const flat=(x,z,lo,hi,hx,hz,m)=>range([x-hx,lo,z-hz],[x+hx,hi,z+hz],m);
  const post=(x,z,base,top,r,b=axes)=>{
    const root=global(b,[x,0,z]);
    columns.push([root[0],root[2],r]);
    const foot=[r+.045,.045,r+.045],collar=[r+.036,.05,r+.036];
    stock([x,base+.045,z],foot,STONE,b,finishRadius(foot));
    box(global(b,[x,(base+.09+top-.10)*.5,z]),[r,(top-.10-base-.09)*.5,r],LACQUER,0,b,0,0,TURNED);
    stock([x,top-.05,z],collar,WOOD,b,finishRadius(collar));
  };
  const newel=(x,z,b=axes,top=WALK_RAILS[0][0]+WALK_RAILS[0][1])=>{
    const h=[.058,(top-FLOOR)*.5,.058];
    stock([x,(FLOOR+top)*.5,z],h,LACQUER,b,finishRadius(h,.010));
    const neck=[.043,.009,.043];
    box(global(b,[x,top+neck[1],z]),neck,BRASS,finishRadius(neck),b,0,0,1);
    box(global(b,[x,top+.049,z]),[.053,.031,.053],BRASS,0,b,0,0,TURNED);
  };
  const faceStock=(f,near,rails=true)=>{
    const b=sideBasis(f);
    for(const p of sectionFor(sockets[f]))if(p.kind==='rect'&&(rails||!p.role.endsWith('rail'))){
      const inner=p.role==='header'?(sockets[f]===COVERED_WALK?WALK_HALF:Math.min(near,2.38)):near;
      prism(p,inner,HALF,b);
    }
  };
  const guard=(screened=false)=>walkGuard(sockets,(c,h,m)=>{
    const axis=h[0]>h[2]?0:2,lo=c[axis]-h[axis],hi=c[axis]+h[axis],end=HALF-.14;
    const a=lo<-HALF+1e-8?-end:lo,z=hi>HALF-1e-8?end:hi;
    const piece=(from,to,round)=>{
      if(to<=from)return;
      const p=[...c],q=[...h];p[axis]=(from+to)*.5;q[axis]=(to-from)*.5;
      stock(p,q,m,axes,round?finishRadius(q,.012):0);
    };
    piece(lo,a,false);piece(a,z,true);piece(z,hi,false);
  },screened);
  const walkDeck=()=>{
    const h=[WALK_HALF,DECK_DEPTH*.5,WALK_HALF];
    stock([0,FLOOR-DECK_DEPTH*.5,0],h,WOOD,axes,finishRadius(h,.018));
  };
  const header=(x,z,hw,hd,b=axes)=>stock([x,(HEADER_BOTTOM+HEADER_TOP)*.5,z],[hw,(HEADER_TOP-HEADER_BOTTOM)*.5,hd],WOOD,b);
  const brackets=(x,z,b=axes,edge=HALF,narrow=false)=>{
    const clip=(v)=>Math.max(-edge,Math.min(edge,v));
    const across=narrow?clip:v=>v;
    for(const [lo,hi,width,reach,m] of [[1.50,1.63,.153,.106,LACQUER],[1.63,1.75,.113,.208,WOOD],
      [1.75,1.85,.218,.173,LACQUER],[1.85,HEADER_BOTTOM,.282,.242,WOOD]]){
      const [c,h]=stockSize([[across(x-width),lo,clip(z-reach)],[across(x+width),hi,clip(z+reach)]]);
      stock(c,h,m,b,finishRadius(h));
    }
  };

  const screens=(u0,u1,z,b,openBay=false)=>{
    const sill=FLOOR+.10,waist=-.65,waistTop=-.515,w=.047,paper=.017;
    if(u1-u0<.19)return;
    const beam=(x0,x1,y0,y1,d,m=WOOD)=>range([x0,y0,z-d],[x1,y1,z+d],m,b);
    beam(u0,u1,FLOOR,sill,.070);
    beam(u0,u1,waist,waistTop,.058);
    beam(u0,u0+w,sill,HEADER_BOTTOM,.070);
    beam(u1-w,u1,sill,HEADER_BOTTOM,.070);
    beam(u0+w,u1-w,sill,waist,.051,LACQUER);
    // The veranda keeps its sill and full-height end stiles. From the adjoining
    // covered passage the opening frames the court above a continuous guard.
    if(openBay)return;
    const n=Math.max(2,Math.round((u1-u0)/.29)),pitch=(u1-u0-2*w-.030)/n,u=(u0+u1)*.5;
    // The thin paper is framed on both sides. Horizontal slats stop at each
    // upright, so the complete assembly takes one row per repeated pattern.
    beam(u0+w,u1-w,waistTop,HEADER_BOTTOM,paper,PAPER);
    for(const s of [-1,1]){
      const centerZ=z+s*(paper+.016),above=(HEADER_BOTTOM+waistTop)*.5;
      const upright=[.015,(HEADER_BOTTOM-waistTop)*.5,.016],rail=[pitch*.5-.015,.019,.016];
      box(global(b,[u,above,centerZ]),upright,WOOD,finishRadius(upright),b,pitch,n*.5);
      for(const y of [.29,1.09,1.73])
        box(global(b,[u,y,centerZ]),rail,WOOD,finishRadius(rail),b,pitch,(n-1)*.5);
    }
  };

  const roof=(hall=false)=>{
    const covered=horizontal.filter(f=>sockets[f]===COVERED_WALK);
    const patch=ROOF_HALF+.12;
    const roofPart=sectionFor(COVERED_WALK).find(p=>p.kind==='roof');
    // A hall needs a verge outside its 2.60 m screen line. The covered walkway
    // instead carries its narrower, continuous roof section through the port.
    const verge=hall?2.78:ROOF_HALF;
    const run=f=>covered.includes(f)?HALF:patch;
    const shell=(lo,hi,b,hip)=>{
      const {center,pitch,thickness}=roofPart;
      box(global(b,[0,center,(lo+hi)*.5]),[verge,.28,(hi-lo)*.5],TILE,0,b,hip?pitch:-pitch,thickness,ROOF);
    };
    // A solid gable closes the volume between the soffit and the exact
    // underside of the curved tile, even at the low eaves and high ridges.
    const fascia=(z,b,out=1)=>{
      const hz=.044,floorBase=hall?2.27:2.22,top=2.78,center=(top+floorBase)*.5;
      if(!hall)stock([0,(HEADER_TOP+floorBase)*.5,z],[ROOF_HALF,(floorBase-HEADER_TOP)*.5,hz],WOOD,b);
      box(global(b,[0,center,z]),[verge,(top-floorBase)*.5,hz],WOOD,0,b,ROOF_PITCH,ROOF_Y-ROOF_THICK-center,EAVE);
      const front=z+out*hz,bandTop=floorBase+.026,depth=.028;
      const lip=(x0,x1,y0,y1,m)=>{
        const end=front+out*depth;
        finish([x0,y0,Math.min(front,end)],[x1,y1,Math.max(front,end)],m,b);
      };
      lip(-verge,verge,floorBase,bandTop,LACQUER);
      if(hall){
        // Exposed rafter tails stop before the hip on either side; their tops
        // meet the verge board, outside the coffered ceiling's last beam.
        box(global(b,[0,floorBase-.043,2.81]),[.053,.043,.104],WOOD,.008,b,.32,8);
      }
      lip(-.092,.092,bandTop,2.60,LACQUER);
      const holes=[b[0],b[2],b[1]],stud=[.010,.007,.010];
      box(global(b,[0,(floorBase+bandTop)*.5,front+out*(depth+stud[1])]),stud,BRASS,finishRadius(stud),holes,1.05,1,1);
    };
    if(covered.length&&new Set(covered.map(f=>f>>1)).size===1){
      const f=covered[0],b=sideBasis(f),lo=-run(f^1),hi=run(f);
      shell(lo,hi,b,false);
      fascia(lo+(covered.includes(f^1)?.18:.078),b,-1);
      fascia(hi-(covered.includes(f)?.18:.078),b);
    }else{
      for(const f of horizontal){
        const b=sideBasis(f),end=hall?2.945:run(f);
        shell(0,end,b,true);
        fascia(end-(covered.includes(f)?.18:.074),b);
      }
    }
  };

  const lantern=stem=>{
    const fixture=(c,h,m,r=0,k=0)=>box(c,h,m,r,axes,0,0,k|2);
    if(stem===1.55){
      fixture([1.19,(FLOOR+1.55)*.5,1.10],[.047,(1.55-FLOOR)*.5,.047],LACQUER);
      fixture([1.048,(1.55+1.62)*.5,1.10],[.129,.035,.047],WOOD);
      fixture([.92,(1.55+1.62)*.5,1.0265],[.030,.035,.0265],BRASS);
    }
    const body=Math.min(stem===1.55?.218:.295,...columns.map(([x,z,r])=>Math.hypot(x-.92,z-1)-r-.004));
    const cap=body*.82;
    fixture([.92,(stem+1.23)*.5,1.0],[.012,(stem-1.23)*.5,.012],BRASS,0,1);
    for(const [lo,hi,r,m] of [[.25,.285,cap*.62,BRASS],[.285,.325,cap,WOOD],[.325,.37,cap*1.05,LACQUER],
      [.37,1.11,body,LAMP],[1.11,1.157,cap*1.05,LACQUER],[1.157,1.195,cap,WOOD],[1.195,1.23,cap*.65,BRASS]])
      fixture([.92,(lo+hi)*.5,1.0],[r,(hi-lo)*.5,r],m,0,m===LAMP?TURNED:1);
  };

  if(family.startsWith('stair')){
    const base=family==='stair-foot'?0:CELL;
    const plank=(x,z,top,width,depth,thick=DECK_DEPTH)=>{
      const lo=Math.max(-HALF,top-base-thick),hi=Math.min(HALF,top-base);
      if(hi>lo)flat(x,z,lo,hi,width,depth,WOOD);
    };
    faceStock(5,RUN_HALF);
    const landingBack=2.985,landingZ=(RUN_HALF+landingBack)*.5,landingHalf=(landingBack-RUN_HALF)*.5;
    plank(0,landingZ,FLOOR+3,1.62,landingHalf);
    for(const sign of [-1,1]){
      const foot=FLOOR+(sign>0?3:0),zAt=t=>sign*(RUN_HALF-2*RUN_HALF*t);
      const full=[];
      for(let j=0;j<16;j++){
        const t=(j+.5)/16,top=foot+3*t;
        if(top-base-2*TREAD_HALF>=-HALF&&top-base<=HALF)full.push(t);
        else plank(sign*FLIGHT_AXIS,zAt(t),top,FLIGHT_HALF,TREAD_RUN/2,2*TREAD_HALF);
      }
      if(full.length){
        const t=(full[0]+full.at(-1))*.5;
        box([sign*FLIGHT_AXIS,foot+3*t-base-TREAD_HALF,zAt(t)],
          [FLIGHT_HALF,TREAD_HALF+(full.length-1)*TREAD_RISE/2,full.length*TREAD_RUN/2],WOOD,finishRadius([FLIGHT_HALF,TREAD_HALF,TREAD_RUN/2],.013),axes,-sign,full.length,FLIGHT);
      }
      const mid=foot+1.5-base,slope=-sign*STAIR_SLOPE;
      const sloped=(x,y,w,hy,m,k=0)=>pitched([sign*x,y,0],[w,1.5+hy,RUN_HALF],m,HANDRAIL|k,slope,hy);
      for(const [x,y,w,hy,m] of [[STAIR_OUTER,mid+STAIR_RAIL_RISE,STAIR_RAIL_WIDTH,STAIR_RAIL_HALF,LACQUER],
        [STAIR_INNER,mid+STAIR_RAIL_RISE,STAIR_RAIL_WIDTH,STAIR_RAIL_HALF,LACQUER],
        [STAIR_STRINGER_X,mid-STAIR_STRINGER_DROP,STAIR_STRINGER_WIDTH,STAIR_STRINGER_HALF,WOOD]])if(y+1.5+hy>-HALF&&y-1.5-hy<HALF)
        primitives.push(sloped(x,y,w,hy,m));
      for(const j of STAIR_POSTS){
        const t=(j+.5)/16,z=zAt(t),lo=Math.max(-HALF,foot+3*t-base);
        const hi=Math.min(HALF,foot+3*t-base+STAIR_RAIL_RISE-STAIR_RAIL_HALF+Math.abs(slope)*STAIR_POST_HALF);
        if(hi<=lo)continue;
        for(const x of [STAIR_INNER,STAIR_OUTER])compound(primitive([sign*x,(hi+lo)*.5,z],[STAIR_POST_HALF,(hi-lo)*.5,STAIR_POST_HALF],LACQUER),
          sloped(x,mid+STAIR_RAIL_RISE,STAIR_RAIL_WIDTH,STAIR_RAIL_HALF,LACQUER,DIFFERENCE));
      }
    }
    for(const x of [-RAIL_AXIS,RAIL_AXIS])newel(x,-2.61);
    const inactive=base?-1:1;
    for(const [y,hy,w,m] of WALK_RAILS){
      const a=-inactive*STAIR_INNER,b=inactive*RAIL_AXIS;
      range([Math.min(a,b),y-hy,-RUN_HALF-2*w],[Math.max(a,b),y+hy,-RUN_HALF],m);
    }
    if(!base){
      for(const [y,hy,w,m] of WALK_RAILS){
        for(const x of [-RAIL_AXIS,RAIL_AXIS])stock([x,y+3,landingZ],[w,hy,landingHalf],m);
        stock([0,y+3,landingBack-.045],[RAIL_AXIS,hy,w],m);
      }
      for(const x of [-RAIL_AXIS,RAIL_AXIS])flat(x,landingBack-.065,FLOOR+3,WALK_RAILS[0][0]+3+.055,.065,.065,LACQUER);
      stock([0,FLOOR+3+STAIR_RAIL_RISE,RUN_HALF-.045],[STAIR_INNER-.045,.055,.045],LACQUER);
    }
  }else if(family==='pillar'){
    const lo=sockets[3]===TIMBER?-HALF:-2.70,hi=sockets[2]===TIMBER?HALF:2.70;
    vertical(TIMBER,lo,hi);
    if(lo>-HALF)flat(0,0,lo-.18,lo,.62,.62,STONE);
    if(hi<HALF)flat(0,0,hi,hi+.18,.595,.595,WOOD);
    for(const y of [-2.35,1.82])stock([0,y,0],[.578,.045,.578],BRASS);
    if(horizontal.some(f=>walkPort(sockets[f]))){
      for(const f of horizontal)if(walkPort(sockets[f]))faceStock(f,WALK_HALF,false);
      walkDeck();
      guard();
      for(const f of horizontal)if(walkPort(sockets[f])){
        const b=sideBasis(f);
        for(const x of [-RAIL_AXIS,RAIL_AXIS])newel(x,2.55,b);
        range([-.30,FLOOR-.69,.545],[.30,FLOOR-.49,1.57],WOOD,b);
        const root=primitive(global(b,[0,FLOOR-.34,1.53]),[.238,.13,.985],LACQUER,0,b);
        const horn=primitive(global(b,[0,FLOOR-.34,2.48]),[.151,.13,.237],LACQUER,.025,b,0,0,SMOOTH_UNION);
        compound(root,horn,pitched([0,FLOOR-.105,1.6],[WALK_HALF,.105,1.2],WOOD,DIFFERENCE,0,0,b));
      }
    }
  }else if(family==='gallery'||family==='bridge'||family==='porch'){
    const covered=family!=='bridge';
    for(const f of horizontal)if(walkPort(sockets[f]))faceStock(f,WALK_HALF,false);
    walkDeck();
    guard(covered);
    const order=horizontal.filter(f=>!walkPort(sockets[f]));
    if(covered)for(const x of [-1,1])for(const z of [-1,1]){
      if(order.includes(Number(x<0))||order.includes(4+Number(z<0)))
        flat(x*SCREEN_AXIS,z*SCREEN_AXIS,FLOOR,HEADER_BOTTOM,.073,.073,WOOD);
    }
    for(const f of horizontal){
      const b=sideBasis(f);
      if(walkPort(sockets[f])){
        for(const x of [-RAIL_AXIS,RAIL_AXIS])newel(x,2.53,b);
        range([-.17,FLOOR-.34,1.24],[.17,FLOOR-DECK_DEPTH,2.82],LACQUER,b);
        for(const x of [-RAIL_AXIS,RAIL_AXIS])
          finish([x-.043,FLOOR-.312,1.48],[x+.043,FLOOR-DECK_DEPTH,2.78],WOOD,b);
      }else if(covered){
        const edge=SCREEN_AXIS-.073;
        screens(-edge,edge,SCREEN_AXIS,b);
        header(0,SCREEN_AXIS,1.40,.085,b);
      }
    }
    if(!covered)for(const x of [-1,1])for(const z of [-1,1]){
      if(order.includes(Number(x<0))||order.includes(4+Number(z<0)))newel(x*RAIL_AXIS,z*RAIL_AXIS);
    }
    for(const x of [-1.15,1.15])for(const z of [-1.15,1.15]){
      if(covered){
        post(x,z,FLOOR,1.50,.083);
        brackets(x,z,axes,SCREEN_AXIS-.049,true);
      }else{
        box([x,FLOOR-.34,z],[.18,.13,.18],STONE,.016,axes,0,0,CHAMFER);
        flat(x,z,FLOOR-.67,FLOOR-.47,.109,.109,LACQUER);
        flat(x,z,FLOOR-.21,FLOOR-.075,.10,.10,LACQUER);
      }
    }
    if(covered){
      header(0,0,WALK_HALF,WALK_HALF);
      flat(0,0,HEADER_TOP,2.22,WALK_HALF,WALK_HALF,WOOD);
      for(const f of horizontal)if(sockets[f]===COVERED_WALK)
        range([-WALK_HALF,HEADER_TOP,WALK_HALF],[WALK_HALF,2.22,HALF-.14],WOOD,sideBasis(f));
      roof();
    }
    lantern(covered?1.85:1.55);
  }else if(family==='hall'||family.startsWith('atrium-')||family==='timber-gate'){
    const gate=family==='timber-gate',well=sockets[3]===ATRIUM,openTop=sockets[2]===ATRIUM;
    const stacked=sockets[2]===FLOOR_JOIN;
    for(const f of horizontal)if(walkPort(sockets[f])||sockets[f]===HALL)faceStock(f,HALL_HALF);
    const deck=(x0,x1,z0,z1)=>{
      range([x0,FLOOR-DECK_DEPTH,z0],[x1,FLOOR-.032,z1],WOOD);
      if(!gate)for(const x of [-1.89,-.63,.63,1.89])for(const z of [-1.89,-.63,.63,1.89]){
        const lo=[Math.max(x0,x-.613),FLOOR-.032,Math.max(z0,z-.609)],hi=[Math.min(x1,x+.613),FLOOR,Math.min(z1,z+.609)];
        if(lo[0]<hi[0]&&lo[2]<hi[2])range(lo,hi,TATAMI);
      }
      range([x0,FLOOR-.032,z0],[x1,FLOOR,z1],WOOD);
    };
    if(well){
      deck(-HALL_HALF,HALL_HALF,WELL_HALF,HALL_HALF);
      deck(-HALL_HALF,HALL_HALF,-HALL_HALF,-WELL_HALF);
      deck(-HALL_HALF,-WELL_HALF,-WELL_HALF,WELL_HALF);
      deck(WELL_HALF,HALL_HALF,-WELL_HALF,WELL_HALF);
      const a=1.825;
      for(const f of horizontal){
        const b=sideBasis(f);
        for(const [y,hy,w,m] of [[FLOOR+.99,.048,.045,LACQUER],[FLOOR+.49,.031,.033,WOOD]])
          stock([0,y,a],[a+w,hy,w],m,b);
      }
      for(const x of [-a,0,a])for(const z of [-a,0,a])if(x||z)newel(x,z,axes,FLOOR+.99+.048);
    }else deck(-HALL_HALF,HALL_HALF,-HALL_HALF,HALL_HALF);
    const wall=2.60;
    for(const x of [-1,1])for(const z of [-1,1])if(sockets[Number(x<0)]!==HALL||sockets[4+Number(z<0)]!==HALL)
      flat(x*wall,z*wall,FLOOR,HEADER_BOTTOM,.070,.070,WOOD);
    for(const f of horizontal){
      const b=sideBasis(f),label=sockets[f];
      if(label!==HALL){
        header(0,wall,HALL_HALF,.084,b);
        if(walkPort(label)){
          for(const s of [-1,1]){
            screens(Math.min(s*1.435,s*(wall-.070)),Math.max(s*1.435,s*(wall-.070)),wall,b);
            newel(s*RAIL_AXIS,2.72,b);
          }
        }else screens(-wall+.070,wall-.070,wall,b);
      }
      if(!gate)for(const x of [-1.26,1.26]){
        if(label===HALL)continue;
        const z=2.32;
        post(x,z,FLOOR,1.50,.088,b);
        brackets(x,z,b,wall-.049);
      }
      range([-2.63,FLOOR-.37,2.31],[2.63,FLOOR-DECK_DEPTH,2.52],LACQUER,b);
    }
    if(!gate){
      if(sockets[3]===ATRIUM)vertical(ATRIUM,-HALF,FLOOR-DECK_DEPTH);
      if(sockets[3]===FLOOR_JOIN)vertical(FLOOR_JOIN,-HALF,FLOOR-DECK_DEPTH);
      if(openTop)vertical(ATRIUM,FLOOR,HALF);
      if(stacked)vertical(FLOOR_JOIN,2.27,HALF);
      if(!openTop){
        for(const x of [-2.64,-1.30,0,1.30,2.64])flat(x,0,HEADER_TOP,2.27,.064,2.58,WOOD);
        for(const z of [-2.64,-1.30,0,1.30,2.64])flat(0,z,HEADER_TOP,2.27,2.58,.064,WOOD);
        flat(0,0,2.18,2.27,2.58,2.58,LACQUER);
        if(!stacked)roof(true);
      }else{
        for(const f of horizontal)header(0,2.46,2.53,.115,sideBasis(f));
      }
      if(family==='hall')lantern(2.18);
    }else{
      const underside=FLOOR-DECK_DEPTH,cap=2.37,foot=-2.07;
      if(sockets[3]===FLOOR_JOIN)vertical(FLOOR_JOIN,-HALF,underside);
      else vertical(TIMBER,sockets[3]===TIMBER?-HALF:-2.78,foot);
      if(stacked)vertical(FLOOR_JOIN,cap,HALF);
      else vertical(TIMBER,cap,sockets[2]===TIMBER?HALF:2.78);
      flat(0,0,foot,underside,.55,2.21,WOOD);
      flat(0,0,HEADER_BOTTOM,cap,.55,2.21,WOOD);
      for(const z of [-1.86,1.86]){
        post(0,z,FLOOR,1.50,.138);
        brackets(0,z);
        flat(0,z,HEADER_BOTTOM,cap,.36,.19,LACQUER);
      }
    }
  }
  spans.push([start,primitives.length-start]);
}
import { packIntersectionPrimitives } from './sdf-intersections.js';
export const primitiveBuffer=packIntersectionPrimitives(primitives);
import { solidBounds, solidDistance, kernelWGSL, operandCount, primitiveKind } from './sdf-kernel.js';
export { primitiveDistance } from './sdf-kernel.js';
// Only owning solids enter the threaded BVH. Operands stay contiguous with
// their owner so surface, shadow, collision and brick queries use the same tree.
const nodes=shapes.map(()=>Array(8).fill(0));
const bounds=primitives.map((a,i)=>solidBounds(primitives,i).map((v,k)=>v+(k<3?-1:1)*.00003));
const emptyBounds=()=>[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
function include(b,p){
  for(let k=0;k<3;k++){b[k]=Math.min(b[k],p[k]);b[k+3]=Math.max(b[k+3],p[k+3]);}
}
function area(b){const x=b[3]-b[0],y=b[4]-b[1],z=b[5]-b[2];return x*y+x*z+y*z;}
// Evaluate binned surface-area costs on envelope centres. Reuse scratch
// across nodes: a split is finished before either child starts building.
const splitBins=Array.from({length:8},emptyBounds),splitCounts=new Uint32Array(8),splitSuffix=new Float64Array(8);
function splitRoots(indices){
  const n=indices.length,left=[],right=[];
  let best=Infinity,axis=-1,mid=0;
  for(let k=0;k<3;k++){
    const center=i=>(bounds[i][k]+bounds[i][k+3])*.5;
    let lo=Infinity,hi=-Infinity;
    for(const i of indices){const v=center(i);lo=Math.min(lo,v);hi=Math.max(hi,v);}
    if(!(hi>lo))continue;
    const step=(hi-lo)/splitBins.length;
    for(const b of splitBins){b[0]=b[1]=b[2]=Infinity;b[3]=b[4]=b[5]=-Infinity;}
    splitCounts.fill(0);
    for(const i of indices){
      const j=Math.min(splitBins.length-1,Math.floor((center(i)-lo)/step));
      splitCounts[j]++;include(splitBins[j],bounds[i]);
    }
    const suffix=emptyBounds(),prefix=emptyBounds();
    let count=0;
    for(let j=splitBins.length-1;j>0;j--){
      if(splitCounts[j])include(suffix,splitBins[j]);
      count+=splitCounts[j];splitSuffix[j]=count?count*area(suffix):Infinity;
    }
    count=0;
    for(let j=0;j<splitBins.length-1;j++){
      if(!splitCounts[j])continue;
      include(prefix,splitBins[j]);count+=splitCounts[j];
      const cost=count*area(prefix)+splitSuffix[j+1];
      if(cost<best){best=cost;axis=k;mid=lo+step*(j+1);}
    }
  }
  for(let j=0;j<n;j++){
    const i=indices[j],b=bounds[i];
    ((axis<0?j<(n>>1):(b[axis]+b[axis+3])*.5<mid)?left:right).push(i);
  }
  return left.length&&right.length?[left,right]:[indices.slice(0,n>>1),indices.slice(n>>1)];
}
function build(indices){
  const n=indices.length,first=indices[0],box=n===1?bounds[first]:emptyBounds();
  if(n>1)for(const i of indices)include(box,bounds[i]);
  const row=[box[0],box[1],box[2],n===1?first+1:0,box[3],box[4],box[5],0];nodes.push(row);
  if(n>1){
    const [left,right]=splitRoots(indices);
    build(left);build(right);
  }
  row[7]=nodes.length;
}
spans.forEach(([start,n],id)=>{
  const roots=[];
  for(let i=start;i<start+n;i+=1+operandCount(primitives[i]))roots.push(i);
  nodes[id][3]=nodes.length;if(roots.length)build(roots);nodes[id][7]=nodes.length;
});
// Float32 represents all 23 bits exactly. Box leaves carry the original
// center/half sizes rather than rounded sums, so the ray slab is unchanged.
const LEAF_BOX=1<<21, LEAF_FIXTURE=1<<22;
if(primitives.length>=LEAF_BOX)throw new RangeError('BVH primitive index exceeds its packed field');
export const bvhBuffer=Float32Array.from(nodes.flatMap((row,j)=>{
  const partIndex=row[3]-1;
  if(j<shapes.length||partIndex<0)return row;
  const a=primitives[partIndex], marked=row[3]|((a[3]&2)?LEAF_FIXTURE:0);
  if(operandCount(a)||primitiveKind(a)!==0||a[18]!==0)return [row[0],row[1],row[2],marked,...row.slice(4)];
  const half=[0,0,0];
  for(const axis of [4,8,12]){
    const kind=a.slice(axis,axis+3).findIndex(v=>Math.abs(v)===1);
    if(kind<0||half[kind]!==0||a.slice(axis,axis+3).some((v,k)=>k!==kind&&v!==0))
      return [row[0],row[1],row[2],marked,...row.slice(4)];
    half[kind]=a[axis+3];
  }
  return [a[0],a[1],a[2],marked|LEAF_BOX,...half,Math.min(a[17],...half)];
}));
export function moduleDistance(id,x,y,z,limit=1e3,fixtures=true){
  let best=limit;
  for(let j=nodes[id][3];j<nodes[id][7];){
    const node=nodes[j];
    if(Math.max(node[0]-x,node[1]-y,node[2]-z,x-node[4],y-node[5],z-node[6])>=best){j=node[7];continue;}
    const i=node[3]-1;
    if(i>=0&&(fixtures||(primitives[i][3]&2)===0))best=Math.min(best,solidDistance(primitives,i,x,y,z));
    j++;
  }
  return best;
}
export const shapeWGSL=kernelWGSL+`
struct BvhNode { low:vec4f, high:vec4f };
@group(0) @binding(18) var<storage,read> tree:array<BvhNode>;
fn leafIndex(node:BvhNode)->u32{return (u32(node.low.w)&${LEAF_BOX-1}u)-1u;}
fn boxLeaf(node:BvhNode)->bool{return (u32(node.low.w)&${LEAF_BOX}u)!=0u;}
fn fixtureLeaf(node:BvhNode)->bool{return (u32(node.low.w)&${LEAF_FIXTURE}u)!=0u;}
fn nextNode(node:BvhNode,j:u32)->u32{return select(u32(node.high.w),j+1u,node.low.w>0.);}
fn nodeMin(node:BvhNode)->vec3f{return select(node.low.xyz,node.low.xyz-node.high.xyz-.000031,boxLeaf(node));}
fn nodeMax(node:BvhNode)->vec3f{return select(node.high.xyz,node.low.xyz+node.high.xyz+.000031,boxLeaf(node));}
fn closestShape(id:u32,p:vec3f,limit:f32,fixtures:bool)->vec2f {
  var best=vec2f(limit,0.);let header=tree[id];var j=u32(header.low.w);
  while(j<u32(header.high.w)){
    let node=tree[j];let e=max(nodeMin(node)-p,p-nodeMax(node));
    if(max(e.x,max(e.y,e.z))>=best.x){j=nextNode(node,j);continue;}
    if(node.low.w>0.){let i=leafIndex(node);
      if(fixtures||!fixtureLeaf(node)){let d=expression(i,p);if(d<best.x){best=vec2f(d,f32(i));}}
    }j++;
  }return best;
}
`;

// Read-only threaded CPU bounds; GPU leaves have a different packed layout.
export const collisionTree = nodes;

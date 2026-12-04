// All coordinates are metres in the unrotated WFC socket. Instructions are interned:
// each module owns a short list of indices, not a copy of every wall or pier.
import { KIT_MODULES, KIT_WATER, KIT_WATER_BED, KIT_WATER_BANK, waterHalfFor, KIT_DECK, SOCKET, sideSocket, archRadius, BROAD_RADIUS, ARCH_SPRING, WINDOW_SILL, FLIGHT_GUARD } from './kit-catalog.js';
const shapes=[], references=[], headers=[], intern=new Map();
// Snap endpoints before splitting into centre and half-extent. Both halves
// then reconstruct the identical face in f32, even after a quarter turn.
const snap=n=>Math.round(n*65536)/65536;
const put=(kind,x,y,z,hx,hy,hz,arg=0)=>{
  const row=[x,y,z,kind,hx,hy,hz,arg], key=row.join(':');
  if(!intern.has(key)){intern.set(key,shapes.length/8);shapes.push(...row);}
  references.push(intern.get(key));
};
// 0 box, 1/2 arched wall, 3 turned pier, 4 repeated steps, 5 dome,
// 6 oculus, 7 water, 8 luminaire, 9 square-cut slab, 10 quarter vault.
// 11 corbel, 12 lattice pier quadrant, 13 chamfered cap, 14 open stair soffit.
// 15 ring beam, 16/17 window wall with an integral sill, 18 continuous stair cheek.
for(const a of KIT_MODULES){
  const first=references.length,{role:r,ports,style:s}=a;
  const box=(x0,y0,z0,x1,y1,z1,k=0,v=0)=>{
    x0=snap(x0);y0=snap(y0);z0=snap(z0);x1=snap(x1);y1=snap(y1);z1=snap(z1);
    put(k,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,(x1-x0)/2,(y1-y0)/2,(z1-z0)/2,v);
  };
  const deck=(y=KIT_DECK)=>box(0,0,0,4,y,4,9);
  const face=d=>sideSocket(a,d);
  const edge=(d,y0,y1,width=.28,arch=0,cap=false,inset=0)=>{
    const k=cap?13:arch?(face(d)===SOCKET.WINDOW?16:1)+(d&1):0,arg=cap?(d&1?1:-1):arch;
    const lo=d===1||d===2?4-inset-width:inset,hi=d===1||d===2?4-inset:inset+width;
    if(d&1)box(lo,y0,0,hi,y1,4,k,arg);else box(0,y0,lo,4,y1,hi,k,arg);
  };
  const pier=(x,z,top=4,base=0)=>put(3,x,(top+base)/2,z,.34,(top-base)/2,.34,.197+.019*(s%3));
  const posts=(base=0,top=4)=>{for(const x of [0,4])for(const z of [0,4]){
    // A closed gallery wall already carries this corner. A buried column
    // would expose only a disconnected sliver of its capital and plinth.
    if(r==='gallery'&&(!(ports&(x?2:8))||!(ports&(z?4:1))))continue;
    put(12,x,(top+base)/2,z,.34,(top-base)/2,.34,.197);
  }};
  // One horizontal ring, not four butt-ended solids with internal cap faces.
  const cornice=()=>box(0,3.72,0,4,4,4,15,snap(1.14));
  let lamp=0;
  if(r==='water'){
    deck(KIT_WATER_BED);const h=waterHalfFor(a),cuts=[0,2-h,2+h,4];
    // Merge contiguous reaches of the same surface before interning them.
    const wet=(x,z)=>Boolean(x===1&&(z===1||(a.water&(z===0?1:4)))||z===1&&(a.water&(x===0?8:2)));
    const bit=(x,z)=>1<<(x+3*z);let used=0;
    for(let z=0;z<3;z++)for(let x=0;x<3;x++){
      if(used&bit(x,z))continue;
      const w=wet(x,z),top=w?KIT_WATER:KIT_WATER_BANK;let u=x+1,v=z+1;
      while(u<3&&!(used&bit(u,z))&&wet(u,z)===w)u++;
      rows:while(v<3){for(let i=x;i<u;i++)if((used&bit(i,v))||wet(i,v)!==w)break rows;v++;}
      for(let j=z;j<v;j++)for(let i=x;i<u;i++)used|=bit(i,j);
      box(cuts[x],w?top-.002:0,cuts[z],cuts[u],top,cuts[v],w?7:9);
    }
  }else if(r==='mass'||r==='support'&&!s)deck(4);
  else if(r==='support'){
    if(s===1)posts();else if(s===2){edge(0,0,4,.65,1.22);edge(2,0,4,.65,1.22);}
    else {for(const x of [.18,3.16])box(x,.92,0,x+.66,3.75,4,11,(3.75-snap(.92))/4);}
    box(0,3.75,0,4,4,4,9);
  }else if(r==='flight-low'||r==='flight-high'||r==='stair'){
    const full=r==='stair', high=r==='flight-high', z0=full?.72:0;
    const base=high?2.25:.25, top=high||full?4:2.25;
    // arg is the first tread height. n follows from the length of the run.
    box(.52,0,z0,3.48,top,4,full&&(s&1)?14:4,base);
    for(const x of [.40,3.48])box(x,0,z0,x+.12,Math.min(top+FLIGHT_GUARD,4),4,18,full&&(s&1)?-base:base);
    if(full){edge(0,0,4);if(!(s&1)){edge(1,0,4);edge(3,0,4);edge(2,0,4,.28,archRadius(face(2)));}}
  }else if(r==='landing'||r==='flight-cap'){
    // The upper nosing bears on the final tread across the storey plane.
    box(.52,0,0,3.48,KIT_DECK,r==='landing'?.72+.08:.20,9);
    if(r==='landing'&&!(s&1)){edge(1,0,4);edge(3,0,4);edge(0,0,4,.28,archRadius(face(0)));box(0,3.75,0,4,4,4);}
  }else if(r==='flight-mid'){
    box(0,2.01,0,4,2.25,4,9);edge(0,2.25,2.25+FLIGHT_GUARD,.14);edge(3,2.25,2.25+FLIGHT_GUARD,.14);
    posts(0,2.01);
  }else if(r==='bridge'){
    const rail=2-BROAD_RADIUS-.02,thick=.18;
    box(rail-thick-.02,0,0,4-rail+thick+.02,KIT_DECK,4,9);
    for(const x of [rail-thick,4-rail]){box(x,KIT_DECK,0,x+thick,.61,4);box(x-.02,1.08,0,x+thick+.02,1.22,4);for(const z of [0,1.84,3.68])box(x,.61,z,x+thick,1.08,z+.32);}
  }else if(r==='vault-bay'){deck();pier(.4,.4);for(const d of [0,3])edge(d,KIT_DECK,4,.32,archRadius(face(d)));}
  else if(r==='vault-crown'){pier(.4,.4,1.05);put(10,2,2,2,2,2,2);}
  else if(r==='roof'){
    if(s===5){box(0,0,0,1.90,.25,4,9);box(2.1,0,0,4,.25,4,9);for(const z of [0,3.68])box(1.90,0,z,2.10,.25,z+.32,9);}
    else if(s===3||s===2){put(6,2,.125,2,2,.125,2,s===3?1.32:1);put(5,2,.18,2,1.4,1.4,1.4,s===3?.34:0);}
    else {deck();if(s===1||s===4)box(.18,.25,.18,3.82,.38,3.82);}
  }else if(r!=='air'){
    deck();const enclosed=['hall','room','gallery','arcade'].includes(r);
    if(!enclosed||r==='gallery')posts(KIT_DECK,3.72);
    if(r!=='room')cornice();
    for(let d=0;d<4;d++){
      const socket=face(d),open=ports&(1<<d);
      if(enclosed){
        const radius=archRadius(socket);
        if(socket===SOCKET.WIDE){
          // A gallery ends in a clear beam bay. An arcade's vault springs
          // inside the bay, beyond the shared face and outside its clearance.
          if(r==='arcade')edge(d,KIT_DECK,3.72,.22,BROAD_RADIUS+.12+.04*s,false,.22);
        }else{
          edge(d,KIT_DECK,4,.28,radius);
          if(open&&s%3===2)edge(d,2.02,3.72,.10,-(radius+.06),false,.28);
        }
      }else if(!open){edge(d,.25,1.08,.14);edge(d,1.08,1.18,.16,0,true);}
    }
    if(r==='room'){box(0,3.75,0,4,4,4,9);if(s!==0||ports===0){lamp=1;box(1.35,3.718,1.83,2.65,3.75,2.17,8);}}
    if(a.hand){const x=a.hand==='left'?.8:2.32;box(0,3.56,0,4,4,.81);box(0,3.56,2.02,4,4,4);box(0,3.56,.81,x,4,2.02);box(x+.88,3.56,.81,4,4,2.02);}
    if((r==='court'||r==='terrace'||r==='gallery')&&s===1){
      box(0,3.75,1.77,4,4,2.23);box(1.35,3.718,1.83,2.65,3.75,2.17,8);lamp=1;}
  }
  const count=references.length-first;if(count>24)throw Error(`SDF instruction budget: ${a.name}`);
  headers.push(first,count,lamp,0);
}
export const primitives=new Float32Array(shapes), ops=new Uint32Array(references), modules=new Uint32Array(headers);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const boxDistance=(a,b,c)=>Math.min(Math.max(a,b,c),0)+Math.sqrt(Math.max(a,0)**2+Math.max(b,0)**2+Math.max(c,0)**2);
export const PIER_RINGS=[[.20,.34],[.32,.275]];
function cylindrical(dr,vertical){
  return Math.hypot(Math.max(dr,0),Math.max(vertical,0))+Math.min(Math.max(dr,vertical),0);
}
export function pierRadius(x,z,base,word){
  return base+.020*((word>>>(10+(x===4?1:0)+(z===4?2:0)))&1);
}
// Signed distance from a vertical segment to the disk sector and its caps.
export function pierDistance(x,z,lo,hi,cy,half,rad,cx=0,cz=0){
  const u=x*cx,v=z*cz,clip=cx!==0;
  const gap=clip&&(u<0||v<0)?Math.hypot(Math.min(u,0),Math.min(v,0)):0;
  const r=gap?Math.hypot(Math.max(u,0),Math.max(v,0)):Math.hypot(x,z);
  const section=(radius,y,h)=>{
    const d=r-radius;
    const radial=!clip?d:gap?Math.hypot(gap,Math.max(d,0)):Math.max(d,-u,-v);
    return cylindrical(radial,Math.max(lo-y,y-hi,0)-h);
  };
  let d=section(rad,cy,half);
  const base=clip?.25:cy-half,top=clip?Math.min(cy+half,3.72):cy+half;
  for(const [end,radius] of PIER_RINGS)
    d=Math.min(d,section(radius,base+end/2,end/2),section(radius,top-end/2,end/2));
  return d;
}
export const soffitSlope=(half,run,first)=>(2*half-first)/(2*run);
export const soffitY=(z,half,run,first)=>first+soffitSlope(half,run,first)*(run-z)-.70;
export function primitiveDistance(i,x,y,z,word=0){
  const p=primitives; i*=8;
  const X=x-p[i],Y=y-p[i+1],Z=z-p[i+2],k=p[i+3],a=p[i+4],b=p[i+5],c=p[i+6],v=p[i+7];
  const outer=boxDistance(Math.abs(X)-a,Math.abs(Y)-b,Math.abs(Z)-c);
  switch(k){
    case 1:case 2:case 16:case 17:{
      const opening=Math.abs(v)+(v<0?.024*(word>>>14):0)-Math.hypot(k===1||k===16?X:Z,Math.max(y-ARCH_SPRING,0));
      return Math.max(outer,k>=16?Math.min(opening,y-WINDOW_SILL):opening);
    }
    case 15:return Math.max(outer,v-Math.max(Math.abs(X),Math.abs(Z)));
    case 18:{
      const first=Math.abs(v),grade=((b===2?4:2.25)-first)/(2*c);
      const rise=y-first-grade*(c-Z),unit=Math.hypot(1,grade);
      return Math.max(outer,(rise-FLIGHT_GUARD)/unit,v<0?(-rise-.70)/unit:-Infinity);
    }
    case 3:return pierDistance(X,Z,y,y,p[i+1],b,v);
    case 12:return pierDistance(X,Z,y,y,p[i+1],b,pierRadius(p[i],p[i+2],v,word),p[i]===0?1:-1,p[i+2]===0?1:-1);
    case 13:return Math.max(outer,((v>0?Math.abs(X)-a:Math.abs(Z)-c)+Y-b+.024)*.707106781);
    case 4:case 14:{const n=c<1.9?19:10,run=2*c/n,rise=(2*b-v)/(n-1),q=c-Z;
      const j=clamp(Math.round((q*run+(y-v)*rise)/(run*run+rise*rise)),0,n-1);
      let ds=Infinity;
      for(let m=Math.max(0,j-1);m<=Math.min(n-1,j+1);m++){
        const u=q-m*run,w=y-v-m*rise;
        ds=Math.min(ds,Math.hypot(u-clamp(u,0,run),w));
        if(m>0)ds=Math.min(ds,Math.hypot(u,w-clamp(w,-rise,0)));
      }
      const step=ds*(y>v+clamp(Math.floor(q/run),0,n-1)*rise?1:-1);
      return k===14?Math.max(outer,step,(soffitY(Z,b,c,v)-y)/Math.hypot(1,soffitSlope(b,c,v))):Math.max(outer,step);}
    case 5:return Math.max(Math.abs(Math.hypot(X,Y,Z)-a+.065)-.065,-Y,v-Math.hypot(X,Z));
    case 6:return Math.max(outer,v-Math.hypot(X,Z));
    case 10:{const shell=Math.max(Math.hypot(x-4,y+.26),Math.hypot(z-4,y+.26));return Math.max(outer,Math.abs(shell-3.87)-.13);}
    case 11:return Math.max(outer,(v*(Z+c)-Y-b)/Math.hypot(1,v));
    default:return outer;
  }
}
export function distance(word,x,y,z,water=0,skipPiers=false){
  const id=(word&255)-1;if(id<1)return Infinity;
  const t=(word>>8)&3,u=t===1?z:t===2?4-x:t===3?4-z:x,v=t===1?4-x:t===2?4-z:t===3?x:z;
  let best=Infinity;const h=id*4,end=modules[h]+modules[h+1];
  for(let n=modules[h];n<end;n++){const op=ops[n],kind=primitives[op*8+3];if((kind===7)!==Boolean(water)||skipPiers&&(kind===3||kind===12))continue;
    best=Math.min(best,primitiveDistance(op,u,y,v,word));}
  return best;
}

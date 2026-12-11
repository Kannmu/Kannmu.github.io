// Build in metres first. A page only indexes solids whose bounds intersect it.
import { at, seedWord, unit } from './world-native-hash.js';
import { cellIndex, bandBase } from './world-native-grid.js';
import { summarizeDistrict } from './world-native-summary.js';

// Groups of three plots share stable end points. Interior boundaries divide
// the whole group by seed, so a long water nave can flank a compact court.
const pitch=62;
const lerp=(a,b,t)=>a+(b-a)*t;
function boundary(seed,index,axis){
  const group=Math.floor(index/3), part=index-3*group;
  const offset=part===0?0:lerp(-12,12,unit(at(seed,group,axis,part,901)));
  return pitch*index-12+offset;
}
function owner(seed,value,axis){
  let i=Math.floor((value+12)/pitch);
  if(value<boundary(seed,i,axis))i--;
  else if(value>=boundary(seed,i+1,axis))i++;
  return i;
}

// Separate the stairwell (west), ambulatory and inner court. Every landing
// meets both the gallery and the next flight. Axial passages continue across estates.
function estate(seed,i,j,publish,survey){
  let x0=boundary(seed,i,0),x1=boundary(seed,i+1,0),z0=boundary(seed,j,1),z1=boundary(seed,j+1,1);
  const sample=s=>unit(at(seed,i,s,j,727));
  const swap=(x1-x0)-(z1-z0)>lerp(-17,17,sample(17));
  if(swap){[x0,z0]=[z0,x0];[x1,z1]=[z1,x1];}
  function emit(kind,x,y,z,X,Y,Z,r){
    if(!swap)return publish(kind,x,y,z,X,Y,Z,r);
    if(kind>=32){
      // Swap the world centre and tangent while preserving the local section.
      const mx=(z+Z)/2,mz=(x+X)/2,hx=(X-x)/2,hz=(Z-z)/2;
      return publish(32+(24-(kind-32)+48)%48,mx-hx,y,mz-hz,mx+hx,Y,mz+hz,r);
    }
    publish(kind===1?2:kind===2?1:kind,z,y,x,Z,Y,X,r);
  }
  const left=x0+lerp(10,13,sample(18)),right=x1-lerp(4.4,8.4,sample(19));
  const near=z0+lerp(4.2,8,sample(20)),far=z1-lerp(4.2,8,sample(21));
  const cx=(left+right)/2,cz=(near+far)/2;
  const height=lerp(4.05,4.55,unit(at(seed,0,0,0,317)));
  const levels=[-2,-1,0,1,2,3].map(k=>k*height);
  const box=(x,y,z,X,Y,Z)=>emit(8,x,y,z,X,Y,Z,0);
  const arch=(axis,a,b,base,top,c,thick,r)=>axis===0?
    emit(1,a,base,c-thick/2,b,top,c+thick/2,r):emit(2,c-thick/2,base,a,c+thick/2,top,b,r);
  function arcade(axis,a,b,base,top,c,size,depth){
    const count=Math.max(1,Math.round((b-a)/size)),span=(b-a)/count;
    for(let k=0;k<count;k++)arch(axis,a+k*span,a+(k+1)*span,base,top,c,depth,Math.min(span*.39,(top-base)*.68));
  }
  const disk=(x,z,r,b,t,inner=0)=>emit(19,x-r,b,z-r,x+r,t,z+r,inner);
  const frame=(a,b,c,d,A,B,C,D,y,Y)=>{
    box(a,y,b,c,Y,B); box(a,y,D,c,Y,d); box(a,y,B,A,Y,D); box(C,y,B,c,Y,D);
  };
  const wellX=x0+2,wellXX=x0+8.8,wellZ=cz-6,wellZZ=cz+6;
  function deck(y,all){
    // The west gallery alone contains a rectangular stairwell.
    frame(x0,z0,left,z1,wellX,wellZ,wellXX,wellZZ,y-.58,y);
    if(all){box(left,y-.58,z0,x1,y,z1);return;}
    box(left,y-.58,z0,x1,y,near);box(left,y-.58,far,x1,y,z1);box(right,y-.58,near,x1,y,far);
  }
  box(x0,levels[0]-2,z0,x1,levels[0],z1);
  for(let k=1;k<levels.length;k++)deck(levels[k],k===1);
  for(let k=0;k<levels.length-1;k++){
    const y=levels[k],Y=levels[k+1];
    const up=k%2===0;const xmin=up?wellX:wellX+3.4;
    const steps=Math.ceil(height/.19),run=12/steps;
    for(let n=0;n<steps;n++){
      const z=up?wellZ+n*run:wellZZ-(n+1)*run;
      const top=y+height*(n+1)/steps;
      box(xmin,top-.63,z,xmin+3.4,top,z+run);
    }
    // Outer walls frame entry into the next estate. Shared edges have one owner.
    arcade(0,x0,x1,y,Y,z0,10+sample(2)*8,1.05);
    arcade(1,z0,z1,y,Y,x0,8+sample(3)*5,1.05);
    if(k<2){arcade(1,z0,z1,y,Y,left,7,1.3);arcade(1,z0,z1,y,Y,right,7,1.3);}
  }
  // The crypt roof rests on crossing arcades. Light reaches the sunken
  // landing down the open return stair.
  for(const z of [near,cz,far])arcade(0,left,right,levels[0],levels[1],z,7.6,1.1);
  for(const x of [lerp(left,cx,.24),lerp(cx,right,.76)])
    arcade(1,near,far,levels[1],-.58,x,8.4,1.15);
  const radius=Math.min(right-left,far-near)*lerp(.22,.37,sample(4));
  const round=sample(5)>.32 && (far-near)<1.55*(right-left);
  const terrace=!round && sample(12)>.44;
  // Basin floor and concentric wading treads bear on the crypt roof.
  const rim=0,bed=-.84;
  if(round){
    const a=cx-radius,b=cz-radius,A=cx+radius,B=cz+radius;
    frame(left,near,right,far,a,b,A,B,bed-.54,rim);
    emit(20,a,bed-.54,b,A,rim,B,radius);
    for(let n=0;n<4;n++)disk(cx,cz,radius-n*.46,bed-.54,-.168*(n+1),radius-(n+1)*.46);
    // A deep central well carries dark reflections. The outer treads
    // stay shallow enough to wade out one riser at a time.
    const depth=lerp(.65,1.0,sample(22)),steps=Math.ceil(depth/.18);
    const run=Math.min(.36,(radius-2.8)/steps);
    for(let n=0;n<steps;n++)disk(cx,cz,radius-1.84-n*run,bed-depth-.32,bed-depth*n/steps,radius-1.84-(n+1)*run);
    disk(cx,cz,radius-1.84-steps*run,bed-depth-.32,bed-depth);
    emit(7,a,-.291,b,A,-.29,B,radius);
  }else{
    const a=cx-radius*.76,A=cx+radius*.76,b=near+1.6,B=far-1.6;
    frame(left,near,right,far,a,b,A,B,bed-.54,rim);
    for(let n=0;n<4;n++)frame(a+n*.42,b+n*.42,A-n*.42,B-n*.42,a+(n+1)*.42,b+(n+1)*.42,A-(n+1)*.42,B-(n+1)*.42,bed-.54,-.168*(n+1));
    box(a,bed-.54,b,A,bed,B);emit(7,a,-.291,b,A,-.29,B,0);
  }
  // Tall north/south triumphal openings sit opposite intimate two-storey loggias.
  const H=levels[4],crown=levels[5];
  const bridgeY=terrace?H:height;
  const aisleBays=Math.max(2,Math.round((far-near)/lerp(5,8,sample(13))));
  const bridgeZ=round?Math.max(near+1.8,cz-radius-3.4):
    near+(Math.floor(aisleBays*lerp(.16,.4,sample(8)))+.5)*(far-near)/aisleBays;
  for(const z of [near,far]){
    const gate=lerp(7.8,12.5,sample(6));
    arch(0,cx-gate/2,cx+gate/2,0,H,z,1.1,gate*.42);
    for(const [a,b] of [[left,cx-gate/2],[cx+gate/2,right]])for(const y of [0,height])arcade(0,a,b,y,y+height,z,4.6,.9);
    arcade(0,left,right,H,crown,z,5.8,1);
  }
  for(const x of [left,right]){
    const bay=lerp(4.3,7.2,sample(7));
    for(const y of [0,height,H]){
      if(y!==bridgeY){arcade(1,near,far,y,y+height,x,bay,1.15);continue;}
      // Seat each end of the bridge in a portal on its actual walking axis.
      arcade(1,near,bridgeZ-1.8,y,y+height,x,bay,1.15);
      arch(1,bridgeZ-1.8,bridgeZ+1.8,y,y+height,x,1.15,1.43);
      arcade(1,bridgeZ+1.8,far,y,y+height,x,bay,1.15);
    }
  }
  if(!round&&!terrace){
    // The side aisles of the long water nave receive daylight between paired shafts.
    for(const side of [-1,1]){
      const x=cx+side*(radius*.76+.85),n=aisleBays;
      for(let a=0;a<=n;a++){
        const z=lerp(near,far,a/n);disk(x,z,.71,0,.28);disk(x,z,.54,.28,H-.35);disk(x,z,.72,H-.35,H);
      }
      const edge=side<0?left:right;
      emit(11,Math.min(edge,x)-.65,H,near,Math.max(edge,x)+.65,H+.63,far,0);
    }
  }
  const span=Math.min((right-left)*.62,lerp(12,19,sample(9)));
  arch(0,cx-span/2,cx+span/2,-2.8,bridgeY,bridgeZ,2.4,Math.min(span*.44,bridgeY-.52));
  for(const [a,b] of [[left,cx-span/2],[cx+span/2,right]])arcade(0,a,b,-2.8,bridgeY,bridgeZ,8.4,2.4);
  for(const z of [bridgeZ-1.2,bridgeZ+1])box(left,bridgeY,z,right,bridgeY+.86,z+.2);
  // A ceremonial stair climbs the east flank directly from the court.
  // Each tread bears on its own masonry below its full width.
  const stairRun=height*2.65,sz=far-stairRun,sw=Math.min(3.8,(right-cx-radius)*.78);
  const stairCount=Math.ceil(height/.175);
  for(let k=0;k<stairCount;k++){
    const z=sz+stairRun*k/stairCount;
    box(right-sw,0,z,right,height*(k+1)/stairCount,z+stairRun/stairCount);
  }
  // A second, raised water channel shares the gallery floor at the upper landing.
  const az=near+1,az1=far-2,ax=right+1.05,ax1=x1-.64;
  box(ax,height,az,ax1,height+.22,az1);
  box(ax,height+.22,az,ax+.24,height+.54,az1);box(ax1-.24,height+.22,az,ax1,height+.54,az1);
  box(ax,height+.22,az,ax1,height+.54,az+.3);box(ax,height+.22,az1-.3,ax1,height+.54,az1);
  emit(7,ax+.24,height+.412,az+.3,ax1-.24,height+.414,az1-.3,0);
  if(round){
    // Circular lantern borne by the drum columns and a pierced roof plate.
    const R=radius+1.65,bays=R>10?16:R>7?12:8;
    const half=Math.PI/bays, chord=R*Math.sin(half), apothem=R*Math.cos(half);
    const spring=H-Math.min(3.3,chord*.92)-.48;
    for(let b=0;b<bays;b++){
      const angle=2*Math.PI*b/bays;
      const x=cx+R*Math.cos(angle-half),z=cz+R*Math.sin(angle-half);
      disk(x,z,.74,0,.25); disk(x,z,.56,.25,spring-.22); disk(x,z,.73,spring-.22,spring);
      const mx=cx+apothem*Math.cos(angle),mz=cz+apothem*Math.sin(angle);
      // Chord angle is quantized exactly for all three supported bay counts.
      const kind=32+(24+b*96/bays)%48;
      emit(kind,mx-chord-.12,spring,mz-.47,mx+chord+.12,H,mz+.47,chord-.38);
    }
    disk(cx,cz,R+.75,H, H+.26,apothem-.68);
    disk(cx,cz,R+.65,H+.26,H+.51,apothem-.57);
    if(sample(10)>.26)emit(21,cx-R-.5,H+.50,cz-R-.5,cx+R+.5,H+.50+R*.58,cz+R+.5,R*.58);
  }else if(terrace){
    // A raised belvedere spans the head of the canal. Its staircase reaches
    // the lower bank on one side, leaving the opposite side open to the sky.
    const lip=near+lerp(.25,.43,sample(25))*(far-near);
    const width=Math.min(6,(right-left)*.17), run=height*2.8;
    const a=cx+radius*.76+.25, A=Math.min(right,a+width);
    arcade(0,left,right,-1.4,height-.55,lip,9.4,1.2);
    box(left,height-.55,near,right,height,lip+.6);
    for(let n=0;n<stairCount;n++){
      const z=lip+.6+run*n/stairCount;
      box(a,0,z,A,height*(1-n/stairCount),z+run/stairCount);
    }

  }else{
    // The side aisles carry a barrel above the water. Alternate open sky
    // slots and long roof sections along one continuous processional axis.
    const half=radius*.76+.85, length=far-near;
    const bays=Math.max(2,Math.round(length/lerp(8,15,sample(11))));
    const stride=length/bays, roof=H+half+.72;
    for(let n=0;n<bays;n++){
      const a=near+n*stride,b=a+stride;
      arch(0,cx-half-.56,cx+half+.56,H,roof,a+.52,1.04,half-.28);
      const skylight=stride*lerp(.23,.53,sample(23+n));
      const lo=a+1.04,hi=b-skylight;
      if(hi>lo)arch(0,cx-half-.55,cx+half+.55,H,roof+.18,(lo+hi)/2,hi-lo,half+.04);
    }
  }
  // An entrance under a coffered portico looks across the pool to the high gate.
  emit(11,left,H,far,right,H+.65,z1,0);
  const x=cx+(terrace?.20:round?.08:0)*(right-left),z=far+lerp(2.1,3.4,sample(14)),yaw=Math.atan2(x-cx,z-cz);
  if(survey){
    const point=(x,y,z)=>swap?[z,y,x]:[x,y,z];
    const lane=k=>wellX+(k%2===0?1.7:5.1);
    const flights=levels.slice(0,-1).map((y,k)=>{
      const low=k%2===0?wellZ-.8:wellZZ+.8,high=k%2===0?wellZZ+.8:wellZ-.8;
      return [point(lane(k),y,low),point(lane(k),y+height,high)];
    });
    survey({family:round?'rotunda':terrace?'terrace':'nave',flights,
      bridge:[point(left-.8,bridgeY,bridgeZ),point(right+.75,bridgeY,bridgeZ)],
      entrance:point(x,height,z),pool:point(cx,-.29,cz),altar:point(cx,0,near+2),
      bank:point(cx,0,far-.95),gallery:point(cx,H,z),crypt:point(lane(0),levels[0],wellZ-.8)});
  }
  return {x:swap?z:x,y:height,z:swap?x:z,yaw:swap?Math.PI/2-yaw:yaw,pitch:-.10};
}

// QA poses and route witnesses come from the same estate as the production pages.
export function surveyCourt(seedText,i,j){
  let result;estate(seedWord(seedText),i,j,()=>{},value=>{result=value;});return result;
}

export function* courtPage(seedText,cx,cz,cy=0,{home=false,debug=false}={}){
  for(const v of [cx,cy,cz])if(!Number.isSafeInteger(v)||Math.abs(v)>2**42)throw RangeError('District exceeds exact geometry range');
  const start=performance.now(),seed=seedWord(seedText),bins=Array.from({length:512},()=>[]);
  const bounds=[cx,cy,cz].map(bandBase),upper=bounds.map(v=>v+32);
  function emit(kind,x,y,z,X,Y,Z,arg){
    const mid=[(x+X)/2,(y+Y)/2,(z+Z)/2],half=[(X-x)/2,(Y-y)/2,(Z-z)/2];
    if(kind>=32){
      const t=(kind-32)*Math.PI/48,c=Math.abs(Math.cos(t)),s=Math.abs(Math.sin(t));
      const dx=c*half[0]+s*half[2],dz=s*half[0]+c*half[2];
      x=mid[0]-dx;X=mid[0]+dx;z=mid[2]-dz;Z=mid[2]+dz;
    }
    if(X<=bounds[0]||x>=upper[0]||Y<=bounds[1]||y>=upper[1]||Z<=bounds[2]||z>=upper[2])return;
    const lo=[x,y,z].map((v,k)=>Math.max(0,Math.floor((v-bounds[k])/4)));
    const hi=[X,Y,Z].map((v,k)=>Math.min(7,Math.ceil((v-bounds[k])/4)-1));
    for(let j=lo[1];j<=hi[1];j++)for(let k=lo[2];k<=hi[2];k++)for(let i=lo[0];i<=hi[0];i++){
      bins[cellIndex(i,j,k)].push(mid[0]-bounds[0]-4*i,mid[1]-bounds[1]-4*j,mid[2]-bounds[2]-4*k,kind,...half,arg);
    }
  }
  let spawn=null;
  if(cy===0||cy===-1){
    for(let j=owner(seed,bounds[2]-1,1);j<=owner(seed,upper[2]+1,1);j++)for(let i=owner(seed,bounds[0]-1,0);i<=owner(seed,upper[0]+1,0);i++){
      const stand=estate(seed,i,j,emit);
      if(home&&cy===0&&stand.x>bounds[0]+.4&&stand.x<upper[0]-.4&&stand.z>bounds[2]+.4&&stand.z<upper[2]-.4)
        spawn={...stand,x:stand.x-cx*32,z:stand.z-cz*32};
      yield;
    }
  }
  const wetCells=[];const rows=[],heads=new Uint32Array(512*4),tiles=new Uint16Array(512);
  for(let n=0;n<512;n++){
    const b=bins[n],h=n*4;heads[h]=rows.length/8;heads[h+1]=b.length/8;
    if(!b.length)continue;tiles[n]=2;
    for(let k=0;k<b.length;k+=8)if(b[k+3]===7){heads[h+3]=1+(rows.length+k)/8;wetCells.push(n);}
    rows.push(...b);
  }
  return {cx,cy,cz,tiles,heads,wetCells:Uint16Array.from(wetCells),rows:new Float32Array(rows),spawn,macro:'court',...summarizeDistrict(tiles),
    ...(debug?{generationTimings:{total:performance.now()-start}}:{})};
}

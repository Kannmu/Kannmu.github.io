// Build in metres first. A page only indexes solids whose bounds intersect it.
import { at, seedWord, unit } from './world-native-hash.js';
import { cellIndex, bandAt, bandBase } from './world-native-grid.js';
import { summarizeDistrict } from './world-native-summary.js';

// A bounded warp of signed survey axes. Neither a room nor a repeat period
// is tied to the streaming lattice. The maximum successive displacement is
// smaller than the pitch, so boundaries remain ordered at negative indices too.
const pitch=65;
const lerp=(a,b,t)=>a+(b-a)*t;
function boundary(seed,index,axis){
  const broad=n=>unit(at(seed,n,axis,0,903))-.5;
  function datum(i){
    const k=Math.floor(i/7),f=(i-k*7)/7;
    return pitch*i-12+34*lerp(broad(k),broad(k+1),f*f*(3-2*f));
  }
  // Each neighbour may use half of the excess span. Even at opposing
  // extremes a pair of galleries and a full descending flight still fit.
  const base=datum(index),drift=24*(unit(at(seed,index,axis,0,901))-.5);
  const sign=Math.sign(drift),room=(Math.abs(datum(index+sign)-base)-40)/2;
  return base+sign*Math.min(Math.abs(drift),room);
}
function owner(seed,value,axis){
  let i=Math.floor((value+12)/pitch);
  if(value<boundary(seed,i,axis))i--;
  else if(value>=boundary(seed,i+1,axis))i++;
  return i;
}

// A watershed has four sources, not a repeated sequence of rooms. Jittered
// catchment boundaries contain 4..6 parcels in either direction. A partial
// shuffle without replacement guarantees all four sections in every basin.
function source(seed,i,j){
  function region(t,axis){
    const edge=n=>5*n+(at(seed,n,axis,0,392)&1);
    let n=Math.floor(t/5);if(t<edge(n))n--;
    return [n,t-edge(n),edge(n+1)-edge(n)];
  }
  const [u,x,w]=region(i,0),[v,z,h]=region(j,1);
  let index=x+z*w;
  for(let k=0;k<4;k++){
    const pick=k+at(seed,u,k,v,873)%(w*h-k);
    if(index===pick)return k;
    if(index===k)index=pick;
  }
  return -1;
}

// Local x crosses the nave. The same longitudinal stations determine the
// cuts in the mezzanines, the load-bearing orders and the roof silhouette.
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
    publish(kind===1?2:kind===2?1:kind===22?23:kind===23?22:kind===12?13:kind===13?12:kind===24?25:kind===25?24:kind,z,y,x,Z,Y,X,r);
  }
  const left=x0+lerp(11.4,13.6,sample(18)),right=x1-lerp(6.2,8.9,sample(19));
  const near=z0+lerp(6.6,9,sample(20)),far=z1-lerp(5.6,8.3,sample(21));
  const cx=(left+right)/2,cz=(near+far)/2;
  const height=lerp(4.05,4.55,unit(at(seed,0,0,0,317)));
  // Shared door sills, not a stack of equal storeys. A lower croft, a tall
  // piano nobile and a recessed attic connect without steps at plot boundaries.
  const H=height*(2.18+.28*unit(at(seed,0,1,0,317))),crown=H+height*lerp(.80,1.24,sample(132));
  // Even beneath the deepest stepped basin, allow a full standing
  // passage. Abutments bear on the same bed, not in the room below it.
  const bed=-.84,foundation=bed-1.09-.35;
  const levels=[-2.27*height,foundation-height*.54,0,height,H,crown];
  // Catchments span neighbouring plots; their margin can carry either water or
  // dry processional space. All horizontal routes still meet at the same sill.
  const basin=(x,z)=>unit(at(seed,x,44,z,727));
  const bi=Math.floor(i/3),bj=Math.floor(j/3),fx=(i-3*bi)/3,fz=(j-3*bj)/3;
  const catchment=lerp(lerp(basin(bi,bj),basin(bi+1,bj),fx),lerp(basin(bi,bj+1),basin(bi+1,bj+1),fx),fz);
  const head=source(seed,i,j),breadth=right-left,length=far-near;
  const dry=head<0?.62*sample(44)+.38*catchment<.42:head===0;
  const round=head<0?!dry&&sample(5)>.32&&length<1.55*breadth:head===1;
  const terrace=head<0?!dry&&!round&&sample(12)>.44:head===2;
  const nave=!dry&&!round&&!terrace;
  const radius=Math.min(Math.min(breadth,length)*lerp(.24,.36,sample(4)),breadth/2-3.15,length/2-4.6);
  const slotX=left+1.45,slotXX=slotX+Math.min(4.6,breadth*.13);
  const slotZ=near+2.2,slotZZ=Math.min(far-5.2,slotZ-levels[0]*lerp(1.88,2.46,sample(43))+3.1);
  const bridgeY=terrace||dry?H:height;
  const aisleBays=Math.max(3,Math.round(length/lerp(5.4,8.4,sample(13))));
  const bridgeZ=dry?near+Math.max(7.3,length*lerp(.21,.39,sample(84))):round?Math.max(near+1.8,cz-radius-3.4):
    near+(Math.floor(aisleBays*lerp(.16,.4,sample(8)))+.5)*length/aisleBays;
  const box=(x,y,z,X,Y,Z)=>emit(8,x,y,z,X,Y,Z,0);
  const arch=(axis,a,b,base,top,c,thick,r)=>axis===0?
    emit(1,a,base,c-thick/2,b,top,c+thick/2,r):emit(2,c-thick/2,base,a,c+thick/2,top,b,r);
  // Both intrados and extrados are circular. A negative inner radius cuts a
  // clerestory down the crown without severing the longitudinal stone haunches.
  const vault=(axis,a,b,start,end,spring,thick,open=false)=>{
    const R=(b-a)/2,r=(open?-1:1)*(R-thick);
    if(axis===0)emit(24,a,spring,start,b,spring+R,end,r);
    else emit(25,start,spring,a,end,spring+R,b,r);
  };
  // A whole opening, including its imposts, is measured before dividing
  // a run. Never leave a residual sliver of arch at the end of an arcade.
  function arcade(axis,a,b,base,top,c,size,depth){
    if(b<=a)return;
    const count=Math.max(1,Math.round((b-a)/size)),span=(b-a)/count;
    for(let k=0;k<count;k++)arch(axis,a+k*span,a+(k+1)*span,base,top,c,depth,Math.min(span*.39,(top-base)*.64));
  }
  function reveal(axis,a,b,y,Y,c,t,r){
    if(axis)emit(13,c-t/2,y,a,c+t/2,Y,b,r);
    else emit(12,a,y,c-t/2,b,Y,c+t/2,r);
  }
  function column(x,z,y,Y,r){
    disk(x,z,r+.16,y,y+.17);disk(x,z,r,y+.17,Y-.25);
    disk(x,z,r+.07,Y-.25,Y-.15);disk(x,z,r+.19,Y-.15,Y);
  }
  // Each pier is the common springing of two adjacent spans. The central
  // opening receives the surplus length; terminal bays stay human scaled.
  function order(axis,a,b,y,Y,c,t,span){
    const count=b-a<2.15*span?1:Math.max(3,Math.floor((b-a)/span/2)*2+1);
    const wing=(b-a)/(count+.58),mid=(count-1)/2;
    for(let k=0;k<count;k++){
      const lo=a+wing*(k+(k>mid?.58:0)),hi=k===count-1?b:lo+wing*(k===mid?1.58:1);
      const r=Math.min((Y-y)*.63,(hi-lo)*.38);
      if(k===mid && r>1.42)reveal(axis,lo,hi,y,Y,c,t,r-.08);
      else arch(axis,lo,hi,y,Y,c,t,r);
    }
  }
  // A small opening in a thick wall reads differently from an arcade.
  // The wall always springs from its own floor and shares the same bore.
  function screen(axis,a,b,y,Y,c,t,ratio){
    const r=Math.min((b-a)*.35,(Y-y)*.46),h=Math.min(Y,y+2.25+r*ratio);
    arch(axis,a,b,y,h,c,t,r);
    if(axis)box(c-t/2,h,a,c+t/2,Y,b);
    else box(a,h,c-t/2,b,Y,c+t/2);
  }
  // Thick, double-height walls receive a great bore flanked by low
  // rectangular side doors and recessed lights. Their thresholds turn
  // into the aisle behind the high pier, never a blank 30 m screen.
  function gatehouse(x,a,b,y,Y,t){
    const w=Math.min((b-a)*.42,(Y-y)*1.21),axis=(a+b)/2;
    reveal(1,axis-w/2,axis+w/2,y,Y,x,t,w*.39);
    const block=(a,b,y,Y)=>box(x-t/2,y,a,x+t/2,Y,b);
    for(const [l,r] of [[a,axis-w/2],[axis+w/2,b]]){
      const m=(l+r)/2,d=Math.min(1.64,(r-l)*.23);
      block(l,m-d,y,y+3.1);block(m+d,r,y,y+3.1);
      block(l,r,y+3.1,height+1.12);
      loggia(x,l,r,height+1.12,Y,7.3,t-.32,.22);
    }
  }
  // A loggia is cut from a continuous mass. Pair the small openings
  // around broad piers; as the wall grows taller, the window sills rise
  // instead of stretching every arch vertically to the next floor.
  function loggia(x,a,b,y,Y,bay,depth,sill){
    if(b<=a)return;
    const n=Math.max(1,Math.floor((b-a)/bay)),span=(b-a)/n;
    const bottom=y+sill,top=Math.min(Y-.22,bottom+Math.min(5.3,span*.84));
    const block=(a,b,y,Y)=>box(x-depth/2,y,a,x+depth/2,Y,b);
    block(a,b,y,bottom);block(a,b,top,Y);
    for(let k=0;k<n;k++){
      const lo=a+span*k,hi=lo+span;
      const count=span>6.2?2:1,w=Math.min(span*.76/count,3.66);
      const start=(lo+hi-count*w)/2;
      block(lo,start,bottom,top);block(start+count*w,hi,bottom,top);
      for(let j=0;j<count;j++)arch(1,start+j*w,start+(j+1)*w,bottom,top,x,depth,w*.39);
    }
    box(x-depth*.5-.16,y-.24,a,x+depth*.5+.16,y+.06,b);
  }
  // Ascending or descending in local z; the lower end determines the
  // tread convention. Each run joins both landings exactly, in either axis.
  function flight(x,X,z,y,Z,Y,base){
    const n=Math.ceil(Math.abs(y-Y)/.171);
    for(let k=0;k<n;k++){
      const a=lerp(z,Z,k/n),b=lerp(z,Z,(k+1)/n);
      box(x,base,Math.min(a,b),X,lerp(y,Y,(k+Number(Y>y))/n),Math.max(a,b));
    }
  }
  // Built courses, not decorative planes: caps, mouldings and railings all
  // go into the same intersection table as the floor beneath the player.
  function parapet(a,b,y,z){
    const thick=.24, top=y+.92;
    box(a,y,z-thick/2,b,y+.16,z+thick/2);
    box(a,top-.14,z-.17,b,top,z+.17);
    const count=Math.max(1,Math.ceil((b-a)/.92));
    for(let k=0;k<=count;k++){
      const x=lerp(a+.13,b-.13,k/count),r=k===0||k===count?.13:.075;
      box(x-r,y+.16,z-r,x+r,top-.14,z+r);
    }
  }
  const disk=(x,z,r,b,t,inner=0)=>emit(19,x-r,b,z-r,x+r,t,z+r,inner);
  const frame=(a,b,c,d,A,B,C,D,y,Y)=>{
    box(a,y,b,c,Y,B); box(a,y,D,c,Y,d); box(a,y,B,A,Y,D); box(C,y,B,c,Y,D);
  };
  // The stair spine has two landings. On each side of these a transverse
  // threshold leads into a wing of a different section. The gallery along
  // the outer wall is never removed, even where two orders become one.
  const bottom=levels[0],croft=levels[1];
  const flightWidth=lerp(2.46,3.38,sample(70)),runLength=lerp(10.5,13.8,sample(71));
  const wellX=x0+2.42,wellXX=wellX+2*flightWidth;
  const offset=Math.max(0,(length-runLength)*.5-5)*(sample(72)-.5);
  const wellZ=cz+offset-runLength/2,wellZZ=wellZ+runLength;
  const loHead=wellZ-2.24,hiHead=wellZZ+2.24;
  const shaft=[cx-Math.min(5,breadth*.22),z0+2.6,cx+Math.min(5,breadth*.22),near-.89];
  const setback=terrace||dry?(x1-right)*.28:0;
  const gate=Math.min(breadth*.49,lerp(10.8,16.5,sample(6)));
  // Let the longer of the stair's two wings open vertically. The same
  // survey controls the gallery edges, vault slot and seated colonnade.
  // A deep wing can admit light down four storeys; a shallow one has an
  // enclosed lower return. A cross-walk divides only the longest voids.
  const north=loHead-near>far-hiHead;
  const naveA=north?near:hiHead,naveB=north?loHead:far;
  const bayZ=(naveA+naveB)/2,bayX=(x0+left)/2;
  const lip=Math.max(0,Math.min((naveB-naveA)*.32,(left-x0)*.68));
  const aperture=Math.min((left-x0)*.255,lip*.9);
  const foot=levels[Math.floor(3*sample(136))];
  const voidA=bayZ-lip,voidB=bayZ+lip;
  const west=(y,kind=8)=>{
    const deck=(a,b,c,d)=>emit(kind,a,y-.63,b,c,y,d,0);
    deck(x0,wellZ,wellX,wellZZ);deck(wellXX,wellZ,left,wellZZ);
    for(const [a,b] of [[z0,wellZ],[wellZZ,z1]]){
      if(y<=foot||lip<1.6||bayZ<a||bayZ>b){deck(x0,a,left,b);continue;}
      const span=aperture+Math.min(.78,(y-foot)*.045),l=bayX-span,r=bayX+span;
      deck(x0,a,left,voidA);deck(x0,voidB,left,b);
      deck(x0,voidA,l,voidB);deck(r,voidA,left,voidB);
      for(const x of [l-.17,r+.17]){
        const gap=y===height&&lip>5.5?1.07:0;
        box(x-.15,y,voidA,x+.15,y+.66,bayZ-gap);box(x-.15,y,bayZ+gap,x+.15,y+.66,voidB);
      }
      for(const z of [voidA-.13,voidB+.13])box(l-.29,y,z-.13,r+.29,y+.66,z+.13);
      if(y===height&&lip>5.5){
        deck(l-.34,bayZ-1.24,r+.34,bayZ+1.24);
        parapet(l,r,y,bayZ-1.08);parapet(l,r,y,bayZ+1.08);
      }
    }
  };
  if(lip>=1.6){
    for(const x of [bayX-aperture,bayX+aperture]){
      const spring=crown-Math.min(lip*.81,4.21);
      for(const z of [voidA,voidB])column(x,z,foot,spring,.44);
      arch(1,voidA-.48,voidB+.48,spring,crown,x,.99,Math.min(lip-.21,crown-spring-.17));
    }
  }
  for(const y of [croft,0,height,H,crown]){
    west(y,y===height?11:8);
    // A solid return along the exposed stair edge; the landings stay open.
    if(y===crown){
      for(const x of [wellX-.16,wellXX+.16])box(x-.16,y,wellZ,x+.16,y+.79,wellZZ);
      box(left-.42,y,loHead,left+.43,y+.87,hiHead);
    }
    // A deep light court at the north gate runs through all six levels.
    // Behind the south triumphal arch, recess the mezzanine to leave the
    // full-height bore clear rather than slicing it with a horizontal deck.
    frame(left,z0,x1,near,...shaft,y-.63,y);
    if(y===crown)continue;
    if(y===height){
      box(left,y-.62,far,cx-gate/2,y,z1);box(cx+gate/2,y-.62,far,x1,y,z1);
      box(cx-gate/2,y-.62,far+2.53,cx+gate/2,y,z1);
      box(right+setback,y-.62,near,x1,y,far);
      box(right,y-.62,far-2.26,right+setback,y,far);
    }else{
      box(left,y-.62,far,x1,y,z1);box(right,y-.62,near,x1,y,far);
    }
  }
  const doors=survey?[]:null;
  for(let k=0;k<levels.length-1;k++){
    const y=levels[k],Y=levels[k+1],up=k%2===0,xmin=up?wellX:wellX+flightWidth;
    const rise=Y-y,steps=Math.ceil(rise/.18),run=runLength/steps;
    for(let n=0;n<steps;n++){
      const z=up?wellZ+n*run:wellZZ-(n+1)*run,top=y+rise*(n+1)/steps;
      box(xmin,top-.7,z,xmin+flightWidth,top,z+run);
    }
    // The turning landing runs around the ends of this load-bearing spine.
    // One large aperture admits a glimpse of the crossing flight above.
    arch(1,wellZ+.13,wellZZ-.13,y,Y,wellX+flightWidth,.42,Math.min(runLength*.33,rise*.71));
    for(const [z,index] of [[loHead,0],[hiHead,1]]){
      const t=sample(91+2*k+index),width=left-x0;
      const aperture=lerp(1.24,Math.min(width*.39,(Y-y)*.64),t);
      const top=lerp(y+2.92,Y-.48,Math.sqrt(t));
      const mid=lerp(x0,left,.41+.18*sample(109+2*k+index));
      const radius=Math.min(aperture,mid-x0-1.97,left-mid-2.16);
      reveal(0,mid-radius-.47,mid+radius+.47,y,top,z,1.12,radius);
      box(x0+1.46,y,z-.56,mid-radius-.47,Y,z+.56);box(mid+radius+.47,y,z-.56,left-1.6,Y,z+.56);
      box(x0,top,z-.56,left,Y,z+.56);
    }
    // Shape the two approaches to each return. The masonry is in the
    // east passage itself, behind the deep openings of the main court.
    // Cross walls leave a lane at both ends for the common boundary doors.
    if(k<4){
      const room=sample(309+k),depth=x1-right;
      const ledge=k===3?setback:0;
      const a=right+ledge+.6,b=x1-1.53;
      if(b-a>3.42){
        const z=lerp(near,far,.36+.31*room);
        if(k!==3||dry)screen(0,a,b,y,Y,z,lerp(1.05,depth*.37,room),room);
      }
    }
    // Party walls have a deep shared portal, blind stone shoulders and
    // one or two subsidiary doors. They are not a continuous column grid.
    for(const [axis,a,b,c,salt] of [[0,x0,x1,z0,2],[1,z0,z1,x0,3]]){
      if(k===4)continue;
      const centre=lerp(a,b,.38+.24*sample(salt)),width=Math.min((b-a)*.29,(Y-y)*(k<2?1.52:2.15));
      if(doors&&k===2)doors.push(axis===0?[[centre,0,c-.96],[centre,0,c+.96]]:[[c-.96,0,centre],[c+.96,0,centre]]);
      const lo=centre-width/2,hi=centre+width/2,thick=k<2?2.06:1.46;
      reveal(axis,lo,hi,y,Y,c,thick,Math.min(width*.38,(Y-y)*.65));
      for(const [l,r] of [[a,lo],[hi,b]]){
        const f=sample(140+4*k+axis*2+Number(l===a));
        const m=lerp(l,r,.32+.36*f),rad=Math.min(1.15+f*1.32,(r-l)*.24),cap=y+Math.min(Y-y,rad+2.16);
        const block=(a,b,u,v)=>axis?box(c-thick/2,u,a,c+thick/2,v,b):box(a,u,c-thick/2,b,v,c+thick/2);
        block(l,m-rad-.23,y,Y);block(m+rad+.23,r,y,Y);block(m-rad-.23,m+rad+.23,cap,Y);
        arch(axis,m-rad-.23,m+rad+.23,y,cap,c,thick,rad);
      }
    }
  }

  // Excavation first: the undercroft is a high, sunken nave with low
  // return passages, not two entire floors with piers sprinkled underneath.
  const westEdge=dry?slotXX+.72:left;
  const hollow=(right-westEdge)*lerp(.33,.52,sample(73));
  const line=lerp(westEdge+hollow/2,right-hollow/2,lerp(.30,.71,sample(74)));
  const cutL=line-hollow/2,cutR=line+hollow/2;
  const cutA=near+1.45,cutB=far-lerp(2.2,Math.min(8,length*.16),sample(75));
  const stairLength=Math.min((cutB-cutA-4.6)*.66,(croft-bottom)*lerp(1.88,2.36,sample(76)));
  const treadWidth=Math.min(hollow*.62,lerp(3.2,6.8,sample(77)));
  // The water table and crossing are independent. In a dry reach the
  // stair opens onto a stone hall before (or beyond) the last pool. A
  // flooded reach instead has water directly under the upper crossing.
  const toe=cutA+stairLength+1.6,back=cutB-1.1;
  const ford=lerp(toe,back,lerp(.21,.65,sample(79)));
  const drawdown=Math.max(0,back-toe-5)*Math.min(.87,(1-catchment)*.56+sample(321)*.52);
  const upstream=sample(322)<.58;
  const pitA=upstream?toe+drawdown:toe,pitB=upstream?back:back-drawdown;
  const cryptPoolX=line,cryptPoolZ=(pitA+pitB)/2;
  const cw=Math.min(hollow*.38,lerp(2.31,5.8,sample(78)));
  const pit=[line-cw,pitA,line+cw,pitB];
  frame(x0,z0,x1,z1,...pit,bottom-2,bottom);
  let [u,v,U,V]=pit;
  for(let n=1;n<=3;n++){
    frame(u,v,U,V,u+.38,v+.38,U-.38,V-.38,bottom-2,bottom-.17*n);
    u+=.38;v+=.38;U-=.38;V-=.38;
  }
  box(u,bottom-2,v,U,bottom-.68,V);
  emit(7,pit[0],bottom-.32,pit[1],pit[2],bottom-.319,pit[3],0);
  box(westEdge,croft-.66,near,right,croft,cutA);
  box(westEdge,croft-.66,cutB,right,croft,far);
  if(dry)frame(left,near,westEdge,far,slotX,slotZ,slotXX,slotZZ,croft-.66,croft);
  flight(line-treadWidth/2,line+treadWidth/2,cutA,croft,cutA+stairLength,bottom,bottom);
  // Where the bank is deep enough, return from the crossing by a side
  // stair. The same opening defines the deck, its cheeks and a high arch
  // overlooking the steps. On the short bank the deck continues unbroken.
  const sideFlights=[];
  for(const [x,edge,out] of [[cutL,westEdge,left],[cutR,right,right]]){
    const l=Math.min(x,edge),r=Math.max(x,edge),w=r-l;
    const high=ford+2.54,drop=croft-bottom;
    const run=Math.min(cutB-high-2.44,drop*lerp(1.94,2.55,sample(x===cutL?323:324)));
    const branch=w>6.82&&run>drop*1.78;
    if(branch){
      const half=Math.min(w*.23,2.43),m=(l+r)/2,low=high+run;
      frame(l,cutA,r,cutB,m-half,high,m+half,low,croft-.66,croft);
      flight(m-half,m+half,high,croft,low,bottom,bottom);
      for(const X of [m-half-.25,m+half+.25]){
        box(X-.25,bottom,high,X+.25,croft+.53,low);
        box(X-.33,croft+.53,high,X+.33,croft+.7,low);
      }
      if(survey)sideFlights.push([[m,croft,high-.58],[m,bottom,low+.58]]);
    }else box(l,croft-.66,cutA,r,croft,cutB);
    for(const [a,b] of [[cutA,ford],[ford,cutB]]){
      if(branch&&a===ford){
        reveal(1,a,b,bottom,-1.07,x,1.53,Math.min((b-a)*.37,-bottom-2.58));
      }else{
        order(1,a,b,bottom,croft,x,1.24,6.4);
        arch(1,a,b,croft,-1.07,x,1.46,Math.min((b-a)*.4,-croft-1.46));
      }
    }
    // Barrier walls are pierced in both directions, so even the narrowest
    // passages have a loop back to the pool or the stair gallery.
    for(const y of [bottom,croft]){
      const Y=y===bottom?croft:-.92;
      order(1,near,far,y,Y,out,1.52,y===bottom?10.4:7.3);
      if(w>3.6){
        const threshold=y===bottom?ford:cutA+stairLength;
        if(branch||w<8.6)screen(0,l,r,y,Y,threshold,1.86,.86);
        else order(0,l,r,y,Y,threshold,1.88,6.4);
        if(y===bottom){
          const R=Math.min(w*.42,croft-bottom-1.16,stairLength*.41);
          emit(10,l,bottom,cutA,r,croft-.46,cutA+stairLength,R);
        }
      }
    }
  }
  // In a broad excavation, the walking strip between water and wall
  // widens into a colonnade. It stops short of the transverse bridge;
  // the lower return has a different section on either side of it.
  const bank=hollow*.5-cw,quay=Math.max(ford+1.42,pitA);
  if(bank>2.72&&pitB-quay>4.88){
    const n=Math.max(1,Math.round((pitB-quay)/6.2));
    for(const side of [-1,1]){
      const x=line+side*(cw+bank*.45),span=(pitB-quay)/n;
      const r=Math.min(span*.5-.32,croft-bottom-2.25);
      for(let k=0;k<=n;k++){
        const z=quay+span*k;
        column(x,z,bottom,croft-r-.16,.39);
        if(k<n)arch(1,z,z+span,croft-r-.16,croft,x,.93,r);
      }
      box(x-.52,croft-.21,quay,x+.52,croft+.12,pitB);
    }
  }
  const roof=-1.03;
  reveal(0,cutL,cutR,bottom,roof,cutB,1.46,Math.min(hollow*.37,4.7));
  reveal(0,cutL,cutR,croft,roof,cutA,.99,Math.min(hollow*.38,-croft-1.51));
  const sag=Math.min(croft-bottom-.9,hollow*.44);
  arch(0,cutL,cutR,bottom-.92,croft,ford,2.25,(hollow*hollow*.19+sag*sag)/(2*sag));
  box(cutL,croft-.31,ford-1.12,cutR,croft,ford+1.12);
  // The heavy soffit follows the main span; a transverse archivolt marks
  // the crossing and one, set farther back, the end of the still water.
  for(const z of [ford,cutB-1.7]){
    const bore=Math.min(hollow*.5-.28,-bottom-2.46);
    reveal(0,cutL-.56,cutR+.56,bottom,roof,z,1.24,bore);
  }
  // Basin floor and concentric wading treads bear on the crypt roof.
  const rim=0;
  if(dry){
    frame(left,near,right,far,slotX,slotZ,slotXX,slotZZ,-1.21,0);
    flight(slotX,slotXX,slotZ+3.1,bottom,slotZZ,0,bottom-.04);
    for(const x of [slotX-.32,slotXX+.32]){
      // A retaining wall conceals the slab edge. Its lower arch opens
      // sideways at the foot, where the visitor can leave the flight.
      const door=slotZ+2.18;
      arch(1,slotZ-.7,door+2.86,bottom,-.04,x,.66,2.38);
      box(x-.33,bottom,door+2.86,x+.33,.24,slotZZ);
      box(x-.40,.24,door+2.86,x+.40,.41,slotZZ);
    }
    // The crypt entry is part of the west arcade. Its covered stretch
    // grows out of the two stair cheeks; the return at the foot stays dark
    // while the outer flight catches sun through the open end.
    const from=slotZ+5.04,to=lerp(from,slotZZ,lerp(.38,.89,sample(46)));
    const spring=lerp(3.15,5.28,sample(45)),mid=(slotX+slotXX)/2;
    const half=(slotXX-slotX)/2+.65;
    for(const x of [slotX-.32,slotXX+.32])order(1,from,to,.41,spring,x,.72,5.6);
    for(const z of [from+.48,to-.48])reveal(0,mid-half,mid+half,0,spring,z,.96,half-.65);
    vault(0,mid-half,mid+half,from,to,spring,.47,sample(46)>.68);
  }else if(round){
    const a=cx-radius,b=cz-radius,A=cx+radius,B=cz+radius;
    frame(left,near,right,far,a,b,A,B,bed-.54,rim);
    emit(20,a,bed-.54,b,A,rim,B,radius);
    for(let n=0;n<4;n++)disk(cx,cz,radius-n*.46,bed-.54,-.168*(n+1),radius-(n+1)*.46);
    // A deep central well carries dark reflections. The outer treads
    // stay shallow enough to wade out one riser at a time.
    const depth=lerp(.85,1.06,sample(22)),steps=Math.ceil(depth/.18);
    const run=Math.min(.36,(radius-2.8)/steps);
    for(let n=0;n<steps;n++)disk(cx,cz,radius-1.84-n*run,bed-depth-.32,bed-depth*n/steps,radius-1.84-(n+1)*run);
    disk(cx,cz,radius-1.84-steps*run,bed-depth-.32,bed-depth);
    // Two basins share a water table. The gently stepped annular walk is
    // solid all the way to the bed. Two radial tongues meet it from shore.
    const rr=radius*.69,w=Math.min(1.35,radius*.12);
    for(let k=0;k<4;k++)disk(cx,cz,rr+w+.28*(3-k),bed-depth-.31,-.49+k*.17,rr-w-.28*(3-k));
    const neck=Math.min(2.7,.24*radius);
    for(const side of [-1,1]){
      const za=cz+side*rr,zb=cz+side*(radius+.24);
      box(cx-neck,bed-depth-.31,Math.min(za,zb),cx+neck,.02,Math.max(za,zb));
      for(let k=0;k<5;k++){
        const front=za-side*(w+k*.40);
        box(cx-neck,bed-depth-.31,Math.min(front,front-side*.42),cx+neck,.02-k*.17,Math.max(front,front-side*.42));
      }
    }
    // A dry dais inside the near arch frames both water levels; twin
    // approaches descend onto the circular walk and onto the outer shore.
    const dz=cz+radius*.90,treads=8,step=.33,raise=.17;
    box(cx-neck,bed-depth-.31,dz-.74,cx+neck,.02+treads*raise,dz+.74);
    for(let n=0;n<treads;n++)for(const sign of [-1,1]){
      const z=dz+sign*(.74+n*step);
      box(cx-neck,bed-depth-.31,Math.min(z,z+sign*step),cx+neck,.02+(treads-1-n)*raise,Math.max(z,z+sign*step));
    }
    emit(7,a,-.291,b,A,-.29,B,radius);
  }else{
    const a=cx-radius*.76,A=cx+radius*.76,b=near+1.6,B=far-1.6;
    frame(left,near,right,far,a,b,A,B,bed-.54,rim);
    for(let n=0;n<4;n++)frame(a+n*.42,b+n*.42,A-n*.42,B-n*.42,a+(n+1)*.42,b+(n+1)*.42,A-(n+1)*.42,B-(n+1)*.42,bed-.54,-.168*(n+1));
    let inset=4*.42;
    const depth=lerp(.82,1.09,sample(22)),n=Math.ceil(depth/.18),run=Math.min(.36,(A-a-2*inset-1)/(2*n));
    for(let k=0;k<n;k++){
      frame(a+inset,b+inset,A-inset,B-inset,a+inset+run,b+inset+run,A-inset-run,B-inset-run,
        bed-depth-.35,bed-depth*k/n);inset+=run;
    }
    box(a+inset,bed-depth-.35,b+inset,A-inset,bed-depth,B-inset);
    emit(7,a,-.291,b,A,-.29,B,0);
  }
  // House the axial portals in towers. Their clerestories rise out of
  // unequal shoulders; the oculus court on the north remains unobstructed.
  for(const z of [near,far]){
    const south=z===far,back=south?.61:-.61, key=south?161:168;
    const l=cx-gate/2,r=cx+gate/2;
    if(south&&!dry){
      // A procession that enters upstairs needs a real gallery underfoot.
      box(l,height-.54,far-.62,r,height,far+2.54);
      arch(0,l,r,0,height,z,1.22,Math.min(gate*.4,height*.7));
      reveal(0,l,r,height,H,z,1.22,Math.min(gate*.4,(H-height)*.65));
    }else reveal(0,l,r,0,H,z,1.26,gate*.412);
    for(const [a,b] of [[left,l],[r,right]]){
      const sill=sample(key+Number(a===r));
      if(sill>.46){
        screen(0,a,b,0,height,z,1.62,sill);
        order(0,a,b,height,H,z,1.3,lerp(3.72,7.56,sill));
      }else for(const [y,Y] of [[0,height],[height,H]])arcade(0,a,b,y,Y,z,lerp(4.8,7,sill),1.25);
      const shoulder=H+lerp(3.52,8.72,sill);
      order(0,a,b,H,shoulder,z+back,1.22,lerp(4.4,7.8,sill));
      box(a,shoulder-.28,z+back-.78,b,shoulder+.04,z+back+.78);
      if(south){
        const width=z1-z;
        order(0,a,b,H,shoulder,z1-.53,1.06,width);
        vault(1,z,z1,a,b,shoulder,.52,sill<.37);
      }
    }
    box(left,H-.34,z-.76,right,H,z+.76);
    const heightRatio=sample(key+2),spring=H+lerp(4.55,10.46,heightRatio);
    const begin=south?z-.73:z-1.24,end=south?z1:z+.74;
    if(south){
      // The tall apse closes against a real barrel; lower apses open to
      // a circular well above a square, enclosed upper landing.
      order(0,l,r,H,spring,z+back,1.22,4.73);
      for(const x of [l+.38,r-.38])arch(1,begin,end,H,spring,x,.84,(end-begin)*.36);
      order(0,l,r,H,spring,z1-.57,1.14,4.45);
      if(heightRatio>.45)vault(0,l,r,begin,end,spring,.58);
      else{
        const m=(begin+end)/2,R=(end-begin)*.39;
        emit(20,l,spring,begin,r,spring+.67,end,R);
        disk(cx,m,R+.36,spring+.67,spring+1.05,R);
      }
    }else{
      screen(0,l,r,H,spring,z+back,1.28,.96);
      box(l,spring-.22,begin-.22,r,spring+.15,z+.21);
    }
    if(south&&dry){
      parapet(left,l,H,z);parapet(r,right,H,z);
    }else parapet(left,right,H,z);
  }

  // A station is a continuous part of one wall, not a room. Its inner
  // face, gallery, outer face and roof share one section. The crossing
  // reserves its own pier pair. The high order drops to a terrace on one
  // side while the other continues upwards as a lantern.
  const roofs=[];
  for(const [x,edge,side] of [[left,x0,-1],[right,x1,1]]){
    const westSide=side<0,key=westSide?200:250;
    const L=Math.min(x,edge),R=Math.max(x,edge);
    const split=lerp(near,far,lerp(.34,.66,sample(key)));
    const cuts=westSide?[near,loHead,hiHead,far]:[near,split,far];
    for(let n=0;n<cuts.length-1;n++){
      const a=cuts[n],b=cuts[n+1],t=sample(key+1+n),stair=westSide&&n===1;
      const cap=westSide?crown:H;
      const sky=stair||(!westSide&&n===(split<cz?0:1)&&t<.55);
      const spring=cap+lerp(3.65,westSide?6:10.5,t);
      const top=sky?cap:spring;
      const wide=lerp(7.4,12.4,t),close=lerp(4.35,6.2,t);
      // Cut the bridge opening once, even if it straddles two stations.
      function face(y,Y,size,depth,sill=0){
        const bay=(lo,hi)=>{
          if(hi<=lo)return;
          if(sill)return loggia(x,lo,hi,y,Y,size,depth,sill);
          if(y===0&&(stair||t<.38)){
            if(Y===H&&hi-lo>14)return gatehouse(x,lo,hi,y,Y,depth);
            // Where the stair tower meets the hall keep a low, solid
            // lintel. Each end of a long run has its own opening.
            const count=Math.ceil((hi-lo)/13.5);
            for(let j=0;j<count;j++)screen(1,lerp(lo,hi,j/count),lerp(lo,hi,(j+1)/count),y,Y,x,depth,t+.5);
            return;
          }
          order(1,lo,hi,y,Y,x,depth,size);
        };
        if(bridgeY<y||bridgeY>=Y)return bay(a,b);
        bay(a,Math.min(b,bridgeZ-1.8));bay(Math.max(a,bridgeZ+1.8),b);
        if(a<=bridgeZ&&b>bridgeZ)reveal(1,bridgeZ-1.8,bridgeZ+1.8,y,Y,x,1.26,1.39);
      }
      if(!westSide&&setback){
        face(0,H,wide,1.76);
        // A recessed court has a second load line, not an exposed shelf
        // cutting across a giant arch. Its lower rooms remain accessible.
        const inner=x+setback+.37;
        order(1,a,b,0,height,inner,1.06,close);
        loggia(inner,a,Math.min(b,far-2.26),height,H,wide*.71,1.06,.77);
      }else{
        face(0,height,close,1.26);
        face(height,H,t>.52?wide:close,1.26,stair?.68:0);
      }
      if(westSide)face(H,crown,close,1.35,t<.51?.61:0);
      if(!sky){
        const hood=(spring-cap)*lerp(.07,.28,t),window=spring-hood;
        if(t>.38)face(cap,spring,wide*.8,1.35,lerp(.78,1.41,t));
        else face(cap,window,close,1.35);
        box(x-.675,window,a,x+.675,spring,b);
        box(x-.86,cap-.36,a,x+.86,cap,b);
      }
      box(x-.81,top-.24,a,x+.81,top,b);
      if(sky){
        // Close the ledge only outside the crossing, never across a door.
        if(!westSide){
          const gap=bridgeY===cap?1.8:0;
          box(x-.34,cap,a,x+.34,cap+.82,Math.min(b,bridgeZ-gap));
          box(x-.34,cap,Math.max(a,bridgeZ+gap),x+.34,cap+.82,b);
        }
        const outerX=westSide?L:R-.58;
        box(outerX,cap,a,outerX+.58,cap+.74,b);
        continue;
      }
      // At the roof there is no universal cap plane. The return walls,
      // vaulted or pierced soffit and raised end ribs terminate each span.
      const outer=edge-side*.55;
      order(1,a,b,cap,spring,outer,1.1,lerp(5.1,9.4,t));
      const pitch=(R-L)/2;
      const lantern=westSide&&naveA===a&&lip>=1.6;
      const hole=lantern?bayZ:lerp(a,b,lerp(.25,.75,sample(key+n+9)));
      const half=lantern?lip*.76:Math.min((b-a)*.19,pitch*.83);
      // Oversize piers can carry a square lantern: two deep reveals turn
      // a circular eye into the rectangular hall below it. Narrower wings
      // spring as barrels. The opening is integral to both roof sections.
      const eye=Math.min(pitch*.71,(b-a)*.32);
      const drum=t>.57&&eye>1.56;
      if(drum){
        const m=(L+R)/2,z=lantern?bayZ:(a+b)/2;
        emit(20,L,spring,a,R,spring+.82,b,eye);
        disk(m,z,eye+.89,spring+.82,spring+1.34,eye);
        disk(m,z,eye+.76,spring+1.34,spring+2.56,eye+.16);
        disk(m,z,eye+.96,spring+2.56,spring+2.87,eye+.09);
      }else if(lantern||t>.32){
        vault(0,L,R,a,hole-half,spring,.55);
        vault(0,L,R,hole-half,hole+half,spring,.55,true);
        vault(0,L,R,hole+half,b,spring,.55);
      }else vault(0,L,R,a,b,spring,.55);
      for(const z of [a+.48,b-.48]){
        order(0,L+(westSide?0:1.45),R,cap,spring,z,.96,6.6);
        if(!westSide)box(L,spring-.65,z-.48,L+1.46,spring,z+.48);
        if(!drum)vault(0,L-.13,R+.13,z-.5,z+.5,spring,.93);
      }
      if(survey)roofs.push([(L+R)/2,spring+(drum?2.87:pitch),(a+b)/2]);
    }
  }
  const drumRadius=radius+1.65;
  const ringWalk=round&&sample(33)>.63&&drumRadius>8&&cz-drumRadius-bridgeZ>1.72;
  const aisle=radius*.76+1.12;
  if(nave){
    // The side aisles of the long water nave receive daylight between paired shafts.
    for(const side of [-1,1]){
      const x=cx+side*aisle,n=aisleBays,edge=side<0?left:right;
      const low=Math.min(x,edge)-.58,high=Math.max(x,edge)+.58;
      // The walkable triforium and the roof share the same colonnade.
      // One taller aisle arch spans over the crossing; no post on its axis.
      for(let a=0;a<=n;a++){
        const z=lerp(near,far,a/n);
        const r=Math.min((far-near)/n*.5-.39,height*.52);
        column(x,z,0,height-r-.16,.51);
        if(a<n)arch(1,z,lerp(near,far,(a+1)/n),height-r-.16,height,x,1.12,r);
      }
      box(low,height-.36,near,high,height,far);
      box(x-.69,height-.34,near,x+.69,height+.09,far);
      const bay=(far-near)/n;
      arcade(1,near,far,height,H,x,bay,1.04);
      box(low,H-.34,near,high,H,far);
      box(x-.69,H-.12,near,x+.69,H+.21,far);
    }
  }
  const span=dry?Math.min(breadth*lerp(.58,.86,sample(59)),2*(cx-slotXX-.7)):round?Math.min((right-left)*.55,19):Math.min((right-left)-4,radius*1.52+3.6);
  // A segmental intrados spans the water in one sweep. Radius follows
  // chord and rise (R = chord^2 / 8h + h/2); its feet meet the banks.
  const clear=span*.46, rise=Math.min(clear,bridgeY*lerp(.48,.81,sample(86)));
  const curve=(clear*clear+rise*rise)/(2*rise);
  arch(0,cx-span/2,cx+span/2,foundation,bridgeY-.18,bridgeZ,2.4,curve);
  box(cx-span/2,bridgeY-.36,bridgeZ-1.2,cx+span/2,bridgeY,bridgeZ+1.2);
  // Keep the open flight to the undercroft inside the west abutment's
  // bore. Its walls, rather than a free-standing pier, carry this span.
  const abut=cx-span/2;
  if(dry){
    const half=(slotXX-slotX)/2+.22;
    arch(0,left,slotXX+slotX-left,0,bridgeY,bridgeZ,2.4,half);
    box(slotXX+slotX-left,0,bridgeZ-1.2,abut,bridgeY,bridgeZ+1.2);
  }else arcade(0,left,abut,foundation,bridgeY,bridgeZ,8.4,2.4);
  order(0,cx+span/2,right,foundation,bridgeY,bridgeZ,2.4,7.4);
  // A long crossing becomes a covered street with one or two banks of
  // openings. On shorter sites it contracts to an exposed arched footbridge.
  const covered=(dry||terrace)&&sample(88)<.5;
  const landing=near+2.08,east=right-Math.min(4.8,breadth*.15);
  const reach=bridgeZ-1.2-landing;
  const returnStair=dry&&!covered&&reach>(H-height)*1.84&&east>cx+gate*.42+1.45;
  if(covered){
    const spring=bridgeY+lerp(4.9,7.45,sample(89));
    const half=1.86;
    box(left,bridgeY-.67,bridgeZ-half,right,bridgeY,bridgeZ+half);
    for(const z of [bridgeZ-1.44,bridgeZ+1.44]){
      order(0,left,right,bridgeY,spring,z,.86,lerp(4.5,7.8,sample(90)));
      box(left,bridgeY,z-.16,right,bridgeY+.68,z+.16);
    }
    vault(1,bridgeZ-half,bridgeZ+half,left,right,spring,.45);
  }else for(const z of [bridgeZ-1.06,bridgeZ+1.06]){
    const limit=returnStair&&z<bridgeZ?east:right;
    // Let the gallery continue through the junction. Enclosing the
    // entire bridge would fence the circular walk off from its approach.
    const rail=(a,b)=>{
      if(sample(87)<.5)parapet(a,b,bridgeY,z);
      else box(a,bridgeY,z-.15,b,bridgeY+.68,z+.15);
    };
    if(nave)rail(cx-aisle,cx+aisle);
    else if(ringWalk&&z>bridgeZ){rail(left,cx-1.32);rail(cx+1.32,right);}
    else rail(left,limit);
  }
  const stairCount=Math.ceil(height/.175);
  let processional,belvedere,turn;
  if(!dry){
    // A return stair meets a real landing. The colonnade behind the
    // basin can be reached without walking across the middle of the pool.
    const sw=Math.min(4,(right-cx-radius)*.64);
    const reach=Math.min(height*2.62,length*.36),landing=far-2.4;
    flight(right-sw,right,landing-reach,0,landing,height,0);
    box(right-sw,0,landing,right,height,far);
    // A second, raised water channel shares the gallery floor at the upper landing.
    const az=near+1,az1=far-2,ax=right+setback+1.68,ax1=x1-.64;
    box(ax,height,az,ax1,height+.22,az1);
    box(ax,height+.22,az,ax+.24,height+.54,az1);box(ax1-.24,height+.22,az,ax1,height+.54,az1);
    box(ax,height+.22,az,ax1,height+.54,az+.3);box(ax,height+.22,az1-.3,ax1,height+.54,az1);
    emit(7,ax+.24,height+.412,az+.3,ax1-.24,height+.414,az1-.3,0);
  }
  if(dry){
    // A low narthex opens out by degrees, not at a plot boundary. The
    // spacing of the transverse orders follows the length left between
    // the stair tower, its sun court and the covered principal entrance.
    const half=Math.min(breadth*lerp(.156,.204,sample(60)),lerp(4.14,5.79,sample(61)));
    const end=lerp(near,far,lerp(.51,.72,sample(49)));
    // The sill of the south gallery continues along the processional
    // roof. A lower colonnade carries a parapeted walk around its skylight.
    const lintel=H-.78,bays=Math.max(2,Math.round((far-end)/lerp(5.6,8.7,sample(62))));
    const axis=k=>lerp(end,far,k/bays);
    for(const side of [-1,1]){
      const x=cx+side*half;
      for(let k=0;k<bays;k++){
        const a=axis(k),b=axis(k+1),open=k<Math.ceil(bays*.45);
        const door=open?lintel:lerp(2.95,3.94,sample(64+Number(side>0)));
        arch(1,a,b,0,door,x,1.52,Math.min((b-a)*.38,door*.53));
        if(!open)box(x-.76,door,a,x+.76,lintel,b);
      }
      // Cut back one room farther than its opposite. The nearer loggia
      // projects into the court with a curved belvedere or a stair head.
      const limit=side<0?left:right,l=Math.min(x,limit),r=Math.max(x,limit);
      const start=side<0?Math.max(slotZZ+1.85,lerp(end,far,sample(66)*.46)):
        Math.min(far-1.68,Math.max(bridgeZ+2.55+height*1.96,lerp(end,far,sample(67)*.35)));
      const mid=(l+r)*.5,width=r-l;
      order(0,l,r,0,height-.31,start,1.36,7.2);
      emit(11,l,height-.58,start-.65,r,height,far,0);
      box(x-.83,lintel-.25,end,x+.83,lintel+.19,far);
      box(x-.39,H,end,x+.39,H+.79,far);
      if(side<0){
        const r0=Math.min(width*.36,(start-slotZZ)*.77,3.5);
        disk(mid,start,r0,height-.58,height);disk(mid,start,r0+.08,height-.51,height-.34,r0-.21);
        parapet(l,mid-r0,height,start);parapet(mid+r0,r,height,start);
      }else{
        const w=Math.min(width*.32,3.14),run=Math.min(start-bridgeZ-2.55,height*2.55);
        flight(mid-w,mid+w,start-run,0,start,height,0);
        parapet(l,mid-w,height,start);parapet(mid+w,r,height,start);
        belvedere=[[mid,0,start-run-.45],[mid,height,start+.48]];
      }
    }
    box(cx-half-.68,H,end-.63,cx+half+.68,H+.78,end+.23);
    for(let k=0;k<=bays;k++){
      const z=axis(k),bore=half*(k===bays?.72:.82);
      reveal(0,cx-half-.7,cx+half+.7,0,lintel,z,1.35,bore);
      for(const sign of [-1,1])column(cx+sign*(bore+.27),z+.58,0,lintel-bore-.32,.39);
      if(k===bays)continue;
      const a=z-.13,b=axis(k)+((far-end)/bays)+.13;
      // A high light box behind one transverse arch. The upper reveal is
      // smaller than the lower one; neither is a decal on the soffit.
      if(k===Math.floor(sample(47)*bays)){
        const w=half*lerp(.40,.72,sample(48)),inset=(b-a)*.24;
        frame(cx-half-.68,a,cx+half+.68,b,cx-w,a+inset,cx+w,b-inset,lintel,H);
        frame(cx-w-.44,a+inset-.44,cx+w+.44,b-inset+.44,cx-w+.24,a+inset+.24,cx+w-.24,b-inset-.24,H,H+.98);
      }else emit(11,cx-half-.68,lintel,a,cx+half+.68,lintel+.78,b,0);
    }
    // Along the main axis the stair climbs THROUGH a massive gate and
    // meets a balcony overlooking the full-depth light well. A second,
    // lateral ascent from that balcony reaches the high bridge itself.
    const w=Math.min((cx-slotXX)*.48,gate*.42);
    const foot=Math.min(end-2,landing+height*lerp(2.16,3.04,sample(180)));
    const throat=Math.min(bridgeZ-2.51,lerp(landing,foot,lerp(.27,.66,sample(181))));
    box(cx-w,0,near-.43,east,height,landing);
    flight(cx-w,cx+w,landing,height,foot,0,0);
    const head=Math.min(H-.28,height+lerp(3.62,5.02,sample(182)));
    const wall=cx+w+.65;
    // Along the rising axis extend the side cheeks to carry an upper
    // loggia over the landing. A shadowed door frames the last steps.
    const doorH=H-.25;
    for(const side of [-1,1]){
      const x=cx+side*(w-.08);
      arch(1,near,throat,height,doorH,x,1.06,Math.min((throat-near)*.36,(doorH-height)*.47));
      box(x-.53,0,near,x+.53,height,throat);
    }
    emit(11,cx-w-.49,doorH-.36,near,cx+w+.49,H,throat+.93,0);
    reveal(0,cx-w-.71,wall,0,doorH,throat,1.97,w*.83);
    box(cx-w-.71,H,throat+.42,wall,H+.81,throat+.93);

    if(east-wall>1.9){
      arch(0,wall,east,0,height,throat,2.12,Math.min((east-wall)*.30,1.52));
      box(wall,height,throat-1.06,east,head,throat+1.06);
      box(wall,head-.12,throat-1.22,east,head+.14,throat+1.22);
    }

    processional=[[cx,0,foot+.6],[cx,height,landing-.62]];
    // The two possible returns share the main landing. Long sites turn
    // towards the bridge; broad ones descend sideways from the same sill.
    if(returnStair){
      const axis=(east+right)/2;
      box(east,0,near,right,height,landing);
      flight(east,right,landing,height,bridgeZ-1.2,H,0);
      turn=[[axis,height,landing-.52],[axis,H,bridgeZ]];
    }else if(east-wall>height*1.87+1.86&&throat-landing>3.15){
      const start=wall+1.86,end=throat-1.06,axis=(end+landing)/2;
      box(wall-.6,0,landing,start,height,end);
      const n=Math.ceil(height/.17);
      for(let k=0;k<n;k++)box(lerp(start,east,k/n),0,landing,lerp(start,east,(k+1)/n),height*(1-k/n),end);
      turn=[[east+.45,0,axis],[start-.48,height,axis]];
    }
  }else if(round){
    // Circular lantern borne by the drum columns and a pierced roof plate.
    const R=drumRadius,bays=R>13.5?16:R>8.5?12:8;
    const half=Math.PI/bays, chord=R*Math.sin(half), apothem=R*Math.cos(half);
    const ringTop=H+lerp(.8,2.1,sample(10));
    for(let b=0;b<bays;b++){
      const angle=2*Math.PI*b/bays;
      const x=cx+R*Math.cos(angle-half),z=cz+R*Math.sin(angle-half);
      const mx=cx+apothem*Math.cos(angle),mz=cz+apothem*Math.sin(angle);
      // The tangent and local section match in rendering and collision.
      const kind=32+(24+b*96/bays)%48;
      function order(y,top,shaftRadius,bore){
        const spring=top-bore-.37;
        disk(x,z,shaftRadius+.19,y,y+.20);
        disk(x,z,shaftRadius,y+.20,spring-.24);
        disk(x,z,shaftRadius+.10,spring-.24,spring-.12);
        disk(x,z,shaftRadius+.21,spring-.12,spring);
        emit(kind,mx-chord-.12,spring,mz-.54,mx+chord+.12,top,mz+.54,bore);
      }
      if(ringWalk){
        order(0,height-.15,.68,Math.min(chord-.40,height*.54));
        order(height,ringTop,.52,Math.min(chord-.35,(ringTop-height)*.60));
      }else order(0,ringTop,.74,chord-.38);
    }
    if(ringWalk){
      // The ring walk meets the crossing on the north side. The bore is
      // measured to the chord rather than its circumscribed circle.
      disk(cx,cz,R+2.35,height-.36,height,apothem-.55);
      disk(cx,cz,R+2.43,height-.41,height-.27,R+2.05);
    }
    disk(cx,cz,R+.75,ringTop, ringTop+.26,apothem-.68);
    disk(cx,cz,R+.65,ringTop+.26,ringTop+.51,apothem-.57);
    // The curve returns into orthogonal shaded aisles. Build the four
    // soffits from the outer walls inwards, leaving axial light slots.
    const e=R+.42;
    emit(20,cx-e,ringTop,cz-e,cx+e,ringTop+.42,cz+e,R+.14);
    for(const [l,r] of [[left,cx-R*.40],[cx+R*.40,right]]){
      box(l,ringTop,near,r,ringTop+.42,cz-e);
      box(l,ringTop,cz+e,r,ringTop+.42,far);
    }
    box(left,ringTop,cz-e,cx-e,ringTop+.42,cz+e);
    box(cx+e,ringTop,cz-e,right,ringTop+.42,cz+e);
    const dome=R+.48,rise=R*lerp(.25,.47,sample(10)),opening=R*lerp(.59,.77,sample(24));
    emit(21,cx-dome,ringTop+.50,cz-dome,cx+dome,ringTop+.50+rise,cz+dome,opening);
    const lip=ringTop+.50+rise*Math.sqrt(1-(opening/dome)**2);
    disk(cx,cz,opening+.27,lip-.14,lip+.18,opening-.09);
  }else if(terrace){
    // A raised belvedere spans the head of the canal. Its staircase reaches
    // the lower bank on one side, leaving the opposite side open to the sky.
    const lip=near+lerp(.25,.43,sample(25))*(far-near);
    const width=Math.min(6,(right-left)*.17), run=height*2.8;
    const a=cx+radius*.76+.25, A=Math.min(right,a+width);
    arcade(0,left,right,-1.4,height-.55,lip,9.4,1.2);
    const basin=[left+1.35,near+1.35,right-1.35,lip-.96];
    frame(left,near,right,lip+.6,...basin,height-.58,height);
    const [u,v,U,V]=basin;
    frame(...basin,u+.48,v+.48,U-.48,V-.48,height-.58,height-.17);
    box(u+.48,height-.58,v+.48,U-.48,height-.36,V-.48);
    emit(7,u,height-.115,v,U,height-.114,V,0);
    for(let n=0;n<stairCount;n++){
      const z=lip+.6+run*n/stairCount;
      box(a,0,z,A,height*(1-n/stairCount),z+run/stairCount);
    }
    // A lower lateral basin projects into the long channel. Its upper
    // promenade is reached from BOTH the belvedere and the dry west bank.
    const mid=height*.5,edge=left+lerp(.34,.48,sample(41))*(right-left);
    const end=Math.min(far-run-.7,lip+lerp(.19,.27,sample(42))*(far-near));
    const toe=.38*stairCount/2;
    if(end-lip>5 && end+toe<far-1){
      const apron=left+Math.min(3.2,(edge-left)*.29);
      const u=apron+.3,U=edge-.52,v=lip+1.12,V=end-1.10;
      frame(left,lip+.6,edge,end,u,v,U,V,bed-1.2,mid);
      frame(u,v,U,V,u+.40,v+.40,U-.40,V-.40,bed-1.2,mid-.18);
      box(u+.4,bed-1.2,v+.4,U-.4,mid-.36,V-.4);
      emit(7,u,mid-.105,v,U,mid-.104,V,0);
      const n=Math.ceil(mid/.18);
      for(let k=0;k<n;k++){
        const t=k*.39;
        box(left,mid,lip+.6+t,apron,height-mid*k/n,lip+.99+t);
        box(left,0,end+t,apron,mid*(1-k/n),end+.39+t);
      }
    }
  }else{
    // The side aisles carry a barrel above the water. Alternate open sky
    // slots and long roof sections along one continuous processional axis.
    const half=aisle;
    // An axial lunette closes the far end above the triumphal doorway;
    // the windows reveal real sky and neighbouring upper galleries.
    const top=H+half+.72;
    order(0,cx-half-.55,cx+half+.55,H,top,near,1.24,lerp(4.5,9,sample(35)));
    // An opening in the colonnade may lead to a short apron or a deep
    // quay. Keep the crossing and the foot of the entry stair clear.
    const bay=length/aisleBays;
    for(let n=0;n<aisleBays;n++){
      const z=near+bay*(n+.5),weight=sample(340+n);
      if(Math.abs(z-bridgeZ)<bay*.75||z+bay*.46>far-height*3.65||weight<.33)continue;
      const side=sample(370+n)<.5?1:-1,root=cx+side*radius*.76;
      const width=bay*lerp(.10,.27,weight);
      const end=cx+side*radius*lerp(.56,.085,weight);
      for(let k=0;k<4;k++){
        const tip=end-side*k*.39;
        box(Math.min(root,tip),-2,z-width-k*.33,Math.max(root,tip),.04-k*.16,z+width+k*.33);
      }
    }
    const bays=Math.max(2,Math.round(length/lerp(8,15,sample(11))));
    const stride=length/bays, spring=H+.25;
    for(let n=0;n<bays;n++){
      const a=near+n*stride,b=a+stride;
      vault(0,cx-half-.64,cx+half+.64,a,a+1.04,spring,.92);
      const skylight=stride*lerp(.23,.53,sample(23+n));
      const lo=a+1.04,hi=b-skylight;
      if(hi>lo)vault(0,cx-half-.55,cx+half+.55,lo,hi,spring,.50);
      vault(0,cx-half-.55,cx+half+.55,hi,b,spring,.50,true);
    }
  }
  // Galleries turning around the north light well step up to separated
  // roof levels. Both the inner and outer spring lines are load-bearing.
  for(const [l,r,s] of [[left,shaft[0],80],[shaft[2],x1,81]]){
    const y=crown+lerp(3.1,6.8,sample(s));
    order(0,l,r,H,y,z0+.58,1.16,6.73);
    order(0,l,r,crown,y,near-.43,.86,5.8);
    vault(1,z0,near,l,r,y,.49,sample(s+2)>.5);
  }
  // A processional flight projects out of the portal. Its last step is
  // sunk into the bank; looking back reveals the darker return gallery.
  const arrivalWidth=Math.min(7.2,(right-left)*.31), run=height*2.48;
  const approach=far-run, steps=Math.ceil(height/.18), dt=run/steps;
  if(!round&&!dry)for(let n=0;n<steps;n++){
    const top=height*(n+1)/steps,z=approach+n*dt;
    box(cx-arrivalWidth/2,-1.85,z,cx+arrivalWidth/2,top,z+dt);
  }
  // Continue the flight below the waterline until it meets the deeper
  // bed. Without these treads the last visible riser was a submerged cliff.
  if(!round&&!dry){
    for(let n=0;n<12;n++){
      const top=-n*.17,z=approach-(n+1)*dt;
      box(cx-arrivalWidth/2,-2.16,z,cx+arrivalWidth/2,top,z+dt);
    }
  }
  // Enter on the broad gallery landing, not midway between two
  // nosings. Leave a full capsule diameter clear at both ends.
  // In a drum the entry looks *from within* the colonnade; the radial
  // tongue is a real dry route back to the stair, not a camera-only plinth.
  const x=terrace?cx+gate*.115:cx,z=dry?far+1.20:round?cz+radius*.90:terrace?far-.04:far+.92,arrivalY=dry?0:round?1.38:height;
  const yaw=Math.atan2(x-cx,z-cz);
  if(survey){
    const point=(x,y,z)=>swap?[z,y,x]:[x,y,z];
    const lane=k=>wellX+(k%2===0?.5:1.5)*flightWidth;
    const flights=levels.slice(0,-1).map((y,k)=>{
      const low=k%2===0?wellZ-.8:wellZZ+.8,high=k%2===0?wellZZ+.8:wellZ-.8;
      return [point(lane(k),y,low),point(lane(k),levels[k+1],high)];
    });
    survey({family:dry?'atrium':round?'rotunda':terrace?'terrace':'nave',flights,
      bridge:[point(left-.8,bridgeY,bridgeZ),point(right+.75,bridgeY,bridgeZ)],
      lantern:lip>=1.6?point(bayX,foot,bayZ):null,covered,
      naveCrown:nave?point(cx,H+.25+aisle+.64,near+.81):null,
      ring:ringWalk?[point(cx,height,bridgeZ),point(cx,height,cz-drumRadius)]:null,
      head:point(bayX,0,north?loHead+.85:hiHead-.85),
      turn:turn?.map(p=>point(...p)),processional:processional?.map(p=>point(...p)),belvedere:belvedere?.map(p=>point(...p)),
      roofs:roofs.map(p=>point(...p)),
      lower:[point(line,croft,cutA-.63),point(line,bottom,cutA+stairLength+.65)],
      sideFlights:sideFlights.map(pair=>pair.map(p=>point(...p))),
      crossing:point(line,croft,ford),vista:point(cx,bridgeY,bridgeZ),
      return:point(lane(1),0,wellZ-1.1),
      entrance:point(x,arrivalY,z),pool:dry?null:point(cx,-.29,cz),
      thresholds:doors.map(pair=>pair.map(p=>point(...p))),
      cistern:point(cryptPoolX,bottom-.68,cryptPoolZ),
      terrace:point(lane(4),crown,wellZZ+.8),
      descent:dry?[point((slotX+slotXX)/2,0,slotZZ+.48),point((slotX+slotXX)/2,bottom,slotZ+1.4)]:null,altar:point(cx,0,near+2),
      lightwell:point(cx,levels[0],(shaft[1]+shaft[3])/2),bank:point(cx,0,far-.95),gallery:point(cx,H,z),crypt:point(lane(0),levels[0],wellZ-.8)});
  }
  return {x:swap?z:x,y:arrivalY,z:swap?x:z,yaw:swap?Math.PI/2-yaw:yaw,pitch:dry?.151:round?.095:terrace?-.10:.055};
}

// QA poses and route witnesses come from the same estate as the production pages.
export function surveyCourt(seedText,i,j){
  let result;estate(seedWord(seedText),i,j,()=>{},value=>{result=value;});return result;
}

// Survey a doorway rather than a streaming page. Start from one of two
// adjoining parcels and use a signed spiral only when a capsule would
// straddle the very first upload. No generation or backtracking in empty sky.
export function* entrancePage(seedText,cx,cz){
  const seed=seedWord(seedText),a=Math.round(cx*32/pitch),b=Math.round(cz*32/pitch);
  const i=a-Number(unit(at(seed,a,0,b,816))<.5);
  for(let r=0;r<=3;r++)for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++){
    if(Math.max(Math.abs(u),Math.abs(v))!==r)continue;
    const stand=estate(seed,i+u,b+v,()=>{});
    const fit=t=>Math.abs(t-bandBase(bandAt(t))-16)<15.59;
    if(fit(stand.x)&&fit(stand.z))return {cx:bandAt(stand.x),cy:0,cz:bandAt(stand.z)};
    yield;
  }
  throw Error('No dry entrance inside the initial upload');
}

export function* courtPage(seedText,cx,cz,cy=0,{home=false,debug=false}={}){
  for(const v of [cx,cy,cz])if(!Number.isSafeInteger(v)||Math.abs(v)>2**42)throw RangeError('District exceeds exact geometry range');
  const start=performance.now(),seed=seedWord(seedText),bins=Array.from({length:512},()=>[]);
  const bounds=[cx,cy,cz].map(bandBase),upper=bounds.map(v=>v+32);
  function emit(kind,x,y,z,X,Y,Z,arg){
    if(X<=x||Y<=y||Z<=z)return;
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
      const u=mid[0]-bounds[0]-4*i,v=mid[1]-bounds[1]-4*j,w=mid[2]-bounds[2]-4*k;
      // Exact radial interval of the whole bin. Empty holes of concentric
      // steps share no work with the centre of the pool (including for
      // secondary rays). No surface is clipped to an acceleration bin.
      if(kind===19||kind===20||kind===21||kind===7&&arg){
        const dx=Math.abs(u-2),dz=Math.abs(w-2);
        if(kind!==20&&Math.max(0,dx-2)**2+Math.max(0,dz-2)**2>half[0]**2+.001)continue;
        if(kind!==7&&(dx+2)**2+(dz+2)**2<arg**2-.001)continue;
      }
      bins[cellIndex(i,j,k)].push(u,v,w,kind,...half,arg);
    }
  }
  let spawn=null;
  // Wide naves can spring above the first 32 m band. Index the complete
  // extrados on both sides of y=30, just like a horizontal page seam.
  if(cy>=-1&&cy<=1){
    for(let j=owner(seed,bounds[2]-2,1);j<=owner(seed,upper[2]+2,1);j++)for(let i=owner(seed,bounds[0]-2,0);i<=owner(seed,upper[0]+2,0);i++){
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
    // Contiguous wet suffix: a bin can contain neighbouring basins at
    // different heights. Optics, footsteps and acoustics share this range.
    let wet=0;
    for(let k=3;k<b.length;k+=8)wet+=Number(b[k]===7);
    if(!wet){rows.push(...b);continue;}
    heads[h+2]=wet;heads[h+3]=1+heads[h]+heads[h+1]-wet;wetCells.push(n);
    for(const water of [false,true])for(let k=0;k<b.length;k+=8)if((b[k+3]===7)===water){
      for(let f=0;f<8;f++)rows.push(b[k+f]);
    }
  }
  return {cx,cy,cz,tiles,heads,wetCells:Uint16Array.from(wetCells),rows:new Float32Array(rows),spawn,macro:'court',...summarizeDistrict(tiles),
    ...(debug?{generationTimings:{total:performance.now()-start}}:{})};
}

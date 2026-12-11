// Build in metres first. A page only indexes solids whose bounds intersect it.
import { at, seedWord, unit } from './world-native-hash.js';
import { cellIndex, bandBase } from './world-native-grid.js';
import { summarizeDistrict } from './world-native-summary.js';

// A bounded warp of signed survey axes. Neither a room nor a repeat period
// is tied to the streaming lattice. The maximum successive displacement is
// smaller than the pitch, so boundaries remain ordered at negative indices too.
const pitch=65;
const lerp=(a,b,t)=>a+(b-a)*t;
function boundary(seed,index,axis){
  const k=Math.floor(index/7),f=(index-k*7)/7;
  const broad=n=>unit(at(seed,n,axis,0,903))-.5;
  return pitch*index-12 + 24*(unit(at(seed,index,axis,0,901))-.5)+34*lerp(broad(k),broad(k+1),f*f*(3-2*f));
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
    publish(kind===1?2:kind===2?1:kind===22?23:kind===23?22:kind===12?13:kind===13?12:kind===24?25:kind===25?24:kind,z,y,x,Z,Y,X,r);
  }
  const left=x0+lerp(10,13,sample(18)),right=x1-lerp(4.4,8.4,sample(19));
  const near=z0+lerp(4.2,8,sample(20)),far=z1-lerp(4.2,8,sample(21));
  const cx=(left+right)/2,cz=(near+far)/2;
  const height=lerp(4.05,4.55,unit(at(seed,0,0,0,317)));
  // Shared door sills, not a stack of equal storeys. A lower croft, a tall
  // piano nobile and a recessed attic connect without steps at plot boundaries.
  const H=height*(2.18+.28*unit(at(seed,0,1,0,317))),crown=H+.91*height;
  const levels=[-2.27*height,-.98*height,0,height,H,crown];
  // Catchments span neighbouring plots; their margin can carry either water or
  // dry processional space. All horizontal routes still meet at the same sill.
  const basin=(x,z)=>unit(at(seed,x,44,z,727));
  const bi=Math.floor(i/3),bj=Math.floor(j/3),fx=(i-3*bi)/3,fz=(j-3*bj)/3;
  const catchment=lerp(lerp(basin(bi,bj),basin(bi+1,bj),fx),lerp(basin(bi,bj+1),basin(bi+1,bj+1),fx),fz);
  const dry=.62*sample(44)+.38*catchment<.42;
  const radius=Math.min(right-left,far-near)*lerp(.22,.37,sample(4));
  const round=!dry && sample(5)>.32 && (far-near)<1.55*(right-left);
  const terrace=!dry && !round && sample(12)>.44;
  const nave=!dry&&!round&&!terrace;
  // A cut in both diaphragms is the section of a single sunken stair court.
  const slotX=left+1.6,slotXX=slotX+Math.min(4.6,(right-left)*.13);
  const slotZ=near+2.4,slotZZ=Math.min(far-2.8,slotZ-levels[0]*2.06+3.1);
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
  function arcade(axis,a,b,base,top,c,size,depth){
    const count=Math.max(1,Math.round((b-a)/size)),span=(b-a)/count;
    for(let k=0;k<count;k++)arch(axis,a+k*span,a+(k+1)*span,base,top,c,depth,Math.min(span*.39,(top-base)*.68));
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
  // Successive floors terminate at the same open stairwell.
  const wellX=x0+2,wellXX=x0+8.8,wellZ=cz-6,wellZZ=cz+6;
  // A narrow open shaft beside the portal borrows sky all the way down
  // to the crypt. It is reserved in the floor plan, never cut after solving.
  const shaft=[cx-lerp(2.4,4.8,sample(30)),z0+1.4,cx+lerp(2.4,4.8,sample(31)),near-1.1];
  const setback=terrace||dry?Math.min(2.45,(x1-right)*.29):0;
  function deck(y,all){
    // The west gallery alone contains a rectangular stairwell.
    frame(x0,z0,left,z1,wellX,wellZ,wellXX,wellZZ,y-.58,y);
    frame(left,z0,x1,near,...shaft,y-.58,y);
    if(all){
      if(dry)frame(left,near,x1,z1,slotX,slotZ,slotXX,slotZZ,y-.58,y);
      else box(left,y-.58,near,x1,y,z1);
      return;
    }
    // The highest public walk turns at the north stair gallery. It does not
    // project an identical full-width slab around all four court elevations.
    if(y===crown)return;
    box(left,y-.58,far,x1,y,z1);
    if(y===height && setback){
      box(right+setback,y-.58,near,x1,y,far);
      box(right,y-.58,far-2.1,right+setback,y,far);
    }else box(right,y-.58,near,x1,y,far);
  }
  // The lowest stillwater lies in a stepped foundation, not on the same
  // universal exposed bottom plate. The dry stair and all landings bypass it.
  const cryptPoolX=lerp(cx,right,.44),cryptPoolZ=lerp(cz,far,.44);
  const cw=Math.min(3.9,(right-cx)*.36),cl=Math.min(7,(far-cz)*.48);
  const pit=[cryptPoolX-cw,cryptPoolZ-cl,cryptPoolX+cw,cryptPoolZ+cl],bottom=levels[0];
  frame(x0,z0,x1,z1,...pit,bottom-2,bottom);
  let [u,v,U,V]=pit;
  for(let n=1;n<=3;n++){
    frame(u,v,U,V,u+.42,v+.42,U-.42,V-.42,bottom-2,bottom-.17*n);
    u+=.42;v+=.42;U-=.42;V-=.42;
  }
  box(u,bottom-2,v,U,bottom-.68,V);
  emit(7,pit[0],bottom-.32,pit[1],pit[2],bottom-.319,pit[3],0);
  // The still room is hollowed beneath a crossing vault. Its four mouths
  // lead into the surrounding croft, not into a checkerboard of posts.
  const vaultR=Math.min(cw+1.12,levels[1]-bottom-.85);
  emit(10,cryptPoolX-cw-1.6,bottom,cryptPoolZ-cl-1.25,cryptPoolX+cw+1.6,levels[1]-.46,cryptPoolZ+cl+1.25,vaultR);
  for(let k=1;k<levels.length;k++)deck(levels[k],k===1);
  const doors=survey?[]:null;
  for(let k=0;k<levels.length-1;k++){
    const y=levels[k],Y=levels[k+1];
    const up=k%2===0;const xmin=up?wellX:wellX+3.4;
    const rise=Y-y,steps=Math.ceil(rise/.19),run=12/steps;
    for(let n=0;n<steps;n++){
      const z=up?wellZ+n*run:wellZZ-(n+1)*run;
      const top=y+rise*(n+1)/steps;
      box(xmin,top-.63,z,xmin+3.4,top,z+run);
    }
    // Shared boundary walls have a deep axial passage rather than a
    // uniform picket of arches. Their blind shoulders enclose the gallery.
    for(const [axis,a,b,c,salt] of [[0,x0,x1,z0,2],[1,z0,z1,x0,3]]){
      // Hierarchy within the elevation: one deep gate with weighty blind
      // shoulders, secondary openings to either side. The attic ends in a
      // terrace rather than an unroofed row of cut-off wall tops.
      if(k===4 && axis===0)continue;
      const centre=lerp(a,b,.38+.24*sample(salt)),width=Math.min(b-a,(Y-y)*(k<2?1.7:2.4));
      if(doors&&k===2)doors.push(axis===0?[[centre,0,c-.96],[centre,0,c+.96]]:[[c-.96,0,centre],[c+.96,0,centre]]);
      const lo=centre-width/2,hi=centre+width/2;
      arch(axis,lo,hi,y,Y,c,k<2?2.12:1.55,Math.min(width*.41,(Y-y)*.77));
      for(const [l,r] of [[a,lo],[hi,b]])arcade(axis,l,r,y,Y,c,lerp(9,19,sample(salt+k+2)),k<2?2.12:1.55);
    }
    if(k<2){
      arcade(1,z0,z1,y,Y,left,lerp(10,17,sample(56+k)),1.6);
      arcade(1,z0,z1,y,Y,right,lerp(7,14,sample(53+k)),1.65);
    }
  }
  // Deep chambers do not share a regular post grid. Closely framed mouths
  // open into broad shadowed spans. Keep the daylight stair free throughout.
  for(const z of [lerp(near,cz,.51),lerp(cz,far,.69)])
    arcade(0,dry?slotXX:left,right,levels[0],levels[1],z,lerp(9,15,sample(51)),1.85);
  arcade(1,near,far,levels[1],-.58,lerp(cx,right,.66),lerp(8,15,sample(52)),1.45);
  // Basin floor and concentric wading treads bear on the crypt roof.
  const rim=0,bed=-.84;
  if(dry){
    frame(left,near,right,far,slotX,slotZ,slotXX,slotZZ,-.85,0);
    const n=Math.ceil(-bottom/.17),toe=slotZ+3.1,dt=(slotZZ-toe)/n;
    for(let k=0;k<n;k++){
      const z=toe+k*dt,top=bottom-bottom*(k+1)/n;
      box(slotX,bottom-.04,z,slotXX,top,z+dt);
    }
    for(const x of [slotX-.32,slotXX+.32]){
      // A retaining wall conceals the slab edge. Its lower arch opens
      // sideways at the foot, where the visitor can leave the flight.
      const door=slotZ+2.18;
      arch(1,slotZ-.7,door+2.86,bottom,-.04,x,.66,2.38);
      box(x-.33,bottom,door+2.86,x+.33,.24,slotZZ);
      box(x-.40,.24,door+2.86,x+.40,.41,slotZZ);
    }
  }else if(round){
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
    const depth=lerp(.6,1.1,sample(22)),n=Math.ceil(depth/.18),run=Math.min(.36,(A-a-2*inset-1)/(2*n));
    for(let k=0;k<n;k++){
      frame(a+inset,b+inset,A-inset,B-inset,a+inset+run,b+inset+run,A-inset-run,B-inset-run,
        bed-depth-.35,bed-depth*k/n);inset+=run;
    }
    box(a+inset,bed-depth-.35,b+inset,A-inset,bed-depth,B-inset);
    emit(7,a,-.291,b,A,-.29,B,0);
  }
  // Tall north/south triumphal openings sit opposite intimate two-storey loggias.
  const bridgeY=terrace||dry?H:height;
  const aisleBays=Math.max(2,Math.round((far-near)/lerp(5,8,sample(13))));
  const bridgeZ=dry?lerp(near,cz,.51):round?Math.max(near+1.8,cz-radius-3.4):
    near+(Math.floor(aisleBays*lerp(.16,.4,sample(8)))+.5)*(far-near)/aisleBays;
  for(const z of [near,far]){
    const gate=Math.min((right-left)*.52,lerp(10.8,16.5,sample(6)));
    arch(0,cx-gate/2,cx+gate/2,0,H,z,1.1,gate*.42);
    for(const [a,b] of [[left,cx-gate/2],[cx+gate/2,right]])for(const [y,Y] of [[0,height],[height,H]])arcade(0,a,b,y,Y,z,lerp(4.6,7.6,sample(16)),1.25);
    // The upper loggia has a projecting sill and a recessed arcade. Below
    // it the double-height axial portal reads as a single triumphal opening.
    const back=z===far?.72:-.72;
    box(left,H-.25,z-.73,right,H,z+.73);
    const shoulder=crown+(z===far?1.6:0);
    const width=Math.min(gate*.74,11.4),l=cx-width/2,r=cx+width/2;
    for(const [a,b] of [[left,l],[r,right]]){
      arcade(0,a,b,H,shoulder,z+back,lerp(5.8,9.4,sample(16)),1.22);
      box(a,shoulder-.2,z+back-.8,b,shoulder+.18,z+back+.8);
    }
    const spring=shoulder+lerp(1,2.4,sample(z===far?64:65));
    const end=z===far?z1-.72:z+.71,begin=z===far?z-.71:z-1.31;
    arch(0,l,r,H,spring,z+back,1.22,width*.40);
    for(const x of [l+.32,r-.32])arch(1,begin,end,H,spring,x,.72,(end-begin)*.34);
    vault(0,l,r,begin,end,spring,.5);
    parapet(left,right,H,z);
  }
  for(const x of [left,right]){
    const bay=lerp(4.8,8.8,sample(x===left?7:26));
    for(const [y,Y] of [[0,height],[height,H],[H,crown]]){
      // In terrace courts the lower two levels become one heavy order.
      // The mezzanine ends behind it; the high bridge retains its portal.
      if((terrace||dry) && x===right && y===0){arcade(1,near,far,0,H,x,lerp(9,15,sample(32)),2.05);continue;}
      if((terrace||dry) && x===right && y===height)continue;
      if(y!==bridgeY){arcade(1,near,far,y,Y,x,bay,1.15);continue;}
      // Seat each end of the bridge in a portal on its actual walking axis.
      arcade(1,near,bridgeZ-1.8,y,Y,x,bay,1.15);
      arch(1,bridgeZ-1.8,bridgeZ+1.8,y,Y,x,1.15,1.43);
      arcade(1,bridgeZ+1.8,far,y,Y,x,bay,1.15);
    }
  }
  if(nave){
    // The side aisles of the long water nave receive daylight between paired shafts.
    for(const side of [-1,1]){
      const x=cx+side*(radius*.76+1.12),n=aisleBays,edge=side<0?left:right;
      const low=Math.min(x,edge)-.58,high=Math.max(x,edge)+.58;
      // The walkable triforium and the roof share the same colonnade.
      // One taller aisle arch spans over the crossing; no post on its axis.
      for(let a=0;a<=n;a++){
        const z=lerp(near,far,a/n);
        disk(x,z,.72,0,.22);disk(x,z,.53,.22,height-.28);disk(x,z,.69,height-.28,height);
      }
      box(low,height-.36,near,high,height,far);
      const bay=(far-near)/n;
      arcade(1,near,far,height,H,x,bay,1.04);
      box(low,H-.34,near,high,H,far);
      box(x-.69,H-.12,near,x+.69,H+.21,far);
    }
  }
  const span=dry?Math.min(right-left-4,2*(cx-slotXX-.7)):round?Math.min((right-left)*.55,19):Math.min((right-left)-4,radius*1.52+3.6);
  // A segmental intrados spans the water in one sweep. Radius follows
  // chord and rise (R = chord^2 / 8h + h/2); its feet meet the banks.
  const clear=span*.46, rise=Math.min(clear,bridgeY+.85);
  const curve=(clear*clear+rise*rise)/(2*rise);
  arch(0,cx-span/2,cx+span/2,-2.8,bridgeY-.18,bridgeZ,2.4,curve);
  box(cx-span/2,bridgeY-.36,bridgeZ-1.2,cx+span/2,bridgeY,bridgeZ+1.2);
  for(const [a,b] of [[left,cx-span/2],[cx+span/2,right]])arcade(0,a,b,-2.8,bridgeY,bridgeZ,8.4,2.4);
  for(const z of [bridgeZ-1.06,bridgeZ+1.06])parapet(left,right,bridgeY,z);
  // A ceremonial stair climbs the east flank directly from the court.
  // Each tread bears on its own masonry below its full width.
  const stairRun=height*2.65,sz=far-stairRun,sw=Math.min(3.8,(right-cx-radius)*.78);
  const stairCount=Math.ceil(height/.175);
  for(let k=0;k<stairCount;k++){
    const z=sz+stairRun*k/stairCount;
    box(right-sw,0,z,right,height*(k+1)/stairCount,z+stairRun/stairCount);
  }
  if(!dry){
    // A second, raised water channel shares the gallery floor at the upper landing.
    const az=near+1,az1=far-2,ax=right+setback+1.68,ax1=x1-.64;
    box(ax,height,az,ax1,height+.22,az1);
    box(ax,height+.22,az,ax+.24,height+.54,az1);box(ax1-.24,height+.22,az,ax1,height+.54,az1);
    box(ax,height+.22,az,ax1,height+.54,az+.3);box(ax,height+.22,az1-.3,ax1,height+.54,az1);
    emit(7,ax+.24,height+.412,az+.3,ax1-.24,height+.414,az1-.3,0);
  }
  if(dry){
    // The occupied depth sets the portico rhythm: shadowed coffered entry,
    // paired engaged columns, then an open stair court. Side light comes in
    // through real high arcades. No light or fog is attached to these spaces.
    const half=Math.min((right-left)*.21,6.8),end=lerp(cz,far,.10+.30*sample(49));
    const lintel=H+lerp(.15,2.1,sample(46)), bays=Math.max(2,Math.round((far-end)/(half*.98)));
    for(const side of [-1,1]){
      const x=cx+side*half;
      // Near the vestibule the aisles close in; at the last bay they
      // dissolve into large openings onto the court.
      for(let k=0;k<bays;k++){
        const a=lerp(end,far,k/bays),b=lerp(end,far,(k+1)/bays);
        if(k<bays/2)arch(1,a,b,0,lintel,x,1.45,(b-a)*.39);
        else{const door=Math.min(lintel*.46,4.7);arch(1,a,b,0,door,x,1.65,Math.min(1.7,(b-a)*.30));
          box(x-.825,door,a,x+.825,lintel,b);}
      }
      // Side chambers return to the outer gallery at the mezzanine sill.
      // Their unequal depths expose a low balcony under the taller nave.
      const limit=side<0?left:right,start=lerp(end,far,lerp(.08,.61,sample(side<0?66:67)));
      const l=Math.min(x,limit),r=Math.max(x,limit);
      arcade(0,l,r,0,height-.41,start,lerp(5.5,9.5,sample(68)),1.28);
      emit(11,l,height-.50,start-.64,r,height,far,0);
      parapet(l,r,height,start);
      box(x-.81,lintel-.22,end,x+.81,lintel+.21,far);
    }
    for(let k=0;k<=bays;k++){
      const z=lerp(end,far,k/bays),bore=half*.80;
      emit(12,cx-half-.68,0,z-.74,cx+half+.68,lintel,z+.74,bore);
      for(const sign of [-1,1]){
        const x=cx+sign*(bore+.33),spring=lintel-bore-.32;
        disk(x,z,.56,0,.24);disk(x,z,.40,.24,spring-.30);disk(x,z,.58,spring-.30,spring);
      }
    }
    emit(11,cx-half-.68,lintel,end-.74,cx+half+.68,lintel+.78,far+.74,0);
    // Across the open court: two opposed flights share a rostrum. The
    // barrel below the landing is a through-passage, not a solid stair box.
    const top=height,depth=Math.min((cz-near)*.36,5.9),mid=near+depth;
    const w=Math.min((right-left)*.14,4.8),run=Math.min((right-left)/2-w-1.6,top*2.7);
    arch(0,cx-w,cx+w,0,top-.12,(near+mid)/2,depth,w*.77);
    box(cx-w,top-.27,near,cx+w,top,mid);
    for(let k=0,n=Math.ceil(top/.17);k<n;k++)for(const side of [-1,1]){
      const a=cx+side*(w+run*k/n),b=a+side*run/n;
      box(Math.min(a,b),0,near,Math.max(a,b),top*(1-k/n),mid);
    }
  }else if(round){
    // Circular lantern borne by the drum columns and a pierced roof plate.
    const R=radius+1.65,bays=R>13.5?16:R>8.5?12:8;
    const half=Math.PI/bays, chord=R*Math.sin(half), apothem=R*Math.cos(half);
    const triforium=sample(33)>.42 && R>8 && cz-R-bridgeZ>1.72;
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
      if(triforium){
        order(0,height-.15,.68,Math.min(chord-.40,height*.54));
        order(height,ringTop,.52,Math.min(chord-.35,(ringTop-height)*.60));
      }else order(0,ringTop,.74,chord-.38);
    }
    if(triforium){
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
    const half=radius*.76+1.12, length=far-near;
    // An axial lunette closes the far end above the triumphal doorway;
    // the windows reveal real sky and neighbouring upper galleries.
    const top=H+half+.72;
    arcade(0,cx-half-.55,cx+half+.55,H,top,near,lerp(4.5,7,sample(35)),1.06);
    // Stepped piers alternate from the two banks. Each interrupts the
    // long reflection and gives a walkable place to enter shallow water.
    for(let n=1;n<=3;n++){
      const z=near+length*n/4,side=n%2?1:-1,root=cx+side*radius*.76;
      const end=cx+side*radius*lerp(.04,.40,sample(36+n));
      for(let k=0;k<4;k++){
        const tip=end-side*k*.39;
        box(Math.min(root,tip),-2,z-1.05-k*.33,Math.max(root,tip),.04-k*.16,z+1.05+k*.33);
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
  // Barrel roofs follow each side gallery's actual clear span. The tallest
  // pavilion rises over the stair head; leave the stairwell itself open to sky.
  const breakAt=lerp(near,far,lerp(.32,.68,sample(58)));
  vault(0,right,x1,near,breakAt,crown,.45);
  vault(0,right,x1,breakAt,far,crown,.45,true);
  arcade(1,near,far,H,crown,x1-.54,lerp(7,12,sample(54)),1.08);
  for(const [l,r] of [[left,shaft[0]],[shaft[2],x1]]){
    vault(1,z0,near,l,r,crown+2.35,.42);
    arcade(0,l,r,H,crown+2.35,z0+.5,lerp(8,13,sample(57)),1);
    arcade(0,l,r,crown,crown+2.35,near-.35,6.4,.74);
  }
  // A taller stair-head pavilion and the opposite low terrace interrupt
  // the skyline. These walls rise directly from the service gallery deck.
  const start=wellZZ+1.45,end=z1-.9,shoulder=crown+lerp(2.8,5.1,sample(55));
  for(const x of [x0+.56,left-.55])arcade(1,start,end,crown,shoulder,x,8.2,1.12);
  vault(0,x0,left,start,end,shoulder,.57);
  // A real headwall supports the far end of each upper barrel.
  arcade(0,right,x1,H,crown,far,7.2,1.05);
  // An entrance under a coffered portico looks across the pool to the high gate.
  emit(11,left,H,far,right,H+.65,z1,0);
  // A processional flight projects out of the portal. Its last step is
  // sunk into the bank; looking back reveals the darker return gallery.
  const arrivalWidth=Math.min(7.2,(right-left)*.31), run=height*2.48;
  const approach=far-run, steps=Math.ceil(height/.18), dt=run/steps;
  if(!dry)for(let n=0;n<steps;n++){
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
  const x=terrace?lerp(cx,right,.65):cx,z=dry?far+1.20:round?cz+radius*.90:far+.92,arrivalY=dry?0:round?1.38:height;
  const yaw=Math.atan2(x-cx,z-cz);
  if(survey){
    const point=(x,y,z)=>swap?[z,y,x]:[x,y,z];
    const lane=k=>wellX+(k%2===0?1.7:5.1);
    const flights=levels.slice(0,-1).map((y,k)=>{
      const low=k%2===0?wellZ-.8:wellZZ+.8,high=k%2===0?wellZZ+.8:wellZ-.8;
      return [point(lane(k),y,low),point(lane(k),levels[k+1],high)];
    });
    survey({family:dry?'atrium':round?'rotunda':terrace?'terrace':'nave',flights,
      bridge:[point(left-.8,bridgeY,bridgeZ),point(right+.75,bridgeY,bridgeZ)],
      entrance:point(x,arrivalY,z),pool:dry?null:point(cx,-.29,cz),
      thresholds:doors.map(pair=>pair.map(p=>point(...p))),
      cistern:point(cryptPoolX,bottom-.68,cryptPoolZ),
      terrace:point(lane(4),crown,wellZZ+.8),
      descent:dry?[point((slotX+slotXX)/2,0,slotZZ+.48),point((slotX+slotXX)/2,bottom,slotZ+1.4)]:null,altar:point(cx,0,near+2),
      lightwell:point(cx,levels[0],(shaft[1]+shaft[3])/2),bank:point(cx,0,far-.95),gallery:point(cx,H,z),crypt:point(lane(0),levels[0],wellZ-.8)});
  }
  return {x:swap?z:x,y:arrivalY,z:swap?x:z,yaw:swap?Math.PI/2-yaw:yaw,pitch:dry?.075:round?.095:terrace?-.10:.055};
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
      bins[cellIndex(i,j,k)].push(mid[0]-bounds[0]-4*i,mid[1]-bounds[1]-4*j,mid[2]-bounds[2]-4*k,kind,...half,arg);
    }
  }
  let spawn=null;
  if(cy===0||cy===-1){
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

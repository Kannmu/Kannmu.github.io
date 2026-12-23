import { hashSeedCodePoints, mixUint32 } from '../shared/world-hash.mjs';

export const origin = [0, 0, 0];
export const key = address => address.join('/');
export const random = seed => () => (mixUint32(seed = (seed + 0x9e3779b9) >>> 0) / 4294967296);
const { sin, cos, PI, min, max, abs } = Math;
export const rotate = (side, x, y, z) => [[x,y,z], [-z,y,x], [-x,y,-z], [z,y,-x]][side & 3];

// The third coordinate is oriented area. Opposite moves cancel exactly,
// but walking a square moves one storey in a different sheet of the bath.
export function across([x,z,s], side) {
  return [[x,z-1,s],[x+1,z,s+z],[x,z+1,s],[x-1,z,s-z]][side];
}

export function plan(address) {
  const [x,z,s] = address;
  const id = key(address), seed = hashSeedCodePoints(id), roll = random(seed);
  const depth = abs(x) + abs(z) + Math.sqrt(abs(s));
  const first = !depth;
  const kind = first ? 0 : depth===1 ? (x>0?3:x<0?2:z>0?4:1)
    : (mixUint32(seed) % (depth<3?7:12));
  const warmth = .5 - .5*cos(depth*.68 + .53*x - .21*z + sin(s*.6)*.65);
  const moon = .5 - .5*cos(depth*.47 + .54*z - .21*x);
  const scale = 1 + .22*sin(depth*1.15 - 1.15) + .15*roll() + min(.38,depth*.04);
  const [a,b,c] = [[12,16,10.8],[10,14,6],[13,13,14],[12,15,9],[11,14,5.4],
    [12,16,12],[10,12,7.2],[14,12,16],[12,16,5],[14,14,8],[15,17,14],[11,22,6]][kind];
  const w = first ? a : max(kind===5?13:kind===3?11:9,Math.round(a*scale)), d = first ? b : max(10,Math.round(b*scale));
  const h = first ? c : max(kind===5?9:kind===0?6.6:4.8, Math.round(c*(.88+roll()*.36)*scale*5)/5);
  const water = first ? .55 : kind===4 ? -.1 : .18+(kind===9?.68:.54)*roll();
  const light = first ? [-.48,1,.48] : [roll()*1.28-.64,1,roll()*.94-.47];
  const sun = [6.1,5.32-1.5*warmth,4.2-2.5*warmth].map(v=>v*(1-.94*moon));
  const sky = [.9+.3*warmth,1.15-.23*warmth,1.6-.45*warmth].map(v=>v*(1-.79*moon));
  const ports = Array.from({length:4},(_,side)=>{
    const other = across(address,side), dst = key(other);
    const coin = random(hashSeedCodePoints([id,dst].sort().join(':')));
    const dir = coin()>.5?1:-1;
    const r = 1.25+.2*Math.floor(coin()*3);
    const u = dir*(r*3.22+.15);
    const height = 2.65+.3*Math.floor(coin()*4);
    const n = depth>0 && roll()>.4 ? Math.floor(roll()*19)+6 : 6;
    const base = n*.15, run = n*.32+.36;
    const length = max(2*r+.55,run+.32) + (depth>0 && roll()<.32?2.3:0);
    const radius = side%2?w:d, end = radius+length+2*r;
    return {side,other,dst,dir,r,u,height,n,base,run,radius,end,
      join:rotate(side,0,base,-end+r)};
  });
  return { address,id,seed,kind,w,d,h,sky,sun,light,water,warmth,moon,ports };
}

export function offset(room,side,next) {
  const b = next.ports[side^2].join;
  return room.ports[side].join.map((v,i)=>v-b[i]);
}

const { hypot } = Math;
const diff = (a,b)=>a.map((v,i)=>v-b[i]);
const normal = ([a,b,c], [x,y,z])=> {
  const n=[b*z-c*y,c*x-a*z,a*y-b*x];
  return n.map(t=>t/hypot(...n));
};
export function construct(room) {
  const {w,d,h,seed,kind,water,warmth,moon} = room;
  const pick=random(seed^9187);
  const quads=[], beads=[];
  // Linear hemispherical reflectance. Strips are specified as exit radiance.
  const clay = .08*warmth;
  const paint = [
    [.75+clay,.735,.657-clay], [.26+clay,.52-.1*warmth,.49-.2*warmth],
    [.63+clay,.625,.555-clay], [.055+clay,.165,.168], [.48,.51,.5],
    [.78,.77,.72], [.39,.25,.159], [.67,.69,.66], [.7,.7,.7],
  ];
  const [milk,jade,cast,ink,steel,opal,ochre,small,amber]=paint.map((_,i)=>i);
  const glow = { [opal]:[8.8,11.3,11.6], [amber]:[13.8,8.2,3.8] };
  const accent = warmth>.71?ochre:jade;
  let transform = p=>p;
  function at(x,y,z,side,create) {
    const outer=transform;
    transform=([a,b,c])=>{ const [i,j,k]=rotate(side,a,b,c); return outer([i+x,j+y,k+z]); };
    create();
    transform=outer;
  }
  function face(a,b,c,e,mat=milk,options={}) {
    const v = [a,b,c,e].map(transform);
    const n=normal(diff(v[1],v[0]),diff(v[3],v[0]));
    if(!Number.isFinite(n[0])) throw Error('Collapsed surface '+JSON.stringify(v));
    quads.push({v,n,mat,albedo:paint[mat],emission:glow[mat],...options});
  }
  function wall(l,r,y,t,z,m=milk,reverse=false) {
    if(r-l<.0001 || t-y<.0001) return;
    if(reverse) [l,r]=[r,l];
    face([l,y,z],[r,y,z],[r,t,z],[l,t,z],m);
  }
  function sideWall(x,y,t,l,r,m=milk,reverse=false) {
    if(r-l<.0001 || t-y<.0001)return;
    if(reverse) [l,r]=[r,l];
    face([x,y,r],[x,y,l],[x,t,l],[x,t,r],m);
  }
  function slab(l,r,y,z0,z1,m=milk,down=false) {
    if(r-l<.0001||z1-z0<.0001)return;
    if(down) [z0,z1]=[z1,z0];
    face([l,y,z1],[r,y,z1],[r,y,z0],[l,y,z0],m);
  }
  function block(l,r,y,t,z0,z1,m=milk,cap=m) {
    if(t<=y||r<=l||z1<=z0) return;
    wall(l,r,y,t,z1,m);
    wall(l,r,y,t,z0,m,true);
    sideWall(r,y,t,z0,z1,m);
    sideWall(l,y,t,z0,z1,m,true);
    if(t<h-.001) slab(l,r,t,z0,z1,cap);
    if(y>.001) slab(l,r,y,z0,z1,m,true);
  }
  function column(x,z,r,y,t,mat=milk,N=48) {
    for(let i=0;i<N;i++) {
      const a=2*PI*i/N,b=2*PI*(i+1)/N;
      const p=(angle,Y)=>[x+r*cos(angle),Y,z+r*sin(angle)];
      face(p(b,y),p(a,y),p(a,t),p(b,t),mat,{arc:[r,2*PI*r*i/N]});
    }
  }
  // Pierced diaphragm, including the intrados and both reveals.
  function arch(l,r,y,spring,rise,top,z,thick,m=milk,liner=m) {
    const segments=24, a=(l+r)/2, rad=(r-l)/2, f=z+thick/2,b=z-thick/2;
    sideWall(l,y,spring,b,f,liner);
    sideWall(r,y,spring,b,f,liner,true);
    let along=spring;
    for(let i=0;i<segments;i++) {
      const point=j=>[a-cos(j*PI/segments)*rad,spring+sin(j*PI/segments)*rise];
      const [x0,y0]=point(i),[x1,y1]=point(i+1);
      face([x0,y0,f],[x1,y1,f],[x1,top,f],[x0,top,f],m);
      face([x1,y1,b],[x0,y0,b],[x0,top,b],[x1,top,b],m);
      face([x0,y0,b],[x1,y1,b],[x1,y1,f],[x0,y0,f],liner,{vault:along});
      along+=hypot(x1-x0,y1-y0);
    }
  }
  function arcade(x0,x1,z,count,pier,spring,rise,t=h,m=milk,thick=1,base=0) {
    const step=(x1-x0-pier)/count;
    for(let i=0;i<=count;i++) {
      const x=x0+i*step;
      block(x,x+pier,base,t,z-thick/2,z+thick/2,m);
      if(i<count) arch(x+pier,x+step,base,spring,rise,t,z,thick,m,small);
    }
  }
  function stairs(l,r,z,y,count,run=.36,rise=.15,m=milk) {
    for(let i=0;i<count;i++){
      const back=z-(i+1)*run, front=z-i*run, bottom=y+i*rise;
      wall(l,r,bottom,bottom+rise,front,m);
      slab(l,r,bottom+rise,back,front,m);
      sideWall(l,0,bottom+rise,back,front,m,true);
      sideWall(r,0,bottom+rise,back,front,m);
    }
  }
  function strip(x,y,z,length,color=opal) {
    block(x-length/2-.08,x+length/2+.08,y-.07,y,z-.14,z+.14,ink);
    slab(x-length/2,x+length/2,y-.078,z-.1,z+.1,color,true);
  }
  // A circular light well carried through a rectangular ceiling panel.
  function eye(x,z,r,X,Z,depth=1.4,mat=cast) {
    const N=64;
    for(let i=0;i<N;i++){
      const pt=(j,y,outer=false)=>{
        const a=j*2*PI/N, u=cos(a),v=sin(a);
        const f=outer?1/max(abs(u),abs(v)):1;
        return [x+u*f*(outer?X:r),y,z+v*f*(outer?Z:r)];
      };
      const a=pt(i,h),b=pt(i+1,h);
      face(a,pt(i,h,true),pt(i+1,h,true),b,mat);
      face(a,b,pt(i+1,h+depth),pt(i,h+depth),milk,{arc:[-r,2*PI*r*i/N]});
    }
  }
  function roofSlots(x0,x1,z0,z1,n,border=1,depth=1.2,mat=cast) {
    slab(-w,x0,h,-d,d,mat,true); slab(x1,w,h,-d,d,mat,true);
    slab(x0,x1,h,-d,z0,mat,true); slab(x0,x1,h,z1,d,mat,true);
    for(let j=0;j<n;j++) {
      const a=x0+(x1-x0)*j/n,b=x0+(x1-x0)*(j+1)/n;
      const l=a+(j?border/2:0),r=b-(j<n-1?border/2:0);
      if(j) slab(l-border,l,h,z0,z1,mat,true);
      wall(l,r,h,h+depth,z0,milk);
      wall(l,r,h,h+depth,z1,milk,true);
      sideWall(l,h,h+depth,z0,z1,milk);
      sideWall(r,h,h+depth,z0,z1,milk,true);
    }
  }
  // Half of an S bend. The join plane is invisible from either hall.
  function gate(g) {
    const {side,r,u,dir,base,n,height,end,radius:R}=g;
    const l=u-r, t=u+r, Z=-end, B=Z+2*r, P=side%2?d:w;
    const ceiling=base+height;
    at(0,0,0,side,()=>{
      const cap = min(h-.26,ceiling);
      const m=pick()>.75?accent:milk;
      wall(-P,l,0,h,-R); wall(t,P,0,h,-R);
      wall(l,t,cap,h,-R);
      // Stairs begin underwater. A raised lintel gives headroom on the last tread.
      stairs(l,t,-R-.16,0,n,.32,.15,small);
      const landing=-R-.16-n*.32;
      slab(l,t,0,-R-.16,-R,small);
      slab(l,t,base,B,landing,small);
      sideWall(l,0,ceiling,dir>0?B:Z,-R,m);
      sideWall(t,0,ceiling,dir>0?Z:B,-R,m,true);
      slab(l,t,ceiling,B,-R,cast,true);
      wall(l,t,cap,ceiling,-R,m,true);
      const A=min(0,u+r*dir), C=max(0,u+r*dir);
      wall(A,C,base,ceiling,Z,m);
      wall(min(0,u-r*dir),max(0,u-r*dir),base,ceiling,B,small,true);
      slab(A,C,base,Z,B,small);
      slab(A,C,ceiling,Z,B,cast,true);
      const lamp=pick()>.48?opal:amber;
      strip(u,ceiling,Z+r,2*r-.46,lamp);
      if(B < -R-4.5) strip(u,ceiling,-R-1.7,1.34,opal);
      // The doorway trim and recessed seams also protect the small risers.
      if(pick()>.5) {
        block(l-.25,l,0,cap,-R,-R+.15,accent);
        block(t,t+.25,0,cap,-R,-R+.15,accent);
        block(l-.25,t+.25,cap,cap+.25,-R,-R+.15,accent);
      }
      beads.push(transform([u,ceiling-.35,Z+r]));
    });
  }
  room.ports.forEach(gate);
  slab(-w,w,0,-d,d,kind===4?small:jade);

  // Bent stainless pool rails. Kept out of transport discretisation, but cast shadows.
  function rail(x,y,z,length,drop) {
    const path=[[z,y-.1],[z,y+.58]];
    for(let j=1;j<=18;j++) {
      const a=PI*j/18;
      path.push([z+length*(1-cos(a))*.5,y+.58+.41*sin(a)]);
    }
    path.push([z+length,y-drop]);
    const ring=path.map(([Z,Y],i)=>{
      const [z0,y0]=path[max(0,i-1)], [z1,y1]=path[min(path.length-1,i+1)];
      const a=Math.atan2(y1-y0,z1-z0);
      return Array.from({length:10},(_,j)=>{
        const t=2*PI*j/10, b=.034*sin(t);
        return [x+.034*cos(t),Y+cos(a)*b,Z-sin(a)*b];
      });
    });
    for(let i=1;i<ring.length;i++) for(let j=0;j<10;j++){
      const k=(j+1)%10;
      face(ring[i-1][j],ring[i][j],ring[i][k],ring[i-1][k],steel,{detail:true});
    }
  }
  function ladder(x,y,z) {
    for(const X of [x-.32,x+.32]) rail(X,y,z-.38,.65,y-.08);
    for(let k=y-.2;k>.1;k-=.28)
      block(x-.33,x+.33,k,k+.045,z+.22,z+.31,steel);
  }
  function bridge(z,half,rise,m) {
    const n=Math.round(rise/.15), deck=n*.15;
    const end=w-1, length=n*.31, span=end-length;
    block(-span,span,deck-.53,deck,z-half,z+half,m,milk);
    for(const dir of [-1,1]) {
      at(dir*end,0,z,dir<0?1:3,()=>stairs(-half,half,0,0,n,.31,.15,milk));
      block(dir*span-.42,dir*span+.42,0,deck-.53,z-half-.1,z+half+.1,m);
    }
    return deck;
  }
  function spiral(limit) {
    // At the bottom the first steps emerge from the water. Return above
    // them on a cantilevered course, with 8.4 m of rise per revolution.
    const inner=limit*.24,outer=limit*.414, count=56;
    const steps=Math.min(92,Math.floor((h-2.8)/.15)),end=steps+9;
    const p=(j,r,y)=>[cos(j*2*PI/count)*r,y,sin(j*2*PI/count)*r];
    for(let i=0;i<end;i++) {
      const t=.15*Math.min(steps,i+1), b=Math.max(.006,t-.46);
      const a=p(i,inner,t),z=p(i,outer,t),c=p(i+1,outer,t),e=p(i+1,inner,t);
      face(a,e,c,z,small,{wedge:true});
      const A=p(i,inner,b),Z=p(i,outer,b),C=p(i+1,outer,b),E=p(i+1,inner,b);
      face(A,Z,C,E,cast);
      face(A,a,z,Z,milk);
      face(C,c,e,E,milk);
      face(Z,z,c,C,milk);
      face(E,e,a,A,accent);
      if(i%7===0){
        const [x,,z0]=p(i,inner-.17,t);
        column(x,z0,.19,0,t,accent,12);
        slab(x-.22,x+.22,t,z0-.22,z0+.22,small);
      }
    }
  }
  function poolEdge(z,left,right,steps,start,end,side=0) {
    const top=steps*.15;
    at(0,0,0,side,()=>{
      const endZ=(side%2?-w:-d)+2.35;
      block(left,start,0,top,endZ,z,milk,small);
      block(end,right,0,top,endZ,z,milk,small);
      block(start,end,0,top,endZ,z-steps*.38,milk,small);
      stairs(start,end,z,0,steps,.38,.15,small);
      if(start-left>2) ladder((start+left)/2,top,z);
    });
  }
  if(kind===0) {
    // The white nave. From the entry apron, two arcades frame a much smaller bath.
    roofSlots(-w*.53,w*.38,-d*.57,d*.84,2,1.46,1.08);
    poolEdge(-d*.55,-w+1.6,w-1.6,7,-.8,4.6,2);
    arcade(-w+1.6,w-1.6,-d*.31,3,1.35,2.25,2.95,h,milk,1.65);
    for(const side of [1,3]) at(0,0,0,side,()=>{
      const z=-w*.59;
      for(let i=0;i<3;i++) {
        const X=d*(-.17+.30*i);
        column(X,z,.87,0,h,side===3?milk:small);
      }
      block(-d*.31,d*.66,h-1.06,h,z-.98,z+.98,cast);
    });
    block(-2.4,2.4,0,.9,-d+1.62,-d*.72,small);
    stairs(-2.4,2.4,-d*.72+6*.4,0,6,.4);
    strip(0,h,-d*.77,4.5,amber);
    // A low tiled island with one dark diving lip.
    block(2.85,5.6,0,.75,-2.6,4.3,milk);
    block(3.22,5.24,.75,1.06,2.25,4,accent);
    block(3.37,5.09,1.06,1.26,2.4,5.52,small);
    at(4.2,0,-2.6,2,()=>ladder(0,.75,0));
  } else if(kind===1) {
    // Cistern: alternating vaults stop short of the outer passage.
    const n=3+Math.floor(pick()*2), off=pick()*.18;
    roofSlots(-w*.9,w*.76,-d*.46,d*.32,4,2.86,1.8);
    for(let i=0;i<n;i++) {
      const Z=d*(-.63+1.22*i/(n-1));
      const flip=i%2?1:-1;
      arcade(-w*(.76+off*flip),w*(.76-off*flip),Z,3,.84,max(1.95,h*.33),h*.37,h,i%2?small:accent,.94);
      if(i%2===0) strip(flip*3,h,Z+1.18,3,amber);
    }
    for(const k of [-1,1]) block(k*w*.54-1,k*w*.54+1,0,.75,-d*.5,d*.5,small);
  } else if(kind===2) {
    // A ring of reeds under a slowly narrowing round well.
    const R=min(w,d)*.57;
    eye(0,0,R*(.5+pick()*.6),w,d,h*.31);
    const count=10+Math.floor(5*pick());
    for(let i=0;i<count;i++) {
      const a=2*PI*i/count, X=R*sin(a), Z=R*cos(a);
      column(X,Z,.56,0,h,milk,28);
      column(X,Z,.78,0,.81,accent,28);
      if(!(i%3)) strip(X,h,Z+.9,1.18,opal);
    }
    if(h>=9.6 && (room.id==='-1/0/0'||pick()>.22))spiral(min(w,d));
    else for(const side of [0,2]) at(0,0,0,side,()=>{
      block(-2.65,2.65,0,1.5,-2.65,0,milk);
      stairs(-2.65,2.65,2.65+10*.38,0,10,.38,.15,small);
    });
    if(pick()<.64)column(0,0,1.7,0,h+1.6,cast,48);
  } else if(kind===3) {
    // Bathhouse viaduct. Pass below or climb the entire span.
    roofSlots(-w*.66,w*.76,-d*.77,d*.62,2,1.7);
    const Y=bridge(0,1.76,3.45,accent);
    for(const side of [0,2]) at(0,0,0,side,()=>{
      arcade(-w*.76,w*.76,-d*.53,3,1.32,2.08,min(3,h*.39),h,small,1.46);
      for(const k of [-1,1]) {
        column(k*w*.23,-3.67,.63,0,h);
        column(k*w*.23,-3.67,.8,0,1.2,ink);
      }
      strip(0,Y-.53,-1.29,3.6);
    });
  } else if(kind===4) {
    // Empty filter beds, dry footsteps and raking fluorescent light.
    roofSlots(-w*.82,w*.82,-1,1,5,1.65,2.72);
    for(let j=-2;j<=2;j++) {
      const Z=j*d*.29, turn=(j&1)?1:-1;
      for(let i=-2;i<=2;i++){
        const X=i*w*.33;
        if(i===turn || (j===0 && i===0)) continue;
        block(X-.52,X+.52,0,h,Z-.52,Z+.52,(i+j)%2?small:cast);
        if(pick()>.65)block(X-.51,X+.51,0,1.05,Z+.52,Z+2.85,accent);
      }
      if(j)strip(turn*w*.33,h,Z,4.28,j<0?opal:amber);
    }
    for(let j=-1;j<=1;j++) block(j*2.4-.6,j*2.4+.6,0,.3,-d*.64,d*.64,small);
  } else if(kind===5) {
    // Suspended clerestories and a pair of opposing staircases.
    roofSlots(-w*.65,w*.72,-d*.73,d*.7,4,2.48);
    for(const side of [0,2]) at(0,0,0,side,()=>{
      const z=-d*.33;
      const deck=bridge(z,1.55,3.9,milk);
      const span=w-1-26*.31;
      arcade(-span,span,z,span>6?3:2,.84,deck+2,1.6,h,cast,1.6,deck);
      strip(0,deck-.53,z,4.4,amber);
      for(let j=-1;j<=1;j++)column(j*w*.57,-d*.65,.7,0,h,small);
    });
    block(-1.55,1.55,3.37,3.9,-d*.33+1.55,d*.33-1.55,accent,small);
  } else if(kind===6) {
    // Offset baffles and single-file paths between sunken stalls.
    roofSlots(-w*.52,w*.52,-d*.82,d*.82,3,2.64,1.4);
    for(let j=-2;j<=2;j++){
      const z=j*d*.31, a=(j%2?1:-1)*w*.34;
      block(-w*.79,a-1.4,0,h,z-.38,z+.38,j%2?milk:accent);
      block(a+1.4,w*.79,0,h,z-.38,z+.38,small);
      arch(a-1.4,a+1.4,0,1.94,1.6,h,z,.76);
      strip(-a,h,z-1.1,2.38,amber);
    }
  } else if(kind===7) {
    eye(0,0,min(w,d)*.75,w,d,2.1,small);
    for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++){
      if((i===0&&j===0)||pick()<.26) continue;
      const x=i*w*.32,z=j*d*.32,r=.68+pick()*.75;
      column(x,z,r,0,h*(.86+pick()*.44),pick()>.5?milk:cast);
    }
    poolEdge(-d*.61,-w*.64,w*.64,8,-2,2);
  } else if(kind===8) {
    // Deep side light over a single long, groined passage.
    roofSlots(-w*.76,-w*.28,-d*.78,d*.78,2,.75,1);
    for(const i of [-1,1]) at(i*w*.36,0,0,1,()=>{
      arcade(-d*.8,d*.8,0,6,.96,2.13,min(h*.38,2.35),h,i>0?accent:small,1.6);
    });
    for(let j=-3;j<=3;j++) {
      const z=j*d*.22;
      block(-w*.36,w*.36,h-.72,h,z-.42,z+.42,cast);
      if(j%2) strip(w*.62,h,z,2,amber);
    }
  } else if(kind===9){
    // Concentric walls with staggered slots. No radial line passes through
    // all three rings. Follow the strips of reflected sky around a blind turn.
    const S=min(w,d);
    eye(0,0,S*.43,w,d,1.7);
    for(let i=0;i<3;i++){
      const radius=S*(.26+.26*i),N=96,gap=i===0?11:i===1?7:5;
      const start=i*PI*.29+pick()*.29;
      const top=i===0?h*.48:i===1?h*.79:h;
      for(let j=0;j<N;j++){
        const step=j%32;
        if(step<gap)continue;
        const p=(a,r,y)=>[cos(start+a*2*PI/N)*r,y,sin(start+a*2*PI/N)*r];
        const inner=radius-.33,outer=radius+.33;
        const a=p(j,inner,0),b=p(j+1,inner,0),c=p(j+1,outer,0),e=p(j,outer,0);
        const A=p(j,inner,top),B=p(j+1,inner,top),C=p(j+1,outer,top),E=p(j,outer,top);
        face(a,b,B,A,i===0?accent:milk);
        face(c,e,E,C,i===1?accent:milk);
        face(A,B,C,E,cast,{wedge:true});
        if(step===gap)face(e,a,A,E,small);
        if(step===31)face(b,c,C,B,small);
      }
    }
    for(const s of [-1,1])strip(s*w*.89,h,0,1.75,amber);
  } else if(kind===10) {
    // A continuous high route, two lower causeways and a second arcade
    // hanging across the stair. The water path still reaches every door.
    roofSlots(-w*.85,w*.85,-d*.62,d*.62,5,1.41,2.1);
    const H=4.8,half=1.65;
    block(-half,half,H-.62,H,-d*.83,d*.83,cast,small);
    for(const s of [0,2])at(0,0,0,s,()=>{
      const z=-d*.56;
      block(-half,half,0,H,z-1.42,z+1.42,milk);
      // Turn the return flight at the halfway landing.
      at(-half,0,z,3,()=>stairs(-1.35,1.35,0,0,16,.32));
      block(-half-7.9,-half-5.12,0,2.4,z-1.35,z+6.47,small);
      at(-half-5.12,2.4,z+5.12,1,()=>stairs(-1.35,1.35,0,2.4,16,.32));
      block(-half,half,0,H,z+3.77,z+6.47,small);
      block(-w*.72,w*.72,H+4.1,H+5.4,z-.63,z+.63,cast);
      column(w*.62,z,.81,0,H+4.1,milk);
      column(-w*.62,z,.81,0,H+4.1,milk);
      strip(0,H-.62,z+2.7,2.7,opal);
    });
    for(const s of [1,3])at(0,0,0,s,()=>{
      arcade(-d*.36,d*.36,-w*.72,3,.84,2.12,1.65,h,accent,1.2);
    });
  } else {
    // A narrow aqueduct with alternating lateral vestibules, a grid of
    // high openings, and a dry ledge on either side of the water channel.
    roofSlots(-w*.59,w*.6,-d*.93,d*.93,3,2.3,.81,small);
    const span=d*.8, count=max(5,Math.round(span/3));
    for(const side of [1,3])at(0,0,0,side,()=>{
      arcade(-span,span,-w*.42,count,1.05,2.12,1.65,h,small,1.4);
      block(-span,span,0,.75,-w*.42+.69,-w*.42+2.38,milk,small);
      stairs(-3,3,-w*.42+2.38+1.8,0,5,.36);
    });
    for(let i=0;i<7;i++){
      const z=d*(-.72+i*.24);
      block(-w,w,h-.71,h,z-.41,z+.41,cast);
      if(i%2===0){
        strip(0,h-.71,z,2.6,i%4?opal:amber);
        for(const x of [-1,1])column(x*w*.19,z,.38,0,h-.71,accent);
      }
    }
  }
  if(moon>.43){
    // Recessed azulejo bands throw light across the otherwise dark perimeter.
    for(const side of [0,1,2,3]){
      const z=side%2?-w:-d;
      at(0,0,0,side,()=>{
        const x=room.ports[side].u>0?-3.2:3.2;
        block(x-2.1,x+2.1,1.98,2.55,z,z+.034,ink);
        wall(x-2,x+2,2.03,2.5,z+.04,side%2?amber:opal);
        for(let i=-3;i<=3;i++) block(x+i*.55-.016,x+i*.55+.016,2,2.53,z+.04,z+.059,steel);
      });
    }
  }
  // A vermilion rescue ring. White canvas bindings, sun-faded rubber,
  // and a second rope loop cast separate shadows on the glazed wall.
  function buoy(x,y,z) {
    for(const cord of [false,true]){
      const R=cord?.53:.392, r=cord?.013:.119, N=64;
      function section(i,j) {
        const a=i*PI/32, b=j*PI/7, radius=R+cos(b)*r+(cord?-.026*cos(4*a):0);
        return [x+cos(a)*radius,y+sin(a)*radius,z+r*sin(b)];
      }
      for(let i=0;i<N;i++)for(let j=0;j<14;j++){
        const mat=cord || (i+2)%16<4 ? 10 : 9;
        face(section(i,j),section(i+1,j),section(i+1,j+1),section(i,j+1),mat,{detail:true});
      }
    }
  }
  paint.push([.77,.061,.009],[.81,.755,.63]);
  if(kind===0)buoy(-(2*w-3.2-1.35)/6,1.85,-d*.31+.825+.13);
  else if(kind===4||kind===6) buoy(0,1.55,-d+.14);
  return {quads,beads,paint};
}

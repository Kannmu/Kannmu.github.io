// Local metres. Each pair of neighbours builds its half of the same reveal.
// The room address, not the order of discovery, owns all of its decisions.
import { mixUint32 } from '../shared/world-hash.mjs';

export const SPAN = 30;
export const SUN = [-.67, 1, .42];
export const start = { x: -2.54, z: 11.85, yaw: -.031, pitch: .018 };
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const wall = 0, paving = 1, lime = 2, mosaic = 3, metal = 4, lamp = 5, china = 6, soffit = 7, portal = 8;
const seed = (x, z, salt) => mixUint32(Math.imul(x, 0x35a78f2d) ^ mixUint32(z) ^ salt);
const unit = (x, z, salt) => seed(x, z, salt) / 4294967296;
const snap = n => Math.round(n * 5) / 5;

// A slow change of proportion, independent of the choice of plan. Sample
// at a building's centre for its structure, at the common edge for an
// opening. No timer or journey counter: the same path unwinds in reverse.
function swell(x,z) {
  const r=Math.hypot(x,z), u=Math.min(1,Math.max(0,(r-4)/5));
  return u*u*(3-2*u)*sin(.53*r+1.65*sin(.29*x+.17*z)+.72*cos(.24*z-.12*x));
}

// The climate varies more slowly than the plan. The same air continues
// across thresholds, including when retracing a route backwards.
export function climate(x, z) {
  const r = Math.hypot(x, z);
  const heat = .5 + .26 * sin(x * 1.17 - z * .75) - .24 * cos(z * 1.34 + x * .41);
  const tide = .5 + .3 * sin(r * 1.32 + z * .37) + .2 * sin(x * 2.12 - z * .45);
  const dusk = (.5 - .5 * cos(x * 1.04 + z * .76 + .42 * sin(r))) ** 2;
  const amber = Math.max(0, sin(.55*x - .63*z - 1.1)) ** 3 * Math.min(1, r*.28);
  return { heat, tide, dusk, amber, swell:swell(x,z) };
}

// Inside some four-cell districts three addresses share one roofline.
// Local +Z follows the long axis. An entire boundary can now disappear,
// without either chunk needing to know which one was discovered first.
function concourse(ix,iz) {
  const x = 4*Math.floor((ix+1)/4), z = 4*Math.floor((iz+1)/4);
  if (!x && !z) return;
  // Some districts fold four cells around a single point instead of
  // following an axis. The quarter turns all share a north-west pivot.
  const firstCourt = x===z && Math.abs(x)===4;
  if(firstCourt || (Math.abs(x)+Math.abs(z)>=8 && unit(x,z,705)<.29)) {
    const cx=x+(firstCourt ? -.5*Math.sign(x) : seed(x,z,706)%3-.5);
    const cz=z+(firstCourt ? -.5*Math.sign(z) : seed(x,z,707)%3-.5);
    if(Math.abs(ix-cx)!==.5 || Math.abs(iz-cz)!==.5) return;
    const rot=iz>cz ? (ix>cx?0:1) : (ix>cx?3:2);
    return {cx,cz,rot,plan:'oculus', H:13+seed(x,z,708)%6};
  }
  const rot = !x ? 1 : !z ? 0 : seed(x,z,701) % 2;
  const slot = rot ? x-ix : iz-z;
  const lane = rot ? iz-z : ix-x;
  const near = Math.abs(x)+Math.abs(z)===4;
  const offset = near ? -Math.sign(x+z) : seed(x,z,702)%3-1;
  if (lane!==offset || Math.abs(slot)>1) return;
  const kind = near ? (z<0?0:x>0?1:x<0?2:3) : seed(x,z,703)%4;
  const lift = 5.4 + (seed(x,z,704)%7)*.4;
  return {rot, slot, kind, cx:rot ? x : ix, cz:rot ? iz : z, lift, H:[14.4,5.2,9.6,lift+10.2][kind],
    plan:['tides','undercroft','canopy','viaduct'][kind]};
}

export function opening(ix, iz, side) {
  const hall = concourse(ix,iz);
  if(hall?.plan==='oculus' && (side===hall.rot || (side+1)%4===hall.rot)) {
    return { center:0, width:SPAN, rise:hall.H, round:false, continuous:true };
  }
  if (hall && ((side===hall.rot && hall.slot>-1) || (side===hall.rot+2 && hall.slot<1))) {
    return { center:0, width:25.6, rise:hall.H, round:false, continuous:true };
  }
  const x = ix + +(side === 1), z = iz + +(side === 2), vertical = side % 2;
  const hash = i => unit(x, z, i + 87 * vertical);
  const shape = hash(3), wide = shape > .76;
  let center = snap((hash(5) - .5) * 13), width = snap(2.4 + hash(1) * (wide ? 6.8 : 3.8));
  let rise = snap(2.6 + hash(2) * 1.6), round = shape > .36;
  const scale=swell(x-.5*vertical,z-.5*(1-vertical));
  width=snap(Math.max(1.8,Math.min(10,width*(1+.32*scale))));
  rise=snap(Math.max(2.4,Math.min(4.8,rise*(1+.29*scale))));
  if (!vertical && !x && z === 0) { center = -3.2; width = 7.6; rise = 5.8; round = true; }
  if (vertical && x === 1 && !z) { center = -2; width = 6; rise = 3; round = false; }
  if (vertical && !x && !z) { center = -6; width = 3; rise = 3.8; round = true; }
  return { center: side > 1 ? -center : center, width, rise, round };
}

// All three solvers (light, sound and walking) consume these very faces.
// Points A B C D run around the perimeter. 'toward' selects the exposed side.
function masonry() {
  const faces = [], barriers = [], floors = [];
  let turn = 0;
  function rotate(n, make) {
    turn = (turn + n) & 3;
    make();
    turn = (turn - n) & 3;
  }
  function point(x, y, z) {
    return turn === 0 ? [x,y,z] : turn === 1 ? [-z,y,x] : turn === 2 ? [-x,y,-z] : [z,y,-x];
  }
  function face(a,b,c,d,toward,mat,u = 0, curved = false) {
    const v = [a,b,c,d].map(p => point(...p));
    const n = point(...toward);
    faces.push({ v, n, mat, u, curved });
    if (mat === portal || mat === lamp || mat === metal) return;
    const lo = Math.min(a[1],b[1],c[1],d[1]), hi = Math.max(a[1],b[1],c[1],d[1]);
    if (lo > 10) return;
    if (hi === lo && n[1] > 0) {
      const xs = v.map(p => p[0]), zs = v.map(p => p[2]);
      floors.push({ v, y: lo, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    } else if (!n[1] && hi > -1.5) {
      // Vertical strips use AB as baseline, even on the curved walls.
      const [[x,,z],[X,,Z]] = v;
      if (x !== X || z !== Z) barriers.push({ x,z,X,Z,lo,hi });
    }
  }
  function slab(x,z,X,Z,y,mat=paving,up=1) {
    if (X-x < .0001 || Z-z < .0001) return;
    face([x,y,z],[X,y,z],[X,y,Z],[x,y,Z],[0,up,0],mat);
  }
  function panel(x,z,X,Z,y,h,mat=wall,sign=1,u=0,curved=false) {
    if (h-y < .0001 || (x === X && z === Z)) return;
    const l = Math.hypot(X-x,Z-z);
    face([x,y,z],[X,y,Z],[X,h,Z],[x,h,z],[sign*(z-Z)/l,0,sign*(X-x)/l],mat,u,curved);
  }
  function box(x,z,X,Z,y,h,mat=wall,top=paving) {
    panel(x,Z,X,Z,y,h,mat); panel(x,z,X,z,y,h,mat,-1);
    panel(x,z,x,Z,y,h,mat); panel(X,z,X,Z,y,h,mat,-1);
    slab(x,z,X,Z,h,top);
    if (y > 0) slab(x,z,X,Z,y,mat === metal ? metal : soffit,-1);
  }
  function ring(x,z,r,R,y,mat,up=1,a=0,b=PI*2,count=64) {
    for (let i=0; i<count; i++) {
      const t = a+(b-a)*i/count, s = a+(b-a)*(i+1)/count;
      const p = (d,f) => [x+d*cos(f),y,z+d*sin(f)];
      face(p(R,t),p(R,s),p(r,s),p(r,t),[0,up,0],mat);
    }
  }
  function arc(x,z,r,y,h,mat,sign=1,a=0,b=PI*2,count=64) {
    for (let i=0; i<count; i++) {
      const t = a+(b-a)*i/count, s = a+(b-a)*(i+1)/count;
      panel(x+r*cos(t),z+r*sin(t),x+r*cos(s),z+r*sin(s),y,h,mat,-sign,r*t,true);
    }
  }
  function pier(x,z,r,y,h,mat=wall) {
    const count = r < .5 ? 20 : 36;
    arc(x,z,r,y,h,mat,1,0,PI*2,count);
    ring(x,z,0,r,h,mat,1,0,PI*2,count);
  }
  function arch(x,z,Z,r,h,H,base,round,outer,mat=wall) {
    const ry = round ? Math.min(h-1.86,r) : 0;
    if (outer) {
      panel(x-r,z,x-r,Z,base,h-ry,mat,-1);
      panel(x+r,z,x+r,Z,base,h-ry,mat);
    }
    // Only tessellate the curved part. A tall lintel made of slivers
    // would undersample the hemisphere above each springing point.
    const cap = round ? Math.min(h+.12,H) : h;
    for (const k of outer ? [Z] : [z,Z]) panel(x-r,k,x+r,k,cap,H,mat,k===Z?1:-1);
    const count = round ? 28 : 1;
    for (let i=0; i<count; i++) {
      const t = PI*i/count, s = PI*(i+1)/count;
      const l = x-r*cos(t), L = x-r*cos(s), y = h-ry+ry*sin(t), Y = h-ry+ry*sin(s);
      face([l,y,z],[L,Y,z],[L,Y,Z],[l,y,Z],[Y-y,l-L,0],china,i*PI*r/count,true);
      if(round) for (const k of outer ? [Z] : [z,Z]) {
        face([l,y,k],[L,Y,k],[L,cap,k],[l,cap,k],[0,0,k===Z?1:-1],mat);
      }
      if (outer) face([l,base,z],[L,base,z],[L,Y,z],[l,y,z],[0,0,1],portal);
    }
  }
  // A ladder is a bent stainless tube, not an image or a billboard.
  function ladder(x,z,base) {
    const path = [[z-.65,base],[z-.65,.48]];
    for (let i=0;i<=16;i++) path.push([z-.325-.325*cos(i*PI/16),.65+.325*sin(i*PI/16)]);
    path.push([z,.12]);
    for (const dx of [-.285,.285]) {
      const sample = (j,i) => {
        const [a,b] = path[j], [c,d] = path[Math.max(0,j-1)], [e,f] = path[Math.min(j+1,path.length-1)];
        const k = Math.atan2(f-d,e-c), t = i*PI/4;
        return [x+dx+.026*cos(t),b+.026*cos(k)*sin(t),a-.026*sin(k)*sin(t)];
      };
      for (let j=1;j<path.length;j++) for (let i=0;i<8;i++) {
        const a=sample(j-1,i), b=sample(j,i), c=sample(j,i+1), d=sample(j-1,i+1);
        face(a,b,c,d,[a[0]-x-dx,a[1]-path[j-1][1],a[2]-path[j-1][0]],metal);
      }
      pier(x+dx,z,.065,.116,.15,metal);
    }
    for(let y=0;y>base;y-=.26) box(x-.29,z-.69,x+.29,z-.61,y-.025,y+.01,metal,metal);
  }
  return { faces, floors, barriers, rotate, point, face, slab, panel, box, arch, pier, ladder, arc, ring };
}

function roof(m,H,kind,offset,scale) {
  const { slab, panel, face, arc, box, ring } = m;
  const lid = (x,z,X,Z) => slab(x,z,X,Z,H,soffit,-1);
  if (kind === 'eye' || kind === 'well') {
    const x = offset, z = -1, r = (kind === 'eye' ? 6.65 : 4.8)*(1+.29*scale);
    const h = H + (kind === 'well' ? 4.8 : .65);
    const corner = (t,edge) => {
      const dx = cos(t), dz = sin(t), s = edge ? r/Math.max(Math.abs(dx),Math.abs(dz)) : r;
      return [x+s*dx,H,z+s*dz];
    };
    const n = 96;
    for(let i=0;i<n;i++) {
      const a=2*PI*i/n, b=2*PI*(i+1)/n;
      face(corner(a,false),corner(b,false),corner(b,true),corner(a,true),[0,-1,0],soffit);
    }
    arc(x,z,r,H,h,china,-1,0,PI*2,n);
    if(kind === 'well') {
      for(let y=H+1;y<h;y+=1.35) {
        arc(x,z,r-.25,y,y+.22,china,-1,0,PI*2,n);
        ring(x,z,r-.25,r,y,soffit,-1,0,PI*2,n);
      }
    }
    lid(-15,-15,x-r,15); lid(x+r,-15,15,15);
    lid(x-r,-15,x+r,z-r); lid(x-r,z+r,x+r,15);
  } else if(kind === 'night') {
    // Seat each fixture in a free patch of soffit. An arcade, beam or
    // column might already occupy its nominal position in this plan.
    const occupied=[];
    for(const {v} of m.faces){
      if(v.every(p=>p[1]<H-.75)) continue;
      const x=v.map(p=>p[0]), z=v.map(p=>p[2]);
      occupied.push([Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)]);
    }
    lid(-15,-15,15,15);
    for(let k=-1;k<=1;k++){
      for(let i=0;i<80;i++){
        const x=k*8+Math.round(.82*Math.sqrt(i)*cos(i*2.4));
        const z=-k*6+Math.round(.82*Math.sqrt(i)*sin(i*2.4));
        if(Math.abs(x)>9 || Math.abs(z)>11) continue;
        const [a,,b]=m.point(x-2,0,z-.4),[c,,d]=m.point(x+2,0,z+.4);
        if(occupied.some(([l,t,r,h])=>Math.max(a,c)>l && Math.min(a,c)<r && Math.max(b,d)>t && Math.min(b,d)<h)) continue;
        occupied.push([Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)]);
        box(x-1.8,z-.13,x+1.8,z+.13,H-.18,H-.02,china);
        slab(x-1.7,z-.11,x+1.7,z+.11,H-.185,lamp,-1);
        break;
      }
    }
  } else {
    const n = kind === 'comb' ? 6 : kind === 'sky' ? 1 : 2;
    const gap = kind === 'sky' ? 21+3*scale : (kind === 'comb' ? 1.16 : 3.6)*(1+.62*scale);
    let edge=-15;
    for(let i=0;i<n;i++) {
      const x = (i-(n-1)*.5)*24/n - gap/2 + offset*.36, X=x+gap;
      const z = -12+((i%2)*5), Z = 12-(((i+1)%2)*3);
      lid(edge,-15,x,15); lid(x,-15,X,z); lid(x,Z,X,15);
      panel(x,z,x,Z,H,H+.52,china,-1); panel(X,z,X,Z,H,H+.52,china);
      panel(x,z,X,z,H,H+.52,china); panel(x,Z,X,Z,H,H+.52,china,-1);
      edge=X;
    }
    lid(edge,-15,15,15);
  }
}

function vestibules(m, ports, H, bottom, depth) {
  const { rotate, panel, arch, slab } = m;
  for(let s=0;s<4;s++) rotate(s, () => {
    const {center:x, width:w, rise:h, round, continuous} = ports[s];
    const z = -15+depth, a = x-w/2, b = x+w/2;
    if (continuous) {
      if(w<SPAN) slab(a,-15,b,z,bottom);
      return;
    }
    panel(-15,z,a,z,bottom,H); panel(b,z,15,z,bottom,H);
    arch(x,-15,z,w/2,h,H,Math.min(bottom,-.4),round,true);
    // Meet exactly at -40 cm, whatever depth the next bath has.
    const count = Math.ceil(Math.abs(bottom+.4)/.186);
    if (bottom > -.4) {
      slab(a,-15,b,z-count*.42,-.4);
      for(let i=0;i<count;i++) {
        const y = -.4+(bottom+.4)*i/count;
        const d = z-(count-i)*.42;
        slab(a,d,b,d+.42,y);
        panel(a,d+.42,b,d+.42,y,y+(bottom+.4)/count,china,-1);
      }
    } else if (!count) {
      slab(a,-15,b,z,bottom);
    } else {
      for(let i=0;i<count;i++) {
        const y=-.4+(bottom+.4)*i/count, d=z-(count-1-i)*.4;
        slab(a,i?d-.4:-15,b,d,y,china);
        panel(a,d,b,d,y+(bottom+.4)/count,y,china);
      }
    }
  });
}

function firstBath(m, H, y) {
  const { box, pier, ladder, rotate, arch } = m;
  // The shadowed lip, the oculus and the off-axis portal line up from the first tread.
  box(-13.4,9,5,13.4,y,.12,china);
  for(let i=1;i<=4;i++) box(-8.2,9-i*.38,-1,9-(i-1)*.38,y,.12-i*.18,china);
  ladder(-.55,9,y);
  box(6.6,-13.4,13.4,13.4,y,.12,china);
  box(5.7,-13.4,13.4,13.4,3.55,4.55,china);
  for(const z of [-10,-4,2,8]) pier(6.75,z,.72,.12,3.55);
  for(const z of [-8.6,-2.6,3.4,9.4]) pier(3.85,z,.66,y,H);
  box(-13.4,8.5,5.7,13.4,3.85,4.55,china);
  box(-13.4,-2.6,-9,9,y,.12,china);
  box(-13.4,-2.6,-9,9,4.4,5.12,china);
  for(const z of [-1.9,3.2,8.3]) pier(-9.75,z,.65,.12,4.4);
  rotate(3,()=>ladder(-1.1,6.6,y));
  // A blind upper gallery, carried across a smaller opening to the left.
  box(-12.9,-8.8,-10.7,-7.6,y,H); box(-7.3,-8.8,-6.45,-7.6,y,H);
  arch(-9,-8.8,-7.6,1.7,4.5,H,y,true,false);
  box(-7.3,-13.4,-6.45,-8.8,y,H);
}

function longBath(m, hall, y) {
  const { box, pier, face, ladder } = m;
  const { slot, kind, H } = hall;
  const start = slot===-1 ? -12.8 : -15, end = slot===1 ? 12.8 : 15;
  if (kind===0) {
    // Two distant promenades flank an empty channel. The transverse ribs
    // descend towards the ends, leaving the middle stretch in daylight.
    for (const x of [-8,8]) {
      box(x-1.6,start,x+1.6,end,y,.12,china);
      box(x-.74,start,x+.74,end,6.6,7.36,lime);
      for (const z of [-10,0,10]) pier(x,z,.74,.12,6.6);
    }
    for (const z of [-10,0,10]) {
      const h=12.8-Math.abs(slot*SPAN+z)*.14;
      box(-12.8,z-.54,12.8,z+.54,h,h+.8,china);
    }
    if (!slot) m.rotate(3,()=>ladder(4,6.4,y));
  } else if (kind===1) {
    // In the low gallery the strips of sky become progressively narrower.
    for (let i=-2;i<=2;i++) {
      const z=5.8*i, h=2.4+.18*(i+2+5*(slot+1));
      // Leave a clear cross aisle at the two ends of the building. Even
      // the narrowest outside portal can land directly in front of a pier.
      const a=Math.max(start,z-1.44), b=Math.min(end,z+1.44);
      box(-12.8,a,12.8,b,h,H,china);
      for (const x of [-9,-3,3,9]) box(x-.44,Math.max(a,start+1.1),x+.44,Math.min(b,end-1.1),y,h,mosaic);
    }
  } else if (kind===3) {
    // At either end a flight disappears into the high gallery. There are
    // two continuous routes through the middle cell, one above the other.
    const deck=hall.lift, width=2.65;
    function bridge(a,b,h) {
      box(-width,a,width,b,Math.max(y,h-.68),h,china);
      for(const x of [-width,width-.26]) box(x,a,x+.26,b,h,h+.65,china,china);
    }
    if(slot) {
      const count=48, tread=.46;
      m.rotate(slot<0 ? 2 : 0,()=>{
        for(let i=0;i<count;i++) {
          const a=-15+i*tread;
          bridge(a,a+tread,deck-(deck-y)*i/count);
        }
      });
    } else bridge(-15,15,deck);
    for (const z of [-10,0,10]) {
      const above=Math.max(y,deck-(deck-y)*Math.max(0,Math.abs(slot*SPAN+z)-15)/(48*.46));
      if(above>1) for(const x of [-1.95,1.95]) box(x-.46,z-.5,x+.46,z+.5,y,above-.68,mosaic);
      for(const x of [-3.6,3.6]) box(x-.95,z-.68,x+.95,z+.68,y,H,china);
      m.arch(0,z-.68,z+.68,2.65,Math.max(4,above+5.25),H,y,true,false,china);
    }
  } else {
    // Flared tiled capitals carry an almost continuous ceiling. Stand
    // under one and the seams of light become a second grid in the pool.
    for (const x of [-7,0,7]) for (const z of [-10,0,10]) {
      const r=.53, h=3.1;
      box(x-r,z-r,x+r,z+r,y,h,china);
      const base=[[-r,-r],[r,-r],[r,r],[-r,r]];
      for(let i=0;i<4;i++) {
        const [a,b]=base[i], [c,d]=base[(i+1)%4];
        face([x+a,h,z+b],[x+c,h,z+d],[x+c*6,H,z+d*8],[x+a*6,H,z+b*8],
          [a+c,-1,b+d],lime);
      }
    }
  }
}

// A stepped, inverted rotunda seen from below. A little aperture pierces
// its centre. Outside it the entire annulus is open to the sky. Model a
// single quadrant in metres, not four overlapping copies of the building.
function rotunda(m,H,y,air) {
  const {arc,ring,face,pier}=m, c=-15, end=PI/2, n=36;
  const inner=1.6+air.tide*1.6, outer=12+air.heat*4;
  const lip=outer+6.6, base=2.28+air.heat*1.32, low=4.2+air.tide*2;
  const height=i=>base+(H-base)*i/9;
  const radius=i=>inner+(outer-inner)*i/9;
  for(let i=0;i<9;i++) {
    const r=radius(i+1);
    ring(c,c,radius(i),r,height(i),soffit,-1,0,end,n);
    arc(c,c,r,height(i),height(i+1),china,1,0,end,n);
  }
  arc(c,c,inner,base,H,china,-1,0,end,n);
  ring(c,c,inner,outer,H,china,1,0,end,n);
  const point=(i,r)=>{
    const a=i*end/n, x=cos(a), z=sin(a);
    const d=r || SPAN/Math.max(x,z);
    return [c+d*x,low,c+d*z];
  };
  for(let i=0;i<n;i++) face(point(i,lip),point(i+1,lip),point(i+1),point(i),[0,-1,0],soffit);
  arc(c,c,lip,low,low+.95,china,-1,0,end,n);
  for(let i=0;i<7;i++) {
    const a=(i+.5)*end/7, r=lip+1.12;
    pier(c+r*cos(a),c+r*sin(a),.78,y,low);
  }
}

// Segments of a long bath stream as one building. Lighting, shadows
// and eviction all see the same group, even when entering from one end.
export function building(ix,iz) {
  const hall = concourse(ix,iz);
  if (!hall) return [basin(ix,iz)];
  const { cx,cz,rot }=hall;
  if(hall.plan==='oculus') return [-.5,.5].flatMap(x=>[-.5,.5].map(z=>basin(cx+x,cz+z)));
  return [-1,0,1].map(i=>basin(cx-rot*i,cz+(1-rot)*i));
}

// Four independent elbows share a single inaccessible slice of sky. The
// throat on the outside is tied to the real opening; the inner one always
// emerges on the opposite side. Nothing at eye level sees straight through.
function sluice(m,ports,inset,H,y,dice) {
  const {rotate, panel, slab, face, box}=m;
  const core=4.2, z=-9, w=snap(1.6+dice(91)*.6), Z=z+w;
  const low=snap(2.4+dice(92)*.55), dark=dice(93)<.45 ? mosaic : wall;
  for(let side=0;side<4;side++) rotate(side,()=>{
    const {center,width,rise}=ports[side];
    const sign=Math.sign(center)||1, a=center-width/2, b=center+width/2;
    const x=sign*Math.min(5.2,Math.max(2.2,Math.abs(center)))-w/2, X=x+w;
    const u=-sign*2.6-w/2, U=u+w;
    const l=Math.min(x,u), r=Math.max(X,U), h=Math.max(low,rise);
    // Splayed jambs narrow down to a single file at the first corner.
    panel(a,-inset,x,z,y,h,wall,-1); panel(b,-inset,X,z,y,h);
    face([a,h,-inset],[b,h,-inset],[X,h,z],[x,h,z],[0,-1,0],soffit);
    panel(x,z,X,z,low,h,china,-1);
    panel(sign>0?l:X,z,sign>0?x:r,z,y,low,dark);
    panel(sign>0?U:l,Z,sign>0?r:u,Z,y,low,wall,-1);
    panel(l,z,l,Z,y,low,wall,-1); panel(r,z,r,Z,y,low,wall);
    // One thin slit over the turn, with a reveal deep enough to shade it.
    const f=x+.5*w-.23, g=f+.46;
    slab(l,z,f,Z,low,soffit,-1); slab(g,z,r,Z,low,soffit,-1);
    panel(f,z,f,Z,low,low+.9,china,-1); panel(g,z,g,Z,low,low+.9,china);
    panel(f,z,g,z,low,low+.9,china); panel(f,Z,g,Z,low,low+.9,china,-1);
    panel(u,Z,u,-core,y,low,wall,-1); panel(U,Z,U,-core,y,low,wall);
    slab(u,Z,U,-core,low,soffit,-1);
    panel(-core,-core,u,-core,y,H); panel(U,-core,core,-core,y,H);
    panel(u,-core,U,-core,low,H,china);
    // A stranded flight high in the light shaft, with no first tread.
    for(let i=0;i<6;i++) {
      const top=4.2+.4*(side*6+i);
      box(-3.9+i,-core,-2.9+i,-core+1.6,top-.36,top,china);
    }
  });
}

// What looks like a single arched passage from its large end comes apart
// into a fan of isolated ribs on the return journey. Each one shrinks and
// leans away from the previous axis, leaving the water continuous below.
function iris(m, y, air, sign) {
  const {box,face}=m;
  const count=7+Math.round(air.heat*5), segments=40, spring=2.16;
  for(let i=0;i<count;i++) {
    const u=i/(count-1), z=9.6-u*19.2, Z=z+.53, x=sign*u*(2+3.4*air.tide);
    const r=1.36+8.45*(1-u)**1.56, R=r+.44;
    const p=(a,d,k)=>[x+d*cos(a),spring+d*sin(a),k];
    for(let j=0;j<segments;j++) {
      const a=j*PI/segments, b=(j+1)*PI/segments, t=(a+b)*.5;
      for(const d of [r,R]) {
        const s=d===r?-1:1;
        face(p(a,d,z),p(b,d,z),p(b,d,Z),p(a,d,Z),[s*cos(t),s*sin(t),0],china,d*a,true);
      }
      for(const k of [z,Z]) face(p(a,r,k),p(b,r,k),p(b,R,k),p(a,R,k),[0,0,k===z?-1:1],wall);
    }
    for(const a of [x-R,x+r]) box(a,z,a+.44,Z,y,spring,china);
  }
}

const plans = ['forest','blades','arcade','wells','rings','spillway','pier','screens','sluice','nave','islands','reservoir'];
function candidate(ix,iz) {
  const r=Math.hypot(ix,iz);
  if(!r) return 'eye';
  if(r===1) return ix ? (ix<0?'blades':'rings') : iz<0?'arcade':'forest';
  if(Math.abs(ix)===1 && Math.abs(iz)===1) return ix<0 ? (iz<0?'nave':'rings') : (iz<0?'wells':'reservoir');
  if((!ix && iz===-2) || (ix===2 && !iz)) return 'sluice';
  const n=seed(ix,iz,31);
  if((!ix && iz===-4) || (r>4 && unit(ix,iz,260)<.13)) return 'iris';
  if(r>3 && unit(ix,iz,259)<.47) return plans[8+n%4];
  return plans[n%plans.length];
}
// Even sites own their choices. Odd sites can choose a contrasting neighbour
// without recursion, order dependence or remembering where the player went.
function planAt(ix,iz) {
  const choice=candidate(ix,iz);
  if(!((ix+iz)&1) || Math.hypot(ix,iz)===1) return choice;
  const near=[candidate(ix-1,iz),candidate(ix+1,iz),candidate(ix,iz-1),candidate(ix,iz+1)];
  if(!near.includes(choice)) return choice;
  const pool=plans.filter(p=>!near.includes(p));
  return pool[seed(ix,iz,660)%pool.length];
}
export function basin(ix,iz) {
  const m = masonry(), { box, pier, arch, rotate, slab, panel, arc, ring, ladder } = m;
  const hall = concourse(ix,iz);
  const home = !ix && !iz, air = hall ? climate(hall.cx,hall.cz) : climate(ix,iz), dice = i => unit(ix,iz,i+171);
  const r = Math.hypot(ix,iz);
  const plan=hall?.plan ?? planAt(ix,iz);
  const ports = Array.from({length:4},(_,i)=>opening(ix,iz,i));
  const height = plan==='sluice' ? 14.4+6*dice(22) : plan==='iris' ? 14+6*air.tide : plan === 'blades' ? 3.3 : plan === 'wells' ? 21 : plan==='reservoir'? 17 : plan==='nave'? 10 : 4.5+air.tide*9+dice(5)*3;
  // The vault, the stranded flight and the upper landings impose a
  // minimum height, even at the most compressed part of a district.
  const minimum={sluice:14.4,iris:13,nave:7.6,reservoir:9,spillway:6.2,wells:6.2,rings:6.2,
    pier:4.6,forest:4.6,screens:4.8,blades:3.3}[plan] ?? 3.6;
  const headroom=Math.max(...ports.map(p=>p.rise))+.34;
  const H = hall ? hall.H : home ? 7.4 : Math.max(minimum,headroom,snap(Math.min(22,height*(1+.62*air.swell))));
  const y = hall ? -.4 : home ? -.68 : plan==='iris' ? -.6 : air.tide < .24 ? .14 : snap(-.19-air.tide*.75);
  const D = hall ? 2.2 : home ? 1.6 : 1.6+dice(12)*1.55;
  const aperture = plan==='oculus' ? 'sky' : hall ? (hall.kind===0 || hall.kind===3 ? (hall.slot ? 'slits' : 'sky') : hall.kind===1 ? 'comb' : 'sky') :
    home ? 'eye' : plan==='sluice' ? 'shaft' : plan==='iris' ? (air.dusk>.5?'slits':'comb') : air.dusk > .73 && dice(11) < .7 ? 'night' :
    plan==='nave' ? 'slits' : plan==='reservoir' ? 'comb' : plan === 'rings' ? 'well' : plan === 'arcade' ? 'sky' : plan === 'blades' ? 'comb' :
    ['slits','eye','comb','well','sky'][Math.floor(dice(2)*5)];
  const sign = dice(4) < .5 ? 1 : -1;
  const rot = hall ? hall.rot : home || r===1 || (!ix && iz===-4) ? 0 : Math.floor(dice(6)*4);
  const inset = 15-D;
  if(plan==='oculus') rotate(rot,()=>slab(-15,-15,inset,inset,y));
  else slab(-inset,-inset,inset,inset,y);
  vestibules(m,ports,plan==='sluice' ? 5 : H,y,D);
  if(plan==='sluice') sluice(m,ports,inset,H,y,dice);
  rotate(rot, () => {
    if(plan==='oculus') return rotunda(m,H,y,air);
    if(plan!=='sluice' && aperture!=='night') roof(m,H,aperture,hall ? 0 : home ? -2.85 : sign*dice(13)*3,air.swell);
    if (hall) longBath(m,hall,y);
    if (home) firstBath(m,H,y);
    if (plan==='iris') iris(m,y,air,sign);
    if (plan === 'nave') {
      // A low, half-buried vault opens to a crescent of daylight at either end.
      const r=4.8, h=2.05;
      for(let i=0;i<36;i++) {
        const t=i*PI/36, s=(i+1)*PI/36;
        const p=(a,z,dr=0)=>[(r+dr)*cos(a),h+(r+dr)*sin(a),z];
        m.face(p(t,-10),p(s,-10),p(s,10),p(t,10),[-cos(t),-sin(t),0],china,i*PI*r/36,true);
        m.face(p(t,-10,.4),p(s,-10,.4),p(s,10,.4),p(t,10,.4),[cos(t),sin(t),0],china);
        for(const z of [-10,10]) m.face(p(t,z),p(s,z),p(s,z,.4),p(t,z,.4),[0,0,z],wall);
      }
      for(const x of [-5,5]) for(const z of [-8,-3,2,7]) box(x-.2,z-2,x+.2,z+2,y,h,mosaic);
      for(const x of [-9,9]) for(const z of [-8,-4,0,4,8]) pier(x,z,.63,y,H);
    }
    if (plan === 'islands') {
      // A flooded amphitheatre, its seating sliced by crossing aisles.
      for(let i=0;i<8;i++) for(let j=0;j<4;j++) {
        const radius=4.3+i*.88, a=j*PI*.5+.17, b=a+PI*.5-.34;
        const top=.1+i*.18;
        arc(0,0,radius,y,top,china,-1,a,b,14);
        arc(0,0,radius+.88,y,top,china,1,a,b,14);
        ring(0,0,radius,radius+.88,top,paving,1,a,b,14);
        for(const t of [a,b]) panel(radius*cos(t),radius*sin(t),(radius+.88)*cos(t),(radius+.88)*sin(t),y,top,china,t===a?-1:1);
      }
    }
    if (plan === 'reservoir') {
      // Very little reaches floor level. A suspended rectangular maze
      // compresses to within a hand's breadth of the listener.
      for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) {
        const x=i*4.62,z=j*4.62;
        if(i===0 && j===0) continue;
        const low=dice(200+i*5+j), h=low<.16 ? y : 2.12+.6*(H-2)*low**4;
        box(x-1.94,z-1.94,x+1.94,z+1.94,h,H-2,low<.16?mosaic:lime);
      }
    }
    if (plan === 'forest' || plan === 'pier') {
      const forest=plan==='forest';
      const rows=Math.max(2,(forest?5:3)-Math.round(air.swell*2));
      const spacing=(forest?18.4:16)/(rows-1);
      const size=Math.min(.42+dice(9)*.96,spacing*.3);
      for (let i=0;i<rows;i++) {
        const x=(i-(rows-1)/2)*spacing;
        for(let j=-2;j<=2;j++) {
          if (dice(i*7+j+45) < .18) continue;
          if (plan==='pier') box(x-size,j*4.4-size,x+size,j*4.4+size,y,H);
          else pier(x,j*4.6,size,y,H,dice(14)<.3?mosaic:wall);
        }
        if (plan==='pier' || i%2===0) box(x-size-.04,-inset,x+size+.04,inset,3.3,4.4,china);
      }
      if(y<0) box(-6,-inset,-3.3,inset,y,.16,china);
    }
    if (plan === 'arcade') {
      const h = Math.min(5.8,H-.35);
      for(let k=-1;k<=1;k++) {
        const z=k*7 - .7, offset = k === 0 ? 0 : sign*1.3;
        for(let i=-1;i<=1;i++) arch(i*6+offset,z,z+1.4,2.35,h,H,y,true,false);
        for(let i=-2;i<2;i++) box(i*6+2.35+offset,z,i*6+3.65+offset,z+1.4,y,H);
      }
      if(y<0) {
        box(-inset,2,inset,4.6,y,.11,china);
        ladder(-2.5,2,y);
      }
    }
    if(plan === 'blades' || plan === 'screens') {
      const n = (plan==='blades' ? 6 : 4)-Math.round(air.swell*2);
      for(let i=0;i<n;i++) {
        const x = (i-(n-1)/2)*20/n, end=(i%2?1:-1)*sign;
        const z = end*Math.min(inset-7.1,2.2+dice(i+3)*4);
        const h = i%3===1 ? H : 2.24+dice(i+14)*.85;
        box(x-.5,z-6,x+.5,z+6,y,h,i%3===2?mosaic:wall);
        if(h<H-.85) box(x-.5,z-6,x+.5,z+6,h+.82,H,lime);
      }
      if (n===4) box(-inset,-2,inset,2,3.6,4.55,china);
    }
    if (plan === 'rings') {
      for(let j=0;j<2;j++) {
        const radius = j ? 9.9 : 5, h = j ? H : 3.8;
        for(let k=0;k<3;k++) {
          const a=k*2*PI/3+j*.89+sign*.33,b=a+(j?1.62:1.28);
          arc(0,0,radius,y,h,wall,-1,a,b,24);
          arc(0,0,radius+.7,y,h,wall,1,a,b,24);
          ring(0,0,radius,radius+.7,h,china,1,a,b,24);
          for(const t of [a,b]) panel(radius*cos(t),radius*sin(t),(radius+.7)*cos(t),(radius+.7)*sin(t),y,h,china,t===a?-1:1);
        }
      }
      for(let i=0;i<5;i++) pier(0,0,3.7-i*.44,y,.22+.16*i,china);
    }
    if(plan === 'spillway' || plan === 'wells') {
      // Walkable stairs above water. The landing is also a low underpass.
      const top = 3.35, n = Math.ceil((top-y)/.18), offset = sign*2;
      const x = offset-2.6, X = offset+2.6;
      for(let i=0;i<n;i++) {
        const z = 10.6-i*.47, h = y+(top-y)*(i+1)/n;
        box(x,z-.47,X,z,y,h,china);
        for(const a of [x,X-.2]) box(a,z-.47,a+.2,z,h,h+.48,china);
      }
      box(x,-8.6,X,10.6-n*.47,top-.42,top,china);
      box(x,-8.6,X,-7.8,y,top-.42);
      for(const a of [x,X-.2]) box(a,-8.6,a+.2,10.6-n*.47,top,top+.48,china);
      box(x+.2,-8.6,X-.2,-8.4,top,top+.48,china);
      for(const k of [-8,8]) {
        for(let j=-1;j<2;j++) pier(k,j*7,1.28,y,H);
        for(let h=4.8;h<H;h+=4) box(k-2.2,-inset,k+2.2,inset,h,h+.65,lime);
      }
    }
    if(aperture==='night') roof(m,H,aperture,0,air.swell);
  });
  return { ix, iz, faces:m.faces, floors:m.floors, barriers:m.barriers, H, y, aperture, plan, air, ports };
}

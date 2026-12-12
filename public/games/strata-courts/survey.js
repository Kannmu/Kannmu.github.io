import { at, seedWord, unit } from './world-native-hash.js';

// All horizontal coordinates are local to the survey origin. Heights are in
// integral risers until a visible face is emitted. No traversal-order RNG.
export const PITCH = 23, RISE = 0.16, LEVEL = 24;
const TAU = 2 * Math.PI, fract = x => x - Math.floor(x);
const mix = (x,y,t) => x + t*(y-x);
const lerp = (p,q,t) => [mix(p[0],q[0],t),mix(p[1],q[1],t)];
const len = ([x,z]) => Math.hypot(x,z);
const sub = (p,q) => [p[0]-q[0],p[1]-q[1]];
const dot = (p,q) => p[0]*q[0]+p[1]*q[1];
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
const first = (a,b) => a.j < b.j || (a.j === b.j && a.i < b.i);
// Avoid losing the low phase bits in a large product. Geometry itself never
// enters absolute float32 coordinates, even many billions of plots away.
function phase(n,k) {
  const hi = Math.floor(n / 65536);
  return fract(hi * fract(65536*k)) + fract((n - hi*65536)*k);
}

export function survey(seed, oi = 0, oj = 0) {
  const key = seedWord(seed), cells = new Map();
  const phi = Array.from({length: 24}, (_,n) => unit(at(key,0,n,0)));
  function site(i,j) {
    const name = `${i}/${j}`;
    if (cells.has(name)) return cells.get(name);
    const random = (s,h=0) => unit(at(key,i,h,j,s));
    const wave = (x,z,n,h=0) => Math.sin(TAU * (phase(i,x*Math.sqrt(17)/4) + phase(j,z*Math.sqrt(23)/5) + phi[n] + h*phi[n+1]));
    // Incommensurate ridges, with the fastest component below plot frequency.
    // A small nonzero grade lets the survey extend vertically without stacking
    // copies of one floor. Quantisation makes contours into real terraces.
    const contour = Math.SQRT2*i/14 - Math.sqrt(3)*j/21 + .81*wave(.042391,.029731,0)
      + .55*wave(-.062341,.041431,2) + .27*wave(.10231,.08793,4);
    // A second, finer contour creates local terraces between the large ones.
    const height = Math.round(contour)*LEVEL + Math.round(3*wave(.08127,-.10839,22));
    const pos = (offset,a,b,n) => PITCH*(offset + .35*(random(n)-.5) + .17*wave(a,b,n));
    const p = [pos(i-oi,.20943,-.11077,6),pos(j-oj,.09171,.23429,8)];
    const density = h => .44*wave(.13431,.05317,10,h) + .29*wave(.04613,-.08127,12,h)
      + .27*wave(.17311,-.22591,14,h);
    const cell = {i,j,name,p,height,density,random,scale:wave(.07741,.07217,16),
      depth:.5+.5*wave(.11511,-.09579,18), mass:.5+.5*wave(.05711,.13441,20)};
    cells.set(name,cell);
    return cell;
  }
  const datum = site(oi,oj).height;

  // Intersect each perpendicular bisector with all the other half spaces.
  // A site has an offset <= .345 pitch in each axis. The covering radius
  // is <= sqrt(2)*.845 pitch, so neighbours at index distance >= 4 cannot meet.
  function polygon(a) {
    const near = [];
    for (let j=a.j-3;j<=a.j+3;j++) for (let i=a.i-3;i<=a.i+3;i++) {
      if (i===a.i && j===a.j) continue;
      const b=site(i,j), d=sub(b.p,a.p), r=len(d);
      if (r < 2.4*PITCH) near.push({b,d,r});
    }
    const edges=[];
    for (const {b,d,r} of near) {
      const u = [-d[1]/r,d[0]/r];
      let lo=-Infinity, hi=Infinity;
      for (const c of near) {
        if (c.b===b) continue;
        const slope = dot(c.d,u), rem = .5*(dot(c.d,c.d)-dot(c.d,d));
        if (slope>0) hi=Math.min(hi,rem/slope);
        else if (slope<0) lo=Math.max(lo,rem/slope);
        else if (rem<0) hi=-Infinity;
        if (hi<=lo) break;
      }
      if (hi-lo<1e-6) continue;
      const edgePoint = t => [a.p[0]+d[0]*.5+t*u[0],a.p[1]+d[1]*.5+t*u[1]];
      edges.push({a,b,left:edgePoint(lo),right:edgePoint(hi),width:hi-lo,span:r/2,angle:Math.atan2(d[1],d[0])});
    }
    edges.sort((a,b) => a.angle-b.angle);
    for (let k=0;k<edges.length;k++) edges[k].right=edges[(k+1)%edges.length].left;
    return edges;
  }

  function partition(edge) {
    const {a,b,width,span}=edge;
    const forward=first(a,b), [l,r]=forward?[a,b]:[b,a];
    const rand = (n,h=0) => unit(at(key,l.i,h,l.j, (r.i-l.i+4)*8192+(r.j-l.j+4)*256+n));
    const pressure=(a.density(0)+b.density(0))*.5;
    const mass=(l.mass+r.mass)*.5, scale=(l.scale+r.scale)*.5;
    // One subdivision for both incident cells. Struts are the intervals
    // between cuts. Their spacing is a local wavelength, not a kit index.
    const pitch= Math.exp(1.85+.72*scale+.85*(rand(1)-.5));
    const count=width<2 ? 0 : Math.max(1,Math.min(Math.floor(width/2.55),Math.round(width/pitch)));
    const bay=width/Math.max(1,count);
    const ratio = clamp(.09+.29*mass+.16*pressure+.4*(rand(2)-.5),.06,.64);
    const gaps = [];
    const join = Math.round((l.height+r.height)*.5);
    const open = rand(6)<.23-.26*pressure-.13*scale;
    const stories = Math.max(1,Math.round(1.45+pressure*2.8+mass*2.25+3.8*(rand(7)-.5)));
    const base = Math.max(l.height,r.height);
    // Each course is the integral of one shared vertical spacing field.
    // Match deck elevations and apertures even across a change of grade.
    const courses=[];
    let bottom=base;
    for(let h=0;h<stories;h++) {
      const density=.5*(l.density(h)+r.density(h));
      const thickness=Math.round(2+7*mass+rand(101,h)*3);
      const dilation=.37*scale-.32*density+.52*(rand(100,h)-.5);
      const clearance=Math.max(14,Math.round(19*Math.exp(dilation)));
      const cap=bottom+clearance,top=cap+thickness;
      courses.push({bottom,cap,top,density});
      bottom=top;
    }
    const recess = Math.min(.19,Math.min(2.3,.32+rand(8)**2*1.9+.35*mass)/span);
    const cuts=[];
    const primary=Math.floor(rand(9)*count);
    for(let k=0;k<count;k++) {
      const gap = clamp(1-ratio+.22*(rand(10+k)-.5),Math.min(.86,1.85/bay),.92);
      const skew = .64*(1-gap)*(rand(34+k)-.5);
      const start = (k+.5+skew-gap/2)/count, end=start+gap/count;
      cuts.push({t0:cuts.at(-1)?.t1??0,t1:start,pier:true,k},{t0:start,t1:end,pier:false,k});
    }
    cuts.push({t0:cuts.at(-1)?.t1??0,t1:1,pier:true,k:count});
    for(const cut of cuts) {
      const {pier,k}=cut;
      const gate=k===primary || rand(60+k)>.13+.25*pressure;
      const blocks=[];
      if (!open) {
        for(let h=0;h<stories;h++) {
          const {bottom,cap,top,density}=courses[h];
          const closed = h===0 ? !gate : rand(102+k,h)<.24+.37*density;
          if(pier || closed) blocks.push([h===0 ? join:bottom,top]);
          else if(h===stories-1 && rand(144,h)<.3) break;
          else blocks.push([cap,top]);
        }
      }
      gaps.push({...cut,blocks,open,join,base,recess,span,rand});
    }
    if (!forward) return gaps.reverse().map(c=>({...c,t0:1-c.t1,t1:1-c.t0}));
    return gaps;
  }

  // Each angular interval carries a piecewise constant vertical section.
  // Steps, terraces, decks, walls and cut-throughs all reduce to unions of
  // vertical intervals. Faces are the boundary of that union.
  function section(a,c) {
    const solids=[], {join,span,recess,rand}=c;
    const add=(r,s,y,t)=>{ if(s>r+1e-6 && t>y) solids.push({r,s,y,t}); };
    const floor=a.height, steps=Math.abs(join-floor);
    const run= Math.min(.76,steps*(.30+.15*rand(158))/span);
    const end=1-recess;
    const start = Math.max(.19,end-run);
    add(0,steps?start:1,-Infinity,floor);
    for(let k=0;k<steps;k++) add(mix(start,end,k/steps),k+1===steps?1:mix(start,end,(k+1)/steps),-Infinity,floor+(k+1)*Math.sign(join-floor));
    for(const [y,t] of c.blocks) add(end,1,y,t);
    // An edge can extend one or more of its courses back into the cell.
    // The same correlated field controls solid angle, span and aperture.
    if (!c.open) {
      const count=Math.min(c.blocks.length,1+Math.floor(3*a.mass));
      for(let k=0;k<count;k++) {
        const h=c.blocks[k][1];
        const d = a.density(k+1)*.45+.32*(a.depth-.5)+.68*(rand(161,k)-.5);
        const extent = clamp(.26+d+.22*a.scale,0,1);
        if (extent*span<.65) continue;
        const inner = Math.max(0,end-extent);
        const slab = 2+Math.round(3*a.mass);
        add(inner,end,h-slab,h);
        if (c.pier && inner>.33 && end-inner>.22 && rand(194,k)<.72) {
          add(inner,inner+Math.min(.14,.92/span),Math.min(floor,join),h);
        }
      }
    }
    const points=[...new Set(solids.flatMap(s=>[s.r,s.s]))].sort((x,y)=>x-y);
    solids.sort((x,y)=>x.y-y.y);
    const result=[];
    for(let i=1;i<points.length;i++) {
      const from=points[i-1], to=points[i];
      if (to-from<1e-7) continue;
      const ys=[];
      for(const {r,s,y,t} of solids) if(r<=from && s>=to) {
        if(ys.length && ys.at(-1)>=y) ys[ys.length-1]=Math.max(ys.at(-1),t);
        else ys.push(y,t);
      }
      const prev=result.at(-1);
      if (prev && prev.ys.length===ys.length && prev.ys.every((v,j)=>v===ys[j])) prev.to=to;
      else result.push({from,to,ys});
    }
    return result;
  }

  // In each fan use projective coordinates P-C = r (L-C) + s (R-L).
  // A section is the intersection of 0<=s<=r, r0<=r<=r1 and disjoint y intervals.
  function field(a) {
    if(a.field) return a.field;
    const fans=[];
    for(const edge of polygon(a)) {
      for(const c of partition(edge)) {
        const left=lerp(edge.left,edge.right,c.t0),right=lerp(edge.left,edge.right,c.t1);
        const d=sub(left,a.p), u=sub(right,left), det=d[0]*u[1]-d[1]*u[0];
        const lines=section(a,c);
        fans.push({left,right,lines,other:section(edge.b,c).at(-1).ys,
          rx:u[1]/det,rz:-u[0]/det,sx:-d[1]/det,sz:d[0]/det,
          sl:len(d)/det,sr:len(sub(right,a.p))/det});
      }
    }
    return a.field=fans;
  }

  function column(x,z) {
    let best=Infinity,cell;
    const ci=oi+Math.round(x/PITCH),cj=oj+Math.round(z/PITCH);
    for(let j=cj-2;j<=cj+2;j++) for(let i=ci-2;i<=ci+2;i++) {
      const a=site(i,j), dx=x-a.p[0], dz=z-a.p[1], d=dx*dx+dz*dz;
      if(d<best){cell=a;best=d;}
    }
    const dx=x-cell.p[0], dz=z-cell.p[1];
    for(const f of field(cell)) {
      const r=dx*f.rx+dz*f.rz, s=dx*f.sx+dz*f.sz;
      if(s < -1e-8 || s>r+1e-8) continue;
      for(const l of f.lines) if(r<=l.to+1e-8) return l.ys;
    }
    throw Error('Uncovered bisector');
  }

  // Exact support interval of a horizontal disk clipped by an angular fan.
  // A linear form has its extrema at the two poles, on a clipping ray or
  // at the apex. This includes thin piers between any two contact samples.
  function footprint(x,z,radius,visit) {
    const ci=oi+Math.round(x/PITCH),cj=oj+Math.round(z/PITCH);
    const reach=1.196*PITCH+radius;
    for(let j=cj-2;j<=cj+2;j++) for(let i=ci-2;i<=ci+2;i++) {
      const a=site(i,j), dx=x-a.p[0], dz=z-a.p[1];
      const d2=dx*dx+dz*dz;
      if(d2>reach*reach) continue;
      for(const f of field(a)) {
        const {rx,rz,sx,sz}=f;
        const r=dx*rx+dz*rz, s=dx*sx+dz*sz;
        const g=Math.sqrt(rx*rx+rz*rz), dr=radius*g;
        if(r-dr>1 || r+dr<0 || s < -radius*f.sl || s-r>radius*f.sr) continue;
        const ds=radius*(sx*rx+sz*rz)/g;
        let lo=Infinity,hi=-Infinity;
        function include(t) {lo=Math.min(lo,t);hi=Math.max(hi,t);}
        if(d2<=radius*radius) include(0);
        if(s+ds>=0 && s+ds<=r+dr) include(r+dr);
        if(s-ds>=0 && s-ds<=r-dr) include(r-dr);
        function clip(p) {
          const ex=p[0]-a.p[0],ez=p[1]-a.p[1],w=ex*ex+ez*ez;
          const cross=ex*dz-ez*dx, disc=w*radius*radius-cross*cross;
          if(disc<=0) return;
          const dot=dx*ex+dz*ez, h=Math.sqrt(disc);
          if(dot+h<0) return;
          include(Math.max(0,(dot-h)/w));include((dot+h)/w);
        }
        clip(f.left);clip(f.right);
        for(const l of f.lines) if(l.from<=hi && l.to>=lo) visit(l.ys);
      }
    }
  }

  // Extract the boundary of the union for integration. A chart stores one
  // plane with four linear inequalities, including the degenerate triangular
  // case. It has no vertex list, triangulation, or adjacency at runtime.
  function build(i,j) {
    const a=site(i,j), out=[], fans=field(a);
    const level = y => (y-datum)*RISE;
    const rows=new Map();
    let strip=[];
    function wall(p,q,lo,hi) {
      if(hi<=lo || len(sub(q,p))<1e-6) return;
      out.push(p[0],level(lo),p[1],1,q[0]-p[0],0,q[1]-p[1],0,0,(hi-lo)*RISE,0,0);
    }
    function diff(p,q,one,two,emit) {
      for(let k=0;k<one.length;k+=2) {
        let low=one[k], high=one[k+1];
        for(let m=0;m<two.length && low<high;m+=2) {
          if (two[m+1]<=low) continue;
          if (two[m]>=high) break;
          if (low<two[m]) emit(p,q,low,two[m]);
          low=Math.max(low,two[m+1]);
        }
        if (high>low) emit(p,q,low,high);
      }
    }
    function append(id,p,q,emit) {
      const old=rows.get(id);
      if(old && len(sub(old.q,p))<1e-6) old.q=q;
      else {
        const row={p,q,emit};rows.set(id,row);strip.push(row);
      }
    }
    function flush() {
      for(const {p,q,emit} of strip) emit(p,q);
      strip=[];rows.clear();
    }
    for (const {left,right,lines,other} of fans) {
      const prior=strip.at(-1);
      if(prior) {
        const d=sub(right,left), e=sub(prior.q,prior.p);
        if(Math.abs(d[0]*e[1]-d[1]*e[0])>1e-9*len(d)*len(e) || dot(d,e)<=0) flush();
      }
      const spans=new Map();
      for(let k=0;k<lines.length;k++) {
        const {from,to,ys}=lines[k],next=lines[k+1]?.ys??other;
        for(let m=1;m<ys.length;m++) {
          const y=ys[m],up=m%2, id=`${y}/${up}`;
          const row=spans.get(id);
          if(row?.to===from) row.to=to;
          else {
            if(row) flat(row);
            spans.set(id,{from,to,y,up});
          }
        }
        const vertical=rev=>(p,q,lo,hi)=>append(`w${lo}/${hi}/${to}/${rev}`,p,q,(l,r)=> {
          const u=lerp(a.p,l,to),v=lerp(a.p,r,to);
          if(rev) wall(v,u,lo,hi); else wall(u,v,lo,hi);
        });
        diff(left,right,ys,next,vertical(true));
        if(k+1<lines.length) diff(left,right,next,ys,vertical(false));
      }
      function flat({from,to,y,up}) {
        append(`h${from}/${to}/${y}/${up}`,left,right,(l,r)=> {
          const start=lerp(a.p,up?r:l,to),end=lerp(a.p,up?l:r,to);
          const b=lerp(start,a.p,1-from/to);
          out.push(start[0],level(y),start[1],from/to,end[0]-start[0],0,end[1]-start[1],0,b[0]-start[0],0,b[1]-start[1],0);
        });
      }
      for(const row of spans.values()) flat(row);
    }
    flush();
    for(let n=0;n<fans.length;n++) {
      const prev=fans[(n+fans.length-1)%fans.length].lines,{left,lines}=fans[n];
      let k=0,m=0;
      while(k<prev.length && m<lines.length) {
        const l=prev[k], r=lines[m];
        const p=lerp(a.p,left,Math.max(l.from,r.from)), q=lerp(a.p,left,Math.min(l.to,r.to));
        diff(p,q,l.ys,r.ys,wall);
        diff(q,p,r.ys,l.ys,wall);
        if(l.to<=r.to) k++;
        if(r.to<=l.to) m++;
      }
    }
    return new Float64Array(out);
  }
  return {site,polygon,partition,field,column,footprint,build,datum};
}

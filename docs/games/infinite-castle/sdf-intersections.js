// An oriented slab interval is exact even when the ray travels along a floor.
// Bounded repeats share Y/Z slabs, so only the first intersected X slat matters.
import {CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE, TREAD_HALF, TREAD_RISE, TREAD_RUN, RIDGE_HALF, RIDGE_RISE} from './sdf-joinery.js';
import {ROOF, TURNED, EAVE, DIFFERENCE, operandCount, primitiveKind} from './sdf-kernel.js';

// GPU metadata only: general CSG needs the signed evaluator rather than
// interval subtraction. Keep the CPU primitives and their flag ABI intact.
const IMPLICIT_CSG = 1 << 18;
export function packIntersectionPrimitives(parts) {
  const packed = Float32Array.from(parts.flat());
  for (let i = 0; i < parts.length;) {
    const n = operandCount(parts[i]);
    for (let j = 1; j <= n; j++) {
      const part = parts[i + j], kind = primitiveKind(part);
      const sharp = kind === 0 && part[17] === 0 && part[18] === 0;
      if (!(part[3] & DIFFERENCE) || !(sharp || kind === HANDRAIL || kind === GABLE)) {
        packed[i * 20 + 3] |= IMPLICIT_CSG;
        break;
      }
    }
    i += n + 1;
  }
  return packed;
}

export const intersections=`
fn reciprocal(d:vec3f)->vec3f {
  return select(vec3f(-1.),vec3f(1.),d>=vec3f(0.))/max(abs(d),vec3f(1e-20));
}
fn interval(origin:vec3f,inv:vec3f,lo:vec3f,hi:vec3f)->vec2f {
  let a=(lo-origin)*inv;let b=(hi-origin)*inv;
  let near=min(a,b);let far=max(a,b);
  // A stationary axis on either slab face must be unbounded, not end at t=0.
  let stationary=abs(inv)>vec3f(1e19);
  let entry=select(near,vec3f(-1e20),select(vec3<bool>(false),near==vec3f(0.),stationary));
  let exit=select(far,vec3f(1e20),select(vec3<bool>(false),far==vec3f(0.),stationary));
  return vec2f(max(entry.x,max(entry.y,entry.z)),min(exit.x,min(exit.y,exit.z)));
}
fn surfaceT(s:vec2f,start:f32,end:f32)->f32 {
  if(s.y<max(start,s.x)||s.x<start-.00001){return end;}
  return min(end,max(start,s.x));
}
fn band(o:f32,d:f32,half:f32)->vec2f {
  if(abs(d)<1e-20){if(abs(o)>half){return vec2f(1e20,-1e20);}return vec2f(-1e20,1e20);}
  let a=(-half-o)/d;let b=(half-o)/d;return vec2f(min(a,b),max(a,b));
}
fn clipSpan(a:vec2f,b:vec2f)->vec2f{return vec2f(max(a.x,b.x),min(a.y,b.y));}
fn below(o:f32,d:f32,limit:f32)->vec2f {
  if(abs(d)<1e-20){if(o>limit){return vec2f(1e20,-1e20);}return vec2f(-1e20,1e20);}
  let t=(limit-o)/d;
  return select(vec2f(t,1e20),vec2f(-1e20,t),d>0.);
}
fn frameHit(a:Prim,o:vec3f,d:vec3f,inv:vec3f,start:f32,end:f32)->f32 {
  let half=vec3f(a.x.w,a.y.w,a.z.w);let s=interval(o,inv,-half,half);
  if(s.y<max(s.x,start)||s.x>end){return end;}
  if(a.x.w>a.m.z+a.m.w+.00001){
    var bars:array<vec2f,4>;
    var first=end;var reach=-1e20;
    for(var i=0u;i<4u;i++){
      let ax=(i/2u)*2u;let c=select(-a.m.z,a.m.z,(i&1u)!=0u);
      let bar=clipSpan(s,band(o[ax]-c,d[ax],a.m.w));bars[i]=bar;
      if(bar.y<max(start,bar.x)){continue;}
      if(bar.x<start-.00001){reach=max(reach,bar.y);}else{first=min(first,max(start,bar.x));}
    }
    if(reach<start){return first;}
    // An inside origin sees neither an exit nor a buried bar entry. A bar
    // beyond the eye's connected interval can still present a front face.
    for(var j=0;j<3;j++){for(var i=0;i<4;i++){if(bars[i].x<=reach){reach=max(reach,bars[i].y);}}}
    first=end;for(var i=0;i<4;i++){if(bars[i].x>reach){first=min(first,surfaceT(bars[i],start,end));}}return first;
  }
  // Flush-ended frame: outer deck interval minus the square through-well.
  let radius=a.m.z-a.m.w;let inner=clipSpan(band(o.x,d.x,radius),band(o.z,d.z,radius));
  if(inner.x>=inner.y){return surfaceT(s,start,end);}
  return min(surfaceT(vec2f(s.x,min(s.y,inner.x)),start,end),surfaceT(vec2f(max(s.x,inner.y),s.y),start,end));
}
// On each interval between crossings of the shrunken box faces, squared
// distance to its core is a quadratic. This resolves rounded edges even at
// grazing incidence, where eight uniform sphere-tracing steps can leave holes.
fn roundedHit(o:vec3f,d:vec3f,inv:vec3f,h:vec3f,r:f32,start:f32,end:f32,span:vec2f)->f32 {
  if(r==0.){return surfaceT(span,start,end);}
  var t=max(start,span.x);let last=min(span.y,end);if(last<t){return end;}
  let core=h-r;var p=o+d*t;let delta=max(abs(p)-core,vec3f(0.));let init=length(delta)-r;
  if(init<-.00001){return end;}if(init<=.00001&&dot(delta*sign(p),d)<=0.){return t;}
  let neg=(-core-o)*inv;let pos=(core-o)*inv;
  for(var piece=0;piece<7;piece++){
    let c=min(select(vec3f(last),neg,(neg>vec3f(t))&(d!=vec3f(0.))),select(vec3f(last),pos,(pos>vec3f(t))&(d!=vec3f(0.))));
    let next=min(last,min(c.x,min(c.y,c.z)));let mid=o+d*((t+next)*.5);
    let outside=abs(mid)>core;let v=select(vec3f(0.),d,outside);let e=select(vec3f(0.),p-sign(mid)*core,outside);
    let aa=dot(v,v);let b=dot(e,v);let cc=dot(e,e)-r*r;let disc=b*b-aa*cc;
    if(b<0.&&disc>=0.){let s=cc/(-b+sqrt(disc));if(s>=-.00001&&t+s<=next+.00001){return min(end,t+max(0.,s));}}
    if(next>=last){break;}t=next;p=o+d*t;
  }return end;
}
fn boxSweep(a:Prim,o:vec3f,d:vec3f,inv:vec3f,start:f32,end:f32,flight:bool)->f32 {
  var half=vec3f(a.x.w,a.y.w,a.z.w);var count=1;var i=0;
  var centerIndex=0.;var stride=vec3f(0.);var speed=0.;
  if(flight){
    let s=interval(o,inv,-half,half);let enter=max(s.x,start);let exit=min(s.y,end);
    if(exit<enter){return end;}
    count=i32(a.m.w);centerIndex=(a.m.w-1.)*.5;speed=d.z*a.m.z;
    i=clamp(i32(floor(((o.z+d.z*enter)*a.m.z+half.z)/${TREAD_RUN})),0,count-1);
    stride=vec3f(0.,${TREAD_RISE},${TREAD_RUN}*a.m.z);
    half=vec3f(half.x,${TREAD_HALF},${TREAD_RUN/2});
  }else if(a.m.z>0.){
    let yz=interval(o,inv,vec3f(-10000.,-half.y,-half.z),vec3f(10000.,half.y,half.z));
    let x=(o.x+d.x*max(start,yz.x))/a.m.z+a.m.w;let width=half.x/a.m.z;
    i=i32(clamp(select(floor(x+width),ceil(x-width),d.x>=0.),0.,2.*a.m.w));
    count=i32(2.*a.m.w)+1;centerIndex=a.m.w;stride.x=a.m.z;speed=d.x;
  }
  let r=min(a.m.y,min(half.x,min(half.y,half.z)));
  while(i>=0&&i<count){
    let copy=o-(f32(i)-centerIndex)*stride;
    let s=interval(copy,inv,-half,half);
    if(!flight&&s.x>end){break;}
    let hit=roundedHit(copy,d,inv,half,r,start,end,s);
    if(hit<end){return hit;}
    if(speed==0.){break;}
    i+=select(-1,1,speed>0.);
  }
  return end;
}
fn planeSpan(a:Prim,o:vec3f,d:vec3f,cy:f32,dy:f32)->vec2f {
  let h=vec3f(a.x.w,a.y.w,a.z.w);var span=interval(o,reciprocal(d),-h,h);let kind=primKind(a);
  if(kind==${HANDRAIL}u){span=clipSpan(span,band(o.y-a.m.z*o.z,d.y-a.m.z*d.z,a.m.w));return clipSpan(span,band(cy,dy,3.));}
  if(kind==${GABLE}u){span=clipSpan(span,below(o.y+a.m.z*o.z,d.y+a.m.z*d.z,h.y));return clipSpan(span,below(o.y-a.m.z*o.z,d.y-a.m.z*d.z,h.y));}
  return span;
}
fn rayVector(a:Prim,dir:vec3f)->vec3f {return vec3f(dot(dir,a.x.xyz),dot(dir,a.y.xyz),dot(dir,a.z.xyz));}
fn cutSpan(a:Prim,base:vec3f,dir:vec3f)->vec2f {return planeSpan(a,primPoint(a,base),rayVector(a,dir),base.y,dir.y);}
fn boundedHit(index:u32,base:vec3f,dir:vec3f,span:vec2f,start:f32,end:f32)->f32 {
  var t=max(start,span.x);let last=min(span.y,end);if(t>last){return end;}
  var surface=vec2f(0.);var checking=false;var steps=0u;
  loop {
    let s=expression(index,base+dir*t);
    if(checking){return select(surface.x,end,s<surface.y);}
    if(s<.00012){
      if(s<-.00012){return end;}
      surface=vec2f(t,s);t-=.0004;checking=true;continue;
    }
    steps++;t+=s;if(t>last||steps==64u){break;}
  }return end;
}
// For y=f(x), bound departure from the tangent by |f''| t²/2. Solve the
// quadratic bound for a safe forward step; a ray down a tile channel then
// reaches the cap in one step regardless of the length or incidence angle.
fn roofHit(a:Prim,o:vec3f,d:vec3f,start:f32,end:f32)->f32 {
  let tile=primKind(a)==${ROOF}u;let h=vec3f(a.x.w,a.y.w,a.z.w);let n=a.m.w;
  var lo=-h;var hi=h;if(tile){lo.y=-.23-n;hi.y=${.184+RIDGE_RISE}+n;}
  var span=interval(o,reciprocal(d),lo,hi);
  if(tile&&a.m.z>=0.){span=clipSpan(span,below(o.x-o.z,d.x-d.z,h.z));span=clipSpan(span,below(-o.x-o.z,-d.x-d.z,h.z));}
  var t=max(span.x,start);let last=min(span.y,end);if(last<t){return end;}
  let freq=select(0.,6.283185307/max(abs(a.m.z),1e-10),a.m.z!=0.);
  let curvature=(.42/(h.x*h.x)+.012*freq*freq)*d.x*d.x;
  let transitions=(vec3f(-${RIDGE_HALF},0.,${RIDGE_HALF})-o.x)*reciprocal(d).x;
  for(var j=0;j<64;j++){
    let q=o+t*d;let u=min(1.,abs(q.x)/h.x);let phase=freq*q.x;
    let height=.16-.60*u+.21*u*u+.012*(1.-cos(phase));
    let ridge=max(0.,1.-q.x*q.x/${RIDGE_HALF**2});let cap=select(0.,${RIDGE_RISE}*ridge*ridge,tile);
    let dy=q.y-height;let bottom=tile&&dy<cap*.5;let g=select(dy-n-cap,-dy-n,bottom);
    let side=select(sign(q.x),sign(d.x),abs(q.x)<.000001);
    let gradient=(-.60+.42*u)*side/h.x+.012*freq*sin(phase);
    let capGradient=select(0.,-${4*RIDGE_RISE/RIDGE_HALF**2}*q.x*ridge,tile&&!bottom);
    let slope=(d.y-(gradient+capGradient)*d.x)*select(1.,-1.,bottom);
    if(g<=.00002){if(j==0&&span.x<start-.00001&&(g<-.00002||slope>=0.)){return end;}return t;}
    let next=select(vec3f(last),transitions,transitions>vec3f(t));let stop=select(last,min(last,min(next.x,min(next.y,next.z))),d.x!=0.);
    let inside=abs(o.x+(stop+t)*.5*d.x)<${RIDGE_HALF};let curve=curvature+select(0.,${8*RIDGE_RISE/RIDGE_HALF**2}*d.x*d.x,tile&&!bottom&&inside);
    let divisor=sqrt(slope*slope+2.*curve*g)-slope;
    if(divisor<1e-12||2.*g>(stop-t)*divisor){if(stop==last){break;}t=stop;}
    else {t+=2.*g/divisor;}
  }return end;
}
fn primitiveHit(a:Prim,base:vec3f,dir:vec3f,start:f32,end:f32)->f32 {
  let offset=base-a.c.xyz;
  var o=vec3f(dot(offset,a.x.xyz),dot(offset,a.y.xyz),dot(offset,a.z.xyz));
  let d=vec3f(dot(dir,a.x.xyz),dot(dir,a.y.xyz),dot(dir,a.z.xyz));
  let inv=reciprocal(d);let half=vec3f(a.x.w,a.y.w,a.z.w);
  let kind=primKind(a);
  if(kind==${ROOF}u||kind==${EAVE}u){return roofHit(a,o,d,start,end);}
  if(kind==${FRAME}u){return frameHit(a,o,d,inv,start,end);}
  if(kind==0u||kind==${FLIGHT}u){return boxSweep(a,o,d,inv,start,end,kind==${FLIGHT}u);}
  if(kind==${HANDRAIL}u||kind==${GABLE}u){return surfaceT(planeSpan(a,o,d,base.y,dir.y),start,end);}
  if(a.m.z>0.){
    let yz=interval(o,inv,vec3f(-10000.,-half.y,-half.z),vec3f(10000.,half.y,half.z));
    let x=(o.x+d.x*max(start,yz.x))/a.m.z+a.m.w;
    let width=half.x/a.m.z;
    let slat=select(floor(x+width),ceil(x-width),d.x>=0.);
    let first=clamp(slat,0.,2.*a.m.w);
    o.x-=(first-a.m.w)*a.m.z;
  }
  var span=interval(o,inv,-half,half);
  if(kind==${CHAMFER}u){let h=half.x+half.z-a.m.y;
    span=clipSpan(span,band(o.x+o.z,d.x+d.z,h));
    span=clipSpan(span,band(o.x-o.z,d.x-d.z,h));
  }
  if((u32(a.c.w)&1u)!=0u){
    let aa=dot(d.xz,d.xz);let b=dot(o.xz,d.xz);let c=dot(o.xz,o.xz)-half.x*half.x;
    if(aa>1e-12){
      let discriminant=b*b-aa*c;if(discriminant<0.){return end;}
      let root=sqrt(discriminant);span=vec2f(max(span.x,(-b-root)/aa),min(span.y,(-b+root)/aa));
    }else if(c>0.){return end;}
  }
  return surfaceT(span,start,end);
}
fn solidHit(i:u32,base:vec3f,d:vec3f,start:f32,end:f32,leaf:vec2f)->f32 {
  let a=prims[i];let flags=u32(a.c.w);let n=operands(a);let kind=primKind(a);
  let general=(flags&${IMPLICIT_CSG}u)!=0u;
  var first=end;
  if(general||kind==${TURNED}u||(kind==1u&&a.m.y>0.)){first=boundedHit(i,base,d,leaf,start,end);}
  else{first=primitiveHit(a,base,d,start,end);}
  if(n==0u||general){return first;}

  // An entry into A minus a union of cutters is the root entry or an exposed
  // cutter exit. Iterate connected cut intervals without adding a ray bias.
  var cursor=first;var limit=first;var initial=true;
  loop {
    var reach=cursor;var next=end;
    for(var j=1u;j<=n;j++){
      let cut=cutSpan(prims[i+j],base,d);
      if(cut.x<=cursor&&cut.y>cursor){reach=max(reach,cut.y);}
      if(cut.y>cut.x&&cut.y>=start&&(initial||cut.y>cursor)){next=min(next,cut.y);}
    }
    if(initial){
      if(reach>cursor){limit=end;}
      else if(first<end&&kind==0u&&a.m.z==0.){return first;} // Convex root: no earlier cut can be inside it.
      cursor=next;initial=false;
    }else if(reach>cursor){cursor=reach;}
    else{
      if(oneShape(a,base+d*cursor)<0.){return cursor;}
      cursor=next;
    }
    if(cursor>=limit){return limit;}
  }
  return end;
}
fn intersectModule(id:u32,origin:vec3f,dir:vec3f,start:f32,end:f32,fixtures:bool)->vec2f {
  var best=vec2f(end,-1.);
  if(spans[id].y==0){return best;}
  let header=tree[id];let inv=reciprocal(dir);
  var j=u32(header.low.w);
  while(j<u32(header.high.w)){
    let node=tree[j];let box=boxLeaf(node);
    let o=select(origin,origin-node.low.xyz,box);let lo=select(node.low.xyz,-node.high.xyz,box);
    let span=interval(o,inv,lo,node.high.xyz);
    if(span.x>best.x||span.y<max(span.x,start)){j=nextNode(node,j);continue;}
    if(node.low.w>0.&&(fixtures||!fixtureLeaf(node))){
      let index=leafIndex(node);var hit=best.x;var needsShape=true;
      if(box){
        let r=node.high.w;
        if(r==0.){hit=surfaceT(span,start,best.x);needsShape=false;}
        else{
          let t=max(span.x,start);let p=o+dir*t;
          let delta=max(abs(p)-(node.high.xyz-r),vec3f(0.));let init=length(delta)-r;
          let corners=vec3u(delta>vec3f(0.));
          if(init<-.00001){needsShape=false;}
          else if(corners.x+corners.y+corners.z<=1u&&init<=.00001&&dot(delta*sign(p),dir)<=0.){hit=t;needsShape=false;}
        }
      }
      if(needsShape){hit=solidHit(index,origin,dir,start,best.x,span);}
      if(hit<best.x){best=vec2f(hit,f32(index));}
    }
    j++;
  }
  return best;
}
struct GridRay { cell:vec3i, step:vec3i, boundary:vec3f, stride:vec3f };
fn gridRay(origin:vec3f,dir:vec3f,size:f32)->GridRay {
  let cell=vec3i(floor(origin/size));let step=vec3i(sign(dir));
  let wall=(vec3f(cell)+select(vec3f(0.),vec3f(1.),step>vec3i(0)))*size;
  let boundary=select((wall-origin)*reciprocal(dir),vec3f(1e20),step==vec3i(0));
  return GridRay(cell,step,max(boundary,vec3f(0.)),abs(reciprocal(dir))*size);
}
fn gridExit(grid:GridRay)->f32{return min(grid.boundary.x,min(grid.boundary.y,grid.boundary.z));}
fn advance(grid:GridRay,end:f32)->GridRay {
  let crossed=grid.boundary<=vec3f(end);
  return GridRay(grid.cell+select(vec3i(0),grid.step,crossed),grid.step,
    grid.boundary+select(vec3f(0.),grid.stride,crossed),grid.stride);
}
`;

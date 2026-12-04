// An oriented slab interval is exact even when the ray travels along a floor.
// Bounded repeats share Y/Z slabs, so only the first intersected X slat matters.
import {CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE, TREAD_HALF, TREAD_RISE, TREAD_RUN} from './sdf-joinery.js';
export const intersections=`
struct BvhNode { low:vec4f, high:vec4f };
@group(0) @binding(18) var<storage,read> tree:array<BvhNode>;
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
  if(s.y<max(start,s.x)){return end;}
  return min(end,select(s.y,max(start,s.x),s.x>=start-.00001));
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
    // Inside a welded corner: exit the union, not the first internal bar face.
    for(var j=0;j<3;j++){for(var i=0;i<4;i++){if(bars[i].x<=reach){reach=max(reach,bars[i].y);}}}
    return min(end,reach);
  }
  // Flush-ended frame: outer deck interval minus the square through-well.
  let radius=a.m.z-a.m.w;let inner=clipSpan(band(o.x,d.x,radius),band(o.z,d.z,radius));
  var t=max(start,s.x);var exit=s.y;
  if(inner.y>t && inner.x<=t){t=inner.y;}else if(inner.x>t){exit=min(exit,inner.x);}

  if(t>exit||t>end){return end;}
  if(s.x<start-.00001 && t==start){return min(end,exit);}
  return min(t,end);
}
fn flightHit(a:Prim,o:vec3f,d:vec3f,inv:vec3f,start:f32,end:f32)->f32 {
  let half=vec3f(a.x.w,a.y.w,a.z.w);let s=interval(o,inv,-half,half);
  let enter=max(s.x,start);let exit=min(s.y,end);if(exit<enter){return end;}
  let count=i32(a.m.w);let pitch=${TREAD_RUN};let vz=d.z*a.m.z;
  let at=(o.z+d.z*enter)*a.m.z;
  var i=clamp(i32(floor((at+half.z)/pitch)),0,count-1);
  for(var j=0;j<count;j++){
    let offset=f32(i)-(a.m.w-1.)*.5;
    let center=vec3f(0.,offset*${TREAD_RISE},offset*pitch*a.m.z);let tread=vec3f(a.x.w,${TREAD_HALF},${TREAD_RUN/2});
    let t=surfaceT(interval(o-center,inv,-tread,tread),start,end);
    if(t<end){return t;}if(vz==0.){break;}
    i+=select(-1,1,vz>0.);if(i<0||i>=count){break;}
  }
  return end;
}
fn solidHit(a:Prim,base:vec3f,dir:vec3f,start:f32,end:f32)->f32 {
  let offset=base-a.c.xyz;
  var o=vec3f(dot(offset,a.x.xyz),dot(offset,a.y.xyz),dot(offset,a.z.xyz));
  let d=vec3f(dot(dir,a.x.xyz),dot(dir,a.y.xyz),dot(dir,a.z.xyz));
  let inv=reciprocal(d);let half=vec3f(a.x.w,a.y.w,a.z.w);
  let kind=u32(a.c.w);
  if(kind==${FRAME}u){return frameHit(a,o,d,inv,start,end);}
  if(kind==${FLIGHT}u){return flightHit(a,o,d,inv,start,end);}
  if(kind==${HANDRAIL}u){
    let s=clipSpan(interval(o,inv,-half,half),band(o.y-a.m.z*o.z,d.y-a.m.z*d.z,a.m.w));
    return surfaceT(clipSpan(s,band(base.y,dir.y,3.)),start,end);
  }
  if(kind==${GABLE}u){
    var span=interval(o,inv,-half,half);
    span=clipSpan(span,below(o.y+a.m.z*o.z,d.y+a.m.z*d.z,half.y));
    span=clipSpan(span,below(o.y-a.m.z*o.z,d.y-a.m.z*d.z,half.y));
    return surfaceT(span,start,end);
  }
  if(a.m.z>0.){
    let yz=interval(o,inv,vec3f(-10000.,-half.y,-half.z),vec3f(10000.,half.y,half.z));
    let x=(o.x+d.x*max(start,yz.x))/a.m.z+a.m.w;
    let width=half.x/a.m.z;
    let slat=select(floor(x+width),ceil(x-width),d.x>=0.);
    o.x-=(clamp(slat,0.,2.*a.m.w)-a.m.w)*a.m.z;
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
fn intersectModule(id:u32,origin:vec3f,dir:vec3f,start:f32,end:f32,fixtures:bool)->vec2f {
  var best=vec2f(end,-1.);
  if(spans[id].y==0){return best;}
  let header=tree[id];let inv=reciprocal(dir);
  var j=u32(header.low.w);
  while(j<u32(header.high.w)){
    let node=tree[j];let span=interval(origin,inv,node.low.xyz,node.high.xyz);
    if(span.x>best.x||span.y<max(span.x,start)){j=u32(node.high.w);continue;}
    if(node.low.w>0.){
      let index=u32(node.low.w)-1u;
      if(fixtures||(u32(prims[index].c.w)&2u)==0u){
        let hit=solidHit(prims[index],origin,dir,start,best.x);
        if(hit<best.x){best=vec2f(hit,f32(index));}
      }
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

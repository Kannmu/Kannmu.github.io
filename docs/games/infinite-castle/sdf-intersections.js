// An oriented slab interval is exact even when the ray travels along a floor.
// Bounded repeats share Y/Z slabs, so only the first intersected X slat matters.
export const intersections=`
struct BvhNode { low:vec4f, high:vec4f };
@group(0) @binding(18) var<storage,read> tree:array<BvhNode>;
fn reciprocal(d:vec3f)->vec3f {
  return select(vec3f(-1.),vec3f(1.),d>=vec3f(0.))/max(abs(d),vec3f(1e-20));
}
fn interval(origin:vec3f,inv:vec3f,lo:vec3f,hi:vec3f)->vec2f {
  let a=(lo-origin)*inv;let b=(hi-origin)*inv;
  let entry=min(a,b);let exit=max(a,b);
  return vec2f(max(entry.x,max(entry.y,entry.z)),min(exit.x,min(exit.y,exit.z)));
}
fn solidHit(a:Prim,base:vec3f,dir:vec3f,start:f32,end:f32)->f32 {
  let offset=base-a.c.xyz;
  var o=vec3f(dot(offset,a.x.xyz),dot(offset,a.y.xyz),dot(offset,a.z.xyz));
  let d=vec3f(dot(dir,a.x.xyz),dot(dir,a.y.xyz),dot(dir,a.z.xyz));
  let inv=reciprocal(d);let half=vec3f(a.x.w,a.y.w,a.z.w);
  if(a.m.z>0.){
    let yz=interval(o,inv,vec3f(-10000.,-half.y,-half.z),vec3f(10000.,half.y,half.z));
    let x=o.x+d.x*max(start,yz.x);
    let slat=select(floor((x+half.x)/a.m.z),ceil((x-half.x)/a.m.z),d.x>=0.);
    o.x-=clamp(slat,-a.m.w,a.m.w)*a.m.z;
  }
  var span=interval(o,inv,-half,half);
  if((u32(a.c.w)&1u)!=0u){
    let aa=dot(d.xz,d.xz);let b=dot(o.xz,d.xz);let c=dot(o.xz,o.xz)-half.x*half.x;
    if(aa>1e-12){
      let discriminant=b*b-aa*c;if(discriminant<0.){return end;}
      let root=sqrt(discriminant);span=vec2f(max(span.x,(-b-root)/aa),min(span.y,(-b+root)/aa));
    }else if(c>0.){return end;}
  }
  if(span.y<max(start,span.x)){return end;}
  return min(end,max(start,span.x));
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

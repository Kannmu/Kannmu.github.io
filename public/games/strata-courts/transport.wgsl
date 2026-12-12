// Projection of the implicit union onto oriented, bounded planes.
// P = o + a*u + b*v, 0<=v<=1, 0<=u<=1+(o.w-1)*v.
struct Chart {
  o:vec4f, a:vec4f, b:vec4f, n:vec4f, du:vec4f, dv:vec4f,
}
struct Bound { lo:vec4f, hi:vec4f }
struct Frame {
  eye:vec4f, right:vec4f, up:vec4f, view:vec4f,
  batch:vec4u, sun:vec4f,
}
@group(0) @binding(0) var<uniform> f:Frame;
@group(0) @binding(1) var<storage,read> planes:array<Chart>;
@group(0) @binding(2) var<storage,read> field:array<vec2f>;
@group(0) @binding(3) var<storage,read> columns:array<u32>;
@group(0) @binding(4) var<storage,read> tree:array<Bound>;
@group(0) @binding(5) var<storage,read> owner:array<u32>;
@group(0) @binding(6) var<storage,read_write> result:array<vec2f>;

@group(0) @binding(7) var sensor:texture_2d<f32>;

const rho=.76;
const solar=4.5; // solar irradiance divided by pi, in sky radiance units
const tau=6.28318530718;
fn local(c:Chart,d:vec3f)->vec2f {
  return vec2f(dot(c.du.xyz,d),dot(c.dv.xyz,d));
}
fn span(c:Chart,v:f32)->f32 {return 1.+(c.o.w-1.)*v;}
fn inside(c:Chart,uv:vec2f)->bool {
  return all(uv>=vec2f(-.000001)) && uv.y<=1.000001 && uv.x<=span(c,uv.y)+.000001;
}
fn projected(p:vec3f)->vec2u {
  let width=u32(f.view.w);
  let i=vec2u(floor((p.xz-f.sun.xz*p.y)*f.sun.w)+f.view.w*.5);
  let index=i.x+i.y*width;
  return vec2u(columns[index],columns[index+1u]);
}
fn sunlight(p:vec3f,originId:u32,slope:vec3f)->f32 {
  let range=projected(p);
  for(var i=range.x;i<range.y;i++) {
    let id=columns[i];let c=planes[id];
    if(c.o.y+c.b.y<p.y){break;}
    let k=dot(c.n.xyz,slope);
    let d=p-c.o.xyz;let t=-dot(c.n.xyz,d)/max(k,1e-8);
    if(id!=originId && k>0. && t>0. && inside(c,local(c,d+t*slope))){return 0.;}
  }
  return 1.;
}
// Integrate a finite solar disk. Project each occluder's linear constraints
// onto its tangent plane, multiplying through by the positive denominator.
// Away from a penumbra the four interval tests decide the entire disk.
fn disk(p:vec3f,originId:u32)->f32 {
  let range=projected(p);
  let S=f.sun.xyz;
  let R=normalize(vec3f(S.z,0.,-S.x));let U=cross(normalize(S),R);
  let radius=.00466*length(S);
  var mask=vec2u(0u);
  for(var i=range.x;i<range.y;i++) {
    let id=columns[i];let c=planes[id];
    if(c.o.y+c.b.y<p.y){break;}
    let d=p-c.o.xyz;let h=-dot(c.n.xyz,d);
    if(h<=0. || id==originId){continue;}
    let k=c.du.w;let q=local(c,d);
    let m=q*k+h*local(c,S);
    let center=vec4f(m,k-m.y,k+(c.o.w-1.)*m.y-m.x);
    let kr=dot(c.n.xyz,R);let ku=dot(c.n.xyz,U);
    let r=q*kr+h*local(c,R);let u=q*ku+h*local(c,U);
    let dx=radius*vec4f(r,kr-r.y,kr+(c.o.w-1.)*r.y-r.x);
    let dy=radius*vec4f(u,ku-u.y,ku+(c.o.w-1.)*u.y-u.x);
    let extent=sqrt(dx*dx+dy*dy);
    if(any(center < -extent)){continue;}
    if(all(center>=extent)){return 0.;}
    for(var j=0u;j<64u;j++) {
      let offset=solarPoints[j];
      if(all(center+dx*offset.x+dy*offset.y>=vec4f(0.))){mask[j>>5u]|=1u<<(j&31u);}
    }
  }
  let bits=countOneBits(mask);
  return 1.-f32(bits.x+bits.y)/64.;
}
fn gridSize(c:Chart)->vec2f {return vec2f(c.a.w,c.b.w);}
// Inverse of the square-root edge map. Interpolate in metres, including
// on single-interval risers and in the two one-sided limits at a corner.
fn station(z:vec2f)->vec2f {
  let b=min(z,1.-z);
  return select(2.*b*b,1.-2.*b*b,z>vec2f(.5));
}
fn gather(c:Chart,uv:vec2f)->f32 {
  let t=saturate(vec2f(uv.x/max(1e-7,span(c,uv.y)),uv.y));
  let a=min(t,1.-t);
  let q=sqrt(.5*a);
  let res=gridSize(c);
  let coord=res*select(q,1.-q,t>vec2f(.5));
  let base=min(res-1.,floor(coord));
  let row=u32(res.x)+1u;
  let i=u32(c.n.w)+u32(base.y)*row+u32(base.x);
  let low=station(base/res);
  let high=station((base+1.)/res);
  let w=saturate((t-low)/(high-low));
  return mix(mix(field[i].x,field[i+1u].x,w.x),mix(field[i+row].x,field[i+row+1u].x,w.x),w.y);
}
struct Hit { uv:vec2f, id:u32, t:f32 }
fn trace(p:vec3f,dir:vec3f,originId:u32)->Hit {
  let inv=select(vec3f(1e12),1./dir,abs(dir)>vec3f(1.e-12));
  var hit=Hit(vec2f(0.),0xffffffffu,1e6);
  var i=0u;
  let count=arrayLength(&tree);
  while(i<count) {
    let box=tree[i];
    let a=(box.lo.xyz-p)*inv;let b=(box.hi.xyz-p)*inv;
    let l=max(min(a,b),vec3f(0.));let h=min(max(a,b),vec3f(hit.t));
    if(max(l.x,max(l.y,l.z))>min(h.x,min(h.y,h.z))){i=u32(box.lo.w);continue;}
    i++;
    let id=u32(box.hi.w)-1u;
    if(id==0xffffffffu || id==originId){continue;}
    let c=planes[id];let d=p-c.o.xyz;
    let cos=-dot(c.n.xyz,dir);
    let t=dot(c.n.xyz,d)/max(cos,1e-9);
    if(cos>0. && t>1e-5 && t<hit.t) {
      let uv=local(c,d+t*dir);
      if(inside(c,uv)){hit=Hit(uv,id,t);}
    }
  }
  return hit;
}
// CIE clear sky, scaled to unit irradiance/pi on an unobstructed level
// plane. The solar disk is integrated separately by next-event estimation.
fn sky(dir:vec3f)->f32 {
  // Outside the finite solve use an unoccluded horizontal Lambertian
  // half-space illuminated by this same sky and sun.
  if(dir.y<=0.){return rho*(1.+solar/length(f.sun.xyz));}
  let mu=clamp(dot(dir,normalize(f.sun.xyz)),-1.,1.);
  return 1.113036*(1.-exp(-.32/dir.y))*(.91+10.*exp(-3.*acos(mu))+.45*mu*mu);
}
fn incident(p:vec3f,dir:vec3f,originId:u32,offset:vec2f)->f32 {
  let hit=trace(p,dir,originId);
  if(hit.id==0xffffffffu){return sky(dir);}
  let c=planes[hit.id];let bounced=gather(c,hit.uv);
  let cos=c.du.w/length(f.sun.xyz);
  if(cos<=0.){return bounced;}
  let axis=f.sun.xyz;
  let r=normalize(vec3f(axis.z,0.,-axis.x));
  let slope=axis+.00466*length(axis)*(offset.x*r+offset.y*cross(normalize(axis),r));
  return bounced+rho*solar*cos*sunlight(p+hit.t*dir,hit.id,slope);
}
// The unknown is outgoing radiance excluding the analytic solar term.
// Collocation of the diffuse rendering equation, with cosine-weighted rays.
// Read and write buffers are disjoint, including across workgroups.
@compute @workgroup_size(64)
fn transport(@builtin(global_invocation_id) tid:vec3u) {
  let index=tid.x+f.batch.x;
  if(index>=f.batch.y){return;}
  let id=owner[index];let c=planes[id];let res=gridSize(c);
  let v=index-u32(c.n.w);let width=u32(c.a.w)+1u;
  let z=vec2f(vec2u(v%width,v/width))/res;
  let edge=min(vec2f(.08),.0025/max(vec2f(.01),vec2f(length(c.a.xyz),length(c.b.xyz))));
  let q=clamp(station(z),edge,1.-edge);
  let p=c.o.xyz+q.x*span(c,q.y)*c.a.xyz+q.y*c.b.xyz;
  let n=c.n.xyz;
  let x=select(vec3f(n.z,0.,-n.x),vec3f(1.,0.,0.),abs(n.y)>.5);
  let y=cross(n,x);
  let old=field[index];
  let batch=f.batch.z;
  var incoming=0.;
  let count=u32(old.y);
  let m=max(8u,1u<<firstLeadingBit(max(count,1u)));
  let start=select(m,0u,count<8u);
  // Equal-weight Fibonacci disks in doubling blocks, rotated between sweeps.
  for(var i=0u;i<batch;i++) {
    // Permuting the radii and angles together preserves full-block quadrature.
    let j=reverseBits(i+count-start)>>(32u-firstLeadingBit(m));
    let r=(f32(j)+.5)/f32(m);
    let phi=tau*fract(f32(j)*.618033989+.381966*f32(firstLeadingBit(m))+.137*f32(start==0u));
    let dir=sqrt(r)*(cos(phi)*x+sin(phi)*y)+sqrt(1.-r)*n;
    incoming+=incident(p,dir,id,solarPoints[((count+i)*37u)%64u]);
  }
  // An early sample saw mostly unlit neighbours. Give sweep k weight k
  // (sum through k = k*(k+1)/2), so initial transport error decays faster.
  let weight=2.*f32(batch)/f32(count+2u*batch);
  result[tid.x]=vec2f(mix(old.x,incoming*rho/f32(batch),weight),f32(count+batch));
}

struct Pixel {
  @builtin(position) pos:vec4f,
  @location(0) @interpolate(perspective,centroid) uv:vec2f,
  @location(1) @interpolate(flat) id:u32,
}
@vertex fn project(@builtin(instance_index) id:u32,@builtin(vertex_index) corner:u32)->Pixel {
  let c=planes[id];
  let v=f32(corner>>1u);let u=f32(corner&1u)*span(c,v);
  let d=c.o.xyz+c.a.xyz*u+c.b.xyz*v-f.eye.xyz;
  return Pixel(vec4f(dot(d,f.right.xyz)*f.right.w,dot(d,f.up.xyz)*f.up.w,.025,dot(d,f.view.xyz)),vec2f(u,v),id);
}
@vertex fn screen(@builtin(vertex_index) corner:u32)->@builtin(position) vec4f {
  return vec4f(vec2f(vec2u((corner<<1u)&2u,corner&2u))*2.-1.,0.,1.);
}
// Resolve the four covered samples before applying any nonlinear response.
// The fixed 1/4 scale also fits the physical solar radiance in binary16.
@fragment fn develop(@builtin(position) pos:vec4f)->@location(0) vec4f {
  let x=textureLoad(sensor,vec2i(pos.xy),0).r*4.*f.eye.w;
  let value01=1.-exp(-x);
  let mapped=select(1.055*pow(value01,1./2.4)-.055,12.92*value01,value01<=.0031308);
  return vec4f(vec3f(mapped),1.);
}
@fragment fn expose(in:Pixel)->@location(0) f32 {
  let c=planes[in.id];let cos=c.du.w/length(f.sun.xyz);
  var light=gather(c,in.uv);
  if(cos>0.) {
    let p=c.o.xyz+c.a.xyz*in.uv.x+c.b.xyz*in.uv.y;
    light+=rho*solar*cos*disk(p,in.id);
  }
  return light*.25;
}



struct SkyPixel { @builtin(position) pos:vec4f, @location(0) ray:vec3f }
@vertex fn horizon(@builtin(vertex_index) corner:u32)->SkyPixel {
  let xy=vec2f(vec2u((corner<<1u)&2u,corner&2u))*2.-1.;
  let ray=f.view.xyz+xy.x*f.right.xyz/f.right.w+xy.y*f.up.xyz/f.up.w;
  return SkyPixel(vec4f(xy,0.,1.),ray);
}
@fragment fn atmosphere(in:SkyPixel)->@location(0) f32 {
  let ray=normalize(in.ray);
  let diskRadiance=select(0.,solar/(.00466*.00466),dot(ray,normalize(f.sun.xyz))>=.99998914);
  return (sky(ray)+diskRadiance)*.25;
}

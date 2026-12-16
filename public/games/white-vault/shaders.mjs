import { NX, NY, BASE, PITCH, BOX, COLUMN, ARCH_Z, ARCH_X, DOME, GROIN, POOL, SLOPE } from './field.mjs';

// A spatial bin is merely a short list of possible analytic intersections.
// Distances and normals never come from sampling a voxel texture.
export const geometry = /* wgsl */ `
const BOX=${BOX}.;
const COLUMN=${COLUMN}.;
const ARCH_Z=${ARCH_Z}.;
const ARCH_X=${ARCH_X}.;
const DOME=${DOME}.;
const GROIN=${GROIN}.;
const POOL=${POOL}.;
const SLOPE=${SLOPE}.;
struct Block { lo:vec3f, shape:f32, hi:vec3f, r:f32, center:vec3f, hole:f32, trim:vec4f }
struct Hit { t:f32, id:u32, n:vec3f }
@group(0) @binding(0) var<storage,read> stone:array<Block>;
@group(0) @binding(1) var<storage,read> refs:array<u32>;
const pitch=${PITCH};
const base=vec3f(${(-NX / 2) * PITCH},${BASE},${(-NX / 2) * PITCH});
const size=vec3i(${NX},${NY},${NX});
const skyID=0xffffffffu;
const sun=normalize(vec3f(.29,1.,-.36));
const beam=3.85;
const rho=.745;
const up=vec3f(0,1,0);
fn cell(p:vec3f)->vec3i {return vec3i(floor((p-base)/pitch));}
fn inside(i:vec3i)->bool {return all(i>=vec3i(0)) && all(i<size);}
fn offset(i:vec3i)->i32 {return i.x+size.x*(i.z+size.z*i.y);}
fn tight(k:i32)->u32 {return refs[${NX * NX * NY + 1}+k];}
fn largest(v:vec3f)->f32 {return max(v.x,max(v.y,v.z));}
fn smallest(v:vec3f)->f32 {return min(v.x,min(v.y,v.z));}
fn inv(d:vec3f)->vec3f {return 1./select(d,vec3f(1e-8),abs(d)<vec3f(1e-8));}
fn mask(shape:f32)->vec3f {
  if(shape==ARCH_Z){return vec3f(1,1,0);}
  if(shape==ARCH_X){return vec3f(0,1,1);}
  return vec3f(1,0,1);
}
fn squared(v:vec3f)->f32 {return dot(v,v);}
fn slopePlane(b:Block)->vec3f { return vec3f(-b.r,1,-b.hole); }
fn signedHeight(b:Block,p:vec3f,n:vec3f)->f32 {
  let end=select(b.lo,b.hi,n<vec3f(0));
  return p.y-b.hi.y+dot(n.xz,p.xz-end.xz);
}
fn filled(p:vec3f)->bool {
  if(!inside(cell(p))){return false;}
  let k=offset(cell(p));
  for(var j=refs[k];j<tight(k);j++) {
    let b=stone[refs[j]];
    if (any(p<b.lo) || any(p>b.hi) || b.shape==POOL) {continue;}
    if(b.shape==BOX){return true;}
    if(b.shape==SLOPE){if(signedHeight(b,p,slopePlane(b))<=0.){return true;}continue;}
    let a=p-b.center; let rr=b.r*b.r;
    if (b.shape==DOME) {if(squared(a)>=rr && dot(a.xz,a.xz)>=b.hole*b.hole){return true;}}
    else if(b.shape==GROIN) {if(dot(a.xy,a.xy)>=rr && dot(a.yz,a.yz)>=b.hole*b.hole){return true;}}
    else if ((squared(a*mask(b.shape))<rr)==(b.shape==COLUMN)){return true;}
  }
  return false;
}
// Closest approach formulation avoids a large b² - 4ac cancellation on
// distant arches. A parallel ray either misses a cylinder or stays inside it.
fn chord(v:vec3f, d:vec3f, r:f32)->vec2f {
  let speed=squared(d);
  if(speed<1e-14){return select(vec2f(1e6,-1e6),vec2f(-1e6,1e6),squared(v)<r*r);}
  let a=1./speed;
  let h=-dot(v,d)*a;
  let delta=(r*r-squared(v+h*d))*a;
  let q=sqrt(max(0.,delta));
  return select(vec2f(1e6,-1e6),vec2f(h-q,h+q),delta>0.);
}
fn trim(t:f32, cut:vec2f)->f32 {return select(t,cut.y,t>=cut.x-.00002 && t<cut.y);}
fn intersect(id:u32,o:vec3f,d:vec3f,iv:vec3f,cap:f32,liquid:bool)->Hit {
  let miss=Hit(cap,skyID,vec3f(0));
  let b=stone[id];
  let u=(b.lo-o)*iv;let v=(b.hi-o)*iv;
  let parallel=abs(d)<vec3f(1e-8);
  let enter=select(min(u,v),vec3f(-1e6),parallel);
  var t=largest(enter); var end=smallest(select(max(u,v),vec3f(1e6),parallel));
  // An axial ray on a shared plane belongs to both closed slabs. Allow a
  // few ulps between the independently computed slab and quadric exits.
  if(any(parallel & ((o<b.lo) | (o>b.hi))) || end<.0002 || t>=cap){return miss;}
  end+=.000003+.0000004*abs(end);
  if(end<t){return miss;}
  if(b.shape==POOL && !(liquid && d.y<0. && t==v.y)){return miss;}
  var n=select(select(vec3f(0,0,1),up,t==enter.y),vec3f(1,0,0),t==enter.x)*-sign(d);
  if(b.shape==SLOPE){
    let plane=slopePlane(b);let h=signedHeight(b,o,plane);let rate=dot(plane,d);
    if(h+t*rate>0.){
      if(rate>=0.){return miss;}
      t=-h/rate;
      if(t>end || t>=cap){return miss;}
      n=normalize(plane);
    }
  }else if (b.shape>BOX && b.shape<POOL) {
    let a=o-b.center;
    var m=mask(b.shape);
    let column=b.shape==COLUMN; if(!column){t=max(0.,t);}
    if(b.shape==DOME) {m=vec3f(1);}
    if(b.shape==GROIN) {m=vec3f(1,1,0);}
    let span=chord(a*m,d*m,b.r);
    var h=trim(t,span);
    if(column){h=max(t,span.x);end=min(end,span.y);}
    if(b.shape==DOME || b.shape==GROIN) {
      let m2=select(vec3f(0,1,1),vec3f(1,0,1),b.shape==DOME);
      let g=trim(h,chord(a*m2,d*m2,b.hole));
      h=trim(g,span);
      if(h==g && g>t && g!=span.y){m=m2;}
    }
    if(h>end || h>=cap){return miss;}
    if(h>t){n=normalize((a+d*h)*m)*select(-1.,1.,column); t=h;}
  }
  if(t>.0002){return Hit(t,id,n);}
  return miss;
}
fn nearest(o:vec3f,d:vec3f,cap:f32,liquid:bool)->Hit {
  var best=Hit(cap,skyID,vec3f(0));
  let iv=inv(d); let step=vec3i(sign(d));
  var i=cell(o);
  var next=(base+(vec3f(i)+select(vec3f(0),vec3f(1),iv>vec3f(0)))*pitch-o)*iv;
  next=select(next,vec3f(1e6),abs(d)<vec3f(1e-8));
  for(var it=0;it<86 && inside(i);it++) {
    let k=offset(i);
    for(var j=refs[k];j<tight(k);j++) {
      let h=intersect(refs[j],o,d,iv,best.t,liquid);
      if(h.id!=skyID){best=h;}
    }
    let edge=smallest(next);
    if(best.t<=edge){break;}
    let cross=next<=vec3f(edge);
    i+=select(vec3i(0),step,cross);
    next+=select(vec3f(0),pitch*abs(iv),cross);
  }
  return best;
}
const eta=1./1.333;
const extinction=vec3f(1.23,.84,.735);
fn fresnel(cosI:f32,cosT:f32)->f32 {
  let rs=(eta*cosI-cosT)/(eta*cosI+cosT);
  let rp=(cosI-eta*cosT)/(cosI+eta*cosT);
  return .5*(rs*rs+rp*rp);
}
fn sky(d:vec3f)->f32 {return (.54+1.14*max(d.y,0.))*(1.+.24*pow(max(0.,dot(d,sun)),12.));}
`;

// The axial probes store cosine-weighted incident radiance, not surface
// colours. Each edge is a real path to sky or a visible normal on stone.
// Two nested lattices share one path buffer. Their pitches divide the
// origin shift exactly; the same point always sees the same quadrature.
const M = 80,
  H = 28,
  outer = 12;
export const rays = 128,
  probes = M * M * (H + outer),
  nearCount = M * M * H;
export const lighting = /* wgsl */ `
const M=${M}; const H=${H}; const R=${rays}u; const P=${probes}u;
const outer=${outer};
fn scale(far:bool)->f32{return select(1.2,2.4,far);}
fn spacing(far:bool)->vec3f{return select(vec3f(1.2),vec3f(3.2,2.4,3.2),far);}
fn anchor(far:bool)->vec3f{return vec3f(-f32(M)*.5,select(-2.,-1.-f32(H),far),-f32(M)*.5);}
struct Flux {pos:vec3f, air:f32, neg:vec3f, pad:f32}
fn probe(i:vec3i)->u32 {return u32(i.x+M*(i.z+M*i.y));}
fn address(id:u32)->vec3i {let i=i32(id);return vec3i(i%M,i/(M*M),(i/M)%M);}
fn grid(p:vec3f,far:bool)->vec3f {return p/spacing(far)-anchor(far)-.5;}
fn center(i:vec3i)->vec3f {
  let far=i.y>=H;return (vec3f(i)+anchor(far)+.5)*spacing(far);
}
fn bounded(i:vec3i,far:bool)->bool {
  return all(i.xz>=vec2i(0)) && all(i.xz<vec2i(M)) &&
    i.y>=select(0,H,far) && i.y<select(H,H+outer,far);
}
// First-order angular moment plus a diagonal quadratic residual. Unlike a
// blend of six squared cosines, this preserves gradients on round piers.
fn lobe(n:vec3f, f:Flux)->f32 {
  return max(0.,.5*(dot(n*n,f.pos+f.neg)+dot(n,f.pos-f.neg)));
}
`;
export const transport =
  geometry +
  lighting +
  /* wgsl */ `
@group(1) @binding(0) var<storage,read_write> links:array<u32>;
@group(1) @binding(1) var<storage,read> prev:array<Flux>;
@group(1) @binding(2) var<storage,read_write> result:array<Flux>;
@group(1) @binding(3) var<uniform> directions:array<vec4f,R>;
@group(1) @binding(4) var<uniform> batch:vec4u;
@compute @workgroup_size(64) fn mark(@builtin(global_invocation_id) gid:vec3u){
  let id=gid.x; if(id>=P){return;}
  let p=center(address(id));
  var valid=false;
  if(!filled(p)){
    // No diffuse receiver under open space between buildings.
    let bed=nearest(p,-up,36.,false);
    valid=bed.id!=skyID && (p.y-bed.t<6.5 || bed.t<2.65);
    // The back of a high drum can be visible across a second oculus.
    if(!valid && p.y>6.5){
      // A whole facade can lie between two far probe centres. Test the
      // segment, not the occupancy of the probe at its opposite end.
      let d=spacing(address(id).y>=H).x*1.6;
      let x=vec3f(1,0,0);let z=vec3f(0,0,1);
      valid=nearest(p,x,d,false).id!=skyID || nearest(p,-x,d,false).id!=skyID ||
            nearest(p,z,d,false).id!=skyID || nearest(p,-z,d,false).id!=skyID;
    }
  }
  result[id]=Flux(vec3f(0),select(0.,1.,valid),vec3f(0),0.);
}
fn neighbour(p:vec3f,far:bool)->u32 {
  let i=vec3i(round(grid(p,far)));
  if(bounded(i,far) && prev[probe(i)].air>0.){return probe(i);}
  return P;
}
fn direction(id:u32,j:u32)->vec3f {
  // Interleaved low-discrepancy sets. Period divides rebase.
  let i=address(id);
  let cycle=select(8,6,i.y>=H);
  let angle=f32((i.x+3*i.z+5*i.y)%cycle)*6.2831853/f32(cycle);
  let v=directions[j].xyz; let c=cos(angle); let s=sin(angle);
  return vec3f(c*v.x-s*v.z,v.y,s*v.x+c*v.z);
}
// Split the diffuse quadrature between reflection and transmission using
// exact Fresnel probabilities. The static solve uses the mean water normal;
// the camera and caustic rays resolve the animated slope at the hit.
fn path(id:u32,p:vec3f,d:vec3f,j:u32)->u32 {
  var h=nearest(p,d,64.,true);
  var o=p;var v=d;var submerged=false;
  if(h.id!=skyID && stone[h.id].shape==POOL){
    let t=refract(d,up,eta);
    let cycle=select(8u,6u,address(id).y>=H);
    let phase=fract((f32(j)+.5)*.618034+f32((id/M)%cycle)/f32(cycle));
    submerged=phase>=fresnel(-d.y,-t.y);
    v=select(reflect(d,up),t,submerged);
    o+=d*h.t+select(.002,-.002,submerged)*up;
    h=nearest(o,v,64.,false);
  }
  var energy=select(0.,sky(v),v.y>0.);
  var link=P; var face=0u;var transmission=1.;
  if(h.id!=skyID) {
    let n=h.n; let q=o+h.t*v+.003*n;
    energy=0.;
    var light=q;var toward=sun;
    if(submerged){
      toward=-refract(-sun,up,eta);
      let waterPath=max(0.,o.y-q.y)/toward.y;
      light+=toward*waterPath;
      let loss=exp(-extinction*(h.t+waterPath));
      transmission=dot(loss,vec3f(.22,.69,.09))*(1.-fresnel(sun.y,toward.y));
      if(nearest(q,toward,waterPath,false).id!=skyID){transmission=0.;}
    }
    let cosine=dot(n,toward);
    if(cosine>0. && nearest(light,sun,48.,false).id==skyID){energy=beam*rho*cosine*transmission;}
    let far=address(id).y>=H;
    link=neighbour(q+scale(far)*.51*n,far);
    if(link==P){link=neighbour(mix(o,q,.8),far);}
    if(link==P){link=id;}
    let an=abs(n);
    let axis=select(select(2u,1u,an.y>an.z),0u,an.x>=max(an.y,an.z));
    face=axis+select(3u,0u,n[axis]>0.);
  }
  // 18 bits probe, 3 bits hemisphere, 3 bits attenuation, 8 bits radiance.
  return link | (face<<18u) | (u32(transmission*7.+.5)<<21u) | (min(255u,u32(energy*80.+.5))<<24u);
}
@compute @workgroup_size(64) fn connect(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
  let id=g.x+batch.x;
  if(id>=P || prev[id].air==0.){return;}
  let p=center(address(id));
  for(var j=lane;j<R;j+=64u) {links[(id-batch.y)*R+j]=path(id,p,direction(id,j),j);}
}
// Pooling adjacent directional estimates reduces the variance of the
// sky/sun quadrature. Never filter through a solid or across an empty cell.
@compute @workgroup_size(64) fn smoothFlux(@builtin(global_invocation_id) g:vec3u){
  let id=g.x+batch.x; if(id>=P){return;}
  let f=prev[id];result[id]=f;
  if(f.air==0.){return;}
  let i=address(id); var pos=f.pos*9.;var neg=f.neg*9.;var sum=9.;
  for(var j=0;j<27;j++){
    let v=vec3i(j%3,j/9,j/3%3)-1;let a=i+v;
    if(j==13 || !bounded(a,i.y>=H)){continue;}
    let u=prev[probe(a)]; if(u.air==0.){continue;}
    let delta=vec3f(v)*spacing(i.y>=H);
    if(nearest(center(i),normalize(delta),length(delta),false).id!=skyID){continue;}
    let w=1./squared(vec3f(v));pos+=w*u.pos;neg+=w*u.neg;sum+=w;
  }
  result[id]=Flux(pos/sum,1.,neg/sum,0.);
}
var<workgroup> plus:array<vec3f,64>;
var<workgroup> minus:array<vec3f,64>;
@compute @workgroup_size(64) fn scatter(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
  let id=g.x+g.y*4096u+batch.x;
  if(id>=batch.z){return;}
  let valid=prev[id].air;
  var pos=vec3f(0);var neg=vec3f(0);
  if(valid>0.){
    for(var j=lane;j<R;j+=64u) {
      let edge=links[(id-batch.y)*R+j]; let other=edge&262143u;
      let axis=(edge>>18u)&7u;
      let throughput=f32((edge>>21u)&7u)/7.;
      var e=f32(edge>>24u)/80.;
      if(other<P) {
        let f=prev[other];
        e+=throughput*rho*select(f.neg,f.pos,axis<3u)[axis%3u];
      }
      let v=direction(id,j)*e;
      pos+=max(v,vec3f(0));neg+=max(-v,vec3f(0));
    }
  }
  plus[lane]=pos; minus[lane]=neg;
  for(var sizeLeft=32u;sizeLeft>0u;sizeLeft>>=1u){
    workgroupBarrier();
    if(lane<sizeLeft){plus[lane]+=plus[lane+sizeLeft];minus[lane]+=minus[lane+sizeLeft];}
  }
  if(lane==0u){result[id]=Flux(plus[0]*(4./f32(R)),valid,minus[0]*(4./f32(R)),0.);}
}
`;
export const image =
  geometry +
  lighting +
  /* wgsl */ `
struct Camera {eye:vec3f,time:f32, right:vec3f,dx:f32, head:vec3f,dy:f32, gaze:vec3f,dt:f32, origin:vec4f, rebase:vec4f, water:vec4f, radiance:vec4f}
@group(1) @binding(0) var<storage,read> flux:array<Flux>;
@group(1) @binding(1) var<uniform> cam:Camera;
@group(1) @binding(3) var<storage,read> previous:array<Flux>;
@group(1) @binding(4) var<storage,read> staticRadiance:array<vec4f>;
fn pageRadiance(p:vec3f)->vec3f {
  let uv=clamp((p.xz+vec2f(38.))/76.,vec2f(0.),vec2f(.999));
  let cell=vec2u(uv*32.);
  return staticRadiance[cell.x+32u*cell.y].rgb;
}
fn sampleFlux(old:bool,p:vec3f,n:vec3f,far:bool)->Flux {
  let g=grid(p+scale(far)*.36*n,far);let i=vec3i(floor(g));let a=fract(g);
  var pos=vec3f(0);var neg=vec3f(0);var weight=0.;
  for(var k=0;k<8;k++){
    let v=vec3i(k&1,(k>>1)&1,k>>2);let idx=i+v;
    if(!bounded(idx,far)){continue;}
    var f:Flux; if(old){f=previous[probe(idx)];}else{f=flux[probe(idx)];}
    let u=select(1.-a,a,v>vec3i(0));
    let front=dot(center(idx)-p,n)/scale(far);
    let w=u.x*u.y*u.z*f.air*smoothstep(-.32,.1,front);
    pos+=w*f.pos;neg+=w*f.neg;weight+=w;
  }
  // A concave corner may have all eight neighbours buried in limestone.
  // Search towards the room before falling back to distant radiance.
  if(weight<.12){
    let j=vec3i(round(g));let missing=.12-weight;
    for(var k=0;k<27;k++){
      let u=j+vec3i(k%3,k/9,k/3%3)-1;
      if(!bounded(u,far)){continue;}
      let dist=squared(vec3f(u)-g);
      if(dist>=2.25 || dot(center(u)-p,n)<0.){continue;}
      var q:Flux; if(old){q=previous[probe(u)];}else{q=flux[probe(u)];}
      // A nearby probe above a vaulted soffit may actually be on the
      // roof. The fallback reaches farther than the interpolation cell;
      // require an unobstructed segment in the current solid frame.
      if(q.air==0.){continue;}
      let delta=center(u)-p;
      let origin=select(p,p-cam.rebase.xyz,old);
      if(nearest(origin,normalize(delta),length(delta),false).id!=skyID){continue;}
      let w=missing*(1.-smoothstep(1.,2.25,dist));
      pos+=w*q.pos;neg+=w*q.neg;weight+=w;
    }
  }
  let skyward=.081+smoothstep(7.,22.,p.y)*(.43+.39*n.y);
  let blend=smoothstep(.0,.02,weight);let w=blend/max(.0001,weight);
  let distant=mix(vec3f(skyward*(1.-blend)),pageRadiance(p)*.16, .24);
  return Flux(distant+pos*w,1.,distant+neg*w,0.);
}
// Interpolate world-space irradiance, never camera pixels. Up to four
// estimates overlap during an origin shift between the two lattices.
fn indirect(p:vec3f,n:vec3f)->Flux {
  var e=Flux();
  let t=cam.rebase.w;
  for(var k=0;k<select(4,2,t>=1.);k++){
    let old=k>=2;let far=(k&1)!=0;
    let q=select(p,p+cam.rebase.xyz,old);
    let u=smoothstep(32.,46.,max(abs(q.x),abs(q.z)));
    let w=select(t,1.-t,old)*select(1.-u,u,far);
    if(w>0.){let f=sampleFlux(old,q,n,far);e.pos+=w*f.pos;e.neg+=w*f.neg;}
  }
  return Flux(e.pos * cam.radiance.x, e.air, e.neg * cam.radiance.x, e.pad);
}
// Project the obstruction interval onto the finite solar disc. A signed
// clearance on the silhouette gives a continuous penumbra at the receiver;
// tracing takes place in metres, not in a camera or shadow-map texel grid.
// A ray segment clears a carved block iff the union of the negative
// intervals covers it. Contract or expand both the slab and its cuts by
// the radius of the light cone to bound the entire finite sun, including
// the shoulder between two intersecting barrel vaults.
fn covers(b:Block,o:vec3f,lo:vec3f,hi:vec3f,inflate:f32)->bool {
  let pad=inflate/abs(sun);
  let a=max(0.,largest(lo-pad));let z=smallest(hi+pad);
  if(z<=a){return false;}
  let v=o-b.center;
  if(b.shape==SLOPE) {
    let n=slopePlane(b);
    return signedHeight(b,o+sun*a,n)<inflate*length(n);
  }
  if(b.shape==COLUMN){
    let t=clamp(-dot(sun.xz,v.xz)/dot(sun.xz,sun.xz),a,z);
    return length(v.xz+sun.xz*t)<b.r+inflate;
  }
  if(b.shape==DOME || b.shape==GROIN){
    let sphere=b.shape==DOME;
    let m=select(vec3f(1,1,0),vec3f(1),sphere);
    let l=select(vec3f(0,1,1),vec3f(1,0,1),sphere);
    let u=chord(v*m,sun*m,b.r-inflate);
    let w=chord(v*l,sun*l,b.hole-inflate);
    return trim(trim(trim(a,u),w),u)<z;
  }
  let m=mask(b.shape);
  let r=b.r-inflate;
  return max(squared((v+a*sun)*m),squared((v+z*sun)*m))>r*r;
}
// A fixed quadrature shared by all blockers. OR their coverage so a joint
// cannot leak sunlight. No overflow path, jitter or extra traversal.
const disc=array<vec2f,16>(${Array.from({ length: 16 }, (_, i) => {
    const a = 2.39996323 * i, r = 0.008 * Math.sqrt((i + 0.5) / 16);
    return `vec2f(${r * Math.cos(a)},${r * Math.sin(a)})`;
  }).join(',')});
fn occlude(id:u32,o:vec3f,covered:u32)->u32 {
  let x=normalize(cross(sun,up));let y=cross(x,sun);
  var bits=covered;
  for(var k=0u;k<16u;k++) {
    let bit=1u<<k;
    if((bits&bit)!=0u){continue;}
    let d=sun+disc[k].x*x+disc[k].y*y;
    if(intersect(id,o,d,1./d,48.,false).id!=skyID){bits|=bit;}
  }
  return bits;
}
fn daylight(o:vec3f)->f32 {
  var i=cell(o);
  var edge=(base+(vec3f(i)+vec3f(1,1,0))*pitch-o)/sun;
  var visibility=1.;var first=skyID;var last=skyID;var bits=0u;
  for(var it=0;it<24 && inside(i);it++){
    let k=offset(i);
    for(var j=refs[k];j<refs[k+1];j++) {
      let b=stone[refs[j]];
      if(b.shape==POOL || b.hi.y<=o.y || first==refs[j] || last==refs[j]){continue;}
      let u=(b.lo-o)/sun; let v=(b.hi-o)/sun;
      let a=max(0.,largest(min(u,v))); let z=smallest(max(u,v));
      if(z<.001){continue;}
      // Each pair of slabs contributes two straight silhouette edges.
      // Measure the distance perpendicular to the projected edge, not
      // the length of the ray interval (which depends on orientation).
      let lo=min(u,v);let hi=max(u,v);
      let scale=abs(sun*sun.yzx)*inverseSqrt(sun*sun+sun.yzx*sun.yzx);
      let blur=min(.32,.0002+.008*a);
      var margin=smallest(scale*min(hi-lo.yzx,hi.yzx-lo));
      if(margin < -blur){continue;}
      if(b.shape==BOX){
        if(margin>=blur){return 0.;}
      }else{
        let radius=.0002+.0081*max(a,z);
        if(!covers(b,o,lo,hi,radius)){continue;}
        if(covers(b,o,lo,hi,-radius)){return 0.;}
      }
      if(b.shape==BOX && first==skyID && bits==0u){
        first=refs[j];visibility=smoothstep(-blur,blur,-margin);continue;
      }
      if(first!=skyID && bits==0u){bits=occlude(first,o,0u);}
      last=refs[j];bits=occlude(last,o,bits);
      if(bits==65535u){return 0.;}
    }
    let t=smallest(edge);let advance=edge<=vec3f(t);
    i+=select(vec3i(0),vec3i(1,1,-1),advance);
    edge+=select(vec3f(0),pitch/abs(sun),advance);
  }
  return select(1.-f32(countOneBits(bits))/16.,visibility,bits==0u);
}
fn normalAt(b:Block,p:vec3f,n:vec3f)->vec3f {
  let r=b.trim.x;
  if(r==0. || (r<.02 && b.hi.y-p.y>r)){return n;}
  if(b.shape==COLUMN) {
    let a=p-b.center;
    let v=vec2f(length(a.xz)-b.r,max(b.lo.y-p.y,p.y-b.hi.y))+r;
    if(smallest(vec3f(v,1.))<=0.){return n;}
    let q=normalize(v);
    return vec3f(q.x*normalize(a.xz),q.y*sign(n.y+a.y-(b.hi.y-b.lo.y)*.5)).xzy;
  }
  let v=max(p-b.hi,b.lo-p)+r;
  var outward=max(vec3f(0),v)*sign(p-.5*(b.lo+b.hi));
  // A tread rounds over the exposed nosing only. The rear joint and
  // returns against a parapet are internal to the union of stones.
  if(r<.02){
    if(outward.x!=0. && n.x==0. && filled(p+vec3f(sign(outward.x)*(r+.001),-.001,0))){outward.x=0.;}
    if(outward.z!=0. && n.z==0. && filled(p+vec3f(0,-.001,sign(outward.z)*(r+.001)))){outward.z=0.;}
  }
  return normalize(outward+.00002*n);
}
// Finite receiver correction. Probes are set back from the wall. Between the
// sample and the hit, replace the intercepted fraction of its hemisphere with
// diffuse exitance of the adjacent face. Integrate d*x / (pi*r^4) first
// along the normal, then along the finite breadth of the return. Two such
// integrals bound a rectangle, including receivers beyond the ends of a step.
fn stripFactor(d:f32,h:f32,edges:vec2f)->f32 {
  let r=inverseSqrt(d*d+h*h);let a=atan(edges*r);
  return d*r*(a.y-a.x)*.159154943;
}
fn localTransfer(p:vec3f,n:vec3f,shading:vec3f)->f32 {
  // Resolve both sides of a corner in the same incident directional field.
  // Offsetting a second lookup through the return can pick up exterior sky.
  let f=indirect(p,n); let incident=lobe(shading,f);
  var diffuse=0.;var blocked=0.;var total=0.;
  if(!inside(cell(p))){return incident;}
  let k=offset(cell(p));var factor=0.;var sunWeight=0.;var site=p;
  for(var j=refs[k];j<refs[k+1];j++){
    var b=stone[refs[j]];
    if(b.shape!=BOX && b.shape!=COLUMN && b.shape!=SLOPE){continue;}
    if(b.shape==SLOPE){
      let h=signedHeight(b,p,slopePlane(b));
      if(h>=0.){continue;}
      b.hi.y=p.y-h;
    }
    let halfSize=.5*(b.hi-b.lo);let delta=.5*(b.hi+b.lo)-p;
    let radius=dot(halfSize,abs(n));let v=dot(n,delta);
    if(v+radius<.002 || v-radius>1.2){continue;}
    var point=clamp(p,b.lo,b.hi);
    if(b.shape==COLUMN){
      let a=p.xz-b.center.xz;
      point=vec3f(b.center.xz+a*min(1.,b.r/max(.0001,length(a))),point.y).xzy;
    }
    let gap=p-point;let dist=length(gap);if(dist<.00001 || dist>1.2){continue;}
    let front=max(0.,v-radius);let back=min(1.8,v+radius);
    let planar=largest(abs(n))>.99999 && b.shape==BOX;
    let tangent=gap-n*dot(gap,n);
    for(var face=0;face<select(1,3,planar);face++){
      var a=tangent;
      if(planar){a=vec3f(0);a[face]=tangent[face];}
      let d=length(a);if(d<.0002){continue;}
      let axis=a/d;let side=cross(axis,n);
      let width=dot(halfSize,abs(side));
      let edges=dot(delta,side)+vec2f(-width,width);
      let omega=(stripFactor(d,front,edges)-stripFactor(d,back,edges))*(1.-smoothstep(.02,1.2,dist));
      if(omega<=.0001){continue;}
      let weight=omega*omega;
      // The missing light comes from the direction subtended by the
      // return. Retain the rest of the hemisphere, including skylight.
      let aim=normalize(n*min(d,back*.5)-axis*d);
      total+=weight;diffuse+=weight*lobe(axis,f);
      blocked+=weight*lobe(aim,f);
      factor=max(factor,omega);
      let facing=weight*dot(axis,sun);
      if(facing>sunWeight){
        sunWeight=facing;
        site=point+.003*axis+n*min(.45*(back-front),d*.55);
      }
    }
  }
  if(factor<.001){return incident;}
  // Solve the pair of diffuse form factors including their mutual return.
  // A bright step lights its riser; the same step in shade returns less.
  let other=diffuse/total;
  let coupling=factor*rho;
  let open=max(incident*(1.-1.45*factor),incident-factor*blocked/total);
  let reflected=(other*(1.-factor)+coupling*open)/(1.-coupling*coupling);
  var sunlit=0.;
  if(sunWeight>.00001 && !filled(site)){sunlit=beam*daylight(site)*sunWeight/total;}
  return open+coupling*(reflected+sunlit);
}
fn capillary(x:vec2f,t:f32)->vec2f {
  let a=vec2f(.94,-.34);let b=vec2f(.57,.82);let c=vec2f(-.28,.96);
  let u=x+.036*vec2f(sin(11.*dot(x,b)-t*1.4),cos(17.*dot(x,a)+t*1.9));
  return .008*a*cos(86.*dot(u,a)-t*3.65)+.006*b*cos(117.*dot(u,b)+t*4.26)
    +.006*c*cos(94.*dot(x,c)+3.*sin(13.*dot(u,b)-t)+t*3.8);
}
// One slope spectrum, integrated over the ray footprint. A grazing view
// sees a much longer strip of water than the refracted solar pencil does.
fn wave(q:vec2f,footprint:f32)->vec2f {
  let p=q+vec2f(cam.origin.x,cam.origin.z);let t=cam.time;
  let a=vec2f(.94,.34);let b=vec2f(-.52,.855);let c=vec2f(.25,-.968);let d=vec2f(-.86,-.51);
  let u=p+.025*vec2f(sin(dot(p,d)*7.+t),cos(dot(p,a)*9.-t));
  let impulse=exp(-distance(p,cam.water.xy)*.52)*cam.water.z;
  return a*(.011*cos(6.4*dot(p,a)-t*1.12))+b*(.013*cos(10.7*dot(u,b)+t*1.46))+
    (1.-smoothstep(.025,.21,footprint))*(c*(.008*cos(17.4*dot(u,c)+t*1.83))+d*(.006*cos(25.8*dot(u,d)-t*2.37)))+
    (1.-smoothstep(.01,.085,footprint))*(b*(.005*cos(39.*dot(p,b)-t*2.7))+a*(.005*cos(51.*dot(u,a)+t*3.1))+
    d*(.004*cos(72.*dot(u,d)+t*3.6)))+capillary(p,t)*(1.-smoothstep(.008,.028,footprint))+
    vec2f(cos(distance(p,cam.water.xy)*5.-t*4.),sin(distance(p,cam.water.xy)*5.-t*4.))*impulse*.018;
}
fn waterNormal(p:vec2f,t:f32,cosine:f32)->vec3f {
  let footprint=2.*cam.dy*t/(cam.origin.w*sqrt(max(.025,cosine)));
  return normalize(vec3f(wave(p,footprint),1.).xzy);
}
fn slope(q:vec2f,transmit:bool,footprint:f32)->vec2f {
  let n=normalize(vec3f(wave(q,footprint),1.).xzy);
  let d=select(reflect(-sun,n),refract(-sun,n,eta),transmit);
  return d.xz/abs(d.y);
}
// Differential area of a pencil of sun rays. Evaluate at the inverse-mapped
// water point. A finite disc and finite wave bandwidth bound the fold gain.
fn focus(p:vec2f,height:f32,transmit:bool)->f32 {
  let footprint=.015*height;
  let s=slope(p,transmit,footprint);
  let u=vec2f(1,0)+(slope(p+vec2f(.008,0),transmit,footprint)-s)*(min(height,2.7)/.008);
  let v=vec2f(0,1)+(slope(p+vec2f(0,.008),transmit,footprint)-s)*(min(height,2.7)/.008);
  let area=abs(u.x*v.y-u.y*v.x);
  return min(3.,1./sqrt(.09+area*area));
}
fn rim(b:Block,p:vec2f)->f32 {
  let v=min(b.hi.xz-p,p-b.lo.xz);return smoothstep(0.,.46,min(v.x,v.y));
}
fn air(p:vec3f,d:vec3f,h:Hit)->vec3f {
  if(h.id==skyID){
    // A ray escaping above the roof is sky. Long, nearly level paths
    // instead fade into the same air as distant masonry.
    if(d.y<=0. || p.y<9.){return vec3f(.084,.09,.097);}
    return vec3f(3.34,3.66,4.1)*sky(d)+vec3f(8.)*pow(max(0.,dot(d,sun)),340.);
  }
  let b=stone[h.id];let n=normalAt(b,p,h.n);let q=p+.003*h.n;
  let bounce=localTransfer(q,h.n,n);
  var direct=0.;
  if(dot(n,sun)>0.){direct=beam*dot(n,sun)*daylight(q);}
  if(n.y<.9){
    let toPool=vec3f(sun.x,-sun.y,sun.z);
    let c=dot(n,toPool);
    if(c>0.) {
      let w=nearest(q,toPool,32.,true);
      if(w.id!=skyID && stone[w.id].shape==POOL){
        let water=q+toPool*w.t;
        let light=daylight(water+.002*up)*rim(stone[w.id],water.xz);
        if(light>0.){
          let bands=focus(water.xz,w.t*sun.y,false);
          let gain=fresnel(sun.y,-refract(-sun,up,eta).y);
          direct+=beam*gain*c*light*mix(bands,1.,smoothstep(2.,14.,w.t))*(1.-smoothstep(16.,32.,w.t));
        }
      }
    }
  }
  let stoneLight=rho*(vec3f(1.01,1.,.974)*direct+vec3f(.99,1.,1.005)*bounce);
  return mix(vec3f(.084,.09,.097),stoneLight,exp(-.0022*h.t)*(1.-smoothstep(103.,122.,h.t)));
}
fn lake(p:vec3f,d:vec3f,b:Block,n:vec3f)->vec4f {
  let v=refract(d,n,eta);
  let a=nearest(p-.001*up,v,8.,false);
  let bed=p-.001*up+v*a.t;
  if(a.id==skyID){return vec4f(0,0,0,1);}
  let source=refract(-sun,up,eta);
  let height=p.y-bed.y;
  let point=vec3f(bed.xz-height*slope(bed.xz+height*source.xz/source.y,true,0.),p.y).xzy;
  // The inverse ray can leave the basin or land inside a submerged pier.
  // In either case there is no water interface here to focus the light.
  let valid=all(point.xz>b.lo.xz) && all(point.xz<b.hi.xz) && !filled(point);
  let bedNormal=normalAt(stone[a.id],bed,a.n);
  let diffuse=lobe(bedNormal,indirect(bed,a.n));
  let incoming=normalize(point-bed);
  let cosine=dot(bedNormal,incoming);
  var light=vec3f(diffuse)*exp(-extinction*height);
  if(valid && cosine>0. && nearest(point-.001*up,-incoming,length(bed-point)-.006,false).id==skyID){
    let spill=daylight(point+.002*up);
    if(spill>0.){
      let contrast=rim(b,point.xz)*(1.-smoothstep(8.,21.,distance(cam.eye,bed)));
      var gain=1.;
      if(contrast>0.){gain=mix(1.,focus(point.xz,height,true),contrast);}
      light+=exp(-extinction*distance(point,bed))*(1.-fresnel(sun.y,-source.y))*beam*spill*cosine*gain;
    }
  }
  // Attenuate the sun-to-bed and bed-to-eye legs independently. The same
  // diffuse field drives the small in-scattered component in the latter.
  let transmission=exp(-extinction*a.t);
  let deep=mix(diffuse*vec3f(.032,.085,.108),rho*light,transmission);
  let cosI=max(0.,-dot(n,d));let cosT=max(0.,-dot(n,v));
  return vec4f(deep,fresnel(cosI,cosT));
}
@compute @workgroup_size(8,8) fn develop(@builtin(global_invocation_id) gid:vec3u){
  let dim=textureDimensions(film);if(any(gid.xy>=dim)){return;}
  let uv=(vec2f(gid.xy)+.5)/vec2f(dim)*2.-1.;
  var d=normalize(cam.gaze+uv.x*cam.dx*cam.right-uv.y*cam.dy*cam.head);
  var p=cam.eye;
  var h=nearest(p,d,124.,true);
  var transmitted=vec4f(0,0,0,1);
  if(h.id!=skyID && stone[h.id].shape==POOL){
    p+=h.t*d;
    let n=waterNormal(p.xz,h.t,-d.y);
    transmitted=lake(p,d,stone[h.id],n);
    d=reflect(d,n);d.y=max(.0002,d.y);
    p+=.002*up;
    h=nearest(p,d,124.,false);
  }
  let color=mix(transmitted.rgb,air(p+h.t*d,d,h),transmitted.a);
  textureStore(film,vec2i(gid.xy),vec4f(color,1));
}
@group(1) @binding(2) var film:texture_storage_2d<rgba16float,write>;
`;

export const print = /* wgsl */ `
@group(0) @binding(0) var film:texture_2d<f32>;
@group(0) @binding(1) var<storage,read_write> meter:array<f32>;
@group(0) @binding(2) var<uniform> camera:array<vec4f,5>;
var<workgroup> samples:array<f32,256>;
fn luma(c:vec3f)->f32 {return dot(c,vec3f(.22,.69,.09));}
@compute @workgroup_size(16,16) fn adapt(@builtin(local_invocation_id) p:vec3u,@builtin(local_invocation_index) lane:u32){
  let size=vec2f(textureDimensions(film));
  var sum=0.;
  for(var i=0;i<4;i++){
    let uv=(vec2f(p.xy)+.25+.5*vec2f(f32(i%2),f32(i/2)))/16.;
    sum+=log(clamp(luma(textureLoad(film,vec2i(size*uv),0).rgb),.006,4.));
  }
  samples[lane]=sum;
  for(var k=128u;k>0u;k>>=1u){workgroupBarrier();if(lane<k){samples[lane]+=samples[lane+k];}}
  if(lane==0u){
    let goal=clamp(.82*exp(-.17*samples[0]/1024.),.84,1.68);
    let rate=select(1.6,.64,goal>meter[0]);
    meter[0]=select(mix(meter[0],goal,1.-exp(-camera[3].w*rate)),goal,meter[0]==0.);
  }
}
@group(0) @binding(3) var linear:sampler;
@group(0) @binding(4) var<storage,read> exposure:array<f32>;
@vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0,1);
}
fn paperAt(uv:vec2f)->vec3f {return textureSampleLevel(film,linear,uv,0.).rgb*exposure[0];}
fn tone(c:vec3f)->vec3f {
  let x=max(vec3f(0),c)*2.72;
  return pow(x*(x+.11)/(x*(x+.76)+.24),vec3f(.57));
}
@fragment fn fragment(@builtin(position) p:vec4f)->@location(0) vec4f {
  let s=1./camera[4].zw;let uv=p.xy*s;
  let c=paperAt(uv);
  let a=tone(paperAt(uv+vec2f(-s.x,0)));let b=tone(paperAt(uv+vec2f(s.x,0)));
  let d=tone(paperAt(uv+vec2f(0,s.y)));let e=tone(paperAt(uv-vec2f(0,s.y)));
  let diff=vec2f(luma(a-b),luma(d-e));
  var color=tone(c);
  if(dot(diff,diff)>.00035){
    let v=normalize(vec2f(diff.y,diff.x))*s*1.14;
    color=mix(color,(tone(paperAt(uv+v))+tone(paperAt(uv-v)))*.5,.62);
  }
  // Limit isolated sub-pixel highlights at critical water/stone angles.
  let neighbours=(a+b+d+e)*.25;
  let laplace=abs(luma(color-neighbours));
  color=mix(color,neighbours,.54*smoothstep(.045,.32,laplace));
  return vec4f(color,1.);
}
`;

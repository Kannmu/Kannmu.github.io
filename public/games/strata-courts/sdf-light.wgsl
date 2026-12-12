// Monochrome transport. E below denotes cosine-weighted irradiance divided by pi;
// a Lambertian scatter returns albedo * E. Neither visibility nor AO is a light source.
const PI_L=3.14159265;
const ALBEDO=.79;
const ROUGHNESS=.72;
const F0=.025;
const SUN=normalize(vec3f(-.42,.78,.46));
const SUN_POWER=7.6;
const SUN_RADIUS=.018;
const RAY_BIAS=.003;

// Four ways per set; exactly 16 bytes/slot, including both halves of the identity.
// A black surface is valid when count>0. Don't use its irradiance as an empty sentinel.
struct CacheSlot {key:vec2u, value:u32, used:atomic<u32>}
struct CacheWork {p:vec4f,n:vec4f,key:vec2u,setID:u32,dst:u32,value:u32}
@group(0) @binding(6) var<storage,read_write> surfaceSlots:array<CacheSlot>;
@group(0) @binding(7) var<storage,read_write> activeCacheList:array<CacheWork>;
@group(0) @binding(8) var<storage,read_write> elected:array<atomic<u32>>;
@group(0) @binding(10) var<storage,read> blue:array<u32>;
const CACHE_MISS=0xffffffffu;
fn avalanche(u:u32)->u32{var x=u;x=(x^(x>>16u))*0x7feb352du;x=(x^(x>>15u))*0x846ca68bu;return x^(x>>16u);}
fn normalClass(n:vec3f)->u32{
  let a=abs(n);let axis=select(select(2u,1u,a.y>=a.z),0u,a.x>=max(a.y,a.z));
  return axis*2u+u32(n[axis]<0.);
}
fn surfaceKey(p:vec3f,n:vec3f)->vec2u{
  // Split metres into an integral page and a 5-bit remainder BEFORE adding
  // the signed world origin. No float ever contains a distant world position.
  let metre=vec3i(floor(p));let page=bitcast<vec3u>(cam.worldChunk.xyz)+bitcast<vec3u>(metre>>vec3u(5));
  let low=bitcast<vec3u>(metre)&vec3u(31u);let face=low.x|(low.y<<5u)|(low.z<<10u)|(normalClass(n)<<15u);
  return vec2u(avalanche((page.x*0x9e3779b9u)^(page.y*0x85ebca77u)^(page.z*0xc2b2ae3du)^face),
    avalanche(avalanche(page.z+0x9e3779b9u)^avalanche(page.x+face)^avalanche(page.y+face*0x165667b1u)));
}
fn cacheSet(key:vec2u)->u32{return key.x&65535u;}
fn cacheSamples(v:u32)->u32{return (v>>16u)&31u;}
// Occupancy, 31 confidence levels (the EMA window is 24), two tangent slopes
// and the signed local plane offset all fit above the half-float E in one word.
fn packSurfel(e:f32,count:u32,p:vec3f,n:vec3f)->u32{
  let a=normalClass(n)/2u;let t=(a+1u)%3u;let b=(a+2u)%3u;
  let slopes=vec2u(round(3.*vec2f(n[t],n[b])/abs(n[a]))+3.);
  let offset=clamp(dot(n,fract(p)-.5),-.875,.875);
  let level=u32(round(offset*(31./1.75)+15.5));
  return (pack2x16float(vec2f(e,0))&65535u)|(min(count,31u)<<16u)|(slopes.x<<21u)|(slopes.y<<24u)|(level<<27u);
}
fn cacheTouch(slot:u32){if(atomicLoad(&surfaceSlots[slot].used)!=cam.size.z){atomicStore(&surfaceSlots[slot].used,cam.size.z);}}
fn residentSlot(key:vec2u)->u32{
  let first=4u*cacheSet(key);
  for(var j=first;j<first+4u;j++){
    // Sets fill in order; an empty way proves there cannot be a later match.
    if(cacheSamples(surfaceSlots[j].value)==0u){break;}if(all(surfaceSlots[j].key==key)){return j;}
  }return CACHE_MISS;
}
fn surfaceCache(p:vec3f,n:vec3f)->f32{
  let j=residentSlot(surfaceKey(p,n));if(j==CACHE_MISS){return 0.;}
  cacheTouch(j);return unpack2x16float(surfaceSlots[j].value).x;
}
// Only the specular image needs a continuous footprint: do not blur real ray
// hits or mix irradiance across thin walls, creases, neighbouring floors or piers.
fn reflectedCache(p:vec3f,n:vec3f)->f32{
  let a=normalClass(n)/2u;let x=(a+1u)%3u;let y=(a+2u)%3u;let uv=vec2f(p[x],p[y])-.5;
  let f=fract(uv);var total=0.;var sum=0.;
  for(var j=0u;j<4u;j++){
    let ij=vec2u(j&1u,j>>1u);let w=select(1.-f,f,ij!=vec2u(0));let coord=vec2f(ij)-f;
    var delta=vec3f(0);delta[x]=coord.x;delta[y]=coord.y;delta[a]=-dot(n,delta)/n[a];
    let q=p+delta;let slot=residentSlot(surfaceKey(q,n));if(slot==CACHE_MISS){continue;}
    let record=surfaceSlots[slot].value;var donor=vec3f(0);donor[a]=sign(n[a]);
    donor[x]=(f32((record>>21u)&7u)-3.)/3.;donor[y]=(f32((record>>24u)&7u)-3.)/3.;donor=normalize(donor);
    let plane=(f32(record>>27u)-15.5)*(1.75/31.);let residual=abs(dot(donor,fract(q)-.5)-plane);
    let weight=w.x*w.y*smoothstep(.935,.985,dot(n,donor))*(1.-smoothstep(.07,.14,residual));
    if(weight>0.){cacheTouch(slot);total+=weight;sum+=weight*unpack2x16float(record).x;}
  }
  // Fade partial support instead of stretching a lone surfel over a whole square.
  return sum/max(.7,total);
}
fn stampSlot(key:vec2u)->u32{
  let first=4u*cacheSet(key);var oldest=first;var age=0u;
  for(var j=first;j<first+4u;j++){
    if(surfaceSlots[j].value>>16u==0u||all(surfaceSlots[j].key==key)){return j;}
    let elapsed=cam.size.z-atomicLoad(&surfaceSlots[j].used);if(elapsed>age){oldest=j;age=elapsed;}
  }return oldest;
}
fn rankAt(q:vec2u)->f32{
  let i=(q.x&15u)+16u*(q.y&15u);return (f32((blue[i/4u]>>((i&3u)*8u))&255u)+.5)/256.;
}
fn lightNoise(pixel:vec2u,dim:u32)->vec2f{
  // Scramble the phase and orientation of the 16x16 rank permutation per tile.
  let tile=pixel>>vec2u(4u);
  let s=avalanche((tile.x*0x85ebca77u)^(tile.y*0xc2b2ae3du)^avalanche(dim+17u));
  var q=pixel&vec2u(15u);q=select(q,q.yx,(s&1u)!=0u);
  q=select(q,15u-q,(vec2u(s)&vec2u(2u,4u))!=vec2u(0u));q+=vec2u(s>>3u,s>>11u);
  // Two independently permuted rank tiles, advanced by an additive R2 sequence.
  // Keep the frame in a precision-safe range on long-running sessions.
  let i=f32(cam.size.z%65536u);return fract(vec2f(rankAt(q),rankAt(q.yx*vec2u(3,5)+vec2u(3,11)))+i*vec2f(.754877666,.569840296));
}
fn basis(n:vec3f)->mat3x3f{
  let t=normalize(cross(select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>.9),n));return mat3x3f(t,cross(n,t),n);
}
fn unitDisk(u:vec2f)->vec2f{let phi=6.2831853*u.y;return sqrt(u.x)*vec2f(cos(phi),sin(phi));}
fn cosineRay(n:vec3f,u:vec2f)->vec3f{return basis(n)*vec3f(unitDisk(u),sqrt(max(0.,1.-u.x)));}
fn sunSample(u:vec2f)->vec3f{return normalize(basis(SUN)*vec3f(SUN_RADIUS*unitDisk(u),1.));}
fn sky(d:vec3f)->f32{
  return smoothstep(-.09,0.,d.y)*mix(1.6,4.25,smoothstep(0.,1.,d.y))+2.*pow(max(dot(d,SUN),0.),24.);
}
// Stop at the FIRST unknown page. A clear resident prefix may provisionally see
// the sampled sun/sky this frame, never a distant island through a hole. The
// second component is a certificate: provisional estimates MUST NOT enter the atlas.
fn visibilitySample(ro:vec3f,d:vec3f,far:f32)->vec2f{
  let s=shadowTrace(ro,d,far);return vec2f(f32(s==0.||s< -RAY_BIAS),f32(s>=0.));
}
fn visible(ro:vec3f,d:vec3f,far:f32)->f32{return visibilitySample(ro,d,far).x;}
fn orenNayar(n:vec3f,l:vec3f,v:vec3f)->f32{
  let nl=max(0.,dot(n,l));let nv=max(0.,dot(n,v));let sigma2=ROUGHNESS*ROUGHNESS;
  let a=1.-.5*sigma2/(sigma2+.33);let b=.45*sigma2/(sigma2+.09);
  return nl*(a+b*max(0.,dot(l,v)-nl*nv)/max(.001,max(nl,nv)))/PI_L;
}
fn ggx(n:vec3f,l:vec3f,v:vec3f,rough:f32)->f32{
  let nl=dot(n,l);let nv=dot(n,v);if(min(nl,nv)<=0.){return 0.;}
  let h=normalize(l+v);let nh=max(0.,dot(n,h));let vh=clamp(dot(v,h),0.,1.);
  let a2=rough*rough*rough*rough;let m=nh*nh*(a2-1.)+1.;let d=a2/(PI_L*m*m);
  let f=F0+(1.-F0)*pow(1.-vh,5.);
  let vis=.5/max(.0001,nl*sqrt(a2+nv*nv*(1.-a2))+nv*sqrt(a2+nl*nl*(1.-a2)));
  return nl*d*f*vis;
}
// A split-coordinate solid texture. Hash integers, never a distant float
// position. Eight mineral samples yield both the value and its analytic slope.
fn mineral(h:vec4u)->vec4f{
  let a=(h^(h>>vec4u(16)))*0x7feb352du;let b=(a^(a>>vec4u(15)))*0x846ca68bu;
  return vec4f(b>>vec4u(9))*(2./8388608.)-1.;
}
fn limestone(p:vec3f,frequency:u32)->vec4f{
  let v=p*f32(frequency);let a=fract(v);let f=a*a*(3.-2.*a);let df=6.*a*(1.-a);
  let c=bitcast<vec3u>(vec3i(floor(v)))+bitcast<vec3u>(cam.worldChunk.xyz)*(frequency*32u);
  let x=0x9e3779b1u;let y=0x85ebca77u;let z=0xc2b2ae3du;
  let lo=vec4u(c.x*x+c.y*y+c.z*z)+vec4u(0,x,y,x+y);let l=mineral(lo);let h=mineral(lo+z);
  let rows=mix(l,h,f.z);let xy=mix(rows.xz,rows.yw,f.x);
  return vec4f(mix(xy.x,xy.y,f.y),df*vec3f(mix(rows.y-rows.x,rows.w-rows.z,f.y),xy.y-xy.x,
    dot(h-l,vec4f((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y))));
}
fn stoneGrain(p:vec3f,view:vec3f,n:vec3f)->vec4f{
  let footprint=length(p-cam.eye.xyz)*2.*cam.up.w/f32(cam.size.y)/max(.12,abs(dot(n,view)));
  let body=limestone(p,5u)*(.39*(1.-smoothstep(.09,.33,footprint)));
  if(footprint>.044){return body;}
  // Sparse pores cluster within a softer, slower-changing chalk matrix.
  let grit=limestone(p,49u);let w=(1.-smoothstep(.010,.044,footprint))*(.83+.32*body.x);
  return body+w*vec4f(grit.x-.7*max(0.,-grit.x-.43),grit.yzw);
}
fn transportDirect(p:vec3f,n:vec3f,view:vec3f,rand:vec2f)->f32{
  let l=sunSample(rand);if(dot(n,l)<=0.){return 0.;}
  let crystal=stoneGrain(p,view,n);let grain=crystal.x;
  let ns=normalize(n+.025*(crystal.yzw-n*dot(n,crystal.yzw)));
  return SUN_POWER*(ALBEDO*orenNayar(ns,l,view)+ggx(ns,l,view,ROUGHNESS+.13*grain))*visible(p+n*RAY_BIAS,l,56.);
}
// Diffuse radiance leaving the first surface along -d. Specular highlights
// are not diffuse bounce. On a cold cache there is still a REAL secondary shadow.
fn gatherRay(origin:vec3f,d:vec3f,far:f32,rand:vec2f)->vec3f{
  let h=traceTransport(origin,d,far,true);if(h.word==0u){
    return vec3f(select(0.,sky(d),h.t>=0.||h.t< -RAY_BIAS),0.,f32(h.t>=0.));
  }
  let p=fma(d,vec3f(h.t),origin);let n=normal(h,d);let sun=sunSample(rand);
  var beam=0.;var known=1.;if(dot(n,sun)>0.){
    let v=visibilitySample(p+n*RAY_BIAS,sun,56.);beam=SUN_POWER*orenNayar(n,sun,-d)*v.x;known=v.y;
  }
  return vec3f(ALBEDO*(beam+surfaceCache(p,n)),1.,known);
}
fn transportGI(p:vec3f,n:vec3f,pixel:vec2u,samples:u32)->vec3f{
  let count=clamp(samples,1u,2u);var result=vec3f(0.);
  for(var i=0u;i<count;i++){
    let u=lightNoise(pixel,3u+i*2u);let d=cosineRay(n,vec2f((f32(i)+u.x)/f32(count),u.y));
    let l=gatherRay(p+n*RAY_BIAS,d,36.,lightNoise(pixel,4u+i*2u));
    result+=vec3f(ALBEDO*l.x,l.y,ALBEDO*l.x*l.y);
  }return result/f32(count);
}

// One elected writer per set and dispatch. A separate publish pass makes the
// previous field immutable while secondary rays read it (no torn keys or in-pass feedback).
fn cacheStage(i:u32,p:vec3f,n:vec3f,mat:u32,valid:bool){
  activeCacheList[i].dst=CACHE_MISS;activeCacheList[i].setID=CACHE_MISS;
  if(!valid||mat==2u||mat==3u){return;}
  let key=surfaceKey(p,n);let s=cacheSet(key);activeCacheList[i].key=key;activeCacheList[i].setID=s;
  activeCacheList[i].p=vec4f(p,0);activeCacheList[i].n=vec4f(n,0);atomicMax(&elected[s],i+1u);
}
@compute @workgroup_size(64) fn updateRadianceCache(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let w=activeCacheList[i];if(w.setID==CACHE_MISS){return;}
  if(atomicLoad(&elected[w.setID])!=i+1u){return;}
  let origin=w.p.xyz+w.n.xyz*RAY_BIAS;var sum=0.;
  let pixel=vec2u(w.key.x,w.key.y>>16u);
  for(var j=0u;j<4u;j++){
    let u=lightNoise(pixel,9u+j*2u);let d=cosineRay(w.n.xyz,vec2f((f32(j)+u.x)*.25,u.y));
    let l=gatherRay(origin,d,28.,lightNoise(pixel,10u+j*2u));if(l.z==0.){return;}sum+=l.x;
  }
  let dst=stampSlot(w.key);let previous=surfaceSlots[dst].value;let same=all(surfaceSlots[dst].key==w.key);
  let count=min(31u,select(0u,cacheSamples(previous),same)+1u);
  let value=mix(unpack2x16float(previous).x,sum*.25,max(1./24.,1./f32(count)));
  activeCacheList[i].value=packSurfel(value,count,w.p.xyz,w.n.xyz);activeCacheList[i].dst=dst;
}
@compute @workgroup_size(64) fn cachePublish(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let w=activeCacheList[i];if(w.dst==CACHE_MISS){return;}
  surfaceSlots[w.dst].key=w.key;surfaceSlots[w.dst].value=w.value;atomicStore(&surfaceSlots[w.dst].used,cam.size.z);
}

fn waterNormal(p:vec3f)->vec3f{
  let ph=(p.xz+32.*vec2f(cam.worldChunk.xz&vec2i(3)))*.049087385;
  let slope0=vec2f(103,59)*.000065*cos(dot(ph,vec2f(103,59))+.53*cam.front.w)
      +vec2f(-63,129)*.000040*cos(dot(ph,vec2f(-63,129))-.42*cam.front.w);
  var slope=slope0+.000019*vec2f(171,-89)*cos(dot(ph,vec2f(171,-89))+.37*cam.front.w);for(var j=0u;j<4u;j++){
    let r=cam.ripple[j];let age=cam.front.w-r.w;
    if(age<=0.||age>=3.5||abs(p.y-r.y)>.12){continue;}
    let offset=p.xz-r.xz;let dist=length(offset);let wave=dist-age*1.1;
    let envelope=smoothstep(0.,.12,age)*(1.-smoothstep(2.8,3.5,age))*exp(-7.*wave*wave-1.35*age);
    slope+=offset/max(.05,dist)*(.065*cos(15.*wave)*envelope);
  }return normalize(vec3f(slope.x,1.,slope.y));
}
fn waterReflectance(rd:vec3f,n:vec3f)->f32{return .0204+.9796*pow(1.-clamp(dot(-rd,n),0.,1.),5.);}
fn waterTerms(p:vec3f,rd:vec3f,pixel:vec2u)->vec4f{
  let n=waterNormal(p);let fres=waterReflectance(rd,n);let d=reflect(rd,n);let start=p+vec3f(0,RAY_BIAS,0);
  let h=traceTransport(start,d,48.,true);var mirror=0.;
  if(h.word!=0u){let hp=fma(d,vec3f(h.t),start);let hn=normal(h,d);
    // Reuse already converged *incident radiance*, only if the independently
    // traced reflected point lies on that same visible surface in history.
    let prevPixel=vec2i(floor(oldPixel(hp,d,false)+.5));
    if(prev.eye.w>0.&&all(prevPixel>=vec2i(0))&&all(prevPixel<vec2i(cam.size.xy))){
      let z=textureLoad(oldDepth,prevPixel,0).x;let gn=textureLoad(oldGeom,prevPixel,0);
      if(z>0.&&gn.z==shapes[h.op].c.w&&dot(unOct(gn.xy),hn)>.97&&length(oldPoint(prevPixel,z)-hp)<.035+.002*h.t){
        mirror=textureLoad(taaHistory,prevPixel,0).x;
      }
    }
    if(mirror==0.){mirror=transportDirect(hp,hn,-d,lightNoise(pixel,24u))+ALBEDO*reflectedCache(hp,hn);}
  }else if(h.t>=0.||h.t< -RAY_BIAS){mirror=sky(d);}
  let through=refract(rd,n,.75);let origin=p+through*RAY_BIAS;let bed=traceTransport(origin,through,48.,true);
  if(bed.word==0u){return vec4f(fres*mirror,0.,0.,0.);}
  let bp=fma(through,vec3f(bed.t),origin);let bn=normal(bed,through);
  let beam=transportDirect(bp,bn,-through,lightNoise(pixel,25u));
  // The bed is invisible to primary-ray cache selection. Its true cosine sample
  // is a diffuse term for SVGF, never a noisy unfiltered specular reflection.
  let e=transportGI(bp,bn,pixel+vec2u(11,7),1u).x;let attenuation=(1.-fres)*exp(-.92*bed.t);
  return vec4f(fres*mirror,attenuation*beam,attenuation*e,bed.t);
}

struct WetPoint {p:vec3f,weight:f32}
fn wetOctant(o:vec3i,shift:u32)->bool{
  let cc=o>>vec3u(1);let tag=chunkTex(cc);let b=vec3u(o)&vec3u(1u);
  return chunkValid(tag,cc)&&((u32(tag.w)>>(shift+b.x+2u*b.z+4u*b.y))&1u)!=0u;
}
fn wetCandidate(p:vec3f,n:vec3f,aim:vec3f,bounds:vec4f,r:f32)->WetPoint{
  let wet=clamp(aim.xz,bounds.xy,bounds.zw);let q=vec3f(wet.x,aim.y,wet.y);
  let facing=max(0.,dot(n,normalize(q-p)));
  return WetPoint(q,facing*(1.-smoothstep(r*.25,r,length(aim.xz-wet))));
}
// Flux compression of neighbouring reflected rays, not a pattern painted on the
// receiver. For an incident pencil tangent t = light.xz/light.y, the horizontal
// ray map has Jacobian I - 2*h*(I + t*t')*H, where H is the water height Hessian.
// A finite source and finite footprint regularize folds; the soft skylight is broader.
fn fluxFocus(q:vec3f,h:f32,tanL:vec2f,broad:bool)->f32{
  let phase=(q.xz+32.*vec2f(cam.worldChunk.xz&vec2i(3)))*(.049087385); // exactly periodic at 128 m
  let k=array<vec2f,3>(vec2f(103,59),vec2f(-63,129),vec2f(171,-89));
  let amp=vec3f(.00132,.000815,.00038);let freq=vec3f(.53,-.42,.37);var hess=mat2x2f(vec2f(0),vec2f(0));
  for(var i=0u;i<3u;i++){
    let k0=k[i]*.049087385;let v=-amp[i]*sin(dot(k[i],phase)+freq[i]*cam.front.w);
    hess+=mat2x2f(k0*k0.x,k0*k0.y)*v;
  }
  let eye2=mat2x2f(vec2f(1,0),vec2f(0,1));let map=eye2-2.*h*(eye2+mat2x2f(tanL*tanL.x,tanL*tanL.y))*hess;
  let blur=select(.28,.65,broad);let area=determinant(map);
  return min(2.6,1./sqrt(area*area+blur*blur));
}
fn reflectedFlux(s:WetPoint,p:vec3f,n:vec3f,broad:bool)->f32{
  if(s.weight<=0.){return 0.;}
  let origin=s.p+vec3f(0,RAY_BIAS,0);let delta=p+n*RAY_BIAS-origin;let d=length(delta);
  let incident=select(SUN,vec3f(0,1,0),broad);
  if(visible(origin,incident,56.)==0.){return 0.;}
  // Unlike an infinite sky segment a water-to-wall path has two exact endpoints:
  // never connect them across missing or dry bank geometry.
  let segment=visibilitySample(origin,delta/d,max(.001,d-.009));if(segment.x*segment.y==0.){return 0.;}
  let h=p.y-s.p.y;let focus=fluxFocus(s.p,h,select(SUN.xz/SUN.y,delta.xz/h,broad),broad);
  let power=select(SUN_POWER,sky(incident),broad);let f=waterReflectance(-incident,vec3f(0,1,0));
  return ALBEDO/PI_L*power*f*s.weight*focus*(1.-smoothstep(4.,5.5,h))*smoothstep(.05,.20,h);
}
fn caustic(p:vec3f,n:vec3f)->vec2f{
  if(n.y>=.65){return vec2f(0.);}
  let g=worldToCell(p);if(!wetOctant(g>>vec3u(2),9u)){return vec2f(0.);} // CPU's conservative receiver-to-water octant dilation
  var beam=WetPoint(vec3f(0),0.);var skyPatch=beam;
  for(var gy=g.y;gy>=worldToCell(p-vec3f(0,5.5,0)).y;gy--){
    let base=cellOrigin(vec3i(0,gy,0)).y;
    let heights=clamp(vec2f(p.y-base-4.,p.y-base),vec2f(0),vec2f(5.5));
    let sunA=p.xz+heights.x*SUN.xz/SUN.y;let sunB=p.xz+heights.y*SUN.xz/SUN.y;
    let softA=p.xz+n.xz*clamp(heights.x*.6,.22,1.8);let softB=p.xz+n.xz*clamp(heights.y*.6,.22,1.8);
    let rs=.18+.12*heights.y;let ra=.55+.32*heights.y;
    let m=min(min(sunA,sunB)-rs,min(softA,softB)-ra);let M=max(max(sunA,sunB)+rs,max(softA,softB)+ra);
    let lo=vec3i(worldToCell(vec3f(m.x,base+1.,m.y)));let hi=worldToCell(vec3f(M.x,base+1.,M.y));
    let oa=lo>>vec3u(2);let ob=hi>>vec3u(2);
    for(var oz=oa.z;oz<=ob.z;oz++){for(var ox=oa.x;ox<=ob.x;ox++){
      let o=vec3i(ox,oa.y,oz);if(!wetOctant(o,17u)){continue;}
      let a=max(lo,4*o);let b=min(hi,4*o+3);
      for(var z=a.z;z<=b.z;z++){for(var x=a.x;x<=b.x;x++){
        let cell=vec3i(x,gy,z);let word=tileAt(cell);if(tileId(word)==0u){continue;}let page=chunkTex(cell>>vec3u(3));let id=address(word,cell,page);let wet=table[id+3u];if(wet==0u){continue;}
        let count=select(1u,max(1u,table[id+2u]),(u32(page.w)>>25u)!=0u);
        for(var layer=0u;layer<count;layer++){
          let s=shapes[wet-1u+layer];let centre=cellOrigin(cell).xz+turn(s.c.xyz,inverseWord(word)).xz;
          let ext=select(s.h.xz,s.h.zx,(tileTurn(word)&1u)!=0u)-.003;let bounds=vec4f(centre-ext,centre+ext);
          let y=cellOrigin(cell).y+s.c.y+s.h.y;let h=p.y-y;if(h<=.05||h>5.5){continue;}
          let sunAim=vec3f(p.x+h*SUN.x/SUN.y,y,p.z+h*SUN.z/SUN.y);
          let softAim=vec3f(p.x,y,p.z)+vec3f(n.x,0,n.z)*clamp(h*.6,.22,1.8);
          let direct=wetCandidate(p,n,sunAim,bounds,.18+.12*h);let diffuse=wetCandidate(p,n,softAim,bounds,.55+.32*h);
          if((s.h.w==0.||distance(direct.p.xz,centre)<=s.h.w)&&direct.weight>beam.weight){beam=direct;}if((s.h.w==0.||distance(diffuse.p.xz,centre)<=s.h.w)&&diffuse.weight>skyPatch.weight){skyPatch=diffuse;}
        }
      }}
    }}
    if(max(beam.weight,skyPatch.weight)>0.){break;} // nearest eligible pool level, not a second storey below
  }
  return vec2f(reflectedFlux(beam,p,n,false),reflectedFlux(skyPatch,p,n,true));
}

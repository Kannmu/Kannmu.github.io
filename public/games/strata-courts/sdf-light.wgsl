// Achromatic radiance: source, BSDF, transmittance and the transport
// operator are scalar. Projecting onto intensity commutes with every bounce.
// E below denotes cosine-weighted irradiance divided by pi;
// a Lambertian scatter returns albedo * E. Neither visibility nor AO is a light source.
const PI_L=3.14159265;
const ALBEDO=.79;
const ROUGHNESS=.72;
const F0=.025;
const SUN=normalize(vec3f(-.42,.78,.46));
const SUN_POWER=14.;
// Apparent solar semidiameter (tan 0.266 degrees).
const SUN_RADIUS=.00465;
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
  let metre=vec3i(floor(p+n*RAY_BIAS));let page=bitcast<vec3u>(cam.worldChunk.xyz)+bitcast<vec3u>(metre>>vec3u(5));
  // Separate parallel treads and ledges along their normal, *not* along
  // the tangent axes. Curved surfaces keep the full metre of support.
  let side=normalClass(n);let axis=side/2u;let low=bitcast<vec3u>(metre)&vec3u(31u);
  let layer=select(0u,u32(8.*fract(p[axis]+n[axis]*RAY_BIAS)),abs(n[axis])==1.);
  let face=low.x|(low.y<<5u)|(low.z<<10u)|(side<<15u)|(layer<<18u);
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
  // Classify exact floor and sill boundaries from the air side.
  let offset=clamp(dot(n,fract(p+n*RAY_BIAS)-.5),-.875,.875);
  let level=u32(round(offset*(31./1.75)+15.5));
  return (pack2x16float(vec2f(e,0))&65535u)|(min(count,31u)<<16u)|(slopes.x<<21u)|(slopes.y<<24u)|(level<<27u);
}
fn cacheReturn(slot:u32,record:u32)->f32{
  if(atomicLoad(&surfaceSlots[slot].used)!=cam.size.z){atomicStore(&surfaceSlots[slot].used,cam.size.z);}
  return unpack2x16float(record).x;
}
fn residentSlot(key:vec2u)->u32{
  let first=4u*cacheSet(key);
  for(var j=first;j<first+4u;j++){
    // Sets fill in order; an empty way proves there cannot be a later match.
    if(cacheSamples(surfaceSlots[j].value)==0u){break;}if(all(surfaceSlots[j].key==key)){return j;}
  }return CACHE_MISS;
}
// The same metre and dominant axis need not mean the same surface:
// successive treads, reveals and coffer ribs often share both.
fn compatible(record:u32,p:vec3f,n:vec3f)->bool{
  let a=normalClass(n)/2u;let x=(a+1u)%3u;let y=(a+2u)%3u;
  let slope=vec2f(n[x],n[y])/abs(n[a]);
  let packed=vec2f(f32((record>>21u)&7u),f32((record>>24u)&7u));
  let plane=(f32(record>>27u)-15.5)*(1.75/31.);
  return abs(dot(n,fract(p+n*RAY_BIAS)-.5)-plane)<.09&&all(abs(slope*3.+3.-packed)<vec2f(1.25));
}
// The water field is outgoing hemispherical flux / pi, not stone
// irradiance. Keep the two identities disjoint even on a flooded tread.
fn fieldKey(p:vec3f,n:vec3f,wet:bool)->vec2u{
  return surfaceKey(p,n)^select(vec2u(0),vec2u(0x9e3779b9u,0xb5297a4du),wet);
}
fn fieldLight(p:vec3f,n:vec3f,wet:bool)->f32{
  let j=residentSlot(fieldKey(p,n,wet));if(j==CACHE_MISS){return 0.;}
  let record=surfaceSlots[j].value;if(!compatible(record,p,n)){return 0.;}
  return cacheReturn(j,record);
}
fn surfaceCache(p:vec3f,n:vec3f)->f32{return fieldLight(p,n,false);}
// Only the specular image needs a continuous footprint: do not blur real ray
// hits or mix irradiance across thin walls, creases, neighbouring floors or piers.
fn reflectedLight(p:vec3f,n:vec3f)->f32{
  let a=normalClass(n)/2u;let x=(a+1u)%3u;let y=(a+2u)%3u;let uv=vec2f(p[x],p[y])-.5;
  let f=fract(uv);var total=0.;var sum=0.;
  for(var j=0u;j<4u;j++){
    let ij=vec2u(j&1u,j>>1u);let w=select(1.-f,f,ij!=vec2u(0));let coord=vec2f(ij)-f;
    var delta=vec3f(0);delta[x]=coord.x;delta[y]=coord.y;delta[a]=-dot(n,delta)/n[a];
    let q=p+delta;let slot=residentSlot(surfaceKey(q,n));if(slot==CACHE_MISS){continue;}
    let record=surfaceSlots[slot].value;var donor=vec3f(0);donor[a]=sign(n[a]);
    donor[x]=(f32((record>>21u)&7u)-3.)/3.;donor[y]=(f32((record>>24u)&7u)-3.)/3.;donor=normalize(donor);
    let plane=(f32(record>>27u)-15.5)*(1.75/31.);let residual=abs(dot(donor,fract(q+n*RAY_BIAS)-.5)-plane);
    let weight=w.x*w.y*smoothstep(.935,.985,dot(n,donor))*(1.-smoothstep(.07,.14,residual));
    if(weight>0.){total+=weight;sum+=weight*cacheReturn(slot,record);}
  }
  // Fade partial support instead of stretching a lone surfel over a whole square.
  return sum/max(.7,total);
}
fn stampSlot(key:vec2u)->u32{
  let first=4u*cacheSet(key);var oldest=first;var age=0u;
  for(var j=first;j<first+4u;j++){
    if(cacheSamples(surfaceSlots[j].value)==0u||all(surfaceSlots[j].key==key)){return j;}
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
  let shift=vec2u(s,avalanche(s))+((cam.size.z*vec2u(3242174889u,2447445414u))>>vec2u(8));
  let rank=vec2f(rankAt(q),rankAt(q.yx*vec2u(3,5)+vec2u(3,11)));
  return fract(rank+vec2f(shift&vec2u(0xffffffu))/16777216.);
}
fn basis(n:vec3f)->mat3x3f{
  let t=normalize(cross(select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>.9),n));return mat3x3f(t,cross(n,t),n);
}
fn unitDisk(u:vec2f)->vec2f{let phi=6.2831853*u.y;return sqrt(u.x)*vec2f(cos(phi),sin(phi));}
fn cosineRay(n:vec3f,u:vec2f)->vec3f{return basis(n)*vec3f(unitDisk(u),sqrt(max(0.,1.-u.x)));}
fn sunSample(u:vec2f)->vec3f{return normalize(basis(SUN)*vec3f(SUN_RADIUS*unitDisk(u),1.));}
// Single scattering in a plane-parallel atmosphere. Integrate Beer extinction
// along the solar and view segments in vertical optical depth, factoring out
// ground-level direct normal irradiance. Use the analytic limit at equal slopes.
// Integral of sky(w)*max(w.y,0)/pi over the dome in SUN_POWER units.
// This only closes the exposed lower hemisphere on a primary miss.
const SKY_MEAN=.05418634*SUN_POWER;
fn sky(d:vec3f)->f32{
  if(d.y<0.){return 0.;}
  let mu=clamp(dot(d,SUN),-1.,1.);let g=.68;let a=1.+g*g-2.*g*mu;
  let phase=mix(.75*(1.+mu*mu),(1.-g*g)*inverseSqrt(a*a*a),.32)/(4.*PI_L);
  let tau=.32;let v=max(.001,d.y);let k=1.-v/SUN.y;
  if(abs(k)<.001){return SUN_POWER*phase*tau/v;}
  let integral=(1.-exp(-tau*k/v))/k;
  return SUN_POWER*phase*integral;
}
// A uniformly emitting disk with normal irradiance E subtends projected
// solid angle pi*sin(radius)^2. Only camera and mirror paths see it as
// radiance: next-event estimation already accounts for it on diffuse paths.
fn environment(d:vec3f)->f32{
  let r2=SUN_RADIUS*SUN_RADIUS;
  let beam=select(0.,SUN_POWER*(1.+r2)/(PI_L*r2),dot(d,SUN)>=inverseSqrt(1.+r2));
  return sky(d)+beam;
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
  if(footprint>.33){return vec4f(0);}
  let body=limestone(p,5u)*(.36*(1.-smoothstep(.09,.33,footprint)));
  if(footprint>.044){return body;}
  // Sparse pores cluster within a softer, slower-changing chalk matrix.
  let grit=limestone(p,49u);let w=(1.-smoothstep(.010,.044,footprint))*(.92+.32*body.x);
  let pore=grit.x<-.49;
  return body+w*vec4f(grit.x-1.6*max(0.,-grit.x-.49),grit.yzw*select(1.,2.6,pore));
}
// Reuse the same band-limited sample for both lobes. Mineral albedo
// modulates only diffuse reflection, never the dielectric highlight.
fn stoneSun(p:vec3f,n:vec3f,view:vec3f,l:vec3f,crystal:vec4f)->f32{
  if(dot(n,l)<=0.){return 0.;}
  let ns=normalize(n+.038*(crystal.yzw-n*dot(n,crystal.yzw)));
  return SUN_POWER*(stoneGain(crystal)*ALBEDO*orenNayar(ns,l,view)+ggx(ns,l,view,ROUGHNESS+.13*crystal.x))*visible(p+n*RAY_BIAS,l,56.);
}
fn stoneGain(crystal:vec4f)->f32{return clamp(1.+.142*crystal.x,.53,1./ALBEDO);}
fn transportDirect(p:vec3f,n:vec3f,view:vec3f,rand:vec2f)->f32{
  return stoneSun(p,n,view,sunSample(rand),stoneGrain(p,view,n));
}
// Diffuse radiance leaving the first surface along -d. Specular highlights
// are not diffuse bounce. On a cold cache there is still a REAL secondary shadow.
fn incident(origin:vec3f,d:vec3f,h:Hit,rand:vec2f)->vec3f{
  if(h.word==0u){
    let e=select(0.,sky(d),h.t>=0.||h.t< -RAY_BIAS);return vec3f(e,0.,f32(h.t>=0.));
  }
  let p=fma(d,vec3f(h.t),origin);
  if(shapes[h.op].c.w==7.){
    let wet=fieldLight(p,vec3f(0,1,0),true);return vec3f(wet,1.,1.);
  }
  let n=normal(h,d);let sun=sunSample(rand);
  var beam=0.;var known=1.;if(dot(n,sun)>0.){
    let v=visibilitySample(p+n*RAY_BIAS,sun,56.);beam=SUN_POWER*orenNayar(n,sun,-d)*v.x;known=v.y;
  }
  return vec3f(ALBEDO*(beam+surfaceCache(p,n)),1.,known);
}
fn gatherRay(origin:vec3f,d:vec3f,far:f32,rand:vec2f)->vec3f{
  return incident(origin,d,traceTransport(origin,d,far,false),rand);
}
// Interleaved 4×4 quadrature. Each stratum owns one subgrid of rays;
// neighbouring pixels sample opposite azimuths. A common Cranley–Patterson
// shift preserves stratification across the radial and angular wrap.
fn diffuseSample(pixel:vec2u,dim:u32)->vec2f{
  let f=pixel&vec2u(3u);let phase=vec2u(f.y&1u,(f.y>>1u)+(f.x&2u)+4u*((f.x^f.y)&1u));
  // Share the subcell shift among four neighbouring quadratures. DDA
  // lanes with parallel directions visit similar bins. Keep this scramble
  // fixed: a second copy of the temporal shift would bias the marginals.
  let tile=pixel>>vec2u(3);
  let bits=avalanche((tile.x*0x85ebca77u)^(tile.y*0xc2b2ae3du)^avalanche(dim));
  let jittered=(vec2f(vec2u(bits&65535u,bits>>16u))+.5)/65536.;
  let rot=vec2f((vec2u(cam.size.z)*vec2u(3242174889u,2447445414u))>>vec2u(8))/16777216.;
  return fract(rot+(vec2f(phase)+jittered)*vec2f(.5,.125));
}
fn transportGI(p:vec3f,n:vec3f,pixel:vec2u,samples:u32)->vec3f{
  let count=clamp(samples,1u,2u);var result=vec3f(0.);
  for(var i=0u;i<count;i++){
    let u=diffuseSample(pixel,3u+i*2u);
    let d=cosineRay(n,vec2f((f32(i)+u.x)/f32(count),u.y));
    let l=gatherRay(p+n*RAY_BIAS,d,36.,lightNoise(pixel,4u+i*2u));
    result+=vec3f(ALBEDO*l.x,l.y,ALBEDO*l.x*l.y);
  }return result/f32(count);
}

// One elected writer per set and dispatch. A separate publish pass makes the
// previous field immutable while secondary rays read it (no torn keys or in-pass feedback).
fn cacheStage(i:u32,p:vec3f,n:vec3f,mat:u32,valid:bool){
  activeCacheList[i].dst=CACHE_MISS;activeCacheList[i].setID=CACHE_MISS;
  if(!valid||mat==3u){return;}
  let key=fieldKey(p,n,mat==2u);let s=cacheSet(key);activeCacheList[i].key=key;activeCacheList[i].setID=s;
  activeCacheList[i].p=vec4f(p,0);activeCacheList[i].n=vec4f(n,f32(mat));atomicMax(&elected[s],i+1u);
}
@compute @workgroup_size(64) fn updateRadianceCache(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let w=activeCacheList[i];if(w.setID==CACHE_MISS){return;}
  if(atomicLoad(&elected[w.setID])!=i+1u){return;}
  // One of the four rays carries its next vertex forward. Recycle the
  // work record after election: its position isn't needed for publication.
  // Re-seeding one cohort each frame bounds a walk to four vertices.
  let origin=w.p.xyz+w.n.xyz*RAY_BIAS;var sum=0.;
  let pixel=vec2u(w.key.x,w.key.y>>16u);
  for(var j=0u;j<4u;j++){
    let u=lightNoise(pixel,9u+j*2u);let d=cosineRay(w.n.xyz,vec2f((f32(j)+u.x)*.25,u.y));
    let random=lightNoise(pixel,10u+j*2u);
    if(w.n.w==2.){
      let wet=poolExitance(w.p.xyz,d,random,pixel,j);if(wet.y==0.){return;}sum+=wet.x;continue;
    }
    let h=traceTransport(origin,d,36.,false);
    if(j==((i+cam.size.z)&3u)&&h.word!=0u){
      activeCacheList[i].p=vec4f(fma(d,vec3f(h.t),origin),1.);
      activeCacheList[i].n=vec4f(normal(h,d),f32(surfaceMaterial(h)));
    }
    let l=incident(origin,d,h,random);if(l.z==0.){return;}sum+=l.x;
  }
  let dst=stampSlot(w.key);let previous=surfaceSlots[dst].value;let same=all(surfaceSlots[dst].key==w.key)&&compatible(previous,w.p.xyz,w.n.xyz);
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
const ETA=.75;
// One extinction coefficient in inverse metres on BOTH legs; reciprocal
// attenuation along a path is exp(-sigma*(s_in+s_out)).
const WATER_EXTINCTION=1.24;
fn transmission(distance:f32)->f32{return exp(-WATER_EXTINCTION*distance);}

// Unpolarized dielectric Fresnel for the air-to-water interface.
fn waterReflectance(rd:vec3f,n:vec3f)->f32{
  let c=clamp(dot(-rd,n),0.,1.);let t=sqrt(1.-ETA*ETA*(1.-c*c));
  let rs=(ETA*c-t)/(ETA*c+t);let rp=(c-ETA*t)/(c+ETA*t);return .5*(rs*rs+rp*rp);
}
// Trace the two different solar segments. A horizontal beam footprint
// carries E_air * cos(theta_air), so irradiance normal to the underwater
// direction needs cos(theta_air)/cos(theta_water) after refraction.
fn bedBeam(p:vec3f,n:vec3f,view:vec3f,level:f32,rand:vec2f)->vec2f{
  let air=sunSample(rand);let up=vec3f(0,1,0);let wet=-refract(-air,up,ETA);
  if(dot(n,wet)<=0.){return vec2f(0.,1.);}
  let start=p+n*RAY_BIAS;let distance=max(0.,level-start.y)/wet.y;
  if(distance>RAY_BIAS){let h=shadowTrace(start,wet,distance);if(h!=0.){return vec2f(0.,f32(h>0.));}}
  let q=start+distance*wet;let v=visibilitySample(q,air,56.);
  let transmitted=air.y/wet.y*(1.-waterReflectance(-air,up))*transmission(distance);
  return vec2f(v.x*SUN_POWER*transmitted*(ALBEDO*orenNayar(n,wet,view)+ggx(n,wet,view,ROUGHNESS)),v.y);
}
// Integrate on the air side of the interface. Etendue conservation
// cancels the n² radiance gain against solid-angle compression. The cosine
// density in air leaves cos(bed,wet)/cos(up,wet) after changing variables.
fn bedDiffuse(p:vec3f,n:vec3f,level:f32,u:vec2f,rand:vec2f)->vec2f{
  let up=vec3f(0,1,0);let air=cosineRay(up,u);let wet=-refract(-air,up,ETA);
  let start=p+n*RAY_BIAS;let distance=max(0.,level-start.y)/wet.y;
  if(dot(n,wet)<=0.){return vec2f(0.,1.);}
  let h=shadowTrace(start,wet,distance);if(h!=0.){return vec2f(0.,f32(h>0.));}
  let incident=gatherRay(start+distance*wet+up*RAY_BIAS,air,36.,rand);
  let scale=ALBEDO*(dot(n,wet)/wet.y)*(1.-waterReflectance(-air,up))*transmission(distance);
  return vec2f(scale*incident.x,incident.z);
}
// Project the pool BSDF onto the cosine moment needed by diffuse
// receivers. The camera still resolves its own two directional paths.
// A single uniform variate selects the Fresnel branch, then is rescaled
// within that interval for the next event. Do not count the solar image
// here: its delta path is integrated explicitly by caustic().
fn poolExitance(q:vec3f,outgoing:vec3f,u:vec2f,pixel:vec2u,j:u32)->vec2f{
  let up=vec3f(0,1,0);let f=waterReflectance(-outgoing,up);
  let reflected=u.x<f;
  let d=select(refract(-outgoing,up,ETA),reflect(-outgoing,up),reflected);
  let o=q+select(-up,up,reflected)*RAY_BIAS;let hit=traceTransport(o,d,36.,true);
  if(reflected){return incident(o,d,hit,vec2f(u.x/f,u.y)).xz;}
  if(hit.word==0u){return vec2f(0.,f32(hit.t>=0.));}
  let b=fma(d,vec3f(hit.t),o);let n=normal(hit,d);
  let beam=bedBeam(b,n,-d,q.y,vec2f((u.x-f)/(1.-f),u.y));
  let e=bedDiffuse(b,n,q.y,lightNoise(pixel,31u+j*2u),lightNoise(pixel,32u+j*2u));
  return vec2f(ETA*ETA*transmission(hit.t)*(beam.x+e.x),beam.y*e.y);
}
struct Water {bed:vec2f,mirror:f32,distance:f32}
fn waterTerms(p:vec3f,rd:vec3f,pixel:vec2u)->Water{
  let n=waterNormal(p);let fres=waterReflectance(rd,n);let d=reflect(rd,n);let start=p+vec3f(0,RAY_BIAS,0);
  let h=traceTransport(start,d,48.,true);var mirror=0.;var reused=false;
  if(h.word!=0u){let hp=fma(d,vec3f(h.t),start);let hn=normal(h,d);
    // Reuse only view-independent diffuse return at the independently
    // traced vertex. The reflected BRDF is evaluated in direction -d,
    // never copied from a previous camera direction or a TAA silhouette.
    var diffuse=0.;
    let prevPixel=vec2i(floor(oldPixel(hp,d,false)+.5));
    if(prev.eye.w>0.&&all(prevPixel>=vec2i(0))&&all(prevPixel<vec2i(cam.size.xy))){
      let z=textureLoad(oldDepth,prevPixel,0).x;let gn=previousGeom(prevPixel);
      if(z>0.&&gn.z==shapes[h.op].c.w&&dot(unOct(gn.xy),hn)>.97&&length(oldPoint(prevPixel,z)-hp)<.035+.002*h.t){
        diffuse=textureLoad(fieldTex,prevPixel,0).y;reused=true;
      }
    }
    if(!reused){diffuse=ALBEDO*reflectedLight(hp,hn);}
    let crystal=stoneGrain(hp,-d,hn);
    mirror=stoneSun(hp,hn,-d,sunSample(lightNoise(pixel,24u)),crystal)+stoneGain(crystal)*diffuse;
  }else if(h.t>=0.||h.t< -RAY_BIAS){mirror=environment(d);}
  let through=refract(rd,n,ETA);let origin=p+through*RAY_BIAS;let bed=traceTransport(origin,through,48.,true);
  if(bed.word==0u){return Water(vec2f(0),fres*mirror,0.);}
  let bp=fma(through,vec3f(bed.t),origin);let bn=normal(bed,through);
  let beam=bedBeam(bp,bn,-through,p.y,lightNoise(pixel,25u)).x;
  let e=bedDiffuse(bp,bn,p.y,diffuseSample(pixel,27u),lightNoise(pixel,28u));
  // Radiance divided by index squared is invariant along the exit ray.
  let attenuation=ETA*ETA*(1.-fres)*transmission(bed.t);
  return Water(attenuation*vec2f(beam,e.x),fres*mirror,bed.t);
}

fn wetOctant(o:vec3i,shift:u32)->bool{
  let cc=o>>vec3u(1);let tag=chunkTex(cc);let b=vec3u(o)&vec3u(1u);
  return chunkValid(tag,cc)&&((u32(tag.w)>>(shift+b.x+2u*b.z+4u*b.y))&1u)!=0u;
}
// Flux compression of neighbouring reflected rays, not a pattern painted on the
// receiver. For an incident pencil tangent t = light.xz/light.y, the horizontal
// ray map has Jacobian I - 2*h*(I + t*t')*H, where H is the water height Hessian.
// Regularize folds at finite angular resolution.
fn fluxFocus(q:vec3f,h:f32,tanL:vec2f)->f32{
  let phase=(q.xz+32.*vec2f(cam.worldChunk.xz&vec2i(3)))*(.049087385); // exactly periodic at 128 m
  let k=array<vec2f,3>(vec2f(103,59),vec2f(-63,129),vec2f(171,-89));
  let amp=vec3f(.00132,.000815,.00038);let freq=vec3f(.53,-.42,.37);var hess=mat2x2f(vec2f(0),vec2f(0));
  for(var i=0u;i<3u;i++){
    let k0=k[i]*.049087385;let v=-amp[i]*sin(dot(k[i],phase)+freq[i]*cam.front.w);
    hess+=mat2x2f(k0*k0.x,k0*k0.y)*v;
  }
  let eye2=mat2x2f(vec2f(1,0),vec2f(0,1));let map=eye2-2.*h*(eye2+mat2x2f(tanL*tanL.x,tanL*tanL.y))*hess;
  let blur=.28;let area=determinant(map);
  return min(2.6,sqrt((1.+blur*blur)/(area*area+blur*blur)));
}
// Method of images. All pool levels are horizontal, so every possible
// specular point lies on ONE half-line, regardless of level. Its first
// intersection handles disks, shorelines, baffles and stacked basins alike.
// First-order wave focusing uses the Jacobian at the planar solution.
fn caustic(p:vec3f,n:vec3f,sun:vec3f)->f32{
  let d=vec3f(sun.x,-sun.y,sun.z);let cosine=dot(n,d);
  if(cosine<=0.||!wetOctant(worldToCell(p)>>vec3u(2),9u)){return 0.;}
  let origin=p+n*RAY_BIAS;let hit=traceTransport(origin,d,16.,false);
  if(hit.word==0u||shapes[hit.op].c.w!=7.||hit.t<=RAY_BIAS){return 0.;}
  let q=fma(d,vec3f(hit.t),origin);let up=vec3f(0,1,0);
  let v=visibilitySample(q+up*RAY_BIAS,sun,56.);
  if(v.x==0.){return 0.;}
  return (SUN_POWER*ALBEDO/PI_L)*cosine*waterReflectance(-sun,up)*fluxFocus(q,p.y-q.y,sun.xz/sun.y);
}

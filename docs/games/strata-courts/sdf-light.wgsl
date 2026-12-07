// Monochrome transport. E below denotes cosine-weighted irradiance divided by pi;
// a Lambertian scatter returns albedo * E. Cache values are full outgoing diffuse L, not E.
const PI_L=3.14159265;
const ALBEDO=.84;
const ROUGHNESS=.72;
const F0=.025;
const SUN=normalize(vec3f(-.42,.78,.46));
const SUN_POWER=9.5;
const SUN_RADIUS=.014;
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
const NEAR_SETS=65536u;const FAR_SETS=32768u;
fn nearSurface(p:vec3f)->bool{let v=p-cam.eye.xyz;return dot(v,v)<24.*24.;}
fn cellKey(cell:vec3i,cls:u32,fine:bool)->vec2u{
  // Local signed cell split BEFORE combining integer world pages; no distant f32.
  let shift=select(5u,6u,fine);let page=bitcast<vec3u>(cam.worldChunk.xyz)+bitcast<vec3u>(cell>>vec3u(shift));
  let low=bitcast<vec3u>(cell)&vec3u((1u<<shift)-1u);let face=low.x|(low.y<<6u)|(low.z<<12u)|(cls<<18u);
  let x=avalanche((page.x*0x9e3779b9u)^(page.y*0x85ebca77u)^(page.z*0xc2b2ae3du)^face^bitcast<u32>(cam.ring.w));
  // The verifier is never used as a table address. An independent mixed-radix
  // fingerprint suffices; running four additional avalanches per tap does not.
  let y=page.x*0x165667b1u+page.y*0x27d4eb2du+page.z*0x94d049bbu+face*0xbf58476du;
  return vec2u(x,(y&0x7fffffffu)|select(0u,0x80000000u,fine));
}
fn levelKey(p:vec3f,n:vec3f,fine:bool)->vec2u{return cellKey(vec3i(floor(p*select(1.,2.,fine))),normalClass(n),fine);}
fn cacheSet(key:vec2u)->u32{return select(NEAR_SETS+(key.x&(FAR_SETS-1u)),key.x&(NEAR_SETS-1u),key.y>>31u!=0u);}
fn cacheSamples(v:u32)->u32{return (v>>16u)&31u;}
fn outgoing(record:u32)->f32{return unpack2x16float(record&32767u).x;}
// Sign bit of non-negative half-float L encodes provisional (including black).
// Upper word: 5-bit confidence, two signed tangent slopes, signed plane offset.
fn packSurfel(e:f32,count:u32,p:vec3f,n:vec3f)->u32{
  let a=normalClass(n)/2u;let t=(a+1u)%3u;let b=(a+2u)%3u;
  let slopes=vec2u(round(3.*vec2f(n[t],n[b])/abs(n[a]))+3.);
  let offset=clamp(dot(n,fract(p)-.5),-.875,.875);
  let level=u32(round(offset*(31./1.75)+15.5));
  return (pack2x16float(vec2f(e,0))&32767u)|(min(count,31u)<<16u)|(slopes.x<<21u)|(slopes.y<<24u)|(level<<27u);
}
// The high byte is the UNORM fraction of total outgoing L due to indirect
// transport. The remaining 24-bit age uses modular subtraction for LRU. The
// fraction stays immutable during reads, including concurrent same-frame touches.
const AGE_MASK=0x00ffffffu;
fn cacheTouch(slot:u32){let stamp=atomicLoad(&surfaceSlots[slot].used);let age=cam.size.z&AGE_MASK;
  if((stamp&AGE_MASK)!=age){atomicStore(&surfaceSlots[slot].used,(stamp&~AGE_MASK)|age);}}
fn diffusePart(slot:u32)->f32{return f32(atomicLoad(&surfaceSlots[slot].used)>>24u)/255.;}
fn residentSlot(key:vec2u)->u32{
  let first=4u*cacheSet(key);for(var j=first;j<first+4u;j++){
    if(cacheSamples(surfaceSlots[j].value)==0u){break;}if(all(surfaceSlots[j].key==key)){return j;}
  }return CACHE_MISS;
}
fn chart(v:vec3f,a:u32)->vec3f{return select(select(v,v.zxy,a==1u),v.yzx,a==0u);}
fn fromChart(v:vec3i,a:u32)->vec3i{return select(select(v,v.yzx,a==1u),v.zxy,a==0u);}
fn planeSupport(record:u32,c:vec3f,n:vec3f,spacing:f32)->f32{
  let slopes=(vec2f(vec2u((record>>21u)&7u,(record>>24u)&7u))-3.)/3.;let donor=vec3f(slopes,sign(n.z));
  let inv=inverseSqrt(1.+dot(slopes,slopes));let plane=(f32(record>>27u)-15.5)*(1.75/31.);
  let residual=abs(dot(donor,c)*inv-plane)*spacing;
  return smoothstep(.945,.985,dot(n,donor)*inv)*(1.-smoothstep(.055,.12,residual));
}
// Express the entire 2x2 stencil in tangent-chart coordinates once. Donors
// are at texel centres, so only their axial offset contributes to the plane
// residual; no per-tap normal classification, 3D solve or world-space divide.
fn smoothLevel(p:vec3f,n:vec3f,cls:u32,fine:bool,diffuseOnly:bool)->vec4f{
  let scale=select(1.,2.,fine);let spacing=select(1.,.5,fine);let a=cls/2u;
  let cp=chart(p,a)*scale;let cn=chart(n,a);let uv=cp.xy-.5;let base=vec2i(floor(uv));let f=fract(uv);
  let slope=-cn.xy/cn.z;let z0=cp.z-dot(slope,f);var wsum=0.;var est=vec3f(0.);var strongest=0.;var touched=CACHE_MISS;
  for(var j=0u;j<4u;j++){
    let ij=vec2u(j&1u,j>>1u);let z=z0+dot(slope,vec2f(ij));let cell=fromChart(vec3i(base+vec2i(ij),i32(floor(z))),a);
    let slot=residentSlot(cellKey(cell,cls,fine));if(slot==CACHE_MISS){continue;}let record=surfaceSlots[slot].value;
    let w=select(1.-f,f,ij!=vec2u(0));let weight=w.x*w.y*planeSupport(record,vec3f(0.,0.,fract(z)-.5),cn,spacing);
    if(weight>strongest){strongest=weight;touched=slot;}wsum+=weight;var source=outgoing(record);if(diffuseOnly){source*=diffusePart(slot);}est+=weight*vec3f(source,f32(cacheSamples(record)),f32((record&32768u)!=0u));
  }
  if(touched!=CACHE_MISS){cacheTouch(touched);}est/=max(wsum,1e-8);return vec4f(est.x,wsum,est.yz);
}
fn sampleComponent(p:vec3f,n:vec3f,diffuseOnly:bool)->vec4f{
  let cls=normalClass(n);if(nearSurface(p)){let a=smoothLevel(p,n,cls,true,diffuseOnly);if(a.y>.01){return vec4f(a.x,1.,a.zw);}}
  let a=smoothLevel(p,n,cls,false,diffuseOnly);return vec4f(a.x,select(0.,2.,a.y>.00001),a.zw);
}
fn sampleCacheSmooth(p:vec3f,n:vec3f)->vec4f{return sampleComponent(p,n,false);}
fn cacheProbe(p:vec3f,n:vec3f)->vec4f{return sampleCacheSmooth(p,n);}
fn stampSlot(key:vec2u)->u32{
  let first=4u*cacheSet(key);var oldest=first;var age=0u;
  for(var j=first;j<first+4u;j++){
    if(surfaceSlots[j].value>>16u==0u||all(surfaceSlots[j].key==key)){return j;}
    let elapsed=(cam.size.z-atomicLoad(&surfaceSlots[j].used))&AGE_MASK;if(elapsed>age){oldest=j;age=elapsed;}
  }return oldest;
}
fn rankAt(q:vec2u)->f32{
  let i=(q.x&15u)+16u*(q.y&15u);return (f32((blue[i/4u]>>((i&3u)*8u))&255u)+.5)/256.;
}
fn lightNoise(pixel:vec2u,dim:u32)->vec2f{
  // Adjacent dispatch tiles must not share the same 16x16 phase. D4 plus a
  // toroidal translation is a bijection: all 256 blue ranks survive in each tile.
  let tile=pixel>>vec2u(4);let s=avalanche((tile.x*0x85ebca77u)^(tile.y*0xc2b2ae3du)^avalanche(dim+17u));
  var q=pixel&vec2u(15);q=select(q,q.yx,(s&1u)!=0u);
  q=select(q,15u-q,(vec2u(s)&vec2u(2,4))!=vec2u(0));q+=vec2u(s>>3u,s>>11u);
  let i=f32((cam.size.z-1u)%65536u);return fract(vec2f(rankAt(q),rankAt(q.yx*vec2u(3,5)+vec2u(3,11)))+i*vec2f(.754877666,.569840296));
}
// Fix the area-sun phase to a world tangent chart instead of the camera
// framebuffer. A fine 4 cm lattice breaks up neighbouring receiver samples;
// 32 m rebases are whole 800-texel pages, and the frame R2 still covers the disk.
fn sunNoise(p:vec3f,n:vec3f)->vec2f{
  let axis=normalClass(n)/2u;let cp=chart(p,axis);let local=bitcast<vec2u>(vec2i(floor(cp.xy*25.)));
  let chunk=cam.worldChunk.xyz;let cc=select(select(chunk.xy,chunk.zx,axis==1u),chunk.yz,axis==0u);
  return lightNoise(local+800u*bitcast<vec2u>(cc),0u);
}
fn basis(n:vec3f)->mat3x3f{
  let t=normalize(cross(select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>.9),n));return mat3x3f(t,cross(n,t),n);
}
fn unitDisk(u:vec2f)->vec2f{let phi=6.2831853*u.y;return sqrt(u.x)*vec2f(cos(phi),sin(phi));}
fn cosineRay(n:vec3f,u:vec2f)->vec3f{return basis(n)*vec3f(unitDisk(u),sqrt(max(0.,1.-u.x)));}
fn sunSample(u:vec2f)->vec3f{return normalize(basis(SUN)*vec3f(SUN_RADIUS*unitDisk(u),1.));}
fn sky(d:vec3f)->f32{
  return mix(1.6,3.4,smoothstep(0.,1.,d.y))+1.1*pow(max(dot(d,SUN),0.),24.);
}
// Negative termination is unknown, not an unobstructed ray. Cache estimators
// distinguish a missing path (drop from the denominator) from real black.
fn visibilitySample(ro:vec3f,d:vec3f,far:f32)->vec2f{
  let s=shadowTrace(ro,d,far);return vec2f(f32(s==0.),f32(s>=0.));
}
fn visible(ro:vec3f,d:vec3f,far:f32)->f32{return visibilitySample(ro,d,far).x;}
fn orenNayar(n:vec3f,l:vec3f,v:vec3f)->f32{
  let nl=max(0.,dot(n,l));let nv=max(0.,dot(n,v));let sigma2=ROUGHNESS*ROUGHNESS;
  let a=1.-.5*sigma2/(sigma2+.33);let b=.45*sigma2/(sigma2+.09);
  return nl*(a+b*max(0.,dot(l,v)-nl*nv)/max(.001,max(nl,nv)))/PI_L;
}
fn ggx(n:vec3f,l:vec3f,v:vec3f)->f32{
  let nl=dot(n,l);let nv=dot(n,v);if(min(nl,nv)<=0.){return 0.;}
  let h=normalize(l+v);let nh=max(0.,dot(n,h));let vh=clamp(dot(v,h),0.,1.);
  let a2=ROUGHNESS*ROUGHNESS*ROUGHNESS*ROUGHNESS;let m=nh*nh*(a2-1.)+1.;let d=a2/(PI_L*m*m);
  let f=F0+(1.-F0)*pow(1.-vh,5.);
  let vis=.5/max(.0001,nl*sqrt(a2+nv*nv*(1.-a2))+nv*sqrt(a2+nl*nl*(1.-a2)));
  return nl*d*f*vis;
}
// Display-only sunlight at a streaming frontier. The sun ray must first
// clear a real resident segment, then a point on that segment must see 12 m
// of *certified* overhead space. A blocked ray, roof, or unknown origin stays
// dark; this prediction is NEVER used by the world-space cache estimator.
// The macro WFC guarantees void ABOVE this plane. A finite local transport
// radius is not a sky emitter; known empty pages below the plane can still be
// eclipsed by a wall farther along the same ray. Work in camera-relative metres.
fn skyDistance(ro:vec3f,d:vec3f)->f32{
  if(d.y<=0.){return INF;}return max(0.,SKY_BOUNDARY_Y-32.*f32(cam.worldChunk.y)-ro.y)/d.y;
}
fn environmentAfter(ro:vec3f,d:vec3f,far:f32,escape:f32)->vec2f{
  if(d.y<=0.){return vec2f(0.,1.);}if(escape<=far){return vec2f(sky(d),1.);}
  if(escape>240.){return vec2f(0.);}let v=visibilitySample(ro+d*far,d,escape-far);return vec2f(sky(d)*v.x,v.y);
}
fn displaySun(ro:vec3f,l:vec3f)->f32{
  let roof=skyDistance(ro,l);if(roof>256.){return 0.;}let t=shadowTrace(ro,l,roof);if(t>=0.){return f32(t==0.);}let prefix=-t;if(prefix<2.){return 0.;}
  let witness=ro+l*min(prefix*.50,8.);let up=shadowTrace(witness,vec3f(0,1,0),12.);
  return f32(up==0.)*smoothstep(2.,6.,prefix);
}
fn transportDirect(p:vec3f,n:vec3f,view:vec3f,rand:vec2f)->f32{
  let l=sunSample(rand);if(dot(n,l)<=0.){return 0.;}
  return SUN_POWER*(ALBEDO*orenNayar(n,l,view)+ggx(n,l,view))*displaySun(p+n*RAY_BIAS,l);
}
// A 24 m cosine bounce; on miss, only an unoccluded continuation to the
// actual WFC roof can return directional sky. A masonry hit reads outgoing L.
struct BounceSample{p:vec3f,t:f32,n:vec3f,l:f32,hit:f32,known:f32,cold:bool,provisional:bool}
fn gatherLocal(origin:vec3f,d:vec3f,verifyDistantSky:bool)->BounceSample{
  let escape=skyDistance(origin,d);let h=traceTransport(origin,d,min(24.,escape),true);
  if(h.word==0u){var env=vec2f(0.);if(h.t>=0.){
    if(verifyDistantSky||escape<=24.||d.y<=0.){env=environmentAfter(origin,d,24.,escape);}
    // Otherwise we have NO certificate for the space beyond 24 m. The screen
    // estimator can only use a matched receiver prior, never the distant sky.
  }
    return BounceSample(vec3f(0),h.t,vec3f(0),env.x,0.,env.y,false,env.y==0.);}
  let p=fma(d,vec3f(h.t),origin);let n=fastNormal(h,d);let r=sampleCacheSmooth(p,n);
  return BounceSample(p,h.t,n,r.x,1.,1.,r.y==0.,r.w>0.);
}
fn gatherRay(origin:vec3f,d:vec3f)->BounceSample{return gatherLocal(origin,d,true);}
fn screenSample(s:BounceSample,weight:f32,prior:vec4f,rawOnly:bool)->vec3f{
  if(s.known==0.&&s.hit==0.&&prior.y>0.&&!rawOnly){return vec3f(prior.x,0.,0.);}
  return contribution(s)*vec3f(weight,1.,weight);
}
fn contribution(s:BounceSample)->vec3f{return vec3f(ALBEDO*s.l,s.hit,ALBEDO*s.l*s.hit);}
struct ColdPoint{p:vec3f,frame:u32,chunk:vec3i,normal:u32}
@group(0) @binding(36) var<storage,read_write> coldPoints:array<ColdPoint>;
fn coldBudget()->u32{return cam.size.w*35u/100u;}
fn compactSize()->vec2u{return vec2u((cam.size.x+1u)/2u,select(cam.size.y,(cam.size.y+1u)/2u,cam.options.y>0.));}
// Reserve disjoint lanes for GI, reflected and refracted hits. Within each lane
// choose ONE dispatch texel per frame, using quotient/remainder strata (no
// overflow of pixelCount*budget). No unordered stores, counter or global spin.
fn queueCold(p:vec3f,n:vec3f,pixel:vec2u,leg:u32){
  let budget=coldBudget();let split=budget*3u/4u;let middle=(budget+split)/2u;
  let start=select(select(budget/5u,split,leg==1u),middle,leg==2u);let end=select(select(split,middle,leg==1u),budget,leg==2u);
  let dims=select(compactSize(),cam.size.xy,leg!=0u);let count=dims.x*dims.y;let lanes=min(end-start,count);
  if(lanes==0u||any(pixel>=dims)){return;}let i=pixel.x+pixel.y*dims.x;let width=count/lanes;let extra=count%lanes;
  let wide=(width+1u)*extra;let lane=select(extra+(i-min(i,wide))/width,i/(width+1u),i<wide);
  let begin=lane*width+min(lane,extra);let choice=avalanche((cam.size.z*0x85ebca77u)^(start+lane))%(width+u32(lane<extra));
  if(i==begin+choice){coldPoints[start+lane]=ColdPoint(p,cam.size.z^bitcast<u32>(cam.ring.w),cam.worldChunk.xyz,pack4x8snorm(vec4f(n,0)));}
}
// Two disjoint 16-byte/texel banks: cosine-domain direction, represented M,
// Wsum/M, last positive target. The target has a floor (black has support).
// Work in the unit-square cosine proposal domain: no extra cosine or pi.
@group(0) @binding(32) var oldReservoir:texture_2d<u32>;
@group(0) @binding(33) var newReservoir:texture_storage_2d<rgba32uint,write>;
fn clearReservoir(q:vec2u){textureStore(newReservoir,q,vec4u(0));}
fn oldProposal(q:vec2i)->vec4u{if(any(q<vec2i(0))||any(q>=vec2i(textureDimensions(oldReservoir)))){return vec4u(0);}return textureLoad(oldReservoir,q,0);}
fn guideTarget(l:f32)->f32{return clamp(.25+l,.25,8.);}
fn reservoirGI(p:vec3f,n:vec3f,q:vec2u,samples:u32,temporal:vec2i,spatial:vec2i)->vec4f{
  let prior=sampleComponent(p,n,true);let expected=select(1.,guideTarget(prior.x/ALBEDO),prior.y>0.);let a=oldProposal(temporal);var b=vec4u(0);if(any(temporal!=spatial)){b=oldProposal(spatial);}
  // Use last-frame L as a cheap *selection proxy*, not a visibility test. A
  // historical sample represents M cosine draws with correction Wavg/Told.
  // With proxy=Told, its group weight simplifies to m*Wavg. The fresh group
  // gets at least as many draws in expectation as all donors (avoids lock-in).
  let ma=min(2u,a.y);let mb=min(1u,b.y);let mf=max(1u,ma+mb);let net=mf+ma+mb;
  let wa=f32(ma)*bitcast<f32>(a.z);let wb=f32(mb)*bitcast<f32>(b.z);let wf=f32(mf)*expected;let sum=wf+wa+wb;
  let coin=lightNoise(q,27u).x*sum;var u=lightNoise(q,3u);var proxy=expected;
  // The cheap fresh target comes from a measured receiver, on the same
  // target scale as the temporal/spatial samples; it cancels in correction.
  if(coin<wa){u=unpack2x16unorm(a.x);proxy=bitcast<f32>(a.w);}else if(coin<wa+wb){u=unpack2x16unorm(b.x);proxy=bitcast<f32>(b.w);}
  let correction=sum/(f32(net)*proxy);let start=p+n*RAY_BIAS;
  // Exactly one current-geometry traversal for the winner, including new
  // occluders. Never add old radiance or average a blocked sample as visible.
  let s=gatherLocal(start,cosineRay(n,u),false);if(s.cold){queueCold(s.p,s.n,q,0u);}
  // x/z estimate energy; y is the literal fraction of traced rays that hit,
  // not a radiance-weighted probability (which could exceed 1 per texel).
  let rawOnly=cam.options.x==25.;var light=screenSample(s,correction,prior,rawOnly);var cert=f32(!s.provisional&&!s.cold);
  var densityWeight=guideTarget(s.l);var avg=densityWeight*correction;var m=net;
  if(samples>1u){let v=lightNoise(q,5u);let fresh=gatherLocal(start,cosineRay(n,v),false);
    if(fresh.cold&&!s.cold){queueCold(fresh.p,fresh.n,q,0u);}light=(light+screenSample(fresh,1.,prior,rawOnly))*.5;
    cert=min(cert,f32(!fresh.provisional&&!fresh.cold));let t=guideTarget(fresh.l);
    if(lightNoise(q,28u).x*(avg+t)<t){u=v;densityWeight=t;}avg=(avg+t)*.5;m+=1u;
  }
  // Store the proposal, not a visibility/radiance certificate. Discarding all
  // cold or occluded directions would condition the reused PDF on brightness.
  // The next frame re-traces it; .w in the GI field separately marks evidence.
  textureStore(newReservoir,q,vec4u(pack2x16unorm(u),m,bitcast<u32>(avg),bitcast<u32>(densityWeight)));
  // This prior contains ONLY diffuse returns: direct sun is already evaluated
  // in traceLighting. Each update represents four different cosine draws.
  // Use confidence as bounded effective sample size, not brightness; never
  // fabricate ambient when the atlas has no matching donor.
  if(!rawOnly&&prior.y>0.){let mass=clamp(2.+2.5*prior.z,2.,12.)*select(1.,.35,prior.w>0.);
    let w=mass/(mass+f32(clamp(samples,1u,2u)));light.x=mix(light.x,prior.x,w);cert=max(cert,w);}
  return vec4f(light,cert);
}

// A bounded, cache-update-only solver. Old Lout alone cannot discover energy
// through a long sequence of cold surfaces. Continue at most ONE of the four
// original cosine samples, at most 12 more diffuse segments, before reading
// the old field as a terminal estimate. No new ray is added to screen GI.
const WALK_LIMIT=12u;
fn walkNoise(seed:u32)->vec2f{return vec2f(vec2u(avalanche(seed),avalanche(seed^0x165667b1u))>>vec2u(8))*(1./16777216.);}
fn continuedL(start:BounceSample,seed:u32)->vec2f{
  // One randomly chosen interior vertex estimates the SUM of all internal
  // direct terms. Its truncated geometric probability is proportional to the
  // known throughput, not the sampled luminance; divide by that exact PDF.
  // Only here may a continuation add one area-sun visibility query. The
  // terminal cached Lout is never added at any intermediate vertex.
  let norm=1.-pow(ALBEDO,f32(WALK_LIMIT));let u=walkNoise(seed^0x78961345u).x;
  let solarDepth=min(u32(floor(log(1.-u*norm)/log(ALBEDO))),WALK_LIMIT-1u);
  let pdf=(1.-ALBEDO)*pow(ALBEDO,f32(solarDepth))/norm;
  var hp=start.p;var hn=start.n;var throughput=1.;var l=0.;var known=1.;
  for(var j=0u;j<WALK_LIMIT;j++){
    let ro=hp+hn*RAY_BIAS;
    if(j==solarDepth){let sol=sunSample(walkNoise(seed^0x551923b7u));let c=max(0.,dot(hn,sol));
      if(c>0.){let dist=skyDistance(ro,sol);if(dist<=256.){let v=visibilitySample(ro,sol,dist);known*=v.y;l+=throughput*ALBEDO*SUN_POWER/PI_L*c*v.x/pdf;}else{known=0.;}}}
    let d=cosineRay(hn,walkNoise(seed^avalanche(j+31u)));let escape=skyDistance(ro,d);let h=traceTransport(ro,d,min(24.,escape),true);throughput*=ALBEDO;
    if(h.word==0u){if(h.t>=0.){let env=environmentAfter(ro,d,24.,escape);return vec2f(l+throughput*env.x,known*env.y);}return vec2f(l,0.);}
    hp=ro+d*h.t;hn=fastNormal(h,d);
  }return vec2f(l+throughput*sampleCacheSmooth(hp,hn).x,known);
}

// One elected writer per set and dispatch. All gathers read the old atlas;
// only cachePublish can change a key or value. Empty cold lanes fall back to
// the primary stratum; deposits are consumed only on the following frame.
fn sourceBudget()->u32{return cam.size.w/8u;}
fn shaftCenter()->vec2f{
  let bits=bitcast<u32>(cam.worldChunk.w);let dx=bitcast<i32>((bits&255u)<<24u)>>24u;
  let dz=bitcast<i32>(((bits>>8u)&255u)<<24u)>>24u;return 4.*vec2f(vec2i(dx,dz));
}
fn cacheStage(i:u32,primaryP:vec3f,primaryN:vec3f,mat:u32,valid:bool){
  activeCacheList[i].dst=CACHE_MISS;activeCacheList[i].setID=CACHE_MISS;
  var p=primaryP;var n=primaryN;var ok=valid&&mat!=2u&&mat!=3u;
  let coldCount=coldBudget();let chainCount=coldCount/5u;let sourceStart=cam.size.w-sourceBudget();let coldBase=sourceStart-coldCount;
  if(i>=coldBase&&i<sourceStart&&cam.size.z>1u){let k=(i-coldBase+chainCount)%max(1u,coldCount);let c=coldPoints[k];
    if(c.normal!=0u&&c.frame==((cam.size.z-1u)^bitcast<u32>(cam.ring.w))){let delta=c.chunk-cam.worldChunk.xyz;
      if(all(abs(delta)<=vec3i(8))){p=c.p+32.*vec3f(delta);n=normalize(unpack4x8snorm(c.normal).xyz);ok=true;}}}
  if(i>=sourceStart){
    // Forward sample selection only: find real surfaces reached by daylight.
    // No energy or synthetic donor is deposited at a guessed portal position.
    let uv=lightNoise(vec2u(i&127u,i>>7u),30u);let rand=lightNoise(vec2u(i&127u,i>>7u),31u);
    let aimed=(bitcast<u32>(cam.worldChunk.w)&0x40000000u)!=0u&&(i&3u)!=0u;
    var xz=cam.eye.xz+(uv-.5)*48.;var dir=select(vec3f(0,-1,0),-sunSample(rand),(i&1u)!=0u);
    if(aimed){xz=shaftCenter()+(uv-.5)*3.98;dir=cosineRay(vec3f(0,-1,0),vec2f(rand.x*.14,rand.y));}
    let origin=vec3f(xz.x,SKY_BOUNDARY_Y-32.*f32(cam.worldChunk.y)+.002,xz.y);let h=traceTransport(origin,dir,64.,true);
    if(h.word!=0u){p=origin+dir*h.t;n=fastNormal(h,dir);ok=true;}
  }
  if(!ok){return;}let hash=avalanche(i^avalanche(cam.size.z));
  // Refresh coarse donors inside the near radius too, so near misses have a
  // resident fallback and transitioning through 24 m does not clear the field.
  let fine=nearSurface(p)&&(hash&7u)!=0u;let key=levelKey(p,n,fine);let setID=cacheSet(key);
  activeCacheList[i].key=key;activeCacheList[i].setID=setID;
  activeCacheList[i].p=vec4f(p,0);activeCacheList[i].n=vec4f(n,0);atomicMax(&elected[setID],i+1u);
}
@compute @workgroup_size(64) fn updateRadianceCache(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let w=activeCacheList[i];if(w.setID==CACHE_MISS||atomicLoad(&elected[w.setID])!=i+1u){return;}
  let dst=stampSlot(w.key);let previous=surfaceSlots[dst].value;let usable=all(surfaceSlots[dst].key==w.key)&&cacheSamples(previous)>0u;
  // Decide before tracing from the PREVIOUS field. Low signal or cold points
  // need a real deeper estimator; bright points already have useful donors.
  // Both estimators measure L, so no inverse gating factor is applied to an
  // energy contribution. Rotate the chosen stratum, never pick a bright ray.
  let oldEnergy=select(0.,outgoing(previous),usable);let chance=mix(.025,1.,1.-smoothstep(.004,.072,oldEnergy));
  let seed=avalanche(i)^avalanche(cam.size.z);let extend=walkNoise(seed^0x78914ab3u).x<chance;
  let stratum=avalanche(seed^0x91cf810du)&3u;
  let origin=w.p.xyz+w.n.xyz*RAY_BIAS;var sum=0.;var valid=0u;var beam=0.;var beams=0u;var inherited=false;
  let q=vec2u(i&127u,i>>7u);let chains=coldBudget()/5u;var chained=false;
  // The cache itself may discover the next cold page of a bent light path.
  // Each frame reserves one writer per lane BEFORE the screen producers. This
  // expands beyond visible primary/one-bounce surfaces without first-writer races.
  let lane=i%max(1u,chains);let eligible=chains>0u&&i/max(1u,chains)==avalanche(cam.size.z^lane)%((cam.size.w-1u-lane)/max(1u,chains)+1u);

  for(var j=0u;j<4u;j++){
    let u=lightNoise(q,9u+j*2u);let d=cosineRay(w.n.xyz,vec2f((f32(j)+u.x)*.25,u.y));let s=gatherRay(origin,d);
    let fromSource=i>=cam.size.w-chains;
    if(s.cold&&!chained&&chains>0u&&select(eligible,fromSource,(cam.size.z&3u)!=0u)){
      let dest=select(lane,i-(cam.size.w-chains),fromSource);coldPoints[dest]=ColdPoint(s.p,cam.size.z^bitcast<u32>(cam.ring.w),cam.worldChunk.xyz,pack4x8snorm(vec4f(s.n,0)));chained=true;}
    if(s.known>0.){var energy=s.l;if(extend&&j==stratum&&s.hit!=0.){let walk=continuedL(s,seed^avalanche(j));energy=walk.x;inherited=inherited||walk.y==0.;}
      sum+=energy;valid++;inherited=inherited||s.provisional;}
  }
  for(var j=0u;j<2u;j++){let u=lightNoise(q,18u+j);let l=sunSample(vec2f((f32(j)+u.x)*.5,u.y));let nl=dot(w.n.xyz,l);
    if(nl<=0.){beams++;continue;}let escape=skyDistance(origin,l);if(escape<=256.){let v=visibilitySample(origin,l,escape);beam+=nl*v.x;beams+=u32(v.y);}}
  let provisional=valid!=4u||beams!=2u||inherited;
  let scale=select(1.,2.,w.key.y>>31u!=0u);let axis=normalClass(w.n.xyz)/2u;
  let matchPlane=all(surfaceSlots[dst].key==w.key)&&cacheSamples(previous)>0u&&planeSupport(previous,chart(fract(w.p.xyz*scale)-.5,axis),chart(w.n.xyz,axis),1./scale)>0.;
  let same=matchPlane&&!provisional&&(previous&32768u)==0u;
  let count=min(31u,select(0u,cacheSamples(previous),same)+1u);
  // No denominator for an entire lobe: do not overwrite real same-plane
  // evidence with black. Mark it provisional; a fully certified gather replaces it.
  let old=outgoing(previous);let oldInd=old*diffusePart(dst);let alpha=select(max(1./24.,1./f32(count)),.25,provisional&&matchPlane);
  let indirect=select(ALBEDO*sum/f32(max(1u,valid)),oldInd,matchPlane&&valid==0u);
  let direct=select(ALBEDO*SUN_POWER/PI_L*beam/f32(max(1u,beams)),old-oldInd,matchPlane&&beams==0u);
  let value=mix(old,indirect+direct,alpha);let part=mix(oldInd,indirect,alpha);
  activeCacheList[i].n.w=f32(u32(round(clamp(part/max(value,1e-8),0.,1.)*255.)));
  activeCacheList[i].value=packSurfel(value,count,w.p.xyz*scale,w.n.xyz)|select(0u,32768u,provisional);activeCacheList[i].dst=dst;
}
@compute @workgroup_size(64) fn cachePublish(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let w=activeCacheList[i];if(w.dst==CACHE_MISS){return;}
  surfaceSlots[w.dst].key=w.key;surfaceSlots[w.dst].value=w.value;atomicStore(&surfaceSlots[w.dst].used,(u32(w.n.w)<<24u)|(cam.size.z&AGE_MASK));
}

fn waterNormal(p:vec3f)->vec3f{
  // Perfectly still specular image until a foot actually disturbs this pool.
  var slope=vec2f(0.);for(var j=0u;j<4u;j++){
    let r=cam.ripple[j];let age=cam.front.w-r.w;
    if(age<=0.||age>=3.5||abs(p.y-r.y)>.12){continue;}
    let offset=p.xz-r.xz;let dist=length(offset);let wave=dist-age*1.1;
    let envelope=smoothstep(0.,.12,age)*(1.-smoothstep(2.8,3.5,age))*exp(-7.*wave*wave-1.35*age);
    slope+=offset/max(.05,dist)*(.065*cos(15.*wave)*envelope);
  }return normalize(vec3f(slope.x,1.,slope.y));
}
fn waterReflectance(rd:vec3f,n:vec3f)->f32{return .0204+.9796*pow(1.-clamp(dot(-rd,n),0.,1.),5.);}
fn waterTerms(p:vec3f,rd:vec3f,pixel:vec2u)->vec3f{
  let n=waterNormal(p);let fres=waterReflectance(rd,n);let d=reflect(rd,n);let start=p+vec3f(0,RAY_BIAS,0);
  let escape=skyDistance(start,d);let h=traceTransport(start,d,min(48.,escape),true);var mirror=0.;
  if(h.word!=0u){let hp=fma(d,vec3f(h.t),start);let hn=fastNormal(h,d);let r=sampleCacheSmooth(hp,hn);
    mirror=r.x;if(r.y==0.){queueCold(hp,hn,pixel,1u);}
  }else if(h.t>=0.){mirror=environmentAfter(start,d,48.,escape).x;}
  let through=refract(rd,n,.75);let origin=p+through*RAY_BIAS;let bed=traceTransport(origin,through,48.,true);
  if(bed.word==0u){return vec3f(fres*mirror,0.,0.);}
  let bp=fma(through,vec3f(bed.t),origin);let bn=fastNormal(bed,through);let r=sampleCacheSmooth(bp,bn);
  if(r.y==0.){queueCold(bp,bn,pixel,2u);}let attenuation=(1.-fres)*exp(-2.2*max(0.,p.y-bp.y));
  // Cached bed L already includes both solar and diffuse transport. Never
  // double count by adding a direct term, nor filter the mirror as GI.
  return vec3f(fres*mirror,0.,attenuation*r.x);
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
  let amp=vec3f(.007,.005,.0028);let freq=vec3f(.53,-.42,.37);var hess=mat2x2f(vec2f(0),vec2f(0));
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
  for(var layer=0;layer<=1;layer++){
    let gy=g.y-layer;let y=cellOrigin(vec3i(0,gy,0)).y+WATER_LEVEL;let h=p.y-y;
    if(h<=.05||h>5.5){continue;}
    let sunAim=vec3f(p.x+h*SUN.x/SUN.y,y,p.z+h*SUN.z/SUN.y);
    // An oculus subtends a cone (not a single vertical pencil). Sample in the
    // receiver-facing part of its footprint, but test the actual overhead aperture.
    let softAim=vec3f(p.x,y,p.z)+vec3f(n.x,0,n.z)*clamp(h*.6,.22,1.8);
    let rs=.18+.12*h;let ra=.55+.32*h;
    let lo=worldToCell(min(sunAim-vec3f(rs,0,rs),softAim-vec3f(ra,0,ra)));let hi=worldToCell(max(sunAim+vec3f(rs,0,rs),softAim+vec3f(ra,0,ra)));
    let oa=lo>>vec3u(2);let ob=hi>>vec3u(2);
    for(var oz=oa.z;oz<=ob.z;oz++){for(var ox=oa.x;ox<=ob.x;ox++){
      let o=vec3i(ox,oa.y,oz);if(!wetOctant(o,17u)){continue;}
      let a=max(lo,4*o);let b=min(hi,4*o+3);
      for(var z=a.z;z<=b.z;z++){for(var x=a.x;x<=b.x;x++){
        let cell=vec3i(x,gy,z);let word=tileAt(cell);let wet=table[4u*tileId(word)+3u];if(wet==0u){continue;}
        let s=shapes[wet-1u];let centre=cellOrigin(cell).xz+turn(s.c.xyz,inverseWord(word)).xz;
        let ext=select(s.h.xz,s.h.zx,(tileTurn(word)&1u)!=0u)-.003;let bounds=vec4f(centre-ext,centre+ext);
        let direct=wetCandidate(p,n,sunAim,bounds,rs);let diffuse=wetCandidate(p,n,softAim,bounds,ra);
        if(direct.weight>beam.weight){beam=direct;}if(diffuse.weight>skyPatch.weight){skyPatch=diffuse;}
      }}
    }}
    if(max(beam.weight,skyPatch.weight)>0.){break;} // nearest eligible pool level, not a second storey below
  }
  return vec2f(reflectedFlux(beam,p,n,false),reflectedFlux(skyPatch,p,n,true));
}

// Outside the certified sphere, walk chunk tags (not tiles) to the FIRST absent
// page. A distant resident island must never be visible through unknown space.
fn knownRange(ro:vec3f,rd:vec3f,far:f32,certified:f32)->f32{
  if(far<=certified){return far;}
  let q=worldToLattice(ro)/8.;var cell=vec3i(select(floor(q),ceil(q)-1.,rd<vec3f(0.)));
  let step=vec3i(sign(rd));let moving=abs(rd)>vec3f(1e-8);let inv=32./select(vec3f(1.),rd,moving);
  var edges=select(vec3f(INF),(vec3f(cell)+select(vec3f(0.),vec3f(1.),rd>vec3f(0.))-q)*inv,moving);var t=0.;
  for(var i=0u;i<32u;i++){
    if(!chunkValid(chunkTex(cell),cell)){return clamp(t,0.,far);}
    t=min(edges.x,min(edges.y,edges.z));if(t>=far){return far;}
    let crossAxis=edges==vec3f(t);cell+=select(vec3i(0),step,crossAxis);edges+=select(vec3f(0.),abs(inv),crossAxis);
  }return min(t,far);
}
// Camera-local G-buffer. Geometry/history never share a storage-write/sample binding in one pass.
@group(0) @binding(11) var depthOut:texture_storage_2d<r32float,write>;
@group(0) @binding(12) var geomOut:texture_storage_2d<r32uint,write>;
@group(0) @binding(13) var depthTex:texture_2d<f32>;
@group(0) @binding(14) var geomTex:texture_2d<u32>;
@group(0) @binding(15) var directTex:texture_2d<f32>;
@group(0) @binding(16) var giTex:texture_2d<f32>;
@group(0) @binding(17) var fieldOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(18) var screen:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(19) var<storage,read_write> meterState:array<f32>;
@group(0) @binding(21) var oldDepth:texture_2d<f32>;
@group(0) @binding(22) var oldGeom:texture_2d<u32>;
struct HistoryPose{project:mat4x4f,eye:vec4f,params:vec4f,right:vec4f,up:vec4f}
@group(0) @binding(23) var<uniform> prev:HistoryPose;
@group(0) @binding(24) var fieldTex:texture_2d<f32>;
@group(0) @binding(25) var scalarOut:texture_storage_2d<r32float,write>;
@group(0) @binding(26) var imageTex:texture_2d<f32>;
@group(0) @binding(27) var taaHistory:texture_2d<f32>;
@group(0) @binding(28) var bloom1:texture_2d<f32>;
@group(0) @binding(29) var bloom2:texture_2d<f32>;
@group(0) @binding(30) var bloom3:texture_2d<f32>;
fn signNotZero(v:vec2f)->vec2f{return select(vec2f(-1.),vec2f(1.),v>=vec2f(0.));}
fn oct(n:vec3f)->vec2f{let p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));return select((1.-abs(p.yx))*signNotZero(p),p,n.z>=0.);}
fn unOct(p:vec2f)->vec3f{let n=vec3f(p,1.-abs(p.x)-abs(p.y));return normalize(vec3f(n.xy-signNotZero(n.xy)*max(0.,-n.z),n.z));}
// Centred 16-phase Halton(2,3). Frame indices are one based; the centre probe is unjittered.
fn jitter()->vec2f{
  let i=(cam.size.z-1u)%16u+1u;let x=f32(reverseBits(i)>>24u)/256.;
  let y=f32(i%3u)/3.+f32((i/3u)%3u)/9.+f32(i/9u)/27.;return vec2f(x,y)-.5;
}
fn frameRay(p:vec2i)->vec3f{return ray((vec2f(p)+.5+jitter())/vec2f(cam.size.xy));}
fn bounded(p:vec2i)->vec2i{return clamp(p,vec2i(0),vec2i(cam.size.xy)-1);}
fn depthAt(p:vec2i)->f32{return textureLoad(depthTex,p,0).x;}
// R32Uint: exact signed octahedral axes (11+11), primitive+1 (7),
// microstate (3). Kind zero reserves all low bits for the miss distance.
fn geometryWord(n:vec3f,kind:u32,micro:u32)->u32{
  let a=vec2u(round(oct(n)*1023.)+1023.);
  return a.x|(a.y<<11u)|((kind+1u)<<22u)|(micro<<29u);
}
fn geometry(v:u32)->vec4f{
  let kind=f32((v>>22u)&127u)-1.;
  let n=(vec2f(vec2u(v,v>>11u)&vec2u(2047u))-1023.)*(1./1023.);
  return vec4f(n,kind,f32(v>>29u));
}
fn geomAt(p:vec2i)->vec4f{return geometry(textureLoad(geomTex,p,0).x);}
fn previousGeom(p:vec2i)->vec4f{return geometry(textureLoad(oldGeom,p,0).x);}
fn isWet(p:vec2i)->bool{return ((textureLoad(geomTex,p,0).x>>22u)&127u)==8u;}
fn material(k:f32)->u32{return select(select(0u,1u,k==3.),2u,k==7.);}
@compute @workgroup_size(8,8) fn primary(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let rd=frameRay(p);
  // A single traversal terminates at the first unresident chunk, rather than a
  // separate page walk before potentially hitting geometry two metres away.
  let h=traceTransport(cam.eye.xyz,rd,cam.eye.w,false);
  var d=-1.;var g=pack2x16float(vec2f(abs(h.t),0.));
  if(h.word!=0u){d=h.t;g=geometryWord(normal(h,rd),u32(shapes[h.op].c.w),tileMicro(h.word));}
  textureStore(depthOut,p,vec4f(d));textureStore(geomOut,p,vec4u(g));
}
@compute @workgroup_size(64) fn cacheSelect(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let count=cam.size.x*cam.size.y;
  if(cam.ring.w!=0&&(i+cam.size.z)%4u!=0u&&activeCacheList[i].p.w>0.){
    let work=activeCacheList[i];cacheStage(i,work.p.xyz,work.n.xyz,u32(work.n.w),true);return;
  }
  activeCacheList[i].p.w=0.;
  // One sample per equal-area stratum, not the top-left 4096 pixels or a clustered prefix.
  let start=u32(f32(i)*f32(count)/f32(cam.size.w));let end=min(count,u32(f32(i+1u)*f32(count)/f32(cam.size.w)));
  let j=start+min(end-start-1u,u32(lightNoise(vec2u(i&63u,i>>6u),7u).x*f32(end-start)));
  let p=vec2i(i32(j%cam.size.x),i32(j/cam.size.x));let d=depthAt(p);let g=geomAt(p);
  var pos=cam.eye.xyz+frameRay(p)*d;var n=unOct(g.xy);
  // Radiosity is needed at the other end of a diffuse ray, often behind
  // the camera. Spend half the existing strata on those surfaces. A hit
  // relocates the work item, never the energy; a miss retains the primary.
  if((i&1u)!=0u&&d>=0.){
    let dir=cosineRay(n,lightNoise(id.xy,19u));let origin=pos+n*RAY_BIAS;
    let h=traceTransport(origin,dir,36.,false);
    if(h.word!=0u){cacheStage(i,fma(dir,vec3f(h.t),origin),normal(h,dir),surfaceMaterial(h),true);return;}
  }
  cacheStage(i,pos,n,material(g.z),d>=0.);
}
// Water has two extra paths (reflection and bed). Trace one representative
// per 2x2 footprint at reduced resolution, rotating with the diffuse sampler. At the waterline a
// footprint containing even a single wet pixel must still get a real ray.
fn waterStep()->i32{return select(1,2,cam.options.y>0.);}
fn waterOrigin()->vec2i{return vec2i(vec2u(cam.size.z&1u,(cam.size.z>>1u)&1u));}
fn wetPixel(q:vec2i)->vec2i{
  if(waterStep()==1){return q;}
  let p=bounded(2*q+waterOrigin());if(isWet(p)){return p;}
  for(var j=1;j<4;j++){
    let tap=bounded(2*q+(waterOrigin()^vec2i(j&1,j>>1)));
    if(isWet(tap)){return tap;}
  }return p;
}
@compute @workgroup_size(8,8) fn traceWater(@builtin(global_invocation_id) id:vec3u){
  let q=vec2i(id.xy);if(any(q*waterStep()>=vec2i(cam.size.xy))){return;}
  let p=wetPixel(q);if(!isWet(p)){return;}
  let rd=frameRay(p);let w=waterTerms(cam.eye.xyz+rd*depthAt(p),rd,id.xy);
  // Only the three irradiance terms survive to the next dispatch. Keep
  // the specular image separate from the diffuse variance estimator.
  textureStore(fieldOut,q,vec4f(w.bed,w.mirror,0.));
}
// Filter only between samples on the same physical water level.
fn waterLight(p:vec2i,point:vec3f)->vec3f{
  if(waterStep()==1){return textureLoad(fieldTex,p,0).xyz;}
  let base=(p-waterOrigin()+2)/2-1;var sum=vec3f(0.);var total=0.;
  for(var j=0;j<4;j++){
    let q=clamp(base+vec2i(j&1,j>>1),vec2i(0),(vec2i(cam.size.xy)-1)/2);
    let a=wetPixel(q);if(!isWet(a)){continue;}
    let h=cam.eye.y+frameRay(a).y*depthAt(a);if(abs(h-point.y)>.016){continue;}
    let k=max(vec2f(0.),2.-abs(vec2f(p-a)));let w=k.x*k.y;
    sum+=w*textureLoad(fieldTex,q,0).xyz;total+=w;
  }return sum/max(total,.0001);
}
@compute @workgroup_size(8,8) fn traceLighting(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let rd=frameRay(p);let d=depthAt(p);let g=geomAt(p);
  let point=cam.eye.xyz+rd*d;let n=unOct(g.xy);var l=vec3f(0.);
  if(g.z==7.){l=waterLight(p,point);}else if(d>=0.){
    let sun=sunSample(lightNoise(id.xy,0u));let crystal=stoneGrain(point,-rd,n);
    l.z=stoneGain(crystal);l.x=stoneSun(point,n,-rd,sun,crystal)+l.z*caustic(point,n,sun);
  }
  textureStore(fieldOut,p,vec4f(l.xy,0.,0.));textureStore(scalarOut,p,vec4f(l.z));
}
fn giStep()->i32{return 1+i32(cam.options.y);}
fn giBounds()->vec2i{return (vec2i(cam.size.xy)-1)/giStep();}
// Rotate the subpixel origin so even a one-pixel stone rim eventually
// owns a sample. The reconstruction uses exactly the same origin.
fn giOrigin()->vec2i{
  if(giStep()==3){let t=cam.size.z%9u;return vec2i(vec2u(t%3u,(t/3u+t)%3u));}
  return waterOrigin()*(giStep()-1);
}
fn giPixel(q:vec2i)->vec2i{return bounded(q*giStep()+giOrigin());}
// A wave evaluates the same angular stratum of neighbouring surface points.
@compute @workgroup_size(8,8) fn traceGI(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_id) lane:vec3u){
  let q=(group.xy/4u*8u+lane.xy)*4u+group.xy%4u;
  if(any(vec2i(q)>giBounds())){return;}let p=giPixel(vec2i(q));let d=depthAt(p);let g=geomAt(p);var light=vec3f(0.);
  if(d>=0.&&g.z!=7.){light=transportGI(cam.eye.xyz+frameRay(p)*d,unOct(g.xy),q,u32(cam.options.w));}
  // A diagnostic substitutes its measured statistic; normal frames only
  // materialize scalar radiance, not three other unused channels.
  let mode=u32(cam.options.x);
  textureStore(scalarOut,q,vec4f(select(select(light.x,light.y,mode==17u),light.z,mode==19u)));
}
// Joint upsampling rejects donors on other planes; it never bilinearly bleeds across a silhouette.
fn gatherGI(p:vec2i,d:f32,g:vec4f)->f32{
  if(d<0.||g.z==7.){return 0.;}
  if(giStep()==1){return textureLoad(giTex,p,0).x;}
  let uv=vec2f(p-giOrigin())/f32(giStep());let base=vec2i(floor(uv));let f=fract(uv);var sum=0.;var total=0.;let n=unOct(g.xy);
  for(var j=0;j<4;j++){let off=vec2i(j&1,j>>1);let q=clamp(base+off,vec2i(0),giBounds());
    let at=giPixel(q);let h=geomAt(at);if(h.z<0.||material(h.z)!=material(g.z)){continue;}let k=select(1.-f,f,off==vec2i(1));
    let plane=dot(n,frameRay(at)*depthAt(at)-frameRay(p)*d);
    let w=k.x*k.y*exp(-abs(plane)/(.022+.004*max(d,0.)))*pow(max(0.,dot(n,unOct(h.xy))),32.);
    sum+=w*textureLoad(giTex,q,0).x;total+=w;
  }if(total<.00001){return -1.;}return sum/total;
}
fn oldPixel(point:vec3f,rd:vec3f,skyHit:bool)->vec2f{
  let v=prev.project*select(vec4f(point,1.),vec4f(rd,0.),skyHit);
  if(v.z<=0.){return vec2f(-100.);}return (.5+.5*vec2f(v.x,-v.y)/v.z)*vec2f(cam.size.xy)-.5-prev.params.xy;
}
fn oldPoint(q:vec2i,d:f32)->vec3f{
  let xy=(vec2f(q)+.5+prev.params.xy)/vec2f(cam.size.xy)*2.-1.;let f=vec3f(prev.project[0].z,prev.project[1].z,prev.project[2].z);
  return prev.eye.xyz+normalize(f+xy.x*prev.right.xyz-xy.y*prev.up.xyz)*d;
}
fn accepts(q:vec2i,point:vec3f,n:vec3f,g:vec4f,d:f32)->bool{
  if(any(q<vec2i(0))||any(q>=vec2i(cam.size.xy))){return false;}let old=textureLoad(oldDepth,q,0).x;
  if(d<0.||old<0.){return d<0.&&old<0.;}let other=previousGeom(q);
  if(any(other.zw!=g.zw)||dot(unOct(other.xy),n)<.92){return false;}
  return abs(dot(n,oldPoint(q,old)-point))<=.035+.004*d;
}
// Merge weighted central moments, not raw E[L²]. The latter loses almost
// all significant bits to cancellation on bright, low-variance surfaces in
// fp16. The between-means term also preserves variance during reprojection.
fn mergeMoments(a:vec2f,b:vec2f,t:f32)->vec2f{
  let delta=b.x-a.x;
  return vec2f(a.x+t*delta,mix(a.y,b.y,t)+t*(1.-t)*delta*delta);
}
@compute @workgroup_size(8,8) fn svgfTemporal(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let d=depthAt(p);let g=geomAt(p);let rd=frameRay(p);let point=cam.eye.xyz+rd*d;
  if(d<0.){textureStore(fieldOut,p,vec4f(0.,0.,0.,1.));return;}
  let direct=textureLoad(directTex,p,0).xy;let sample=gatherGI(p,d,g);let gi=sample+direct.y;
  var value=vec4f(direct.x,gi,0.,1.);let n=unOct(g.xy);
  var hist=vec4f(0.);var total=0.;
  if(prev.eye.w>0.){
    if(prev.params.w>0.&&accepts(p,point,n,g,d)){
      // Fixed projection: do not repeatedly diffuse subpixel detail by
      // resampling a history that already belongs to this pixel.
      hist=textureLoad(fieldTex,p,0);total=1.;
    }else{
      let q=oldPixel(point,rd,false);let base=vec2i(floor(q));let f=fract(q);
      for(var j=0;j<4;j++){let off=vec2i(j&1,j>>1);let at=base+off;if(!accepts(at,point,n,g,d)){continue;}
        let b=select(1.-f,f,off==vec2i(1));let w=b.x*b.y;if(w<=0.){continue;}
        let v=textureLoad(fieldTex,at,0);total+=w;let r=w/total;
        hist=vec4f(mix(hist.x,v.x,r),mergeMoments(hist.yz,v.yz,r),mix(hist.w,v.w,r));
      }
    }
  }
  if(total>.08){
    let age=min(48.,round(hist.w)+1.);let blend=select(1./age,0.,sample<0.);
    value=vec4f(mix(hist.x,value.x,1./min(12.,age)),mergeMoments(hist.yz,value.yz,blend),age);
  }else if(sample<0.){value.y=ALBEDO*surfaceCache(point,n);}
  textureStore(fieldOut,p,value);
}
override STRIDE:i32=1;
// A compact isotropic stencil. Pairs at equal radius carry equal weight.
const TAPS=array<vec2i,13>(vec2i(0),vec2i(-1,0),vec2i(1,0),vec2i(0,-1),vec2i(0,1),
  vec2i(-1,1),vec2i(1,1),vec2i(-1,-1),vec2i(1,-1),vec2i(2,0),vec2i(-2,0),vec2i(0,2),vec2i(0,-2));
fn variance(v:vec4f)->f32{return max(0.,v.z);}
// All pixels of one phase share a 20×12 input tile, including the halo.
// Keep geometry in f32: subtracting two rounded positions is unstable for
// distant coplanar receivers. A lane never fetches its own guide twice.
var<workgroup> tapPoints:array<vec4f,240>;
var<workgroup> tapNormals:array<vec4f,240>;
var<workgroup> tapEnergy:array<vec2f,240>;
struct FilterTap{point:vec3f,kind:f32,n:vec3f,energy:vec2f,sigma:f32}
fn readTap(center:i32,off:vec2i)->FilterTap{
  let idx=center+off.x+20*off.y;let v=tapPoints[idx];let n=tapNormals[idx];
  return FilterTap(v.xyz,v.w,n.xyz,tapEnergy[idx],n.w);
}
@compute @workgroup_size(16,8) fn svgfAtrous(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_id) lane:vec3u,@builtin(local_invocation_index) index:u32){
  // Cross one entire sparse footprint on the feedback pass. The extra
  // pixel visits a different residue, not the same phase every frame.
  let stride=select(STRIDE,giStep()+1,STRIDE==1&&giStep()>1);
  let tile=group.xy/u32(stride)*vec2u(16,8);
  let p=vec2i((tile+lane.xy)*u32(stride)+group.xy%u32(stride));let start=p-(vec2i(lane.xy)+2)*stride;
  for(var i=index;i<240u;i+=128u){
    let q=bounded(start+vec2i(i32(i)%20,i32(i)/20)*stride);let g=geomAt(q);let e=textureLoad(fieldTex,q,0);
    tapPoints[i]=vec4f(frameRay(q)*depthAt(q),select(f32(material(g.z)),-1.,g.z<0.));
    tapNormals[i]=vec4f(unOct(g.xy),sqrt(variance(e)));tapEnergy[i]=e.xy;
  }
  workgroupBarrier();if(any(p>=vec2i(cam.size.xy))){return;}
  let center=i32(lane.x)+2+(i32(lane.y)+2)*20;let a=readTap(center,vec2i(0));
  if(a.kind<0.){textureStore(fieldOut,p,vec4f(0.,0.,0.,1.));return;}
  let d=length(a.point);let plane=dot(a.n,a.point);let inv=1./(.025+.006*d);
  // Sum E[var + (mean - center)^2], then translate the center once.
  // The feedback kernel is geometry-only: individual bright events must
  // not isolate themselves by driving their own rejection weights.
  var spread=6.*a.sigma*a.sigma;var light=6.*a.energy;var total=vec2f(6.);
  for(var j=1;j<13;j++){
    let h=readTap(center,TAPS[j]);if(h.kind!=a.kind){continue;}
    let diff=a.n-h.n;let spatial=select(select(1.,3.,j<9),4.,j<5);
    let kernel=-abs(dot(a.n,h.point)-plane)*inv-32.*dot(diff,diff);
    let range=abs(a.energy.y-h.energy.y)/(.004+4.*max(a.sigma,h.sigma));
    let w=spatial*exp(kernel-select(0.,range,STRIDE>1));
    let delta=h.energy.y-a.energy.y;
    spread+=w*(h.sigma*h.sigma+delta*delta);light.y+=w*h.energy.y;total.y+=w;
    if(STRIDE==1){let beam=spatial*exp(kernel-abs(a.energy.x-h.energy.x)/.24);light.x+=beam*h.energy.x;total.x+=beam;}
  }
  let mean=light.y/total.y;
  let sigma2=max(0.,spread/total.y-(mean-a.energy.y)*(mean-a.energy.y));
  if(STRIDE==1){
    let c=textureLoad(fieldTex,p,0);
    // Feed only the first diffuse scale back into the next frame.
    // Solar penumbrae must not diffuse recursively: bootstrap only.
    let beam=select(c.x,light.x/total.x,c.w<4.);
    textureStore(fieldOut,p,vec4f(beam,mean,sigma2,c.w));
  }else{textureStore(fieldOut,p,vec4f(light/total,sigma2,0.));}
}
// A horizontal ray leaving the resident set is neither evidence of a black
// wall nor of sunlit sky. Test the overhead space at a still-resident point
// on that segment. An indoor ceiling closes the horizon; an open court can
// show a bright horizon even when an unrelated page is absent on its side.
fn skyOpenness(rd:vec3f,end:f32)->f32{
  let horizon=smoothstep(-.36,-.03,rd.y)*smoothstep(.2,6.,end);if(horizon<=0.){return 0.;}
  let rise=max(0.,rd.y*end);if(rise>=24.){return horizon;}
  let witness=cam.eye.xyz+rd*max(0.,min(.76*end,end-1.5));
  let overhead=traceTransport(witness,vec3f(0,1,0),24.,true);if(overhead.word!=0u){return 0.;}
  // A negative miss is a residency frontier. Only its known prefix counts.
  return horizon*smoothstep(2.,12.,max(abs(overhead.t),rise));
}
@compute @workgroup_size(8,8) fn composeHDR(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let s=textureLoad(fieldTex,p,0);let d=depthAt(p);let rd=frameRay(p);
  var y=0.;
  if(d<0.){
    // Open lower hemisphere on a primary miss only. No transport path
    // ever samples this display boundary or injects it into the cache.
    let boundary=select(ALBEDO*SKY_MEAN,environment(rd),rd.y>=0.);
    y=boundary*skyOpenness(rd,unpack2x16float(textureLoad(geomTex,p,0).x).x);
  }else{
    let detail=textureLoad(imageTex,p,0).x;
    y=s.x+select(s.y*detail,s.y+detail,isWet(p));
  }
  textureStore(scalarOut,p,vec4f(y));
}
override FIRST_BLOOM:bool=false;
@compute @workgroup_size(8,8) fn bloomDown(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(scalarOut))){return;}let base=vec2i(id.xy)*2;let hi=vec2i(textureDimensions(imageTex))-1;var sum=0.;var total=0.;
  for(var j=0;j<4;j++){let l=textureLoad(imageTex,min(hi,base+vec2i(j&1,j>>1)),0).x;let k=1./(1.+l);sum+=k*select(l,max(0.,l-1.35),FIRST_BLOOM);total+=k;}
  textureStore(scalarOut,id.xy,vec4f(sum/total));
}
var<workgroup> logL:array<f32,256>;
@compute @workgroup_size(16,16) fn exposure(@builtin(local_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let p=min((id.xy*2u+1u)*cam.size.xy/32u,cam.size.xy-1u);logL[i]=log(max(.004,textureLoad(imageTex,p,0).x));workgroupBarrier();
  for(var stride=128u;stride>0u;stride/=2u){if(i<stride){logL[i]+=logL[i+stride];}workgroupBarrier();}
  if(i==0u){let desired=clamp(log(.22)-logL[0]/256.,log(.25),log(16.));
    // Adapt in stops, not linear gains. Near-black rooms can adapt without
    // introducing a constant ambient term into the transport equation.
    let prior=meterState[0];let speed=select(.65,.23,desired<log(max(prior,.001)));
    meterState[0]=exp(select(desired,mix(log(max(prior,.001)),desired,1.-exp(-prev.params.z/speed)),prior>0.));}
}
fn cubicWeight(x:f32)->f32{let a=abs(x);if(a<1.){return (1.5*a-2.5)*a*a+1.;}return ((-.5*a+2.5)*a-4.)*a+2.;}
@compute @workgroup_size(8,8) fn taa(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let cur=textureLoad(imageTex,p,0).x;var l=cur;
  // With no motion or streaming change, a jittered subpixel switching
  // sides of a thin pier measures coverage, not a disocclusion. Keep that
  // energy at this pixel only. A real camera move uses the strict test below.
  if(prev.eye.w>0.&&prev.params.w>0.){
    let weight=select(.105,.35,isWet(p));
    textureStore(scalarOut,p,vec4f(mix(textureLoad(taaHistory,p,0).x,cur,weight)));return;
  }
  if(prev.eye.w>0.){let d=depthAt(p);let g=geomAt(p);let rd=frameRay(p);let point=cam.eye.xyz+rd*d;let q=oldPixel(point,rd,d<0.);
    if(accepts(vec2i(floor(q+.5)),point,unOct(g.xy),g,d)){
      let base=vec2i(floor(q));var sum=0.;var total=0.;for(var y=-1;y<=2;y++){for(var x=-1;x<=2;x++){
        let at=base+vec2i(x,y);let w=cubicWeight(f32(at.x)-q.x)*cubicWeight(f32(at.y)-q.y);sum+=textureLoad(taaHistory,bounded(at),0).x*w;total+=w;}}
      var lo=cur;var hi=cur;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let v=textureLoad(imageTex,bounded(p+vec2i(x,y)),0).x;lo=min(lo,v);hi=max(hi,v);}}
      l=mix(clamp(sum/max(.001,total),lo,hi),cur,select(.12,.35,g.z==7.));
    }}textureStore(scalarOut,p,vec4f(l));
}
fn bilinear(t:texture_2d<f32>,uv:vec2f)->f32{
  let dims=vec2i(textureDimensions(t));let q=uv*vec2f(dims)-.5;let at=vec2i(floor(q));let f=fract(q);var sum=0.;
  for(var j=0;j<4;j++){let o=vec2i(j&1,j>>1);let w=select(1.-f,f,o==vec2i(1));sum+=w.x*w.y*textureLoad(t,clamp(at+o,vec2i(0),dims-1),0).x;}return sum;
}
// Asymptotic photographic shoulder: no hard clipping on sunlit limestone.
fn displayTone(l:f32)->f32{
  // Keep the toe linear; compress the midrange less than the sunlit
  // return. This changes display response, not illumination or dark gain.
  let v=l/(1.+l);
  return select(1.055*pow(v,1./2.4)-.055,12.92*v,v<=.0031308);
}
@compute @workgroup_size(8,8) fn resolve(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let uv=(vec2f(id.xy)+.5)/vec2f(cam.size.xy);
  let bloom=(bilinear(bloom1,uv)+bilinear(bloom2,uv)+bilinear(bloom3,uv))/3.;
  let y=displayTone((textureLoad(imageTex,id.xy,0).x+.038*bloom)*meterState[0]);
  textureStore(screen,id.xy,vec4f(vec3f(y),1.));
}
fn edgeMask(p:vec2i,d:f32,g:vec4f)->bool{
  let dirs=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1));for(var j=0;j<4;j++){
    let q=bounded(p+dirs[j]);let h=geomAt(q);if(h.z!=g.z||abs(depthAt(q)-d)>.035+abs(d)*.045||dot(unOct(h.xy),unOct(g.xy))<.88){return true;}}
  return false;
}
@compute @workgroup_size(8,8) fn inspectScreen(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let mode=u32(cam.options.x);let d=depthAt(p);let g=geomAt(p);var color=rgb(0x181818u);
  if(mode==18u){color=rgb(select(0x30343bu,0xf6ae4bu,edgeMask(p,d,g)));}else if(d>=0.){
    switch mode {case 15u:{color=energyBand(textureLoad(fieldTex,p,0).x);}case 16u:{color=energyBand(textureLoad(fieldTex,p,0).y);}
      case 17u:{color=band(gatherGI(p,d,g));}case 19u:{color=energyBand(gatherGI(p,d,g));}
      case 24u:{let pos=cam.eye.xyz+d*frameRay(p);let n=unOct(g.xy);if(residentSlot(surfaceKey(pos,n))!=CACHE_MISS){color=energyBand(surfaceCache(pos,n));}else{color=rgb(0x30343bu);}}
      case 25u:{color=energyBand(gatherGI(p,d,g));}case 26u:{let v=variance(textureLoad(fieldTex,p,0));color=band(v/(v+.12));}default:{}}
  }textureStore(screen,p,vec4f(color,1.));
}

fn idColor(id:u32)->vec3f{
  var bits=id*0x9e3779b1u+0x85ebca6bu;bits=(bits^(bits>>16u))*0x7feb352du;bits^=bits>>15u;
  return .23+.71*vec3f(vec3u(bits,bits>>8u,bits>>16u)&vec3u(255u))/255.;
}
fn inspectColor(h:Hit,rd:vec3f)->vec3f{
  if(h.word==0u){return vec3f(.095);}
  let mode=u32(cam.options.x);
  if(mode==5u){
    let g=vec3u(modulo(h.cell+cam.ring.xyz*8,4718592));
    return idColor((g.x*73856093u)^(g.y*19349663u)^(g.z*83492791u)^tileId(h.word));
  }
  if(mode==6u){return idColor(h.op+1u);}
  if(mode==7u){
    let d=clamp(log2(1.+h.t)/7.,0.,1.);
    let near=mix(vec3f(.13,.34,.95),vec3f(.20,.94,.79),min(1.,d*2.));
    return mix(near,vec3f(1.,.30,.10),max(0.,d*2.-1.));
  }
  let n=normal(h,rd);
  if(mode==2u){return .5+.5*n;}
  if(mode==4u){
    let cosine=dot(reflect(rd,n),normalize(vec3f(.30,1.,.17)));
    return vec3f(mix(.065,.94,smoothstep(-.23,.23,sin(47.124*cosine))));
  }
  let key=normalize(vec3f(.38,.83,-.41));
  var gray=.53+.30*dot(n,key)+.10*max(0.,dot(n,-rd));
  if(mode==3u){
    let p=fma(rd,vec3f(h.t),cam.eye.xyz);
    let gap=4.*abs(worldToLattice(p)-round(worldToLattice(p)));
    let transverse=select(vec3f(INF),gap,abs(n)<vec3f(.98));
    let width=clamp(h.t*cam.up.w/f32(cam.size.y),.005,.07);
    let line=1.-smoothstep(width*.4,width*1.4,min(transverse.x,min(transverse.y,transverse.z)));
    gray*=1.-.62*line;
  }
  return vec3f(gray);
}
@compute @workgroup_size(8,8) fn inspect(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=traceTransport(cam.eye.xyz,rd,cam.eye.w,false);
  textureStore(screen,id.xy,vec4f(inspectColor(h,rd),1.));
}

fn rgb(hex:u32)->vec3f{return vec3f((vec3u(hex)>>vec3u(16u,8u,0u))&vec3u(255u))/255.;}
fn band(t:f32)->vec3f{
  let x=2.*clamp(t,0.,1.);
  return mix(mix(rgb(0x232444u),rgb(0x16c7aeu),min(x,1.)),rgb(0xffd75eu),max(x-1.,0.));
}
fn energyBand(l:f32)->vec3f{return band(l/(.65+l));}
const FAMILY=array<u32,22>(0xaab3c2u,0xf6ae4bu,0xf6ae4bu,0x3fcddbu,0xf87399u,
  0x8a90f5u,0x51cea1u,0xaab3c2u,0xaab3c2u,0xaab3c2u,0xf3e06cu,0xc57bedu,
  0x3fcddbu,0x7dbaeau,0xf87399u,0xc9eb82u,0xf07c56u,0xf07c56u,0x78af58u,0xdb91acu,0xc57bedu,0xf6ae4bu);
const TURN_COLORS=array<u32,4>(0xb9c9d9u,0x3fcddbu,0xf6ae4bu,0xc57bedu);
const WELD_COLORS=array<u32,6>(0x30343bu,0x858fa0u,0x658cffu,0x22dfb1u,0xf6ae4bu,0xf05abbu);
fn weldColor(h:Hit,s:Shape)->vec3f{
  let p=h.q+s.c.xyz;let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,h.q,edge);
  let reverse=inverseWord(h.word);let u=turn(p,reverse);
  var state=0u;
  for(var i=0u;i<3u;i++){if(clip[i]){state=max(state,clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]));}}
  return rgb(WELD_COLORS[state]);
}
fn coverageColor(hit:bool)->vec3f{
  if((traceFlags&1u)!=0u){return rgb(select(0xf05abbu,0xf6ae4bu,hit));}
  if(hit){return rgb(0x16c7aeu);}
  return rgb(select(0x181818u,0x4565bfu,(traceFlags&2u)!=0u));
}
fn residual(h:Hit,s:Shape)->f32{
  var q=h.q;if(s.c.w>=32.){q=chordLocal(q,chordAngle(s));}
  return density(dressed(s,h.word),q,vec3<bool>(false));
}

fn detailColor(h:Hit,rd:vec3f,mode:u32)->vec3f{
  if(mode==14u){return coverageColor(h.word!=0u);}
  if(mode==20u){let steps=f32(traceSteps);return band(.5*min(steps/16.,1.)+.5*max(steps-16.,0.)/80.);}
  if(h.word==0u){return rgb(0x181818u);}
  let s=shapes[h.op];let k=u32(s.c.w);let p=fma(rd,vec3f(h.t),cam.eye.xyz);
  switch mode {
    case 8u:{if(k>=19u){return idColor(select(k,1u,k>=32u));}return rgb(FAMILY[k]);}
    case 9u:{return rgb(TURN_COLORS[tileTurn(h.word)])*select(1.,.53,tileMirror(h.word));}
    case 10u:{return idColor(tileMicro(h.word));}
    case 11u:{let q=worldToLattice(p)/8.;let gap=32.*abs(q-round(q));return band(1.-.5*min(gap.x,min(gap.y,gap.z)));}
    case 12u:{return weldColor(h,s);}
    case 13u:{
      if(h.t<=.00012){return rgb(0xf05abbu);}
      let d=residual(h,s);
      if(traceEntry<=.00012&&d<-.001){return rgb(0xf6ae4bu);}
      if(d<-.001){return rgb(0xc57bedu);}
      if(d>.001){return rgb(0xf35b54u);}
      return rgb(select(0x30343bu,0x3fcddbu,traceEntry<=.00012));
    }
    case 21u:{if(k!=7u){return rgb(0x30343bu);}return band(waterReflectance(rd,waterNormal(p)));}
    case 22u,23u:{
      if(k!=3u){return rgb(0x30343bu);}
      if(mode==22u){let g=vec3u(modulo(h.cell+8*cam.ring.xyz,4718592));return idColor((g.x*73856093u)^(g.y*19349663u)^(g.z*83492791u));}
      return rgb(select(select(0x22dfb1u,0xffd166u,h.q.y>s.h.y-.32),0x658cffu,h.q.y<.32-s.h.y));
    }
    default:{return rgb(0x181818u);}
  }
}
@compute @workgroup_size(8,8) fn inspectDetail(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  textureStore(screen,id.xy,vec4f(detailColor(h,rd,u32(cam.options.x)),1.));
}
// One exact optical-center ray, with camera-local f32 data and integer ownership.
@group(0) @binding(20) var<storage,read_write> center:array<vec4u,5>;
@compute @workgroup_size(1) fn centerProbe(){
  let rd=ray(vec2f(.5));let limit=knownRange(cam.eye.xyz,rd,cam.eye.w,cam.options.z);let h=trace(cam.eye.xyz,rd,limit,false);
  var kind=0u;var n=vec3f(0.);var d=0.;
  if(h.word!=0u){let s=shapes[h.op];kind=u32(s.c.w);n=normal(h,rd);d=residual(h,s);}
  center[0]=vec4u(h.word,h.op,kind,traceFlags|u32(h.word==0u&&limit<cam.eye.w));
  center[1]=vec4u(bitcast<vec3u>(h.cell),traceSteps);
  center[2]=bitcast<vec4u>(vec4f(fma(rd,vec3f(h.t),cam.eye.xyz),h.t));
  center[3]=bitcast<vec4u>(vec4f(n,d));
  center[4]=bitcast<vec4u>(vec4f(traceEntry,cam.eye.w,limit,cam.options.z));
}

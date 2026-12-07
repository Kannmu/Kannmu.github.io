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
@group(0) @binding(12) var geomOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(13) var depthTex:texture_2d<f32>;
@group(0) @binding(14) var geomTex:texture_2d<f32>;
@group(0) @binding(15) var directTex:texture_2d<f32>;
@group(0) @binding(16) var giTex:texture_2d<f32>;
@group(0) @binding(17) var fieldOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(18) var screen:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(19) var<storage,read_write> meterState:array<f32>;
@group(0) @binding(21) var oldDepth:texture_2d<f32>;
@group(0) @binding(22) var oldGeom:texture_2d<f32>;
struct HistoryPose{project:mat4x4f,eye:vec4f,params:vec4f,right:vec4f,up:vec4f}
@group(0) @binding(23) var<uniform> prev:HistoryPose;
@group(0) @binding(24) var fieldTex:texture_2d<f32>;
@group(0) @binding(25) var scalarOut:texture_storage_2d<r32float,write>;
@group(0) @binding(26) var imageTex:texture_2d<f32>;
@group(0) @binding(27) var taaHistory:texture_2d<f32>;
@group(0) @binding(28) var bloom1:texture_2d<f32>;
@group(0) @binding(29) var bloom2:texture_2d<f32>;
@group(0) @binding(30) var bloom3:texture_2d<f32>;
// Independent sample statistics never see spatial feedback. The two words each
// hold unsigned 5e8m mean + central second moment and a six-bit sample count.
@group(0) @binding(34) var oldStats:texture_2d<u32>;
@group(0) @binding(35) var statsOut:texture_storage_2d<rg32uint,write>;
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
fn geomAt(p:vec2i)->vec4f{return textureLoad(geomTex,p,0);}
// geom.z is axial depth (sky: -1), not radial t; geom.w packs the exact
// kind + 32*micro identity (sky: known range). True t remains in the r32f bank.
fn kindOf(g:vec4f)->f32{return select(f32(u32(g.w)&31u),-1.,g.z<0.);}
fn material(k:f32)->u32{return select(select(0u,1u,k==3.),2u,k==7.);}
@compute @workgroup_size(8,8) fn primary(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let rd=frameRay(p);
  // A single traversal terminates at the first unresident chunk, rather than a
  // separate page walk before potentially hitting geometry two metres away.
  let h=traceTransport(cam.eye.xyz,rd,cam.eye.w,false);
  var d=-1.;var g=vec4f(oct(-rd),-1.,abs(h.t));if(h.word!=0u){d=h.t;g=vec4f(oct(normal(h,rd)),d*dot(rd,cam.front.xyz),shapes[h.op].c.w+32.*f32(tileMicro(h.word)));}
  textureStore(depthOut,p,vec4f(d));textureStore(geomOut,p,g);
}
@compute @workgroup_size(64) fn cacheSelect(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=cam.size.w){return;}let count=cam.size.x*cam.size.y;
  // One sample per equal-area stratum, not the top-left 4096 pixels or a clustered prefix.
  let start=u32(f32(i)*f32(count)/f32(cam.size.w));let end=min(count,u32(f32(i+1u)*f32(count)/f32(cam.size.w)));
  let j=start+min(end-start-1u,u32(lightNoise(vec2u(i&63u,i>>6u),7u).x*f32(end-start)));
  let p=vec2i(i32(j%cam.size.x),i32(j/cam.size.x));let d=depthAt(p);let g=geomAt(p);
  cacheStage(i,cam.eye.xyz+frameRay(p)*d,unOct(g.xy),material(kindOf(g)),d>=0.&&kindOf(g)!=7.);
}
@compute @workgroup_size(8,8) fn traceLighting(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let rd=frameRay(p);let d=depthAt(p);let g=geomAt(p);
  let point=cam.eye.xyz+rd*d;let n=unOct(g.xy);var l=vec4f(0.);
  if(d<0.){l.y=sky(rd);}else if(kindOf(g)==7.){let w=waterTerms(point,rd,id.xy);l=vec4f(w.y,w.x,w.z,0.);}else{
    let c=caustic(point,n);l.x=transportDirect(point,n,-rd,sunNoise(point,n))+c.x;l.z=c.y;
  }textureStore(fieldOut,p,l);
}
// Compact horizontal checker. At quarter rate, alternate the selected native
// row every two phases; adjacent compact rows retain opposite horizontal parity.
fn rowStep()->i32{return select(1,2,cam.options.y>0.);}
fn phaseNow()->i32{return i32((cam.size.z-1u)&3u);}
fn rowShift(phase:i32)->i32{return (rowStep()-1)*(phase>>1);}
fn checkerPixel(q:vec2i,phase:i32)->vec2i{return vec2i(2*q.x+((q.y+phase)&1),rowStep()*q.y+rowShift(phase));}
fn inside(p:vec2i)->bool{return all(p>=vec2i(0))&&all(p<vec2i(cam.size.xy));}
fn previousDonor(q:vec2i,phase:i32,point:vec3f,n:vec3f,g:vec4f,d:f32)->vec2i{
  let at=checkerPixel(q,phase);if(!inside(at)||!accepts(at,point,n,g,d)){return vec2i(-1);}return q;
}
@compute @workgroup_size(8,8) fn traceGI(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(fieldOut))){return;}let q=vec2i(id.xy);let p=checkerPixel(q,phaseNow());
  if(inside(p)){let d=depthAt(p);let g=geomAt(p);if(d>=0.&&kindOf(g)!=7.){
    let rd=frameRay(p);let point=cam.eye.xyz+rd*d;let n=unOct(g.xy);var temporal=vec2i(-1);var spatial=temporal;
    if(prev.eye.w>0.){let at=oldPixel(point,rd,false);let phase=i32(prev.params.w)&3;
      if(all(at>=vec2f(-.5))&&all(at<vec2f(cam.size.xy)-.5)){
        let y=i32(round((at.y-f32(rowShift(phase)))/f32(rowStep())));
        let base=vec2i(i32(round(.5*(at.x-f32((y+phase)&1)))),y);
        temporal=previousDonor(base,phase,point,n,g,d);
        let directions=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1));
        spatial=previousDonor(base+directions[(id.x+id.y+cam.size.z)&3u],phase,point,n,g,d);
      }}
    textureStore(fieldOut,q,reservoirGI(point,n,id.xy,1u,temporal,spatial));return;
  }}clearReservoir(id.xy);textureStore(fieldOut,q,vec4f(0.));
}
fn sampled(p:vec2i)->bool{return all(checkerPixel(vec2i(p.x/2,p.y/rowStep()),phaseNow())==p);}
// Only invoked on disocclusion/no valid GI history, or in raw diagnostic views.
// A missing checker texel is never a measured black sample. Read at most four
// phase-correct neighbours; do not clamp an odd-width padding texel onto an edge.
fn fillGI(p:vec2i,d:f32,g:vec4f)->vec4f{
  let phase=phaseNow();let step=rowStep();let shift=rowShift(phase);let n=unOct(g.xy);let center=FilterTap(n,g.z,g.w,vec4f(0.));let grad=planeGradient(center,p);
  let y=i32(floor(f32(p.y-shift)/f32(step)));let same=p.y==y*step+shift;
  var sum=vec4f(0.);var total=0.;for(var j=0;j<4;j++){
    var at=vec2i(0);if(same){
      let delta=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,step),vec2i(0,-step));at=p+delta[j];
    }else{let row=y+j/2;let x=i32(floor(.5*f32(p.x-((row+phase)&1))))+(j&1);at=checkerPixel(vec2i(x,row),phase);}
    if(!inside(at)){continue;}let h=geomAt(at);if(h.z<0.||h.w!=g.w){continue;}let cosine=dot(n,unOct(h.xy));
    let delta=vec2f(at-p);let dist=abs(fma(h.z,dot(grad.xy,delta),(h.z-g.z)*grad.z));let limit=.035+.004*d;
    if(cosine<.92||dist>limit){continue;}let w=exp(-.30*dot(delta,delta)-dist/limit)*pow(cosine,32.);
    sum+=w*textureLoad(giTex,vec2i(at.x/2,at.y/step),0);total+=w;
  }return sum/max(.000001,total);
}
fn gatherGI(p:vec2i,d:f32,g:vec4f)->vec4f{
  if(sampled(p)){return textureLoad(giTex,vec2i(p.x/2,p.y/rowStep()),0);}return fillGI(p,d,g);
}
fn oldPixel(point:vec3f,rd:vec3f,skyHit:bool)->vec2f{
  let v=prev.project*select(vec4f(point,1.),vec4f(rd,0.),skyHit);
  if(v.z<=0.){return vec2f(-100.);}return (.5+.5*vec2f(v.x,-v.y)/v.z)*vec2f(cam.size.xy)-.5-prev.params.xy;
}
fn oldLine(q:vec2i)->vec3f{
  let xy=(vec2f(q)+.5+prev.params.xy)/vec2f(cam.size.xy)*2.-1.;let f=vec3f(prev.project[0].z,prev.project[1].z,prev.project[2].z);
  return f+xy.x*prev.right.xyz-xy.y*prev.up.xyz;
}
fn oldPoint(q:vec2i,d:f32)->vec3f{return prev.eye.xyz+normalize(oldLine(q))*d;}
fn accepts(q:vec2i,point:vec3f,n:vec3f,g:vec4f,d:f32)->bool{
  if(!inside(q)){return false;}let other=textureLoad(oldGeom,q,0);
  if(d<0.||other.z<0.){return d<0.&&other.z<0.;}
  if(other.w!=g.w||dot(unOct(other.xy),n)<.92){return false;}
  return abs(dot(n,prev.eye.xyz-point)+other.z*dot(n,oldLine(q)))<=.035+.004*d;
}
fn packMoment13(x:f32)->u32{return ((pack2x16float(vec2f(clamp(x,0.,65280.),0.))&65535u)+2u)>>2u;}
fn unpackMoment13(x:u32)->f32{return unpack2x16float((x&8191u)<<2u).x;}
fn packStats(mu:f32,v:f32,age:f32)->u32{return packMoment13(mu)|(packMoment13(v)<<13u)|(u32(round(age))<<26u);}
fn unpackStats(u:u32)->vec3f{return vec3f(unpackMoment13(u),unpackMoment13(u>>13u),f32(u>>26u));}
@compute @workgroup_size(8,8) fn svgfTemporal(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let d=depthAt(p);let g=geomAt(p);let rd=frameRay(p);let point=cam.eye.xyz+rd*d;
  var feedback=vec2f(0.);var mu=vec2f(0.);var central=vec2f(0.);var age=vec2f(0.);var total=vec2f(0.);
  if(prev.eye.w>0.){let q=oldPixel(point,rd,d<0.);let base=vec2i(floor(q));let f=fract(q);let n=unOct(g.xy);
    for(var j=0;j<4;j++){let off=vec2i(j&1,j>>1);let at=base+off;let b=select(1.-f,f,off==vec2i(1));let weight=b.x*b.y;
      if(weight<=0.||!accepts(at,point,n,g,d)){continue;}
      let record=textureLoad(oldStats,at,0);let a=unpackStats(record.x);let h=unpackStats(record.y);let samples=vec2f(a.z,h.z);
      let w=select(vec2f(0.),vec2f(weight),samples>vec2f(0.));let sum=total+w;let empty=total==vec2f(0.);
      // Parallel central-moment merge includes differences between tap means. The
      // filtered first-scale radiance is NOT the first moment of the raw samples.
      let delta=vec2f(a.x,h.x)-mu;let frac=w/max(sum,vec2f(1e-8));
      central+=w*vec2f(a.y,h.y)+total*frac*delta*delta;mu+=frac*delta;
      let donor=textureLoad(fieldTex,at,0).xy;feedback=select(feedback+frac*(donor-feedback),donor,empty & (w>vec2f(0.)));age+=w*samples;total=sum;
    }}
  let reuse=total>vec2f(.08);let inv=1./max(total,vec2f(.00001));age=select(vec2f(0.),age*inv,reuse);central*=inv;
  let direct=textureLoad(directTex,p,0);var fresh=vec2f(direct.x,direct.z);let measured=d<0.||kindOf(g)==7.||sampled(p);
  var maxAge=vec2f(16.,32.);if(d>=0.&&kindOf(g)!=7.){
    if(measured){let observation=textureLoad(giTex,vec2i(p.x/2,p.y/rowStep()),0);fresh.y+=observation.x;
      if(observation.w<.5){maxAge.y=8.;} // Partial residency is useful on screen, not long-lived evidence.
    }else if(!reuse.y){fresh.y+=fillGI(p,d,g).x;}
  }
  let measuredMask=vec2<bool>(true,measured);age=min(maxAge,age+select(vec2f(0.),vec2f(1.),measuredMask));
  let alpha=select(vec2f(0.),1./max(age,vec2f(1.)),measuredMask);let delta=fresh-mu;
  central=select(vec2f(0.),(1.-alpha)*(central+alpha*delta*delta),reuse);mu=select(fresh,mu+alpha*delta,reuse);
  let energy=select(fresh,feedback+alpha*(fresh-feedback),reuse);
  textureStore(statsOut,p,vec4u(packStats(mu.x,central.x,age.x),packStats(mu.y,central.y,age.y),0u,0u));
  // Negative encoding is transient; it requests spatial bootstrap of a young
  // raw estimator. The wavelet passes output only nonnegative propagated noise.
  textureStore(fieldOut,p,vec4f(energy,select(central,-(.00006103515625+central),age<vec2f(4.))));
}
override STRIDE:i32=1;
fn rawVariance(v:vec2f)->vec2f{return select(v,max(vec2f(0.),-v-.00006103515625),v<vec2f(0.));}
// Direct keeps a compact axial / diagonal kernel. Diffuse gets a larger, strictly
// surface-constrained tent: a pinhole sky sample must be shared, not rejected
// as an apparent edge simply because the neighbouring cosine draw returned black.
struct FilterTap{n:vec3f,z:f32,id:f32,signal:vec4f}
// SoA avoids interleaved full-precision planes in workgroup memory. Only the
// original half-float texture channels are repacked; computed normals remain f32.
var<workgroup> tapNx:array<f32,384>;
var<workgroup> tapNy:array<f32,384>;
var<workgroup> tapNz:array<f32,384>;
var<workgroup> tapZI:array<u32,384>;
var<workgroup> tapXY:array<u32,384>;
var<workgroup> tapZW:array<u32,384>;
fn loadTap(q:vec2i)->FilterTap{if(!inside(q)){return FilterTap(vec3f(0),-1.,-1.,vec4f(0));}let g=geomAt(q);return FilterTap(unOct(g.xy),g.z,g.w,textureLoad(fieldTex,q,0));}
fn sharedTap(i:i32)->FilterTap{let h=unpack2x16float(tapZI[i]);return FilterTap(vec3f(tapNx[i],tapNy[i],tapNz[i]),h.x,h.y,vec4f(unpack2x16float(tapXY[i]),unpack2x16float(tapZW[i])));}
// P(q) = axialDepth(q) * (front + u*right + v*up). Dot its exact affine
// ray with the centre normal ONCE, then evaluate the plane residual with FMAs.
fn planeGradient(c:FilterTap,p:vec2i)->vec3f{
  let uv=(vec2f(p)+.5+jitter())/vec2f(cam.size.xy)*2.-1.;let grad=vec2f(dot(c.n,cam.right.xyz)*cam.right.w,-dot(c.n,cam.up.xyz)*cam.up.w);
  return vec3f(2.*grad/vec2f(cam.size.xy),dot(c.n,cam.front.xyz)+dot(grad,uv));
}
fn planeGap(c:FilterTap,h:FilterTap,offset:vec2i,grad:vec3f)->f32{return abs(fma(h.z,dot(grad.xy,vec2f(offset)),(h.z-c.z)*grad.z));}
fn gaussianVariance(c:FilterTap,p:vec2i,grad:vec3f,center:i32,pitch:i32,staged:bool)->vec2f{
  var moment=vec2f(0.);var spread=vec2f(0.);var blurred=vec2f(0.);var total=0.;let limit=.035+.004*c.z;
  let young=STRIDE==1&&any(c.signal.zw<vec2f(0.));
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){var h:FilterTap;
    if(staged){h=sharedTap(center+x+y*pitch);}else{h=loadTap(p+vec2i(x,y));}
    if(h.id!=c.id||h.z<0.||dot(c.n,h.n)<.92||planeGap(c,h,vec2i(x,y),grad)>limit){continue;}
    let w=f32((2-abs(x))*(2-abs(y)));blurred+=w*rawVariance(h.signal.zw);total+=w;
    if(young){let diff=h.signal.xy-c.signal.xy;moment+=w*diff;spread+=w*diff*diff;}
  }}let inv=1./max(1.,total);let v=blurred*inv;if(!young){return v;}let boot=max(vec2f(0.),spread*inv-(moment*inv)*(moment*inv));
  return max(v,select(vec2f(0.),boot,c.signal.zw<vec2f(0.)));
}
@compute @workgroup_size(16,8) fn svgfAtrous(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_id) lane:vec3u,@builtin(local_invocation_index) index:u32){
  let halo=select(select(1,3,STRIDE==2),2,STRIDE==1);let pitch=16+2*halo;let p=vec2i(id.xy);let start=p-vec2i(lane.xy)-halo;
  // The first two levels share all their taps; the wide GI level stages only
  // the dense Gaussian. Do not fetch a giant bounding square of unused texels.
  for(var i=i32(index);i<pitch*(8+2*halo);i+=128){let a=loadTap(start+vec2i(i%pitch,i/pitch));
    tapNx[i]=a.n.x;tapNy[i]=a.n.y;tapNz[i]=a.n.z;tapZI[i]=pack2x16float(vec2f(a.z,a.id));tapXY[i]=pack2x16float(a.signal.xy);tapZW[i]=pack2x16float(a.signal.zw);}
  workgroupBarrier();if(!inside(p)){return;}let center=i32(lane.x)+halo+(i32(lane.y)+halo)*pitch;let c=sharedTap(center);let s=c.signal;
  if(c.z<0.){textureStore(fieldOut,p,vec4f(s.xy,0.,0.));return;}let grad=planeGradient(c,p);
  let estimate=gaussianVariance(c,p,grad,center,pitch,true);
  let young=s.w<0.;
  let phi=1./(vec2f(2.5,4.)*sqrt(estimate)+vec2f(.012,.018));let inv=1./(.035+.006*c.z);
  let radius=select(1,2,STRIDE==1&&young);var total=vec2f(2.,f32((radius+1)*(radius+1)));var energy=vec2f(0.);
  var noise=total*total*max(rawVariance(s.zw),select(vec2f(0.),estimate,s.zw<vec2f(0.)));
  let axial=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1));
  if(STRIDE<=2){for(var k=0;k<4;k++){let a=axial[k];let off=STRIDE*select(a,vec2i(a.x-a.y,a.x+a.y),STRIDE==2);
    let h=sharedTap(center+off.x+off.y*pitch);if(h.id!=c.id||h.z<0.){continue;}
    let ng=clamp(10.*(dot(c.n,h.n)-.9),0.,1.);let tangent=max(0.,1.-planeGap(c,h,off,grad)*inv);let stop=ng*tangent;
    let w=stop*stop*exp(-abs(s.x-h.signal.x)*phi.x);energy.x+=w*(h.signal.x-s.x);total.x+=w;
    noise.x+=w*w*max(rawVariance(h.signal.zw).x,select(0.,estimate.x,h.signal.z<0.));
  }}
  // The GI estimator can see just one aperture in many black cosine draws.
  // A bilateral range test centred on that same draw loses energy on the dark
  // side. Fit sparse diffuse radiance from independent, same-plane neighbours;
  // reinstate a range stop between two statistically quiet estimates.
  let spacing=select(select(1,3,STRIDE==2),9,STRIDE>=4);
  // Young disocclusions get contiguous support before reuse, not a fictional
  // history count. The other levels use a separable tent on nine actual taps.
  for(var y=-radius;y<=radius;y++){for(var x=-radius;x<=radius;x++){
    if(x==0&&y==0){continue;}let dir=vec2i(x,y);let off=dir*spacing;var h:FilterTap;if(spacing*radius<=halo){h=sharedTap(center+off.x+off.y*pitch);}else{h=loadTap(p+off);}
    if(h.id!=c.id||h.z<0.){continue;}
    let ng=clamp(10.*(dot(c.n,h.n)-.9),0.,1.);let tangent=max(0.,1.-planeGap(c,h,off,grad)*inv);let stop=ng*tangent;
    var w=stop*stop*f32((radius+1-abs(x))*(radius+1-abs(y)));let hv=rawVariance(h.signal.zw).y;
    if(max(estimate.y,hv)<=1e-8&&!young&&h.signal.w>=0.){w*=exp(-abs(s.y-h.signal.y)/.018);}
    energy.y+=w*(h.signal.y-s.y);total.y+=w;noise.y+=w*w*max(hv,select(0.,estimate.y,h.signal.w<0.));
  }}let norm=1./total;var light=s.xy+energy*norm;var v=noise*norm*norm;if(STRIDE>2){v.x=s.z;}
  textureStore(fieldOut,p,vec4f(max(vec2f(0.),light),v));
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
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let s=textureLoad(fieldTex,p,0);let direct=textureLoad(directTex,p,0);let d=depthAt(p);let rd=frameRay(p);
  var l=s.x+s.y+direct.y;
  if(d<0.||d>40.||d>.8*min(cam.options.z,cam.eye.w)){
    var end=cam.eye.w;if(d<0.){end=geomAt(p).w;}else{end=knownRange(cam.eye.xyz,rd,cam.eye.w,cam.options.z);}
    // Scattering inherits measured diffuse irradiance, not a constant ambient floor.
    let local=select(meterState[1],s.y,d>=0.);let air=mix(.22*local,sky(rd),skyOpenness(rd,end));
    if(d>=0.){let fog=exp(-.009*max(d-40.,0.));let edge=1.-smoothstep(.80,1.,d/max(.01,end));l=mix(air,l,fog*edge);}else{l=air;}
  }
  textureStore(scalarOut,p,vec4f(max(l,0.)));
}
override FIRST_BLOOM:bool=false;
@compute @workgroup_size(8,8) fn bloomDown(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(scalarOut))){return;}let base=vec2i(id.xy)*2;let hi=vec2i(textureDimensions(imageTex))-1;var sum=0.;var total=0.;
  for(var j=0;j<4;j++){let l=textureLoad(imageTex,min(hi,base+vec2i(j&1,j>>1)),0).x;let k=1./(1.+l);sum+=k*select(l,max(0.,l-1.35),FIRST_BLOOM);total+=k;}
  textureStore(scalarOut,id.xy,vec4f(sum/total));
}
var<workgroup> brightTail:f32;
var<workgroup> logL:array<vec2f,256>;
@compute @workgroup_size(16,16) fn exposure(@builtin(local_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let p=min((id.xy*2u+1u)*cam.size.xy/32u,cam.size.xy-1u);logL[i]=vec2f(log(max(.0001,textureLoad(imageTex,p,0).x)),textureLoad(fieldTex,p,0).y);workgroupBarrier();
  // Exact trimmed log mean of a stable stratified grid (no atomics, no histogram
  // quantisation). Fractionally weight the cut bins so precisely 80% remains.
  for(var run=2u;run<=256u;run*=2u){for(var gap=run/2u;gap>0u;gap/=2u){
    if(i<128u){let lo=(i/gap)*2u*gap+i%gap;let hi=lo+gap;let a=logL[lo];let b=logL[hi];
      if((a.x>b.x)==((lo&run)==0u)){logL[lo]=b;logL[hi]=a;}}
    workgroupBarrier();
  }}if(i==229u){brightTail=logL[i].x;}let rank=f32(i);let share=max(0.,min(rank+1.,230.4)-max(rank,25.6));logL[i]*=share;workgroupBarrier();
  for(var stride=128u;stride>0u;stride/=2u){if(i<stride){logL[i]+=logL[i+stride];}workgroupBarrier();}
  if(i==0u){meterState[1]=logL[0].y/204.8;// Partial adaptation below middle grey preserves the perceived difference
    // between an interior and a sunlit court. It changes camera gain only.
    let key=(log2(.18)-logL[0].x*(1.442695/204.8));let white=log2(4.)-brightTail*1.442695;
    let adapted=select(key,.72*key,key>0.);let targetEV=clamp(min(adapted,white),log2(.35),6.);let last=meterState[0];let oldEV=log2(max(.00001,last));
    let deltaEV=clamp((targetEV-oldEV)*(1.-exp(-prev.params.z/.85)),-.1,.1);meterState[0]=exp2(select(targetEV,oldEV+deltaEV,last>0.));}
}
fn cubicWeight(x:f32)->f32{let a=abs(x);if(a<1.){return (1.5*a-2.5)*a*a+1.;}return ((-.5*a+2.5)*a-4.)*a+2.;}
@compute @workgroup_size(8,8) fn taa(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let cur=textureLoad(imageTex,p,0).x;var l=cur;
  if(prev.eye.w>0.){let d=depthAt(p);let g=geomAt(p);let rd=frameRay(p);let point=cam.eye.xyz+rd*d;let q=oldPixel(point,rd,d<0.);
    if(accepts(vec2i(floor(q+.5)),point,unOct(g.xy),g,d)){
      let base=vec2i(floor(q));var sum=0.;var total=0.;for(var y=-1;y<=2;y++){for(var x=-1;x<=2;x++){
        let at=base+vec2i(x,y);let w=cubicWeight(f32(at.x)-q.x)*cubicWeight(f32(at.y)-q.y);sum+=textureLoad(taaHistory,bounded(at),0).x*w;total+=w;}}
      var lo=cur;var hi=cur;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let v=textureLoad(imageTex,bounded(p+vec2i(x,y)),0).x;lo=min(lo,v);hi=max(hi,v);}}
      l=mix(clamp(sum/max(.001,total),lo,hi),cur,select(.12,.35,kindOf(g)==7.));
    }}textureStore(scalarOut,p,vec4f(l));
}
fn bilinear(t:texture_2d<f32>,uv:vec2f)->f32{
  let dims=vec2i(textureDimensions(t));let q=uv*vec2f(dims)-.5;let at=vec2i(floor(q));let f=fract(q);var sum=0.;
  for(var j=0;j<4;j++){let o=vec2i(j&1,j>>1);let w=select(1.-f,f,o==vec2i(1));sum+=w.x*w.y*textureLoad(t,clamp(at+o,vec2i(0),dims-1),0).x;}return sum;
}
fn agx(l:f32)->f32{
  // AgX neutral-axis transform: scene-linear to log2 exposure, contrast curve and display linear.
  let x=clamp((log2(max(l,1e-8))+12.47393)/16.5,0.,1.);let x2=x*x;let x4=x2*x2;
  let curve=clamp(15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232,0.,1.);
  let v=pow(curve,2.2);return select(1.055*pow(v,1./2.4)-.055,12.92*v,v<=.0031308);
}
@compute @workgroup_size(8,8) fn resolve(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let uv=(vec2f(id.xy)+.5)/vec2f(cam.size.xy);
  let bloom=(bilinear(bloom1,uv)+bilinear(bloom2,uv)+bilinear(bloom3,uv))/3.;let l=textureLoad(imageTex,id.xy,0).x+.12*bloom;
  textureStore(screen,id.xy,vec4f(vec3f(agx(l*meterState[0])),1.));
}
fn edgeMask(p:vec2i,d:f32,g:vec4f)->bool{
  let dirs=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1));for(var j=0;j<4;j++){
    let q=bounded(p+dirs[j]);let h=geomAt(q);if(kindOf(h)!=kindOf(g)||abs(depthAt(q)-d)>.035+abs(d)*.045||dot(unOct(h.xy),unOct(g.xy))<.88){return true;}}
  return false;
}
@compute @workgroup_size(8,8) fn inspectScreen(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let mode=u32(cam.options.x);let d=depthAt(p);let g=geomAt(p);var color=rgb(0x181818u);
  if(mode==18u){color=rgb(select(0x30343bu,0xf6ae4bu,edgeMask(p,d,g)));}else if(d>=0.){
    switch mode {case 15u:{color=energyBand(textureLoad(fieldTex,p,0).x);}case 16u:{color=energyBand(textureLoad(fieldTex,p,0).y);}
      case 17u:{color=band(gatherGI(p,d,g).y);}case 19u:{color=energyBand(gatherGI(p,d,g).z);}
      case 24u:{let pos=cam.eye.xyz+d*frameRay(p);let probe=cacheProbe(pos,unOct(g.xy));color=rgb(0x30343bu);
        if(probe.y>.5){let tint=select(rgb(0x3fcddbu),rgb(0xf6ae4bu),probe.y>1.5);color=tint*(.25+.75*probe.x/(.65+probe.x));if(probe.w>.5){color=mix(color,rgb(0xb675bbu),.5);}}}
      case 25u:{color=energyBand(gatherGI(p,d,g).x);}case 26u:{let c=loadTap(p);let v=gaussianVariance(c,p,planeGradient(c,p),0,0,false);color=band(v.y/(v.y+.12));}default:{}}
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
const FAMILY=array<u32,21>(0xaab3c2u,0xf6ae4bu,0xf6ae4bu,0x3fcddbu,0xf87399u,
  0x8a90f5u,0x51cea1u,0xaab3c2u,0xaab3c2u,0xaab3c2u,0xf3e06cu,0xc57bedu,
  0x3fcddbu,0x7dbaeau,0xf87399u,0xc9eb82u,0xf07c56u,0xf07c56u,0x78af58u,0xdb91acu,0xdb91acu);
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
fn residual(h:Hit,s:Shape)->f32{return density(dressed(s,h.word),h.q,vec3<bool>(false));}

fn detailColor(h:Hit,rd:vec3f,mode:u32)->vec3f{
  if(mode==14u){return coverageColor(h.word!=0u);}
  if(mode==20u){let steps=f32(traceSteps);return band(.5*min(steps/16.,1.)+.5*max(steps-16.,0.)/80.);}
  if(h.word==0u){return rgb(0x181818u);}
  let s=shapes[h.op];let k=u32(s.c.w);let p=fma(rd,vec3f(h.t),cam.eye.xyz);
  switch mode {
    case 8u:{return rgb(FAMILY[k]);}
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

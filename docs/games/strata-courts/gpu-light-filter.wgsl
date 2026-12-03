@group(0) @binding(25) var oldDirect:texture_2d<f32>;
@group(0) @binding(26) var oldGI:texture_2d<f32>;
@group(0) @binding(27) var oldFog:texture_2d<f32>;
@group(0) @binding(28) var moments:texture_2d<f32>;
@group(0) @binding(29) var dstDirect:texture_storage_2d<rgba16float,write>;
@group(0) @binding(30) var dstGI:texture_storage_2d<rgba16float,write>;
@group(0) @binding(31) var dstFog:texture_storage_2d<rgba16float,write>;
@group(0) @binding(32) var dstVariance:texture_storage_2d<rgba16float,write>;
@group(0) @binding(33) var<storage,read_write> convergence:array<atomic<u32>,2>;
@group(0) @binding(34) var<storage,read_write> exposureBins:array<atomic<u32>,2>;
@group(0) @binding(35) var<storage,read_write> exposureOut:array<f32,1>;
@group(0) @binding(36) var<storage,read> exposure:array<f32,1>;
override DILATION:i32=1;
fn metrics(d:vec4f,b:vec4f,f:vec4f)->vec4f{return vec4f(d.x+d.y,b.x,b.y,f.x);}
@compute @workgroup_size(8,8) fn temporal(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}let q=vec2i(id.xy);let g=textureLoad(guide,q,0);
  let p=positionAt(q,g.z);var at=priorPixel(p);var valid=matches(at,p,g);
  if g.z==0. {at=priorPixel(positionAt(q,1000.));valid=u.tick.y!=0u && all(at>=vec2i(0)) && all(at<vec2i(textureDimensions(guide))) && textureLoad(oldGuide,at,0).z==0.;}
  var d=textureLoad(directTex,q,0);var b=textureLoad(giTex,q,0);var f=textureLoad(fogTex,q,0);
  if g.w==1. {b=vec4f(textureLoad(waterTex,q,0).x,1,0,0);}
  var variance=vec4f(.25,.20,.12,.02);
  if valid {
    let prevD=textureLoad(oldDirect,at,0);let prevB=textureLoad(oldGI,at,0);let prevF=textureLoad(oldFog,at,0);
    let priorVar=textureLoad(moments,at,0);let skip=d.x<0.;
    if skip{d=prevD;b=prevB;}
    let delta=metrics(d,b,f)-metrics(prevD,prevB,prevF);
    variance=mix(clamp(delta*delta,vec4f(0),vec4f(12)),priorVar,.82);
    if skip{variance=vec4f(priorVar.xyz,variance.w);}
    let radius=2.*sqrt(max(priorVar,vec4f(.001)))+vec4f(.12,.09,.05,.025);
    d=mix(d,clamp(prevD,d-vec4f(radius.x),d+vec4f(radius.x)),.76);
    b=mix(b,clamp(prevB,b-vec4f(radius.yz,0,0),b+vec4f(radius.yz,0,0)),select(.86,.66,g.w==1.));
    f=mix(f,clamp(prevF,f-vec4f(radius.w),f+vec4f(radius.w)),.86);
  }
  textureStore(dstDirect,q,d);textureStore(dstGI,q,b);textureStore(dstFog,q,f);textureStore(dstVariance,q,variance);
  if (id.x&7u)==0u && (id.y&7u)==0u {
    let distance=length(positionAt(q,g.z)-u.camera.eyeNear.xyz);
    let normal=octDecode(g.xy);
    let surface=select(.84*(d.x*max(0.,dot(normal,SUN))+d.y+b.x*b.y),b.x,g.w==1.);
    let sky=skyLight(normalize(viewRay(fullPixel(q,u.tick.x),u.camera)));
    let light=select(sky,mix(surface,sky,smoothstep(.68*u.haze.x,u.haze.x,distance)),g.z>0.);
    let logLight=clamp(log2(max(.005,light*f.y+f.x)),-8.,4.);
    atomicAdd(&exposureBins[0],u32(1024.*(logLight+8.)));
    atomicAdd(&exposureBins[1],1u);
  }
  if (id.x&7u)==0u && (id.y&7u)==0u && u.tick.w>=4u {
    atomicAdd(&convergence[0],1u);
    if max(max(variance.x,variance.y),variance.z)>.035 || variance.w>.004 {atomicAdd(&convergence[1],1u);}
  }
}
@compute @workgroup_size(1) fn adaptExposure() {
  let samples=max(1.,f32(atomicLoad(&exposureBins[1])));
  let luminance=exp2(f32(atomicLoad(&exposureBins[0]))/(samples*1024.)-8.);
  let desired=clamp(.24/max(luminance,.025),.64,3.8);
  let current=select(1.,exposureOut[0],exposureOut[0]>0.);
  let tau=select(.8,2.,desired>current);
  exposureOut[0]=mix(current,desired,1.-exp(-clamp(u.delta.x,0.,.1)/tau));
}
fn geometryWeight(a:vec4f,b:vec4f,azi:vec3f)->f32 {
  if a.w!=b.w{return 0.;}if a.z==0.{return 1.;}
  let distance=abs(a.z-b.z)/(.055+.015*a.z);let angle=max(0.,dot(azi,octDecode(b.xy)));
  return exp2(-distance)*pow(angle,20.);
}
@compute @workgroup_size(8,8) fn atrous(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}let q=vec2i(id.xy);let g=textureLoad(guide,q,0);let n=octDecode(g.xy);
  let d0=textureLoad(directTex,q,0);let b0=textureLoad(giTex,q,0);let f0=textureLoad(fogTex,q,0);
  let center=metrics(d0,b0,f0);let var0=textureLoad(moments,q,0);
  // Radiance and weights fit fp16. Positions, depths, BVH math and projection
  // stay fp32 even on a device with native half-precision arithmetic.
  var ds=vec4<LightScalar>(0);var bs=vec4<LightScalar>(0);var fs=vec4<LightScalar>(0);var ws=vec4<LightScalar>(0);
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let at=q+vec2i(x,y)*DILATION;if any(at<vec2i(0)) || any(at>=vec2i(textureDimensions(guide))){continue;}
    let tap=textureLoad(guide,at,0);let wg=geometryWeight(g,tap,n);if wg<.0001{continue;}
    let d=textureLoad(directTex,at,0);let b=textureLoad(giTex,at,0);let f=textureLoad(fogTex,at,0);
    let sigma=sqrt(max(var0+textureLoad(moments,at,0),vec4f(.0001)))+vec4f(.075,.07,.045,.016);
    let kernel=f32((2-abs(x))*(2-abs(y)))*wg;
    let weight=vec4<LightScalar>(kernel*exp2(-abs(metrics(d,b,f)-center)/sigma));
    ds+=vec4<LightScalar>(d)*weight.x;bs+=vec4<LightScalar>(b)*weight.yzyy;fs+=vec4<LightScalar>(f)*weight.w;ws+=weight;
  }}
  textureStore(dstDirect,q,vec4f(ds/ws.x));textureStore(dstGI,q,vec4f(bs/ws.yzyy));textureStore(dstFog,q,vec4f(fs/ws.w));
}
fn agx(input:f32)->f32 {
  let x=clamp((log2(max(input,1e-8))+12.47393)/16.5,0.,1.);
  let x2=x*x;let x4=x2*x2;
  let sigmoid=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
  return pow(clamp(sigmoid,0.,1.),2.2);
}
fn srgb(linear:f32)->f32{return select(12.92*linear,1.055*pow(max(linear,0.),1./2.4)-.055,linear>.0031308);}
fn surfaceBRDF(s:VisibilityHit,n:vec3f,v:vec3f,d:vec4f,b:vec4f,footprint:f32)->f32 {
  let rough=sqrt(clamp(s.roughness*s.roughness+min(.26,footprint),.007,1.));let r2=rough*rough;
  let nv=max(.001,dot(n,v));let nl=max(.001,dot(n,SUN));let h=safeUnit(v+SUN,n);let nh=max(.001,dot(n,h));let vh=max(0.,dot(v,h));
  let a2=r2*r2;let ggx=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));
  let visibility=.5/max(.00001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  let f0=select(.04,.02037,s.material==1u);let fresnel=f0+(1.-f0)*pow(1.-vh,5.);
  let spec=ggx*visibility*fresnel*nl*d.x;
  if s.material==1u {return b.x+spec;}
  // Oren–Nayar's projected azimuth product remains finite at grazing angles.
  let A=1.-.5*r2/(r2+.33);let B=.45*r2/(r2+.09);
  let oren=A+B*max(0.,dot(v,SUN)-nv*nl)/max(nl,nv);
  // Fit to multi-bounce diffuse AO (Jimenez et al.), for scalar plaster albedo.
  let al=LightScalar(s.albedo);let ao=LightScalar(b.y);
  let multi=max(ao,(((2.0404*al-.3324)*ao+(-4.7951*al+.6417))*ao+(2.7552*al+.6903))*ao);
  let diffuse=LightScalar(d.x*nl*oren+d.y)+LightScalar(b.x)*multi;
  var radiance=f32(al*diffuse)+spec;
  if s.material==4u{radiance+=3.2;}return radiance;
}
@vertex fn fullVertex(@builtin(vertex_index)i:u32)->@builtin(position) vec4f {
  return vec4f(vec2f(f32((i<<1)&2u),f32(i&2u))*2.-1.,0.,1.);
}
@fragment fn composite(@builtin(position)coord:vec4f)->@location(0) vec4f {
  let px=vec2i(coord.xy);let s=readSurface(px);let n=safeUnit(s.normal,vec3f(0,1,0));
  let dx=dpdx(n);let dy=dpdy(n);let footprint=dot(dx,dx)+dot(dy,dy);
  let v=normalize(viewRay(px,u.camera));let sky=skyLight(v);let linear=select(0.,dot(s.position-u.camera.eyeNear.xyz,u.camera.forwardFar.xyz),s.valid);
  let mat=select(-1.,f32(s.material),s.valid);let receiver=vec4f(octEncode(n),linear,mat);
  let coordHalf=(coord.xy-.5-vec2f(bayer(u.tick.x)))*.5;let center=vec2i(round(coordHalf));
  var ds=vec4f(0);var bs=vec4f(0);var fs=vec4f(0);var weights=0.;
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let q=clamp(center+vec2i(x,y),vec2i(0),vec2i(textureDimensions(guide))-1);let g=textureLoad(guide,q,0);
    let delta=vec2f(q)-coordHalf;let w=exp2(-dot(delta,delta))*geometryWeight(receiver,g,n);
    if w>.00001{ds+=w*textureLoad(directTex,q,0);bs+=w*textureLoad(giTex,q,0);fs+=w*textureLoad(fogTex,q,0);weights+=w;}
  }}
  if weights>1e-5{ds/=weights;bs/=weights;fs/=weights;}else{bs=vec4f(.16*skyLight(n),1,0,0);fs=vec4f(0,1,0,0);}
  var color=sky;var preview=sky;
  if s.valid {
    color=surfaceBRDF(s,n,-v,ds,bs,footprint);
    let hemi=.43+.19*n.y;let diffuse=.83*max(0.,dot(n,SUN));preview=s.albedo*(hemi+diffuse);
    if s.material==1u{preview=mix(preview,sky,.18+.57*pow(1.-abs(dot(n,v)),4.));}if s.material==4u{preview=s.albedo*1.35;}
    let far=smoothstep(.68*u.haze.x,u.haze.x,length(s.position-u.camera.eyeNear.xyz));color=mix(color,sky,far);preview=mix(preview,sky,far);
  }
  color=mix(preview,agx((color*fs.y+fs.x)*exposure[0]),u.haze.z);return vec4f(vec3f(srgb(color)),1);
}

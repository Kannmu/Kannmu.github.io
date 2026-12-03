alias HalfVector = vec3<LightScalar>;
@group(0) @binding(17) var rawDirect:texture_storage_2d<rgba16float,write>;
@group(0) @binding(18) var rawGI:texture_storage_2d<rgba16float,write>;
@group(0) @binding(19) var rawWater:texture_storage_2d<rgba16float,write>;
@group(0) @binding(20) var rawFog:texture_storage_2d<rgba16float,write>;
@group(0) @binding(21) var directTex:texture_2d<f32>;
@group(0) @binding(22) var giTex:texture_2d<f32>;
@group(0) @binding(23) var waterTex:texture_2d<f32>;
@group(0) @binding(24) var fogTex:texture_2d<f32>;

fn caustics(p:vec3f,n:vec3f)->f32 {
  if n.y>.2{return 0.;}
  let cell=vec3i(floor(.25*p));
  var present=false;
  for(var i=0;i<3;i++) {
    let code=tileAt(cell-vec3i(0,i,0));
    if (code&255u)>1u && roles[(code&255u)-1u].centerRole.w==1. {present=true;break;}
  }
  if !present{return 0.;}
  let down=normalize(vec3f(-.21,-.96,-.17));let start=biased(p,n,down);
  let hit=traceExact(start,down,6.,false);
  if hit.material!=1u{return 0.;}
  let water=start+hit.t*down;
  if traceGeometry(water+vec3f(0,.026,0),SUN,48.,true,true).code!=0u{return 0.;}
  let q=water.xz+vec2f(u.origin.xz%32)*32.;let t=u.haze.w;
  let bands=abs(sin(dot(q,vec2f(3.14,4.71))+sin(q.y*4.32-t*.87)+t*1.07));
  let crossed=abs(sin(dot(q,vec2f(-5.11,2.95))+cos(q.x*4.32+t*.72)-t*.64));
  return .11*exp(-.30*hit.t)*max(.15,dot(n,-down))*pow(1.-bands*crossed,7.);
}

@compute @workgroup_size(8,8) fn directLight(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}
  let q=vec2i(id.xy);let g=textureLoad(guide,q,0);let p=positionAt(q,g.z);
  var light=vec4f(0,0,1,0);
  if g.z>0. {
    if checkerSkip(q,p,g){light.x=-1.;}else{
      let n=octDecode(g.xy);let l=sunRay(sample2(id.xy,0u));
      if dot(HalfVector(n),HalfVector(l))>0. {light.x=select(0.,2.25,traceGeometry(biased(p,n,l),l,96.,false,true).code==0u);}
      light.y=nearestLamp(p,n)+caustics(p,n);light.z=contactVisibility(p,n);
    }
  }
  textureStore(rawDirect,q,light);
}
// Integrate each visible horizon arc in two view-aligned slices. The first
// moment of the surviving hemisphere steers the ambient sample away from walls.
struct Ambient { accessibility:f32, bent:vec3f }
fn horizonAO(q:vec2i,p:vec3f,n:vec3f,xi:vec2f)->Ambient {
  let v=safeUnit(u.camera.eyeNear.xyz-p,n);let proj=projected(p,u.camera);
  let size=vec2i(textureDimensions(zBuffer));let radius=clamp(2.8*f32(size.y)/(2.*proj.z*u.camera.upTanY.w),2.,80.);
  var ao=LightScalar(0);var bent=HalfVector(n)*.25;
  for(var s=0;s<2;s++){
    let a=PI*(xi.x+f32(s)*.5);let screen=vec2f(cos(a),sin(a));
    let t0=u.camera.rightTanX.xyz*screen.x-u.camera.upTanY.xyz*screen.y;
    let t=safeUnit(t0-v*dot(v,t0),tangent(v));
    for(var side=0;side<2;side++){
      let signSide=select(-1.,1.,side==1);let along=t*signSide;
      let ns=vec2f(dot(n,v),dot(n,along));let theta=atan2(ns.y,ns.x);
      let high=clamp(theta+PI*.5,0.,PI);var horizon=high;
      for(var i=0;i<4;i++){
        let f=(f32(i)+.65+.35*xi.y)/4.;let px=vec2i(floor(proj.xy+signSide*screen*max(1.5,radius*f*f)));
        if any(px<vec2i(0)) || any(px>=size){continue;}let z=textureLoad(zBuffer,px,0);if z<=0.{continue;}
        let d=u.camera.eyeNear.xyz+viewRay(px,u.camera)*(u.camera.eyeNear.w/z)-p;let len=length(d);
        if len<.055 || len>2.8 || dot(d,along)<=0. || dot(d,n)<.035{continue;}
        horizon=min(horizon,mix(acos(clamp(dot(d,v)/len,-1.,1.)),high,smoothstep(1.2,2.8,len)));
      }
      let low=clamp(theta-.5*PI,0.,horizon);let arc=.25*(cos(2.*low-theta)-cos(2.*horizon-theta)+2.*(horizon-low)*sin(theta));
      let weight=LightScalar(length(ns)*max(0.,arc));ao+=weight;let mid=.5*(low+horizon);
      bent+=HalfVector(cos(mid)*v+sin(mid)*along)*weight;
    }
  }return Ambient(clamp(f32(ao)*.5,.03,1.),safeUnit(vec3f(bent),n));
}
fn hitRadiance(p:vec3f,n:vec3f,mat:u32)->f32 {
  if mat==4u{return 3.2;}
  let cached=cacheRead(p,n);if cached>=0.{return cached;}
  let sunCos=max(0.,dot(n,SUN));var direct=0.;
  if sunCos>.001 && traceSDF(biased(p,n,SUN),SUN,24.).code==0u{direct=2.25*sunCos;}
  let albedo=LightScalar(select(.84,.08,mat==1u));
  return f32(albedo*(LightScalar(skyLight(n))*.11+LightScalar(direct)));
}
@compute @workgroup_size(8,8) fn bounceGI(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}
  let q=vec2i(id.xy);let g=textureLoad(guide,q,0);let k=rIndex(q);
  var r:Reservoir;var result=vec4f(0,1,0,0);
  if g.z>0. && g.w!=1. {
    let p=positionAt(q,g.z);let n=octDecode(g.xy);let old=priorPixel(p);
    if checkerSkip(q,p,g){r=previousR[rIndex(old)];result.x=-1.;}else{
      let ao=horizonAO(q,p,n,sample2(id.xy,2u));let d=cosineRay(n,sample2(id.xy,3u));
      let o=biased(p,n,d);let h=traceSDF(o,d,18.);var radiance=skyLight(ao.bent);var distance=-1.;
      if h.code!=0u {let hit=o+d*h.t;radiance=hitRadiance(hit,h.normal,h.material);distance=length(hit-p);}
      let w=max(.001,radiance);r=Reservoir(pack2x16snorm(octEncode(d)),packRadiance(radiance),pack2x16float(vec2f(w,1)),distance);
      // Temporal reprojection plus two neighbouring reservoirs from the *previous*
      // dispatch. No warp can race neighbours that are updating this frame.
      let rand=sample2(id.xy,4u);let delta=vec2i(round(vec2f(cos(2.*PI*rand.x),sin(2.*PI*rand.x))*(1.+2.*rand.y)));
      for(var i=0;i<3;i++){
        let at=old+select(vec2i(0),select(-delta,delta,i==1),i>0);
        if matches(at,p,g){let og=textureLoad(oldGuide,at,0);let other=previousPoint(at,og.z);
          reuseR(&r,previousR[rIndex(at)],other,p,n,octDecode(og.xy),sample2(id.xy,5u+u32(i)).x);}
      }
      var selected=unpackRadiance(r.radiance);let sums=unpack2x16float(r.sumM);
      let dir=octDecode(unpack2x16snorm(r.direction));let maxT=select(18.,r.distance-.18,r.distance>0.);
      if dot(d,dir)<.9995 && traceSDF(biased(p,n,dir),dir,max(.01,maxT)).code!=0u {selected=0.;}
      let normalization=min(5.,sums.x/(max(1.,sums.y)*max(.001,unpackRadiance(r.radiance))));
      result=vec4f(selected*normalization,min(ao.accessibility,textureLoad(directTex,q,0).z),0,0);
    }
  }
  currentR[k]=r;textureStore(rawGI,q,result);
}
fn opticalRadiance(h:RayHit,o:vec3f,d:vec3f)->f32 {
  if h.code==0u{return skyLight(d);}return hitRadiance(o+h.t*d,h.normal,h.material);
}
@compute @workgroup_size(8,8) fn waterLight(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}
  let q=vec2i(id.xy);let g=textureLoad(guide,q,0);var optics=0.;
  if g.w==1. {
    let p=positionAt(q,g.z);
    if checkerSkip(q,p,g){optics=-1.;}else{
      let v=normalize(p-u.camera.eyeNear.xyz);let n=faceForward(octDecode(g.xy),v,octDecode(g.xy));
      let r=reflect(v,n);let t=refract(v,n,1./1.333);
      let ro=p+n*.014;let to=p-n*.012;let reflected=traceExact(ro,r,32.,true);let bed=traceExact(to,t,8.,true);
      let mirror=opticalRadiance(reflected,ro,r);let scatter=.025;
      let transmission=exp(-2.2*bed.t);
      let through=mix(scatter,opticalRadiance(bed,to,t),transmission);
      optics=mix(through,mirror,.02037+.97963*pow(1.-clamp(dot(n,-v),0.,1.),5.));
    }
  }textureStore(rawWater,q,vec4f(optics,0,0,0));
}
@compute @workgroup_size(8,8) fn volumeLight(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}
  let q=vec2i(id.xy);let g=textureLoad(guide,q,0);let v=viewRay(fullPixel(q,u.tick.x),u.camera);
  if g.z>0. {let p=positionAt(q,g.z);if checkerSkip(q,p,g){textureStore(rawFog,q,textureLoad(oldFog,priorPixel(p),0));return;}}
  let ray=normalize(v);let lengthM=select(48.,min(48.,length(v)*g.z),g.z>0.);let segment=lengthM/6.;
  let mu=dot(ray,SUN);let rayleigh=.059683*(1.+mu*mu);let a=.65;
  let mie=(1.-a*a)/max(.001,4.*PI*pow(1.+a*a-2.*a*mu,1.5));
  let jitter=sample2(id.xy,10u).x;var sum=LightScalar(0);var trans=1.;
  for(var i=0;i<6;i++){
    let p=u.camera.eyeNear.xyz+ray*((f32(i)+jitter)*segment);
    let remain=exp(-segment*.011);
    let scatter=.6*rayleigh+mie;
    let sun=select(0.,1.,traceGeometry(p,SUN,48.,true,true).code==0u);
    sum+=LightScalar(trans*(1.-remain)*(sun*3.2*scatter+.10*skyLight(ray)));trans*=remain;
  }textureStore(rawFog,q,vec4f(f32(sum),trans,0,0));
}
@compute @workgroup_size(8,8) fn populateCache(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(guide)){return;}
  let q=vec2i(id.xy);let g=textureLoad(guide,q,0);if g.z<=0.{return;}
  let n=octDecode(g.xy);let p=positionAt(q,g.z);let d=textureLoad(directTex,q,0);let b=textureLoad(giTex,q,0);
  if g.w==1.{cacheStore(p,n,b.x);return;}
  let visible=select(.84*(d.x*max(0.,dot(n,SUN))+d.y+b.x*b.y),3.2,g.w==4.);
  cacheStore(p,n,visible);
  let r=currentR[rIndex(q)];if r.distance>0.{
    let dir=octDecode(unpack2x16snorm(r.direction));let hit=p+dir*r.distance;let c=vec3i(floor(hit*.25));let code=tileAt(c);
    if (code&255u)>1u {cacheStore(hit,sdfNormal(hit-4.*vec3f(c),code,dir),unpackRadiance(r.radiance));}
  }
}

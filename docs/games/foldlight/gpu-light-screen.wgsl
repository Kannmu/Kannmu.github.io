@group(0) @binding(7) var baseColor: texture_2d<f32>;
@group(0) @binding(8) var normals: texture_2d<f32>;
@group(0) @binding(9) var zBuffer: texture_depth_2d;
@group(0) @binding(10) var history: texture_2d<f32>;
@group(0) @binding(11) var historyGuide: texture_2d<f32>;
@group(0) @binding(12) var outputLight: texture_storage_2d<rgba16float,write>;
@group(0) @binding(13) var outputGuide: texture_storage_2d<rgba16float,write>;

fn eyeDepth(z: f32, cam: Camera) -> f32 {
  return cam.eyeNear.w*cam.forwardFar.w / (cam.forwardFar.w*(1.0-z)+cam.eyeNear.w*z);
}
fn project(p: vec3f,cam: Camera) -> vec3f {
  let d=p-cam.eyeNear.xyz; let z=dot(d,cam.forwardFar.xyz);
  return vec3f(0.5+0.5*dot(d,cam.rightTanX.xyz)/(max(z,0.0001)*cam.rightTanX.w),
    0.5-0.5*dot(d,cam.upTanY.xyz)/(max(z,0.0001)*cam.upTanY.w), z);
}
fn ray(uv: vec2f,cam: Camera) -> vec3f {
  let ndc=vec2f(2.0,-2.0)*uv+vec2f(-1,1);
  return cam.forwardFar.xyz + cam.rightTanX.xyz*ndc.x*cam.rightTanX.w + cam.upTanY.xyz*ndc.y*cam.upTanY.w;
}
fn world(pixel: vec2i,z: f32) -> vec3f {
  let uv=(vec2f(pixel)+0.5)/vec2f(textureDimensions(zBuffer));
  return u.camera.eyeNear.xyz+ray(uv,u.camera)*eyeDepth(z,u.camera);
}
fn octEncode(n: vec3f) -> vec2f {
  let v=n/(abs(n.x)+abs(n.y)+abs(n.z));
  return select(v.xy,(1.0-abs(v.yx))*select(vec2f(-1),vec2f(1),v.xy>=vec2f(0)),v.z<0.);
}
fn octDecode(v: vec2f) -> vec3f {
  let n=vec3f(v,1.0-abs(v.x)-abs(v.y));
  return normalize(vec3f(n.xy+clamp(-n.z,0.,1.)*select(vec2f(1),vec2f(-1),n.xy>=vec2f(0)),n.z));
}
fn visibleUV(uv: vec3f) -> bool {
  return all(uv.xy>=vec2f(0)) && all(uv.xy<vec2f(1)) && uv.z>u.camera.eyeNear.w;
}
fn previousSignal(p: vec3f,n: vec3f,mat: f32) -> vec4f {
  if (u.tick.y<0.5) { return vec4f(-1); }
  let uv=project(p,u.previous);
  if (!visibleUV(uv)) { return vec4f(-1); }
  let halfPixel=(uv.xy*vec2f(textureDimensions(zBuffer))-1.5)*0.5;
  let base=vec2i(floor(halfPixel)); let fraction=fract(halfPixel);
  var sum=vec4f(0); var weights=0.0;
  for (var k=0;k<4;k++) {
    let offset=vec2i(k&1,k>>1); let q=base+offset;
    if (any(q<vec2i(0)) || any(q>=vec2i(textureDimensions(history)))) { continue; }
    let g=textureLoad(historyGuide,q,0);
    if (g.z<=0. || abs(g.z-uv.z)>0.12+0.022*uv.z || abs(g.w-mat)>0.2 || dot(n,octDecode(g.xy))<0.85) { continue; }
    let b=select(1.0-fraction,fraction,offset>vec2i(0)); let weight=b.x*b.y;
    sum+=textureLoad(history,q,0)*weight; weights+=weight;
  }
  return select(vec4f(-1),sum/max(0.00001,weights),weights>0.02);
}
// Integrate cos(theta-N)*sin(theta) over the visible arc on each side of a
// view-aligned slice. Radial depth taps bound its horizon within 2.8 metres.
fn gtao(p: vec3f,n: vec3f,seed: u32) -> f32 {
  let v=normalize(u.camera.eyeNear.xyz-p); let uv=project(p,u.camera);
  let dims=vec2f(textureDimensions(zBuffer));
  let radius=clamp(2.8*dims.y/(2.*uv.z*u.camera.upTanY.w),2.,96.);
  let angle=PI*random(seed); let jitter=random(seed+1u); var ao=0.;
  for (var s=0;s<2;s++) {
    let a=angle+f32(s)*1.57079633; let screen=vec2f(cos(a),sin(a));
    let t0=u.camera.rightTanX.xyz*screen.x-u.camera.upTanY.xyz*screen.y;
    let t=safeUnit(t0-v*dot(v,t0),tangent(v));
    for (var side=0;side<2;side++) {
      let signSide=select(-1.,1.,side==1); let along=t*signSide;
      let ns=vec2f(dot(n,v),dot(n,along)); let thetaN=atan2(ns.y,ns.x);
      var horizon=clamp(thetaN+0.5*PI,0.,PI);
      for (var i=0;i<5;i++) {
        let frac=(f32(i)+0.65+0.35*jitter)/5.;
        let q=vec2i(floor(uv.xy*dims+signSide*screen*max(1.5,radius*frac*frac)));
        if (any(q<vec2i(0)) || any(q>=vec2i(dims))) { continue; }
        let z=textureLoad(zBuffer,q,0); if (z>=1.) { continue; }
        let d=world(q,z)-p; let len=length(d);
        if (len<0.055 || len>2.8 || dot(d,along)<=0. || dot(d,n)<0.035) { continue; }
        let angleHit=acos(clamp(dot(d,v)/len,-1.,1.));
        horizon=min(horizon,mix(angleHit,clamp(thetaN+0.5*PI,0.,PI),smoothstep(1.2,2.8,len)));
      }
      let low=clamp(thetaN-0.5*PI,0.,horizon);
      let arc=0.25*(cos(2.*low-thetaN)-cos(2.*horizon-thetaN)+2.*(horizon-low)*sin(thetaN));
      ao+=length(ns)*arc;
    }
  }
  return clamp(ao*0.5,0.03,1.);
}
// Cosine-weighted hemisphere ray, marched in world metres and projected for
// depth intersection. History is sampled at the *hit*, not at the receiver.
fn shortBounce(p: vec3f,n: vec3f,seed: u32,bulk: f32) -> f32 {
  let a=2.*PI*random(seed); let r=sqrt(random(seed+3u)); let t=tangent(n);
  let dir=t*r*cos(a)+cross(n,t)*r*sin(a)+n*sqrt(max(0.,1.-r*r));
  let dims=vec2f(textureDimensions(zBuffer));
  let start=p+n*0.085; let phase=0.6+0.4*random(seed+11u);
  var front=true;
  for (var i=0;i<12;i++) {
    let dist=0.12*pow(f32(i)+phase,1.34); let uv=project(start+dir*dist,u.camera);
    if (!visibleUV(uv)) { break; }
    let q=vec2i(floor(uv.xy*dims)); let z=textureLoad(zBuffer,q,0);
    let delta=uv.z-eyeDepth(z,u.camera);
    if (delta>=0. && z<1. && front && delta<0.10+0.10*dist) {
      let normal=textureLoad(normals,q,0).xyz; let b=textureLoad(baseColor,q,0);
      if (dot(normal,-dir)>0.08 && length(world(q,z)-p)>0.16) {
        let mat=round(b.a*255.);
        let prev=previousSignal(world(q,z),normal,mat);
        if (prev.x>=0. || mat==4.) {
          var hitL=select(b.r*max(0.,prev.x),2.0,mat==4.);
          if (mat==1.) { hitL=dot(prev.rgb,vec3f(.2126,.7152,.0722)); }
          return mix(bulk,hitL,0.55*(1.-smoothstep(1.6,3.3,dist)));
        }
      }
      break;
    }
    front=delta<0.;
  }
  return bulk;
}
const BEAM_TINT=vec3f(1.075,1.005,0.905);
const DIFFUSE_TINT=vec3f(1.015,1.0,0.975);
fn outgoing(h: Hit, origin: vec3f, dir: vec3f, seed: u32, waterDirect: f32) -> vec3f {
  let pt=origin+dir*h.t;
  let bed=(materials[(h.code&255u)-1u]&255u)==1u && abs(h.local.y-.16)<.065 && dir.y<0.;
  let n=select(hitNormal(h,dir),vec3f(0,1,0),bed);
  let emit=emission(h,n);
  let prev=previousSignal(pt,n,select(0.,4.,emit>0.));
  if (prev.x>=0. && !bed) {
    return PLASTER_ALBEDO*(BEAM_TINT*prev.y+DIFFUSE_TINT*max(0.,prev.x-prev.y))+emit;
  }
  var direct=waterDirect;
  if (!bed) { direct=beam(pt,n,seed); }
  let ambient=indirect(pt+n*.24,n,false);
  return PLASTER_ALBEDO*(direct*BEAM_TINT+ambient*DIFFUSE_TINT)+emit;
}
fn waterOptics(p: vec3f,n: vec3f, seed: u32, direct: f32) -> vec3f {
  let eyeRay=normalize(p-u.camera.eyeNear.xyz);
  let wn=select(-n,n,dot(n,-eyeRay)>0.);
  let reflected=reflect(eyeRay,wn); let refracted=refract(eyeRay,wn,1./1.333);
  let fromAbove=p+wn*.075; let fromBelow=p-wn*.012;
  let refl=march(fromAbove,reflected,14.,true);
  let refr=march(fromBelow,refracted,6.,true);
  var mirror=skyColor(reflected);
  if (refl.code!=0u) { mirror=outgoing(refl,fromAbove,reflected,seed+21u,direct); }
  let scatter=vec3f(.050,.125,.139);
  var through=scatter;
  if (refr.code!=0u) {
    let transmission=exp(-vec3f(2.4,.91,.72)*(refr.t+.012));
    through=mix(scatter,outgoing(refr,fromBelow,refracted,seed+37u,direct),transmission);
  }
  let fresnel=.02037+.97963*pow(1.-clamp(dot(wn,-eyeRay),0.,1.),5.);
  let spec=pow(max(0.,dot(reflected,SUN)),180.)*4.*clamp(direct/(0.01+SUN_RADIANCE*max(0.,dot(SUN,n))),0.,1.);
  return mix(through,mirror,fresnel)+BEAM_TINT*spec;
}
@compute @workgroup_size(8,8) fn shadeHalf(@builtin(global_invocation_id) id: vec3u) {
  let halfPx=vec2i(id.xy);
  if (any(id.xy>=textureDimensions(outputLight))) { return; }
  let px=min(halfPx*2+1,vec2i(textureDimensions(zBuffer))-1);
  let z=textureLoad(zBuffer,px,0);
  if (z>=1.) {
    textureStore(outputLight,halfPx,vec4f(0)); textureStore(outputGuide,halfPx,vec4f(0)); return;
  }
  let p=world(px,z); let n=safeUnit(textureLoad(normals,px,0).xyz,vec3f(0,1,0));
  let mat=round(textureLoad(baseColor,px,0).a*255.);
  let seed=hash32(id.x*673u+id.y*977u+u32(u.tick.x)*1669u);
  let direct=beam(p,n,seed); var signal:vec4f;
  if (mat==1.) {
    // Water is sparse: the two extra geometry rays run only on water at half
    // resolution. RGB in this history stores outgoing radiance, not irradiance.
    signal=vec4f(waterOptics(p,n,seed,direct),1.);
  } else {
    let ambient=indirect(p+n*0.18,n,false);
    let ao=min(gtao(p,n,seed+7u),contactVisibility(p,n));
    let bounce=shortBounce(p,n,seed+17u,ambient);
    signal=vec4f(direct+bounce*ao,direct,bounce,ao);
  }
  let prev=previousSignal(p,n,mat);
  if (prev.x>=0.) {
    // Smooth only lighting: albedo/water/emission remain full resolution. A
    // bounded history response lets moving shadow edges and streamed tiles settle.
    let radius=vec4f(1.25,2.25,0.65,0.32);
    let persistence=mix(0.84,0.94,smoothstep(10.,48.,eyeDepth(z,u.camera)));
    signal=mix(signal,clamp(prev,signal-radius,signal+radius),select(persistence,.72,mat==1.));
  }
  textureStore(outputLight,halfPx,signal);
  textureStore(outputGuide,halfPx,vec4f(octEncode(n),eyeDepth(z,u.camera),mat));
}
struct Fullscreen { @builtin(position) position: vec4f };
@vertex fn fullVertex(@builtin(vertex_index) i: u32) -> Fullscreen {
  return Fullscreen(vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.));
}
fn srgb(mapped: vec3f) -> vec3f {
  return select(12.92*mapped,1.055*pow(max(mapped,vec3f(0)),vec3f(1./2.4))-0.055,mapped>vec3f(0.0031308));
}
fn skyColor(dir: vec3f) -> vec3f {
  let day=mix(vec3f(.72,.80,.85),vec3f(.30,.48,.68),smoothstep(-.04,.88,dir.y));
  return mix(vec3f(.099,.12,.134),day+vec3f(.095,.076,.044)*pow(max(dot(dir,SUN),0.),26.),u.haze.y);
}
@fragment fn composite(in: Fullscreen) -> @location(0) vec4f {
  let px=vec2i(in.position.xy); let z=textureLoad(zBuffer,px,0);
  let dir=normalize(ray(in.position.xy/vec2f(textureDimensions(zBuffer)),u.camera));
  let atmosphere=skyColor(dir);
  if (z>=1.) {
    return vec4f(srgb(atmosphere),1);
  }
  let p=world(px,z); let n=safeUnit(textureLoad(normals,px,0).xyz,vec3f(0,1,0));
  let b=textureLoad(baseColor,px,0); let mat=round(b.a*255.); let linearZ=eyeDepth(z,u.camera);
  let halfPx=(in.position.xy-1.5)*0.5; let center=vec2i(round(halfPx));
  var sum=vec4f(0); var weights=0.; var nearest=vec4f(0.3); var best=1e20;
  for (var y=-1;y<=1;y++) { for (var x=-1;x<=1;x++) {
    let q=clamp(center+vec2i(x,y),vec2i(0),vec2i(textureDimensions(history))-1);
    let g=textureLoad(historyGuide,q,0); if (g.z<=0. || (g.w==1.)!=(mat==1.)) { continue; }
    let depthError=abs(linearZ-g.z)/(0.05+0.012*linearZ);
    let agreement=clamp(dot(octDecode(g.xy),n),0.,1.);
    let sep=vec2f(q)-halfPx; let radius=dot(sep,sep);
    let cost=depthError+6.*(1.-agreement)+0.3*radius;
    let l=textureLoad(history,q,0);
    if (cost<best) { nearest=l; best=cost; }
    let w=exp2(-0.9*radius-depthError)*pow(agreement,12.);
    sum+=w*l; weights+=w;
  }}
  let light=select(nearest,sum/max(weights,1e-6),weights>0.0001);
  var color=b.rgb*(light.y*BEAM_TINT+max(0.,light.x-light.y)*DIFFUSE_TINT);
  if (mat==1.) {
    color=select(vec3f(.050,.125,.139),light.rgb,best<1e19);
  } else if (mat==4.) { color=vec3f(2.0)+color*0.15; }
  let fog=smoothstep(0.68*u.haze.x,u.haze.x,length(p-u.camera.eyeNear.xyz));
  color=color/(0.58+color);
  // Match the already-presented raster image on the very first lighting
  // frame. Transition only after the cascades begin acquiring samples.
  if (u.haze.z<1.) {
    let hemi=.43+.19*n.y; let diff=.83*max(dot(SUN,n),0.);
    var preview=b.rgb*(hemi*vec3f(.92,.98,1.04)+diff*vec3f(1.03,.96,.85));
    if (mat==1.) { preview=mix(preview,atmosphere,.18+.57*pow(1.-abs(dot(n,dir)),4.)); }
    if (mat==4.) { preview=b.rgb*1.35; }
    color=mix(preview,color,u.haze.z);
  }
  return vec4f(srgb(mix(color,atmosphere,fog)),1);
}

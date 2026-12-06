const t=`
const SKY_PI = 3.141592654;
const SKY_TAU = 6.283185307;
const PLANET_R = 6360000.;
const AIR_TOP = 100000.;
const SUN_IRRADIANCE = vec3f(9.25, 8.32, 7.3);
const MOON_IRRADIANCE = vec3f(0.017, 0.024, 0.039);
const RAYLEIGH = vec3f(5.802, 13.558, 33.100)*1e-6;
const OZONE = vec3f(0.650, 1.881, 0.085)*1e-6;
const SHADOW_PERIOD = 32768.;
const SPEC_LAST_MIP = 5.;

fn skyUnit(x:f32)->f32 {return clamp(x,0.,1.);}
fn skyEyeHeight()->f32 {return clamp(f.eye.y-f.misc.y,0.5,AIR_TOP-1.);}
fn skyPlanetHeight(h:f32, mu:f32, t:f32)->f32 {
  let r = PLANET_R+h;
  let d = t*(t+2.*r*mu);
  return h+d/(sqrt(max(r*r+d,1.))+r);
}
fn skyGroundDistance(h:f32, mu:f32)->f32 {
  let r = PLANET_R+h;
  let c = h*(2.*PLANET_R+h);
  let b = r*mu;
  let d = b*b-c;
  if (b>=0. || d<0.) {return -1.;}
  return c/max(-b+sqrt(d),0.00001);
}
fn skyTopDistance(h:f32, mu:f32)->f32 {
  let b = (PLANET_R+h)*mu;
  let k = (AIR_TOP-h)*(2.*PLANET_R+h+AIR_TOP);
  let d = sqrt(max(b*b+k,0.));
  if (b>0.) {return k/max(b+d,0.001);}
  return -b+d;
}
fn skyMedium(h:f32)->vec3f {
  return vec3f(exp(-max(h,0.)/8000.), exp(-max(h,0.)/1200.), max(0.,1.-abs(h-25000.)/15000.));
}
fn skyExtinction(d:vec3f)->vec3f {return RAYLEIGH*d.x + vec3f(4.44e-6)*d.y + OZONE*d.z;}
fn skyScatter(d:vec3f)->vec3f {return RAYLEIGH*d.x + vec3f(3.996e-6)*d.y;}
fn skyHG(c:f32,g:f32)->f32 {
  let q = max(1.+g*g-2.*g*c,0.00001);
  return (1.-g*g)/(4.*SKY_PI*q*sqrt(q));
}
fn skyPhaseScatter(d:vec3f,c:f32)->vec3f {
  return RAYLEIGH*d.x*(3./(16.*SKY_PI))*(1.+c*c)+vec3f(3.996e-6)*d.y*skyHG(c,0.77);
}
fn airUpDirection(mu:f32,phi:f32)->vec3f {
  let r = sqrt(max(1.-mu*mu,0.));
  return vec3f(cos(phi)*r,mu,sin(phi)*r);
}
fn airMapDirection(d:vec3f)->vec2f {
  return vec2f(atan2(d.z,d.x+1e-20)/SKY_TAU+0.5, select(0.5-0.5*sqrt(min(abs(d.y),1.)),max(0.5+0.5/120.,0.5+0.5*sqrt(max(d.y,0.))),d.y>=0.));
}
fn airDirection(uv:vec2f)->vec3f {
  let y=uv.y*2.-1.;
  return airUpDirection(sign(y)*y*y, (uv.x-0.5)*SKY_TAU);
}
// Optical-depth coordinates follow the atmospheric path length, preserving the narrow horizon.
fn airTransUV(h:f32,mu:f32)->vec2f {
  let rho = sqrt(max(h*(2.*PLANET_R+h),0.));
  let cap = sqrt(AIR_TOP*(2.*PLANET_R+AIR_TOP));
  let d = skyTopDistance(h,mu);
  return clamp(vec2f((d-(AIR_TOP-h))/max(cap+rho-(AIR_TOP-h),1.),rho/cap),vec2f(0.),vec2f(1.));
}
fn airReadTrans(tex:texture_2d<f32>,s:sampler,hIn:f32,mu:f32)->vec3f {
  let h=clamp(hIn,0.,AIR_TOP-1.);
  if (skyGroundDistance(h,mu)>=0.) {return vec3f(0.);}
  return textureSampleLevel(tex,s,airTransUV(h,mu),0.).rgb;
}
fn skyMultipleUV(h:f32,mu:f32)->vec2f {
  return vec2f(mu*0.5+0.5,sqrt(skyUnit(h/AIR_TOP)));
}
fn skyLightFalloff(world:vec3f)->vec3f {
  let delta = (world-f.light.xyz)/420.;
  return vec3f(0.61,0.73,1.0)*f.misc.z*7./(1.+dot(delta,delta));
}
fn skyBasis(n:vec3f)->mat3x3f {
  let a = normalize(cross(select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(n.y)>0.98),n));
  return mat3x3f(a,cross(n,a),n);
}
fn skyHash(v:u32)->u32 {
  var x = (v ^ (v>>16u))*0x7feb352du;
  x = (x ^ (x>>15u))*0x846ca68bu;
  return x ^ (x>>16u);
}
fn skyRand(v:u32)->f32 {return f32(skyHash(v)>>8u)*(1./16777216.);}
`;function r(e=2){return t+`
@group(${e}) @binding(0) var skyLookupSampler:sampler;
@group(${e}) @binding(1) var skyTransTexture:texture_2d<f32>;
@group(${e}) @binding(2) var skyViewTexture:texture_2d<f32>;
@group(${e}) @binding(3) var skyShadowTexture:texture_2d<f32>;
@group(${e}) @binding(4) var skyDiffuseTexture:texture_2d<f32>;
@group(${e}) @binding(5) var skySpecularTexture:texture_2d<f32>;
@group(${e}) @binding(6) var skyShadowSampler:sampler;
@group(${e}) @binding(7) var skyCloudView:texture_2d<f32>;
fn skyTransmittance(height:f32, mu:f32)->vec3f {
  // The shared sampler wraps azimuth; optical x must stay strictly inside its lookup edges.
  let h=clamp(height,0.,AIR_TOP-1.);
  if (skyGroundDistance(h,mu)>=0.) {return vec3f(0.);}
  let halfPixel=0.5/vec2f(textureDimensions(skyTransTexture));
  return textureSampleLevel(skyTransTexture,skyLookupSampler,clamp(airTransUV(h,mu),halfPixel,1.-halfPixel),0.).rgb;
}
fn skyRadiance(dir:vec3f)->vec3f {
  return textureSampleLevel(skyViewTexture,skyLookupSampler,airMapDirection(dir),0.).rgb;
}
fn skyCloudShadow(world:vec3f)->f32 {
  return textureSampleLevel(skyShadowTexture,skyShadowSampler,world.xz/SHADOW_PERIOD,0.).r;
}
fn skyDiffuse(normal:vec3f)->vec3f {
  return textureSampleLevel(skyDiffuseTexture,skyLookupSampler,airMapDirection(normal),0.).rgb;
}
fn skySpecular(direction:vec3f,roughness:f32)->vec3f {
  return textureSampleLevel(skySpecularTexture,skyLookupSampler,airMapDirection(direction),skyUnit(roughness)*SPEC_LAST_MIP).rgb;
}
fn sharpEnvironment(dir:vec3f,r:f32)->vec3f {
 let z=dot(dir,f.forward.xyz);let uv=vec2f(.5)+vec2f(.5,-.5)*vec2f(dot(dir,f.right.xyz)/f.right.w,dot(dir,f.up.xyz))/(max(.001,z)*f.up.w);
 let env=skySpecular(dir,r);if(z<=0.||any(uv<vec2f(0.))||any(uv>vec2f(1.))){return env;}
 let c=textureSampleLevel(skyCloudView,skyLookupSampler,uv,0.);let edge=min(uv,1.-uv);
 return mix(env,skyRadiance(dir)*(1.-c.a)+c.rgb,smoothstep(0.,.04,min(edge.x,edge.y))*(1.-smoothstep(.15,.43,r)));
}
fn skySunIrradiance(world:vec3f)->vec3f {
  return SUN_IRRADIANCE*skyTransmittance(max(world.y-f.misc.y,0.05),f.sun.y);
}
fn skyMoonIrradiance(world:vec3f)->vec3f {
  return MOON_IRRADIANCE*f.sun.w*skyTransmittance(max(world.y-f.misc.y,0.05),f.moon.y);
}
fn skyLightningIrradiance(world:vec3f)->vec3f {return skyLightFalloff(world);}
`}const a=r(),i=t+`
@group(1) @binding(0) var airOutput:texture_storage_2d<rgba16float,write>;
@group(1) @binding(1) var airClamp:sampler;
@group(1) @binding(2) var airTrans:texture_2d<f32>;
@group(1) @binding(3) var airMultiple:texture_2d<f32>;

@compute @workgroup_size(8,8)
fn bakeTrans(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(airOutput);
  if (any(id.xy>=size)) {return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let cap=sqrt(AIR_TOP*(2.*PLANET_R+AIR_TOP));
  let rho=cap*uv.y;
  let h=rho*rho/(sqrt(PLANET_R*PLANET_R+rho*rho)+PLANET_R);
  let path=mix(AIR_TOP-h,rho+cap,uv.x);
  let mu=clamp(((AIR_TOP-h)*(2.*PLANET_R+AIR_TOP+h)-path*path)/(2.*(PLANET_R+h)*max(path,0.001)),-1.,1.);
  var opticalDepth=vec3f(0.);
  for (var i=0u;i<48u;i++) {
    let a=f32(i)/48.; let b=f32(i+1u)/48.;
    let d0=a*a*path; let d1=b*b*path;
    opticalDepth+=skyExtinction(skyMedium(skyPlanetHeight(h,mu,(d0+d1)*0.5)))*(d1-d0);
  }
  textureStore(airOutput,id.xy,vec4f(exp(-opticalDepth),1.));
}

@compute @workgroup_size(8,8)
fn bakeMultiple(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(airOutput);
  if (any(id.xy>=size)) {return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let h=uv.y*uv.y*AIR_TOP;
  let sun=airUpDirection(uv.x*2.-1.,0.);
  var firstScattering=vec3f(0.);
  var retained=vec3f(0.);
  // Equal-area sphere quadrature. Compute the first term and the energy retained per further order.
  for (var i=0u;i<32u;i++) {
    let ray=airUpDirection((f32(i)+0.5)/16.-1.,f32(i)*2.39996323);
    let groundDist=skyGroundDistance(h,ray.y);
    let path=select(skyTopDistance(h,ray.y),groundDist,groundDist>=0.);
    let ds=path/16.;
    var trans=vec3f(1.);
    var single=vec3f(0.);
    var local=vec3f(0.);
    for (var j=0u;j<16u;j++) {
      let t=(f32(j)+0.5)*ds;
      let hh=skyPlanetHeight(h,ray.y,t);
      let mu=((PLANET_R+h)*sun.y+t*dot(ray,sun))/(PLANET_R+hh);
      let d=skyMedium(hh);
      let ext=max(skyExtinction(d),vec3f(1e-12));
      let integral=(1.-exp(-ext*ds))/ext;
      single+=trans*integral*skyPhaseScatter(d,dot(ray,sun))*airReadTrans(airTrans,airClamp,hh,mu);
      local+=trans*integral*skyScatter(d);
      trans*=exp(-ext*ds);
    }
    if (groundDist>=0.) {
      let ndl=((PLANET_R+h)*sun.y+path*dot(ray,sun))/PLANET_R;
      single+=trans*0.19*max(ndl,0.)/SKY_PI*airReadTrans(airTrans,airClamp,0.,ndl);
    }
    firstScattering+=single;
    retained+=local;
  }
  textureStore(airOutput,id.xy,vec4f((firstScattering/32.)/max(1.-retained/32.,vec3f(0.14)),1.));
}

@compute @workgroup_size(8,8)
fn bakeSky(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(airOutput);
  if (any(id.xy>=size)) {return;}
  let ray=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let h=skyEyeHeight();
  let groundDist=skyGroundDistance(h,ray.y);
  let path=select(skyTopDistance(h,ray.y),groundDist,groundDist>=0.);
  let day=f.sun.xyz;
  let night=f.moon.xyz;
  let dayCos=dot(day,ray);
  let nightCos=dot(night,ray);
  var light=vec3f(0.);
  var trans=vec3f(1.);
  for (var i=0u;i<32u;i++) {
    let a=f32(i)/32.; let b=f32(i+1u)/32.;
    let t0=a*a*path; let t1=b*b*path; let t=(t0+t1)*0.5;
    let hh=skyPlanetHeight(h,ray.y,t);
    let muDay=((PLANET_R+h)*day.y+t*dayCos)/(PLANET_R+hh);
    let muNight=((PLANET_R+h)*night.y+t*nightCos)/(PLANET_R+hh);
    let d=skyMedium(hh);
    let ext=max(skyExtinction(d),vec3f(1e-12));
    let layer=exp(-ext*(t1-t0));
    let multi=textureSampleLevel(airMultiple,airClamp,skyMultipleUV(hh,muDay),0.).rgb;
    let solar=SUN_IRRADIANCE*(airReadTrans(airTrans,airClamp,hh,muDay)*skyPhaseScatter(d,dayCos)+multi*skyScatter(d));
    let lunar=MOON_IRRADIANCE*f.sun.w*(airReadTrans(airTrans,airClamp,hh,muNight)*skyPhaseScatter(d,nightCos));
    light+=trans*(1.-layer)/ext*(solar+lunar);
    trans*=layer;
  }
  let dark = 1.-smoothstep(-0.2,-0.05,day.y);
  light+=vec3f(0.00014,0.00030,0.00062)*(0.18+0.82*dark);
  if (groundDist>=0.) {
    let mu=((PLANET_R+h)*day.y+path*dayCos)/PLANET_R;
    let diffuse=textureSampleLevel(airMultiple,airClamp,skyMultipleUV(0.,mu),0.).rgb;
    light+=trans*(vec3f(0.041,0.053,0.059)*SUN_IRRADIANCE*(max(mu,0.)/SKY_PI*airReadTrans(airTrans,airClamp,0.,mu)+diffuse));
  }
  textureStore(airOutput,id.xy,vec4f(light,1.));
}
`;export{t as A,a as S,i as a,r as s};

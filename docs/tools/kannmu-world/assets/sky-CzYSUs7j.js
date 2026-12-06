import{F as G}from"./shared-Woq8xh70.js";import{A as _e,S as at,a as ot}from"./sky-air-C0zP4EXu.js";import{s as bt}from"./sky-air-C0zP4EXu.js";const nt=`
@group(0) @binding(0) var noiseOut:texture_storage_3d<rgba8unorm,write>;
fn noiseHash(p:vec3i,period:i32,salt:u32)->u32 {
  let q=vec3u((p%vec3i(period)+vec3i(period))%vec3i(period));
  var x=(q.x*0x85ebca6bu) ^ (q.y*0xc2b2ae35u) ^ (q.z*0x27d4eb2fu) ^ salt;
  x=(x^(x>>16u))*0x7feb352du; x=(x^(x>>15u))*0x846ca68bu;
  return x^(x>>16u);
}
fn noiseGradient(p:vec3i, d:vec3f, period:i32,salt:u32)->f32 {
  let bits=noiseHash(p,period,salt)&15u;
  let u=select(d.y,d.x,bits<8u);
  let v=select(select(d.z,d.x,bits==12u||bits==14u),d.y,bits<4u);
  return select(-u,u,(bits&1u)==0u)+select(-v,v,(bits&2u)==0u);
}
fn perlin(p:vec3f,period:i32,salt:u32)->f32 {
  let q=p*f32(period); let cell=vec3i(floor(q)); let d=fract(q);
  let v=d*d*d*(d*(d*6.-15.)+10.);
  var z=vec2f(0.);
  for(var k=0;k<2;k++) {
    var y=vec2f(0.);
    for(var j=0;j<2;j++) {
      let a=vec3i(0,j,k); let b=vec3i(1,j,k);
      y[j]=mix(noiseGradient(cell+a,d-vec3f(a),period,salt),noiseGradient(cell+b,d-vec3f(b),period,salt),v.x);
    }
    z[k]=mix(y.x,y.y,v.y);
  }
  return mix(z.x,z.y,v.z);
}
fn worley(p:vec3f,period:i32,salt:u32)->f32 {
  let q=p*f32(period); let cell=vec3i(floor(q)); let d=fract(q);
  var dist=3.;
  for(var k=-1;k<=1;k++){for(var j=-1;j<=1;j++){for(var i=-1;i<=1;i++){
    let o=vec3i(i,j,k); let bits=noiseHash(cell+o,period,salt);
    let rp=(vec3f(vec3u(bits,bits>>10u,bits>>20u)&vec3u(1023u))+0.5)/1024.;
    let delta=vec3f(o)+rp-d;
    dist=min(dist,dot(delta,delta));
  }}}
  return 1.-clamp(sqrt(dist)*0.82,0.,1.);
}
fn noiseCoordinate(id:vec3u)->vec3f {return (vec3f(id)+0.5)/vec3f(textureDimensions(noiseOut));}
@compute @workgroup_size(4,4,4)
fn bakeBase(@builtin(global_invocation_id) id:vec3u){
  if(any(id>=textureDimensions(noiseOut))){return;}
  let p=noiseCoordinate(id);
  let w=vec3f(worley(p,4,811u),worley(p,8,1217u),worley(p,16,1679u));
  let a=0.5+0.69*perlin(p,4,601u)+0.23*perlin(p,8,704u)+0.08*perlin(p,16,701u);
  textureStore(noiseOut,id,clamp(vec4f((a+1.-dot(w,vec3f(.625,.25,.125)))/(2.-dot(w,vec3f(.625,.25,.125))),w),vec4f(0.),vec4f(1.)));
}
@compute @workgroup_size(4,4,4)
fn bakeDetail(@builtin(global_invocation_id) id:vec3u){
  if(any(id>=textureDimensions(noiseOut))){return;}
  let p=noiseCoordinate(id);
  let w=vec3f(worley(p,6,3001u),worley(p,12,3079u),worley(p,18,3761u));
  textureStore(noiseOut,id,vec4f(w,clamp(0.5+0.65*perlin(p,6,3907u),0.,1.)));
}
fn potential(p:vec3f)->vec3f {
  return vec3f(perlin(p,4,5113u),perlin(p,4,6043u),perlin(p,4,7121u));
}
@compute @workgroup_size(4,4,4)
fn bakeCurl(@builtin(global_invocation_id) id:vec3u){
  if(any(id>=textureDimensions(noiseOut))){return;}
  let p=noiseCoordinate(id);
  let dx=potential(p+vec3f(0.015625,0.,0.))-potential(p-vec3f(0.015625,0.,0.));
  let dy=potential(p+vec3f(0.,0.015625,0.))-potential(p-vec3f(0.,0.015625,0.));
  let dz=potential(p+vec3f(0.,0.,0.015625))-potential(p-vec3f(0.,0.,0.015625));
  let curl=vec3f(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x);
  textureStore(noiseOut,id,vec4f(clamp(0.5+0.95*curl,vec3f(0.),vec3f(1.)),1.));
}
`,lt=_e+`
@group(1) @binding(0) var cloudBase:texture_3d<f32>;
@group(1) @binding(1) var cloudFine:texture_3d<f32>;
@group(1) @binding(2) var cloudCurl:texture_3d<f32>;
@group(1) @binding(3) var cloudRepeat:sampler;
@group(1) @binding(4) var cloudSky:texture_2d<f32>;
@group(1) @binding(5) var cloudTrans:texture_2d<f32>;
@group(1) @binding(6) var cloudLookup:sampler;
@group(1) @binding(7) var cloudOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(8) var depthOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(9) var shadowOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(10) var environmentOut:texture_storage_2d<rgba16float,write>;

fn cloudFloor()->f32 {return f.misc.y+mix(1450.,870.,max(f.weather.y,f.weather.z));}
fn cloudCeiling()->f32 {return f.misc.y+mix(2690.,4670.,f.weather.y);}
fn cloudSlab(origin:vec3f,ray:vec3f,bottom:f32,top:f32,limit:f32)->vec2f {
  if(abs(ray.y)<1e-5){
    if(origin.y>=bottom&&origin.y<=top){return vec2f(0.,limit);}
    return vec2f(0.);
  }
  let a=(bottom-origin.y)/ray.y; let b=(top-origin.y)/ray.y;
  return vec2f(max(min(a,b),0.),min(max(a,b),limit));
}
fn weatherMoisture(xz:vec2f)->f32 {
  let st=(xz-f.wind.zw)/SHADOW_PERIOD;
  let weather=textureSampleLevel(cloudBase,cloudRepeat,vec3f(st.x+f.view.w,0.41,st.y+0.23),0.);
  return 0.78*weather.r+0.22*weather.g;
}
fn cloudDensity(world:vec3f, detailed:bool)->f32 {
  let k=(world.y-cloudFloor())/(cloudCeiling()-cloudFloor());
  if(k<=0.||k>=1.||f.weather.x<0.015){return 0.;}
  let moisture=weatherMoisture(world.xz);
  let localCover=skyUnit(1.48*f.weather.x+1.35*(moisture-0.48));
  if(localCover<0.08){return 0.;}
  let st=(world-vec3f(f.wind.z,0.,f.wind.w))/SHADOW_PERIOD;
  var p=vec3f(st.x,st.y*0.88,st.z)*8.+vec3f(f.view.w,0.13,0.21);
  if(detailed){
    let curl=textureSampleLevel(cloudCurl,cloudRepeat,p*2.,0.).rgb-0.5;
    p+=0.12*curl*vec3f(1.,0.46,1.);
  }
  let base=textureSampleLevel(cloudBase,cloudRepeat,p,0.);
  let worley=dot(base.gba,vec3f(0.57,0.29,0.14));
  // The footprint of a convective cell is coherent through the column. Its
  // lifted lobes narrow with altitude; unlike multiplying opacity by a bell,
  // this moves an actual isosurface and keeps a distinct illuminated rim.
  let column=textureSampleLevel(cloudBase,cloudRepeat,vec3f(p.x,.43,p.z)*.73,0.).r;
  let turret=skyUnit((column-.48)*2.8+.35*localCover);
  let top=.26+.70*turret;
  let boundary=.62+.24*(1.-localCover)+.28*smoothstep(.13,top,k)+.24*(1.-smoothstep(.012,.09,k));
  var mass=base.r+.34*(worley-.48)+.18*(column-.58)-boundary;
  if(detailed && mass>-.16){let fine=textureSampleLevel(cloudFine,cloudRepeat,p*6.,0.);
    mass+=.24*(dot(fine.rgb,vec3f(.60,.28,.12))-.49)+.11*(textureSampleLevel(cloudBase,cloudRepeat,p*2.7+.23,0.).r-.64);}
  return smoothstep(-.045,.085,mass)*smoothstep(0.,.04,k)*(1.-smoothstep(top,top+.10,k))*mix(.0072,.012,f.weather.y);
}
fn cloudAirTrans(h:f32,mu:f32)->vec3f {
  let hh=clamp(h,0.,AIR_TOP-1.);
  if(skyGroundDistance(hh,mu)>=0.){return vec3f(0.);}
  let pixel=0.5/vec2f(textureDimensions(cloudTrans));
  return textureSampleLevel(cloudTrans,cloudLookup,clamp(airTransUV(hh,mu),pixel,1.-pixel),0.).rgb;
}
fn clearSky(dir:vec3f)->vec3f {return textureSampleLevel(cloudSky,cloudLookup,airMapDirection(dir),0.).rgb;}
fn cloudAerial(t:f32)->f32 {return exp(-t*mix(0.000022,0.000082,f.moon.w));}
fn lightOpticalDepth(p:vec3f,dir:vec3f,count:u32)->f32 {
  var tau=0.;var t=0.;var ds=37.;
  for(var i=0u;i<count;i++){tau+=ds*cloudDensity(p+dir*(t+.5*ds),i<2u);t+=ds;ds*=2.38;}
  return tau;
}
fn cloudPhase(c:f32)->f32 {
  return 0.82*skyHG(c,0.67)+0.18*skyHG(c,-0.28);
}
fn beerPowder(tau:f32, theta:f32)->f32 {
  let beer=exp(-tau);
  let powder=1.-exp(-2.*tau);
  return beer*(1.+mix(0.22,0.87,skyUnit(0.5+0.5*theta))*powder)+0.22*exp(-tau*0.42)+0.08*exp(-tau*0.17);
}

struct MediumResult {
  radiance:vec3f, trans:f32, centroid:f32, entry:f32, exit:f32,
};
fn marchCloud(ray:vec3f, ambient:vec3f, haze:vec3f, steps:u32, sunSteps:u32,jitter:f32,detailed:bool)->MediumResult {
  var result=MediumResult(vec3f(0.),1.,0.,0.,0.);
  let origin=f.eye.xyz;
  var limit=46000.;
  if(ray.y< -0.0001){limit=min(limit,max(origin.y-f.misc.y,0.)/(-ray.y));}
  let slab=cloudSlab(origin,ray,cloudFloor(),cloudCeiling(),limit);
  if(slab.y<=slab.x||f.weather.x<0.015){return result;}
  let start=slab.x; let ds=(slab.y-start)/f32(steps);
  let day=f.sun.xyz;
  let moon=f.moon.xyz;
  let mid=(cloudFloor()+cloudCeiling())*0.5-f.misc.y;
  let solar=SUN_IRRADIANCE*cloudAirTrans(mid,day.y)*min(.48,cloudPhase(dot(day,ray)));
  let lunar=MOON_IRRADIANCE*f.sun.w*cloudAirTrans(mid,moon.y)*cloudPhase(dot(moon,ray));
  let useSun=max(solar.r,max(solar.g,solar.b))>0.0001;
  var sumDistance=0.;
  for(var i=0u;i<steps;i++){
    let t=start+(f32(i)+jitter)*ds;
    let p=origin+ray*t;
    let sigma=cloudDensity(p,detailed);
    if(sigma>0.000002){
      let layer=exp(-sigma*ds);
      let delta=result.trans*(1.-layer);
      let optical= max(sigma*100.,0.);
      var source=ambient*(0.37+0.89*skyUnit((p.y-cloudFloor())/(cloudCeiling()-cloudFloor())))+lunar*0.6;
      if(useSun){
        let tau=lightOpticalDepth(p,day,sunSteps);
        source+=solar*.90*beerPowder(tau+optical,dot(day,ray));
      }
      if(f.misc.z>0.0001){
        let toBolt=f.light.xyz-p;
        let distance=length(toBolt);
        let lightDirection=toBolt/max(distance,1.);
        let block=(sigma+cloudDensity(p+toBolt*0.33,false)+cloudDensity(p+toBolt*0.67,false))*distance/3.;
        source+=skyLightFalloff(p)*cloudPhase(dot(lightDirection,ray))*exp(-block*0.82);
      }
      source=mix(haze,source,cloudAerial(t));
      result.radiance+=source*delta;
      if(result.exit==0.){result.entry=max(start+f32(i)*ds,0.001);}
      result.exit=start+f32(i+1u)*ds;
      sumDistance+=t*delta;
      result.trans*=layer;
      if(result.trans<0.007){break;}
    }
  }
  result.centroid=sumDistance/max(1.-result.trans,0.00001);
  return result;
}

fn rainShaft(p:vec3f)->f32 {
  // Wind shear tilts each precipitating column; the same advected field drives its parent cloud.
  let stem=p.xz-f.wind.xy*((p.y-cloudFloor())/38.);
  let weather=weatherMoisture(stem);
  let bands=textureSampleLevel(cloudFine,cloudRepeat,vec3f(stem.x*11./SHADOW_PERIOD,0.40,stem.y*11./SHADOW_PERIOD),0.).r;
  return smoothstep(0.36,0.70,weather+0.45*f.weather.z-0.15)*smoothstep(0.16,0.66,bands);
}
fn marchRain(ray:vec3f,ambient:vec3f,haze:vec3f,jitter:f32)->MediumResult {
  var result=MediumResult(vec3f(0.),1.,0.,0.,0.);
  if(f.weather.z<0.018){return result;}
  let slab=cloudSlab(f.eye.xyz,ray,f.misc.y,cloudFloor(),16000.);
  if(slab.y<=slab.x){return result;}
  let ds=(slab.y-slab.x)/14.;
  let solar=SUN_IRRADIANCE*cloudAirTrans(300.,f.sun.y)*cloudPhase(dot(ray,f.sun.xyz))*0.075;
  var sumDistance=0.;
  for(var i=0u;i<14u;i++){
    let t=slab.x+(f32(i)+jitter)*ds;
    let p=f.eye.xyz+ray*t;
    let sigma=rainShaft(p)*f.weather.z*f.weather.z*0.00058;
    let layer=exp(-sigma*ds);
    let delta=result.trans*(1.-layer);
    let light=ambient*0.46+solar+skyLightFalloff(p)*0.08;
    result.radiance+=mix(haze,light,cloudAerial(t))*delta;
    sumDistance+=t*delta;
    result.trans*=layer;
  }
  result.centroid=sumDistance/max(1.-result.trans,0.00001);
  result.entry=slab.x; result.exit=slab.y;
  return result;
}

@compute @workgroup_size(8,8)
fn marchWeather(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(cloudOut);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let ray=worldRay(uv);
  let random=skyRand(id.x+id.y*4099u+u32(f.light.w)*104729u);
  let jitter=0.16+0.68*random;
  let steps=select(select(24u,48u,f.view.z>=1.),60u,f.view.z>=2.);
  let sunSteps=select(5u,6u,f.view.z>=2.);
  let haze=clearSky(ray);
  let ambient=clearSky(vec3f(0.,1.,0.))*1.18+vec3f(0.00020,0.00045,0.0009);
  let cloud=marchCloud(ray,ambient,haze,steps,sunSteps,jitter,true);
  let rain=marchRain(ray,ambient,haze,1.-jitter);
  let rainFirst=f.eye.y<cloudFloor()||ray.y>0.;
  let rgb=select(cloud.radiance+cloud.trans*rain.radiance,rain.radiance+rain.trans*cloud.radiance,rainFirst);
  let alpha=1.-rain.trans*cloud.trans;
  let wc=(1.-cloud.trans)*select(1.,rain.trans,rainFirst);
  let wr=(1.-rain.trans)*select(cloud.trans,1.,rainFirst);
  let d=(cloud.centroid*wc+rain.centroid*wr)/max(wc+wr,0.00001);
  textureStore(cloudOut,id.xy,vec4f(rgb,alpha));
  textureStore(depthOut,id.xy,vec4f(d,cloud.entry,cloud.exit,-log(max(cloud.trans,0.001)))*vec4f(0.001,0.001,0.001,1.));
}

@compute @workgroup_size(8,8)
fn bakeShadow(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(shadowOut);
  if(any(id.xy>=size)){return;}
  let xz=(vec2f(id.xy)+0.5)/vec2f(size)*SHADOW_PERIOD;
  var mask=1.;
  if(f.sun.y>0.008&&f.weather.x>0.015){
    let p=vec3f(xz.x,f.misc.y,xz.y);
    let start=(cloudFloor()-p.y)/f.sun.y;
    let top=(cloudCeiling()-p.y)/f.sun.y;
    let ds=min(top-start,16000.)/12.;
    var tau=0.;
    for(var i=0u;i<12u;i++){
      let q=p+f.sun.xyz*(start+(f32(i)+0.5)*ds);
      tau+=cloudDensity(q,true)*ds;
    }
    mask=exp(-tau);
  }
  textureStore(shadowOut,id.xy,vec4f(mask,mask,mask,1.));
}

@compute @workgroup_size(8,8)
fn bakeEnvironment(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(environmentOut);
  if(any(id.xy>=size)){return;}
  let ray=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let haze=clearSky(ray);
  let ambient=clearSky(vec3f(0.,1.,0.))*1.18+vec3f(0.00020,0.00045,0.0009);
  let cloud=marchCloud(ray,ambient,haze,14u,3u,0.5,false);
  let rain=marchRain(ray,ambient,haze,0.5);
  let rainFirst=f.eye.y<cloudFloor()||ray.y>0.;
  let rgb=select(cloud.radiance+cloud.trans*rain.radiance,rain.radiance+rain.trans*cloud.radiance,rainFirst);
  textureStore(environmentOut,id.xy,vec4f(rgb+cloud.trans*rain.trans*haze,1.));
}
`,st=`
@group(1) @binding(0) var currentCloud:texture_2d<f32>;
@group(1) @binding(1) var currentDepth:texture_2d<f32>;
@group(1) @binding(2) var previousCloud:texture_2d<f32>;
@group(1) @binding(3) var previousDepth:texture_2d<f32>;
@group(1) @binding(4) var historySampler:sampler;
@group(1) @binding(5) var resolvedCloud:texture_storage_2d<rgba16float,write>;
@group(1) @binding(6) var resolvedDepth:texture_storage_2d<rgba16float,write>;
@group(1) @binding(7) var<uniform> historyState:vec4u;

@compute @workgroup_size(8,8)
fn reprojectWeather(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(resolvedCloud);
  if(any(id.xy>=size)){return;}
  let pixel=vec2i(id.xy);
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let now=textureLoad(currentCloud,pixel,0);
  let depth=textureLoad(currentDepth,pixel,0);
  let wind=f.wind.xy*clamp(f.forward.w,0.,0.20);
  let representative=f.eye.xyz+worldRay(uv)*depth.x*1000.-vec3f(wind.x,0.,wind.y);
  let pUV=prevUV(representative);
  let prevRay=representative-f.prevEye.xyz;
  let inBounds=all(pUV>=0.5/vec2f(size))&&all(pUV<=1.-0.5/vec2f(size));
  var mixed=now;
  if(historyState.x!=0u&&depth.x>0.001&&inBounds&&dot(prevRay,f.prevForward.xyz)>0.01&&f.misc.z<0.003&&f.forward.w<0.21){
    let prev=textureSampleLevel(previousCloud,historySampler,pUV,0.);
    let dPrev=textureLoad(previousDepth,vec2i(pUV*vec2f(size)),0).x;
    let predictedDistance=0.001*length(prevRay);
    let disocclusion=1.-smoothstep(max(0.09,0.09*depth.x),max(0.26,0.22*depth.x),abs(dPrev-predictedDistance));
    if(disocclusion>0.&&dPrev>0.001){
      var lo=now; var hi=now;
      for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
        let neighbor=textureLoad(currentCloud,clamp(pixel+vec2i(x,y),vec2i(0),vec2i(size)-1),0);
        lo=min(lo,neighbor); hi=max(hi,neighbor);
      }}
      let velocity=length((uv-pUV)*vec2f(size));
      let confidence=disocclusion*(1.-smoothstep(0.10,0.40,abs(prev.a-now.a)));
      let historyWeight=confidence*mix(0.91,0.65,smoothstep(1.,18.,velocity))*(1.-0.23*f.weather.z);
      mixed=mix(now,clamp(prev,lo,hi),historyWeight);
    }
  }
  textureStore(resolvedCloud,id.xy,mixed);
  textureStore(resolvedDepth,id.xy,depth);
}
`,ut=_e+`
@group(1) @binding(0) var probeSource:texture_2d<f32>;
@group(1) @binding(1) var probeSampler:sampler;
@group(1) @binding(2) var probeOutput:texture_storage_2d<rgba16float,write>;
@group(1) @binding(3) var<uniform> probeRoughness:vec4f;
fn probeRead(d:vec3f)->vec3f {return textureSampleLevel(probeSource,probeSampler,airMapDirection(d),0.).rgb;}
fn probeSequence(i:u32,n:u32)->vec2f {return vec2f((f32(i)+0.5)/f32(n),f32(reverseBits(i))*2.3283064365386963e-10);}
@compute @workgroup_size(8,8)
fn bakeDiffuse(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(probeOutput);
  if(any(id.xy>=size)){return;}
  let n=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let basis=skyBasis(n);
  var sum=vec3f(0.);
  for(var i=0u;i<48u;i++){
    let uv=probeSequence(i,48u);
    let phi=SKY_TAU*uv.y;
    let r=sqrt(uv.x);
    sum+=probeRead(basis*vec3f(cos(phi)*r,sin(phi)*r,sqrt(1.-uv.x)));
  }
  textureStore(probeOutput,id.xy,vec4f(sum/48.,1.));
}
@compute @workgroup_size(8,8)
fn bakeSpecular(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(probeOutput);
  if(any(id.xy>=size)){return;}
  let n=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let rough=probeRoughness.x;
  if(rough<0.001){textureStore(probeOutput,id.xy,vec4f(probeRead(n),1.));return;}
  let alpha=rough*rough;
  let basis=skyBasis(n);
  var sum=vec3f(0.); var weight=0.;
  for(var i=0u;i<48u;i++){
    let uv=probeSequence(i,48u);
    let cosTheta=sqrt((1.-uv.x)/(1.+(alpha*alpha-1.)*uv.x));
    let sinTheta=sqrt(max(1.-cosTheta*cosTheta,0.));
    let h=basis*vec3f(cos(SKY_TAU*uv.y)*sinTheta,sin(SKY_TAU*uv.y)*sinTheta,cosTheta);
    let l=reflect(-n,h);
    let nl=max(0.,dot(n,l));
    if(nl>0.){sum+=probeRead(l)*nl;weight+=nl;}
  }
  textureStore(probeOutput,id.xy,vec4f(sum/max(weight,0.0001),1.));
}
`,ct=at+`
@group(1) @binding(0) var drawWeather:texture_2d<f32>;
@group(1) @binding(1) var drawDepth:texture_2d<f32>;
@group(1) @binding(2) var<storage,read> skyBolts:array<vec4f,33>;

struct SkyVertex {@builtin(position) position:vec4f, @location(0) uv:vec2f};
@vertex fn skyVertex(@builtin(vertex_index) ix:u32)->SkyVertex {
  let uv=vec2f(f32((ix<<1u)&2u),f32(ix&2u));
  return SkyVertex(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
fn skyDiscAndStars(ray:vec3f, pixelAngle:f32)->vec3f {
  if (skyGroundDistance(skyEyeHeight(),ray.y)>=0.) {return vec3f(0.);}
  let sunDist=length(cross(ray,f.sun.xyz));
  let sunRadius=0.00465;
  var rgb=vec3f(0.);
  if(dot(ray,f.sun.xyz)>0.&&sunDist<sunRadius+2.*pixelAngle){
    let c=1.-smoothstep(sunRadius-pixelAngle,sunRadius+pixelAngle,sunDist);
    let limb=0.56+0.44*sqrt(max(1.-pow(sunDist/sunRadius,2.),0.));
    rgb+=skySunIrradiance(f.eye.xyz)*c*limb*6.8;
  }
  let moonDist=length(cross(ray,f.moon.xyz));
  let moonRadius=0.00475;
  if(dot(ray,f.moon.xyz)>0.&&moonDist<moonRadius+2.*pixelAngle){
    let c=1.-smoothstep(moonRadius-pixelAngle,moonRadius+pixelAngle,moonDist);
    let normal=normalize((ray-f.moon.xyz*dot(ray,f.moon.xyz))/moonRadius-f.moon.xyz*sqrt(max(1.-pow(moonDist/moonRadius,2.),0.)));
    let lit=skyUnit(dot(normal,f.sun.xyz));
    let crater=0.80+0.20*sin(normal.x*26.+4.*sin(normal.y*22.))*sin(normal.z*19.-normal.y*7.);
    rgb+=vec3f(0.92,0.95,1.)*skyTransmittance(skyEyeHeight(),ray.y)*c*(0.003+1.6*crater*lit);
  }
  let night=1.-smoothstep(-0.15,-0.047,f.sun.y);
  if(night>0.001&&ray.y>0.004){
    let skyUv=vec2f(atan2(ray.z,ray.x+1e-20)/SKY_TAU+0.5,asin(clamp(ray.y,-1.,1.))/SKY_PI+0.5);
    let grid=skyUv*vec2f(510.,255.);
    let cell=vec2u(floor(grid));
    let seed=cell.x*6827u+cell.y*1973u;
    let magnitude=skyRand(seed);
    if(magnitude>0.926){
      let star=vec2f(skyRand(seed+17u),skyRand(seed+627u))*0.72+0.14;
      let delta=(fract(grid)-star)*vec2f(max(0.2,sqrt(max(1.-ray.y*ray.y,0.))),1.);
      let point=exp(-dot(delta,delta)*135.);
      let twinkle=0.90+0.10*sin(f.eye.w*3.+f32(seed&127u));
      rgb+=vec3f(0.74,0.83,1.)*point*twinkle*0.15*night*smoothstep(0.004,0.20,ray.y)*pow((magnitude-0.926)/0.074,2.1);
    }
  }
  return rgb;
}

// Closest points on a forward sight ray and one finite lightning channel segment.
fn skyRaySegment(o:vec3f,r:vec3f,a:vec3f,b:vec3f)->vec2f {
  let v=b-a; let w=o-a;
  let vv=dot(v,v); let rv=dot(r,v); let rw=dot(r,w); let vw=dot(v,w);
  var u=clamp((vw-rv*rw)/max(vv-rv*rv,0.00001),0.,1.);
  let t=max(dot(a+v*u-o,r),0.);
  if(t==0.){u=clamp(vw/max(vv,0.00001),0.,1.);}
  let d=distance(o+r*t,a+v*u);
  return vec2f(d,t);
}
fn skyBoltEmission(ray:vec3f,depth:vec4f,pixelAngle:f32,weatherAlpha:f32)->vec3f {
  let count=u32(clamp(f.misc.w,0.,33.));
  if(f.misc.z<0.0001||count<2u){return vec3f(0.);}
  let first=skyBolts[0].xyz; let finalPoint=skyBolts[count-1u].xyz;
  let middle=(first+finalPoint)*0.5;
  let centerRay=middle-f.eye.xyz;
  let extent=0.62*distance(first,finalPoint)+460.;
  if(dot(centerRay,ray)<-extent||length(cross(centerRay,ray))>extent){return vec3f(0.);}
  var peak=0.;
  for(var i=0u;i+1u<count;i++){
    let a=skyBolts[i].xyz;
    let b=skyBolts[i+1u].xyz;
    let hit=skyRaySegment(f.eye.xyz,ray,a,b);
    let groundDist=skyGroundDistance(skyEyeHeight(),ray.y);
    if(hit.y<0.05||(groundDist>=0.&&hit.y>groundDist+1.)){continue;}
    let pix=max(0.35,hit.y*pixelAngle);
    let width=max(0.9,pix);
    if(hit.x>width*21.){continue;}
    let core=exp(-0.5*pow(hit.x/width,2.));
    let glow=exp(-hit.x/(width*3.1))*0.17+exp(-hit.x/(width*8.6))*0.036;
    let fraction=smoothstep(depth.y,max(depth.y+0.001,depth.z),hit.y*0.001);
    let blocked=exp(-depth.w*fraction);
    let rain=1.-(1.-exp(-0.00016*hit.y))*f.weather.z*min(weatherAlpha+0.26,1.);
    let branchGap=0.85+0.15*skyRand(i*17u+u32(f.light.w));
    peak=max(peak,(core+glow)*blocked*rain*branchGap);
  }
  return vec3f(0.62,0.74,1.)*peak*f.misc.z*11.;
}
fn skyNearRain(ray:vec3f,pixelAngle:f32)->vec3f {
  if(f.weather.z<0.055){return vec3f(0.);}
  var sum=0.;
  // Three world-anchored, perspective scales show falling streaks amidst the volumetric rain shafts.
  for(var i=0u;i<3u;i++){
    let t=6.+f32(i)*9.;
    let p=f.eye.xyz+t*ray;
    if(p.y<=f.misc.y){continue;}
    let drift=p.xz-f.wind.zw+f.wind.xy*p.y/27.;
    let q=vec3f(drift.x,(p.y+f.eye.w*(17.+f32(i)*3.))*0.67,drift.y)*(0.91+0.43*f32(i));
    let c=vec3i(floor(q));
    let key=bitcast<u32>(c.x)*7561u+bitcast<u32>(c.y)*9749u+bitcast<u32>(c.z)*19603u;
    if(skyRand(key)>f.weather.z*0.42){continue;}
    let local=fract(q)-vec3f(vec2f(0.18)+0.64*vec2f(skyRand(key+17u),skyRand(key+29u)),0.5).xzy;
    let r=0.009+0.6*t*pixelAngle;
    let d=length(local.xz);
    let line=(1.-smoothstep(r*0.18,r,d))*(1.-smoothstep(0.035,0.27,abs(local.y)));
    sum+=line*exp(-0.028*t);
  }
  return (skyRadiance(vec3f(0.,0.9,0.436))*0.29+vec3f(0.031,0.046,0.064)*f.misc.z)*sum*f.weather.z;
}
@fragment fn skyFragment(v:SkyVertex)->@location(0) vec4f {
  let ray=worldRay(v.uv);
  let angle=max(0.00009,length(dpdx(ray))+length(dpdy(ray)))*0.48;
  let weather=textureSampleLevel(drawWeather,skyLookupSampler,clamp(v.uv,0.5/vec2f(textureDimensions(drawWeather)),1.-0.5/vec2f(textureDimensions(drawWeather))),0.);
  let depth=textureLoad(drawDepth,clamp(vec2i(v.uv*vec2f(textureDimensions(drawDepth))),vec2i(0),vec2i(textureDimensions(drawDepth))-1),0);
  let behind=skyRadiance(ray)+skyDiscAndStars(ray,angle);
  let flash=skyBoltEmission(ray,depth,angle,weather.a);
  return vec4f(displayRGB(weather.rgb+behind*(1.-weather.a)+flash+skyNearRain(ray,angle)),1.);
}
`,dt="rgba16float",ke=[192,64],Se=[48,32],ze=[240,120],De=[160,160],T=[128,64],Re=[32,16],M=6;async function ht(o,ee,Ae,Ge){const x=(e,r)=>o.createShaderModule({label:e,code:r}),L=x("Atmospheric scattering LUTs",G+ot),E=x("Weather: volumetric noise generators",nt),C=x("Weather: cloud and rain integration",G+lt),Te=x("Weather: camera reprojection",G+st),te=x("Weather: IBL convolutions",G+ut),re=x("Weather: sky compositing",G+ct),W=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT|GPUShaderStage.COMPUTE,I=o.createBindGroupLayout({label:"Surface atmosphere and environment",entries:[{binding:0,visibility:W,sampler:{type:"filtering"}},{binding:6,visibility:W,sampler:{type:"filtering"}},...[1,2,3,4,5,7].map(e=>({binding:e,visibility:W,texture:{sampleType:"float"}}))]}),ie=o.createBindGroupLayout({label:"Sky background frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}}]}),ae=o.createBindGroupLayout({label:"Sky background resolved weather",entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"read-only-storage",minBindingSize:528}}]}),Be=(e,r)=>o.createComputePipelineAsync({label:r,layout:"auto",compute:{module:e,entryPoint:r}}),Fe=[[L,"bakeTrans"],[L,"bakeMultiple"],[L,"bakeSky"],[E,"bakeBase"],[E,"bakeDetail"],[E,"bakeCurl"],[C,"marchWeather"],[C,"bakeShadow"],[C,"bakeEnvironment"],[Te,"reprojectWeather"],[te,"bakeDiffuse"],[te,"bakeSpecular"]],[Pe,Oe]=await Promise.all([Promise.all(Fe.map(([e,r])=>Be(e,r))),o.createRenderPipelineAsync({label:"Atmospheric fullscreen background",layout:o.createPipelineLayout({bindGroupLayouts:[ie,ae,I]}),vertex:{module:re,entryPoint:"skyVertex"},fragment:{module:re,entryPoint:"skyFragment",targets:[{format:Ge}]},primitive:{topology:"triangle-list"}})]),[oe,ne,V,le,se,ue,q,N,j,H,ce,de]=Pe,k=o.createSampler({label:"Atmosphere lookup: wrapped longitude",addressModeU:"repeat",minFilter:"linear",magFilter:"linear",mipmapFilter:"linear"}),K=o.createSampler({label:"Atmosphere lookup: clamped edges",minFilter:"linear",magFilter:"linear"}),fe=o.createSampler({label:"Atmosphere noise: periodic volume",addressModeU:"repeat",addressModeV:"repeat",addressModeW:"repeat",minFilter:"linear",magFilter:"linear"}),S=[],B=[],pe=(e,r,i=1)=>o.createTexture({label:e,size:r,mipLevelCount:i,format:dt,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),v=(e,r,i=1)=>{const l=pe(e,r,i);return S.push(l),l},Y=(e,r)=>{const i=o.createTexture({label:e,size:[r,r,r],dimension:"3d",format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});return S.push(i),i},X=(e,r=!1)=>{const i=o.createBuffer({label:"Atmosphere immutable parameters",size:16,usage:GPUBufferUsage.UNIFORM,mappedAtCreation:!0}),l=i.getMappedRange();return r?new Uint32Array(l)[0]=e:new Float32Array(l)[0]=e,i.unmap(),B.push(i),i},F=(e,r,i)=>o.createBindGroup({label:i,layout:e,entries:r.map(([l,P])=>({binding:l,resource:P}))}),n=(e,r,i)=>F(e.getBindGroupLayout(r),i),z=e=>n(e,0,[[0,{buffer:ee}]]),g=[];try{const e={transmittance:v("Atmospheric transmittance",ke),multipleScattering:v("Atmospheric multiple scattering",Se),skyView:v("Directional atmospheric radiance",ze),cloudShadow:v("Periodic cloud shadow",De),environment:v("Weather-inclusive lighting environment",T),diffuse:v("Diffuse irradiance over pi",Re),specular:v("GGX prefiltered radiance",T,M)},r=e.transmittance.createView(),i=e.multipleScattering.createView(),l=e.skyView.createView(),P=e.cloudShadow.createView(),J=e.environment.createView(),ye=e.diffuse.createView(),Ue=e.specular.createView(),me=Y("Base Worley–Perlin noise",128).createView(),ve=Y("Detail Worley noise",32).createView(),he=Y("Divergence-free curl noise",32).createView(),Me=t=>F(I,[[0,k],[1,r],[2,l],[3,P],[4,ye],[5,Ue],[6,fe],[7,t]],"Surface atmospheric inputs"),Le=F(ie,[[0,{buffer:ee}]]),xe=[[0,me],[1,ve],[2,he],[3,fe]],ge=[...xe,[4,l],[5,r],[6,k]],Ee=n(oe,1,[[0,r]]),Ce=n(ne,1,[[0,i],[1,K],[2,r]]),We=z(V),Ie=n(V,1,[[0,l],[1,K],[2,r],[3,i]]),Ve=n(le,0,[[0,me]]),qe=n(se,0,[[0,ve]]),Ne=n(ue,0,[[0,he]]),je=z(q),He=z(H),Ke=z(N),Ye=n(N,1,[...xe,[9,P]]),Xe=z(j),Je=n(j,1,[...ge,[10,J]]),Qe=n(ce,1,[[0,J],[1,k],[2,ye]]),Ze=Array.from({length:M},(t,a)=>n(de,1,[[0,J],[1,k],[2,e.specular.createView({baseMipLevel:a,mipLevelCount:1})],[3,{buffer:X(a/(M-1))}]])),be=X(1,!0),$e=X(0,!0);let s,Q=[],b=0,w=!1,D=!1,R=0;const et=(t,a,d=2)=>{if(D)return;const u=o.limits.maxTextureDimension2D,_=Math.min(u,Math.max(1,Math.ceil(t/d)||1)),A=Math.min(u,Math.max(1,Math.ceil(a/d)||1));if(s?.width===_&&s.height===A)return;const f=[],y=m=>{const h=pe(m,[_,A]);return f.push(h),h.createView()};try{const m=y("Weather current radiance"),h=y("Weather current distance"),U=[y("Weather radiance A"),y("Weather radiance B")],Z=[y("Weather distance A"),y("Weather distance B")],tt=n(q,1,[...ge,[7,m],[8,h]]),$=(p,it)=>n(H,1,[[0,m],[1,h],[2,U[1-p]],[3,Z[1-p]],[4,K],[5,U[p]],[6,Z[p]],[7,{buffer:it}]]),we=p=>F(ae,[[0,U[p]],[1,Z[p]],[2,{buffer:Ae}]]),rt={width:_,height:A,owned:f,march:tt,history:[$(0,be),$(1,be)],emptyHistory:$(0,$e),draw:[we(0),we(1)]};for(const p of g)p.destroy();g.splice(0,g.length,...f),Q=U.map(Me),s=rt,b=0,w=!1}catch(m){for(const h of f)h.destroy();throw m}},O=(t,a,d,u,_,A=1)=>{const f=t.beginComputePass({label:a.label});f.setPipeline(a);for(const[y,m]of d)f.setBindGroup(y,m);f.dispatchWorkgroups(u,_,A),f.end()},c=(t,a,d,u)=>O(t,a,d,Math.ceil(u[0]/8),Math.ceil(u[1]/8));return{resize:et,encode:t=>{if(!D){if(R===0&&(O(t,le,[[0,Ve]],32,32,32),O(t,se,[[0,qe]],8,8,8),O(t,ue,[[0,Ne]],8,8,8),c(t,oe,[[1,Ee]],ke),c(t,ne,[[1,Ce]],Se)),R%3===0&&c(t,V,[[0,We],[1,Ie]],ze),R%3===0&&c(t,N,[[0,Ke],[1,Ye]],De),R%6===0){c(t,j,[[0,Xe],[1,Je]],T),c(t,ce,[[1,Qe]],Re);for(let a=0;a<M;a++)c(t,de,[[1,Ze[a]]],[T[0]>>a,T[1]>>a])}if(s){const{width:a,height:d}=s;c(t,q,[[0,je],[1,s.march]],[a,d]);const u=w&&b===0?1:0;c(t,H,[[0,He],[1,w?s.history[u]:s.emptyHistory]],[a,d]),b=u,w=!0}R++}},draw:t=>{D||!s||!w||(t.setPipeline(Oe),t.setBindGroup(0,Le),t.setBindGroup(1,s.draw[b]),t.setBindGroup(2,Q[b]),t.draw(3))},destroy:()=>{if(!D){D=!0;for(const t of[...g,...S])t.destroy();for(const t of B)t.destroy();g.length=0,S.length=0,B.length=0,s=void 0}},invalidateHistory:()=>{w=!1},sampleLayout:I,get sampleGroup(){return Q[b]},sampler:k,textures:e}}catch(e){for(const r of[...g,...S])r.destroy();for(const r of B)r.destroy();throw e}}export{at as SKY_SAMPLE_WGSL,ht as createSky,bt as skySamplingWGSL};

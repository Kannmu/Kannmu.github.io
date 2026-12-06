import{F as _}from"./shared-dWW6DLpO.js";import{A as Ae,S as it,a as at}from"./sky-air-BFOiJTpG.js";import{s as xt}from"./sky-air-BFOiJTpG.js";const ot=`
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
  textureStore(noiseOut,id,clamp(vec4f(0.73*a+0.27*w.x,w),vec4f(0.),vec4f(1.)));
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
`,nt=Ae+`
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
  var p=vec3f(st.x,st.y*2.35,st.z)*4.+vec3f(f.view.w,0.13,0.21);
  if(detailed){
    let curl=textureSampleLevel(cloudCurl,cloudRepeat,p*2.,0.).rgb-0.5;
    p+=0.12*curl*vec3f(1.,0.46,1.);
  }
  let base=textureSampleLevel(cloudBase,cloudRepeat,p,0.);
  let worley=dot(base.gba,vec3f(0.57,0.29,0.14));
  let shape=skyUnit((base.r+0.23*worley-0.21-(1.-localCover)*0.69)/0.42);
  let top=mix(0.38,1.,skyUnit(f.weather.y*1.35+0.45*(moisture-0.32)));
  let profile=smoothstep(0.,0.16,k)*(1.-smoothstep(top*0.68,top,k));
  var erosion=0.;
  if(detailed&&shape>0.002){
    let fine=textureSampleLevel(cloudFine,cloudRepeat,p*4.,0.);
    erosion=0.31*(1.-dot(fine.rgb,vec3f(0.61,0.27,0.12)))*(0.35+0.65*(1.-shape));
  }
  return skyUnit((shape-erosion)*profile)*mix(0.00155,0.0030,f.weather.y);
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
  let slab=cloudSlab(p,dir,cloudFloor(),cloudCeiling(),16000.);
  let ds=max(slab.y-slab.x,0.)/f32(count);
  var tau=0.;
  for(var i=0u;i<count;i++){
    tau+=ds*cloudDensity(p+dir*(slab.x+(f32(i)+0.5)*ds),false);
  }
  return tau;
}
fn cloudPhase(c:f32)->f32 {
  return 0.82*skyHG(c,0.67)+0.18*skyHG(c,-0.28);
}
fn beerPowder(tau:f32, theta:f32)->f32 {
  let beer=exp(-tau);
  let powder=1.-exp(-2.*tau);
  return beer*(1.+mix(0.22,0.87,skyUnit(0.5+0.5*theta))*powder)+0.075*exp(-tau*0.35);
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
  let solar=SUN_IRRADIANCE*cloudAirTrans(mid,day.y)*cloudPhase(dot(day,ray));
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
      var source=ambient*(0.39+0.31*skyUnit((p.y-cloudFloor())/(cloudCeiling()-cloudFloor())))+lunar*0.6;
      if(useSun){
        let tau=lightOpticalDepth(p,day,sunSteps);
        source+=solar*beerPowder(tau+optical,dot(day,ray));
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
  let steps=select(select(24u,36u,f.view.z>=1.),48u,f.view.z>=2.);
  let sunSteps=select(4u,6u,f.view.z>=2.);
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
`,lt=`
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
`,st=Ae+`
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
`,ke=it+`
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
`,ut="rgba16float",Se=[192,64],ze=[48,32],De=[240,120],Re=[160,160],A=[128,64],_e=[32,16],P=6;async function vt(o,Z,Ge,$){const h=(e,t)=>o.createShaderModule({label:e,code:t}),O=h("Atmospheric scattering LUTs",_+at),M=h("Weather: volumetric noise generators",ot),L=h("Weather: cloud and rain integration",_+nt),Te=h("Weather: camera reprojection",_+lt),ee=h("Weather: IBL convolutions",_+st),te=h("Weather: sky compositing",_+($.endsWith("-srgb")?ke.replace("return vec4f(displayRGB(weather.rgb+behind*(1.-weather.a)+flash+skyNearRain(ray,angle)),1.);",`let encoded=displayRGB(weather.rgb+behind*(1.-weather.a)+flash+skyNearRain(ray,angle));
       return vec4f(select(encoded/12.92,pow((encoded+0.055)/1.055,vec3f(2.4)),encoded>vec3f(0.04045)),1.);`):ke)),E=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT|GPUShaderStage.COMPUTE,C=o.createBindGroupLayout({label:"Surface atmosphere and environment",entries:[{binding:0,visibility:E,sampler:{type:"filtering"}},{binding:6,visibility:E,sampler:{type:"filtering"}},...[1,2,3,4,5].map(e=>({binding:e,visibility:E,texture:{sampleType:"float"}}))]}),re=o.createBindGroupLayout({label:"Sky background frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}}]}),ie=o.createBindGroupLayout({label:"Sky background resolved weather",entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"read-only-storage",minBindingSize:528}}]}),Be=(e,t)=>o.createComputePipelineAsync({label:t,layout:"auto",compute:{module:e,entryPoint:t}}),Fe=[[O,"bakeTrans"],[O,"bakeMultiple"],[O,"bakeSky"],[M,"bakeBase"],[M,"bakeDetail"],[M,"bakeCurl"],[L,"marchWeather"],[L,"bakeShadow"],[L,"bakeEnvironment"],[Te,"reprojectWeather"],[ee,"bakeDiffuse"],[ee,"bakeSpecular"]],[Ue,Pe]=await Promise.all([Promise.all(Fe.map(([e,t])=>Be(e,t))),o.createRenderPipelineAsync({label:"Atmospheric fullscreen background",layout:o.createPipelineLayout({bindGroupLayouts:[re,ie,C]}),vertex:{module:te,entryPoint:"skyVertex"},fragment:{module:te,entryPoint:"skyFragment",targets:[{format:$}]},primitive:{topology:"triangle-list"}})]),[ae,oe,W,ne,le,se,I,V,N,q,ue,ce]=Ue,w=o.createSampler({label:"Atmosphere lookup: wrapped longitude",addressModeU:"repeat",minFilter:"linear",magFilter:"linear",mipmapFilter:"linear"}),j=o.createSampler({label:"Atmosphere lookup: clamped edges",minFilter:"linear",magFilter:"linear"}),de=o.createSampler({label:"Atmosphere noise: periodic volume",addressModeU:"repeat",addressModeV:"repeat",addressModeW:"repeat",minFilter:"linear",magFilter:"linear"}),k=[],G=[],fe=(e,t,i=1)=>o.createTexture({label:e,size:t,mipLevelCount:i,format:ut,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),m=(e,t,i=1)=>{const l=fe(e,t,i);return k.push(l),l},H=(e,t)=>{const i=o.createTexture({label:e,size:[t,t,t],dimension:"3d",format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});return k.push(i),i},K=(e,t=!1)=>{const i=o.createBuffer({label:"Atmosphere immutable parameters",size:16,usage:GPUBufferUsage.UNIFORM,mappedAtCreation:!0}),l=i.getMappedRange();return t?new Uint32Array(l)[0]=e:new Float32Array(l)[0]=e,i.unmap(),G.push(i),i},T=(e,t,i)=>o.createBindGroup({label:i,layout:e,entries:t.map(([l,B])=>({binding:l,resource:B}))}),n=(e,t,i)=>T(e.getBindGroupLayout(t),i),S=e=>n(e,0,[[0,{buffer:Z}]]),x=[];try{const e={transmittance:m("Atmospheric transmittance",Se),multipleScattering:m("Atmospheric multiple scattering",ze),skyView:m("Directional atmospheric radiance",De),cloudShadow:m("Periodic cloud shadow",Re),environment:m("Weather-inclusive lighting environment",A),diffuse:m("Diffuse irradiance over pi",_e),specular:m("GGX prefiltered radiance",A,P)},t=e.transmittance.createView(),i=e.multipleScattering.createView(),l=e.skyView.createView(),B=e.cloudShadow.createView(),Y=e.environment.createView(),pe=e.diffuse.createView(),Oe=e.specular.createView(),ye=H("Base Worley–Perlin noise",64).createView(),ve=H("Detail Worley noise",32).createView(),me=H("Divergence-free curl noise",32).createView(),he=T(C,[[0,w],[1,t],[2,l],[3,B],[4,pe],[5,Oe],[6,de]],"Surface atmospheric inputs"),Me=T(re,[[0,{buffer:Z}]]),xe=[[0,ye],[1,ve],[2,me],[3,de]],ge=[...xe,[4,l],[5,t],[6,w]],Le=n(ae,1,[[0,t]]),Ee=n(oe,1,[[0,i],[1,j],[2,t]]),Ce=S(W),We=n(W,1,[[0,l],[1,j],[2,t],[3,i]]),Ie=n(ne,0,[[0,ye]]),Ve=n(le,0,[[0,ve]]),Ne=n(se,0,[[0,me]]),qe=S(I),je=S(q),He=S(V),Ke=n(V,1,[...xe,[9,B]]),Ye=S(N),Xe=n(N,1,[...ge,[10,Y]]),Je=n(ue,1,[[0,Y],[1,w],[2,pe]]),Qe=Array.from({length:P},(r,a)=>n(ce,1,[[0,Y],[1,w],[2,e.specular.createView({baseMipLevel:a,mipLevelCount:1})],[3,{buffer:K(a/(P-1))}]])),be=K(1,!0),Ze=K(0,!0);let s,F=0,g=!1,z=!1,D=0;const $e=(r,a)=>{if(z)return;const f=o.limits.maxTextureDimension2D,u=Math.min(f,Math.max(1,Math.ceil(r/4)||1)),R=Math.min(f,Math.max(1,Math.ceil(a/4)||1));if(s?.width===u&&s.height===R)return;const b=[],c=v=>{const p=fe(v,[u,R]);return b.push(p),p.createView()};try{const v=c("Weather current radiance"),p=c("Weather current distance"),X=[c("Weather radiance A"),c("Weather radiance B")],J=[c("Weather distance A"),c("Weather distance B")],et=n(I,1,[...ge,[7,v],[8,p]]),Q=(y,rt)=>n(q,1,[[0,v],[1,p],[2,X[1-y]],[3,J[1-y]],[4,j],[5,X[y]],[6,J[y]],[7,{buffer:rt}]]),we=y=>T(ie,[[0,X[y]],[1,J[y]],[2,{buffer:Ge}]]),tt={width:u,height:R,owned:b,march:et,history:[Q(0,be),Q(1,be)],emptyHistory:Q(0,Ze),draw:[we(0),we(1)]};for(const y of x)y.destroy();x.splice(0,x.length,...b),s=tt,F=0,g=!1}catch(v){for(const p of b)p.destroy();throw v}},U=(r,a,f,u,R,b=1)=>{const c=r.beginComputePass({label:a.label});c.setPipeline(a);for(const[v,p]of f)c.setBindGroup(v,p);c.dispatchWorkgroups(u,R,b),c.end()},d=(r,a,f,u)=>U(r,a,f,Math.ceil(u[0]/8),Math.ceil(u[1]/8));return{resize:$e,encode:r=>{if(!z){if(D===0&&(U(r,ne,[[0,Ie]],16,16,16),U(r,le,[[0,Ve]],8,8,8),U(r,se,[[0,Ne]],8,8,8),d(r,ae,[[1,Le]],Se),d(r,oe,[[1,Ee]],ze)),D%3===0&&d(r,W,[[0,Ce],[1,We]],De),D%3===0&&d(r,V,[[0,He],[1,Ke]],Re),D%6===0){d(r,N,[[0,Ye],[1,Xe]],A),d(r,ue,[[1,Je]],_e);for(let a=0;a<P;a++)d(r,ce,[[1,Qe[a]]],[A[0]>>a,A[1]>>a])}if(s){const{width:a,height:f}=s;d(r,I,[[0,qe],[1,s.march]],[a,f]);const u=g&&F===0?1:0;d(r,q,[[0,je],[1,g?s.history[u]:s.emptyHistory]],[a,f]),F=u,g=!0}D++}},draw:r=>{z||!s||!g||(r.setPipeline(Pe),r.setBindGroup(0,Me),r.setBindGroup(1,s.draw[F]),r.setBindGroup(2,he),r.draw(3))},destroy:()=>{if(!z){z=!0;for(const r of[...x,...k])r.destroy();for(const r of G)r.destroy();x.length=0,k.length=0,G.length=0,s=void 0}},invalidateHistory:()=>{g=!1},sampleLayout:C,sampleGroup:he,sampler:w,textures:e}}catch(e){for(const t of[...x,...k])t.destroy();for(const t of G)t.destroy();throw e}}export{it as SKY_SAMPLE_WGSL,vt as createSky,xt as skySamplingWGSL};

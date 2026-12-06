import{B,C as M,W as P,R as D}from"./index-DWujXwts.js";import{F as A}from"./shared-Woq8xh70.js";import{tilesWGSL as j,oceanSampling as H}from"./ocean-CREE_v3V.js";import{S as $}from"./sky-air-C0zP4EXu.js";const Y=`
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;

struct SurfaceSea {
  displacement: vec3f,
  slope: vec2f,
  foam: f32,
};

fn surfRotate(p: vec2f, angle: f32) -> vec2f {
  let c = cos(angle); let s = sin(angle);
  return vec2f(c * p.x - s * p.y, s * p.x + c * p.y);
}
fn surfaceSea(p: vec2f, depth: f32, footprint: f32, normals: bool) -> SurfaceSea {
  var result = SurfaceSea(vec3f(0.0), vec2f(0.0), 0.0);
  let movingDepth = max(depth, 0.0);
  let shallow = seaShelter(depth);
  if (shallow == 0.0 || footprint > 46.0) { return result; }
  for (var layer = 0; layer < 4; layer++) {
    let patchLength = seaPatch[layer];
    let resolved = 1.0 - smoothstep(patchLength * 0.012, patchLength * 0.096, footprint);
    if (resolved > 0.0) {
      if (!normals) {
        let d = oceanSampleDisplacement(p, layer);
        result.displacement += d.xyz * resolved*select(shallow,shortShelter(depth),layer==0);
      } else {
        let n = oceanSampleNormalFoam(p, layer);
        result.slope += n.xy * resolved*select(shallow,shortShelter(depth),layer==0);
        result.foam = max(result.foam, n.z * resolved);
      }
    }
  }
  result.displacement *= vec3f(shallow,1.,shallow);

  result.foam *= shallow;
  return result;
}
`,K=`
@group(0) @binding(1) var reefGroundLight:texture_2d<f32>;
const SURF_PI: f32 = 3.14159265359;
const SURF_EXTINCTION: vec3f = vec3f(0.385, 0.105, 0.048);
const SURF_SCATTER: vec3f = vec3f(0.013, 0.065, 0.093);

struct SurfacePoint {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) base: vec2f,
  @location(2) displacement: f32,
};
struct ModelPoint {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) @interpolate(flat) kind: f32,
};
fn surfUnit(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn surfMax3(x: vec3f) -> f32 { return max(max(x.x, x.y), x.z); }
fn surfGroundWeight() -> vec4f {
  let w = max(vec4f(f.beds.yzw, f.misc.x), vec4f(0.0));
  return w / max(0.00001, dot(w, vec4f(1.0)) + max(f.beds.x, 0.0));
}
fn surfHash(p: vec2f) -> f32 {
  let q = fract(vec3f(p.x, p.y, p.x) * vec3f(0.1031, 0.11369, 0.13787));
  let r = q + vec3f(dot(q, q.yzx + vec3f(19.19)));
  return fract((r.x + r.y) * r.z);
}
fn surfNoise(p: vec2f) -> f32 {
  let i = floor(p); let r = fract(p); let t = r * r * (3.0 - 2.0 * r);
  let a = mix(surfHash(i), surfHash(i + vec2f(1., 0.)), t.x);
  let b = mix(surfHash(i + vec2f(0., 1.)), surfHash(i + vec2f(1.)), t.x);
  return mix(a, b, t.y);
}
fn surfGrid(cell: vec2f) -> vec2f {
  let step = select(select(0.85, 0.60, f.view.z >= 1.5), 1.20, f.view.z < 0.5);
  // The finest ring simply exchanges rows/columns during camera translation.
  return (floor(f.eye.xz / step) + cell) * step;
}
@vertex fn bedVertex(@location(0) cell: vec2f) -> SurfacePoint {
  let xz = surfGrid(cell);
  let pos = vec3f(xz.x, bed(xz), xz.y);
  return SurfacePoint(worldClip(pos), pos, xz, 0.0);
}
@vertex fn waterVertex(@location(0) cell: vec2f) -> SurfacePoint {
  let xz = surfGrid(cell);
  let h = bed(xz);
  let region = max(abs(cell.x), abs(cell.y));
  let localFootprint = max(0.16, region * 0.009);
  let sea = surfaceSea(xz, f.misc.y - h, localFootprint, false);
  let pos = vec3f(xz.x + sea.displacement.x, f.misc.y + sea.displacement.y, xz.y + sea.displacement.z);
  return SurfacePoint(worldClip(pos), pos, xz, sea.displacement.y);
}
@vertex fn modelVertex(@location(0) p: vec3f, @location(1) n: vec3f,
    @location(2) origin: vec4f, @location(3) shape: vec4f) -> ModelPoint {
  let w = surfGroundWeight();
  let modelWeight = select(w.y, w.w, origin.w > 1.5);
  let s = smoothstep(0.05, 0.9, modelWeight);
  let xz = origin.xy + surfRotate(p.xz * shape.xz, shape.w) * s;
  let pos = vec3f(xz.x, select(0.,bed(origin.xy)*.37,origin.w>1.5) + (p.y * shape.y + origin.z) * s, xz.y);
  let slope = surfRotate(n.xz / shape.xz, shape.w);
  return ModelPoint(worldClip(pos), pos, normalize(vec3f(slope.x, n.y / shape.y, slope.y)), origin.w);
}

fn surfaceAlbedo(p: vec2f, y: f32, footprint: f32, w: vec4f) -> vec3f {
  let scale = 1.0 - smoothstep(0.09, 0.38, footprint);
  let grain = mix(0.5, surfNoise(p * 18.0), scale);
  let sandDetail = 0.45 * surfNoise(p * 0.46) + 0.31 * surfNoise(p * 1.81) + 0.24 * grain;
  let sand = mix(vec3f(0.38, 0.29, 0.19), vec3f(0.62, 0.47, 0.31), sandDetail);
  let salt = mix(vec3f(0.55, 0.60, 0.64), vec3f(0.81, 0.78, 0.68), 0.8 * surfNoise(p * 0.12) + 0.2 * grain);
  let band = 0.5 + 0.5 * sin(y * 4.3 + p.x * 0.37 + surfNoise(p * 0.40) * 2.0);
  let basalt = mix(vec3f(0.115, 0.122, 0.130), vec3f(0.26, 0.23, 0.195), band * 0.55 + grain * 0.45);
  return sand * w.x + vec3f(0.69, 0.70, 0.72) * w.y + salt * w.z + basalt * w.w
    + vec3f(0.11, 0.14, 0.15) * max(0.0, 1.0 - dot(w, vec4f(1.0)));
}
fn surfFar(rgb: vec3f, view: vec3f, distance: f32) -> vec3f {
  // Force the limiting horizon to the same radiance that the sky pass puts
  // behind it, rather than exposing the back edge of the clipmap/far plane.
  let ray = normalize(vec3f(view.x, max(view.y, 0.002), view.z));
  let broad = skySpecular(ray, 0.14);
  let haze = mix(broad, skyRadiance(ray), smoothstep(3500.0, 18000.0, distance));
  let amount = 1.0 - exp(-distance * mix(0.000065, 0.00023, f.moon.w * f.weather.x));
  return mix(rgb, haze, max(amount, smoothstep(10000.0, 45000.0, distance)));
}
fn surfFresnel(cosTheta: f32, f0: f32) -> f32 {
  let t = 1.0 - surfUnit(cosTheta); let t2 = t * t;
  return f0 + (1.0 - f0) * t2 * t2 * t;
}
fn surfGGX(n: vec3f, v: vec3f, l: vec3f, roughness: f32, f0: f32) -> f32 {
  let nhv = l + v;
  let h = nhv * inverseSqrt(max(1e-8, dot(nhv, nhv)));
  let nv = max(0.001, dot(n, v)); let nl = max(0.0, dot(n, l));
  let nh = surfUnit(dot(n, h));
  let m = roughness * roughness; let m2 = m * m;
  let den = nh * nh * (m2 - 1.0) + 1.0;
  let d = m2 / max(1e-7, SURF_PI * den * den);
  let g = 0.5 / max(0.0003, nl * sqrt(nv * nv * (1.0 - m2) + m2) + nv * sqrt(nl * nl * (1.0 - m2) + m2));
  return min(12.0, d * g * nl * surfFresnel(dot(h, v), f0));
}
struct SurfLight {
  sun: vec3f,
  moon: vec3f,
  flash: vec3f,
  flashDir: vec3f,
};
fn surfLight(p: vec3f) -> SurfLight {
  let flashDelta = f.light.xyz - p;
  let flashDir = flashDelta * inverseSqrt(max(0.001, dot(flashDelta, flashDelta)));
  return SurfLight(skySunIrradiance(p) * skyCloudShadow(p), skyMoonIrradiance(p), skyLightningIrradiance(p), flashDir);
}
fn surfLambert(n: vec3f, lamp: SurfLight) -> vec3f {
  return skyDiffuse(n) + (lamp.sun * max(0.0, dot(n, f.sun.xyz)) + lamp.moon * max(0.0, dot(n, f.moon.xyz))
    + lamp.flash * max(0.0, dot(n, lamp.flashDir))) / SURF_PI;
}
fn litWithVisibility(n:vec3f,lamp:SurfLight,sm:vec2f)->vec3f{
 return skyDiffuse(n)*sm.y+(surfLambert(n,lamp)-skyDiffuse(n))*sm.x+vec3f(.009,.020,.023)*max(f.sun.y,0.)*sm.y;
}
fn builtLambert(p:vec3f,n:vec3f,lamp:SurfLight)->vec3f{return litWithVisibility(n,lamp,architecturalLight(p,n,select(f.moon.xyz,f.sun.xyz,f.sun.y>0.)));}
fn groundLambert(p:vec3f,n:vec3f,lamp:SurfLight)->vec3f{
 if(f.misc.x>.5 && all(abs(p.xz)<vec2f(89.))){return litWithVisibility(n,lamp,textureSampleLevel(reefGroundLight,seaSampler,p.xz/180.+.5,0.).xy);}return builtLambert(p,n,lamp);}
fn surfGloss(n: vec3f, v: vec3f, lamp: SurfLight, r: f32, f0: f32) -> vec3f {
  return lamp.sun * surfGGX(n, v, f.sun.xyz, r, f0) + lamp.moon * surfGGX(n, v, f.moon.xyz, r, f0)
    + lamp.flash * surfGGX(n, v, lamp.flashDir, max(r, 0.13), f0);
}
fn causticOffset(q:vec2f,d:f32)->vec2f{
 let slopes=oceanSampleNormalFoam(q,0).xy*shortShelter(d)+(oceanSampleNormalFoam(q,1).xy+oceanSampleNormalFoam(q,2).xy)*seaShelter(d);
 let ray=refract(-f.sun.xyz,normalize(vec3f(-slopes.x,1.,-slopes.y)),.75019);
 return ray.xz*d/max(.2,-ray.y);
}
fn surfCaustic(p: vec2f, depth: f32, footprint: f32, lamp: SurfLight) -> vec3f {
  let attenuation = (1.0 - smoothstep(0.20, 0.82, footprint)) * exp(-depth * 0.69);
  if (attenuation < 0.004) { return vec3f(0.0); }
  let flat=refract(-f.sun.xyz,vec3f(0.,1.,0.),0.75019);
  let q=p-flat.xz*depth/max(.2,-flat.y);let e=max(.035,footprint*.7);
  let sx=(causticOffset(q+vec2f(e,0.),depth)-causticOffset(q-vec2f(e,0.),depth))/(2.*e);
  let sz=(causticOffset(q+vec2f(0.,e),depth)-causticOffset(q-vec2f(0.,e),depth))/(2.*e);
  let j=(1.+sx.x)*(1.+sz.y)-sx.y*sz.x;
  let focus=min(vec3f(4.),1./max(vec3f(.10),abs(j+vec3f(-.025,0.,.025))));
  return lamp.sun*max(f.sun.y,0.)*max(focus-0.92,vec3f(0.))*attenuation*.43;
}

@fragment fn bedFragment(input: SurfacePoint) -> @location(0) vec4f {
  let p = input.world;
  let dx = dpdx(p); let dy = dpdy(p);
  let geoN = normalize(cross(dy, dx));
  var n = select(-geoN, geoN, geoN.y >= 0.0);
 if(f.misc.x>.5){let e=.18;let dxh=bedReef(p.xz+vec2f(e,0.))-bedReef(p.xz-vec2f(e,0.));let dzh=bedReef(p.xz+vec2f(0.,e))-bedReef(p.xz-vec2f(0.,e));n=normalize(vec3f(-dxh,2.*e,-dzh));}
  let footprint = max(length(dx.xz), length(dy.xz));
  let delta = f.eye.xyz - p;
  let distance = length(delta); let v = delta / max(0.001, distance);
  let w = surfGroundWeight(); let lamp = surfLight(p);
  let color = surfaceAlbedo(p.xz, p.y, footprint, w);
  let seaLevel = f.misc.y;
  let runup = 0.35 + 0.57 * w.x + 0.19 * clamp(f.weather.w, 0.0, 2.0);
  let wet = max((1.0 - smoothstep(seaLevel - 0.03, seaLevel + runup, p.y)) * (1.0 - 0.8 * w.y), f.weather.z * 0.65);
  let smoothness = mix(.70,mix(.26,.17,w.x+w.z),wet);
  let wi = surfFresnel(dot(n, v), 0.025) * wet;
  let reflection = skySpecular(reflect(-v, n), smoothness);
  var rad = color * groundLambert(p,n,lamp) * mix(1.0, 0.66, wet) * (1.0 - wi)
    + reflection * wi + surfGloss(n, v, lamp, smoothness, 0.026) * (0.08 + 0.39 * wet);
  if (f.eye.y < seaLevel) {
    let depth = max(0.0, seaLevel - p.y);
    let water = exp(-SURF_EXTINCTION * distance);
    rad = (rad + color * surfCaustic(p.xz, depth, footprint, lamp)) * water
      + (1.0 - water) * SURF_SCATTER * (0.19 + max(0., f.sun.y) * 1.9);
  } else if (distance > 110.0) { rad = surfFar(rad, -v, distance); }
  return vec4f(displayRGB(rad), 1.0);
}

@fragment fn modelFragment(input: ModelPoint) -> @location(0) vec4f {
  let p = input.world; let n = normalize(input.normal);
  let lamp = surfLight(p); let delta = f.eye.xyz - p;
  let distance = length(delta); let v = delta / max(0.001, distance);
  let dark = input.kind > 1.5;
  let stone = mix(vec3f(0.13, 0.14, 0.15), vec3f(0.29, 0.265, 0.242),
    0.62 * surfNoise(p.xz * 1.81 + vec2f(p.y)) + 0.38 * (0.5 + 0.5 * sin(p.y * 7.0 + p.x * 0.18)));
  let white = select(vec3f(0.83, 0.85, 0.86), vec3f(0.64, 0.66, 0.70), input.kind > 0.5);
  let color = select(white, stone, dark);
  let wet = 1.0 - smoothstep(f.misc.y, f.misc.y + 0.9, p.y);
  let ground = bed(p.xz);
  let contact = 0.83 + 0.17 * smoothstep(0., 1.5, p.y - ground);
  let rad = color * builtLambert(p,n,lamp) * contact * mix(1., 0.62, wet)
    + surfGloss(n, v, lamp, mix(0.56, 0.22, wet), 0.024);
  return vec4f(displayRGB(surfFar(rad, -v, distance)), 1.0);
}

fn surfRain(p: vec2f, footprint: f32, depth: f32) -> vec2f {
  let rain = f.weather.z * (1.0 - smoothstep(0.10, 0.40, footprint)) * smoothstep(0.0, 0.082, depth);
  if (rain < 0.006) { return vec2f(0.0); }
  let field = p * 1.54;
  let center = floor(field - 0.5);
  var slope = vec2f(0.0);
  for (var j = 0; j < 2; j++) {
    for (var i = 0; i < 2; i++) {
      let cell = center + vec2f(f32(i), f32(j));
      let identity = surfHash(cell + vec2f(71.9));
      let pos = cell + vec2f(0.22 + 0.56 * identity, 0.22 + 0.56 * surfHash(cell - 30.0));
      let delta = field - pos;
      let r = length(delta);
      let phase = fract(f.eye.w * (0.56 + 0.49 * identity) + surfHash(cell + vec2f(8.53)));
      let front = 0.06 + 0.64 * phase;
      let ring = (r - front) * 14.0;
      let pulse = sin(ring * 2.38) * exp(-ring * ring * 0.41);
      slope += delta / max(0.02, r) * pulse * (1.0 - phase) * smoothstep(0.0, 0.12, phase);
    }
  }
  return slope * 0.20 * rain;
}

@fragment fn waterFragment(input: SurfacePoint) -> @location(0) vec4f {
  let p = input.world;
  let footprint = max(length(dpdx(input.base)), length(dpdy(input.base)));
  let h = bed(p.xz); let depth = p.y - h;
  let aa = clamp(fwidth(depth) * 0.74, 0.008, 0.13);
  if (depth <= -aa) { discard; }
  let w = surfGroundWeight();
  let delta = f.eye.xyz - p; let distance = length(delta);
  let v = delta / max(0.001, distance);
  let lamp = surfLight(p);
  let undisturbed = f.misc.y - bed(input.base);
  let waves = surfaceSea(input.base, undisturbed, footprint, true);
  let slope = waves.slope + surfRain(p.xz, footprint, depth);
  var n = normalize(vec3f(-slope.x, 1.0, -slope.y));
  let above = f.eye.y >= p.y;
  if (!above) { n = -n; }
  let nv = max(0.0, dot(n, v));
  let refracted = refract(-v, n, select(1.333, 0.75019, above));
  let reflDir = reflect(-v, n);
  let fresnelBase = select(1.0, surfFresnel(nv, 0.02037), dot(refracted, refracted) > 0.0);
  // Unresolved salt grains scatter transmitted light; the coherent brine film
  // above is smooth enough to preserve a directional reflection at grazing angles.
  let fresnel=mix(fresnelBase,pow(fresnelBase,.52),w.z);
  let wind = length(f.wind.xy);
  let r = clamp(0.048 + wind * 0.008*(1.-w.z-.7*w.y) + f.weather.z * 0.052 + 0.095 * smoothstep(0.34, 3.2, footprint), 0.035, 0.39);
  let direct = (1.-.85*w.z)*surfGloss(n, v, lamp, r, 0.02037);
  var env = sharpEnvironment(normalize(vec3f(reflDir.x, abs(reflDir.y) + 0.001, reflDir.z)), r);
  if(w.y>.5 && distance<90.){let bounce=poolRefract(p+reflDir*.018,reflDir,65.);if(bounce.w<65.){
   let wall=p+reflDir*bounce.w;env=.76*builtLambert(wall,bounce.xyz,surfLight(wall));}}
  let skyAmount = skyDiffuse(vec3f(0.0, 1.0, 0.0));
  let scatter = SURF_SCATTER * (vec3f(0.05) + skyAmount * 1.25 + lamp.sun * 0.12 + lamp.flash * 0.10);
  if (!above) {
    let transmitted = skySpecular(normalize(vec3f(refracted.x, max(0.01, refracted.y), refracted.z)), r);
    let wedge = exp(-distance * SURF_EXTINCTION);
    return vec4f(displayRGB(mix(scatter, mix(transmitted, scatter, fresnel), wedge)), 1.0);
  }

  // Trace the refracted ray to the continuous bed. Two local linear-height
  // corrections avoid sampling the unrefracted sand on a sloping shoreline.
  var transmission = scatter;
  if (depth < 34.0) {
    let slopeScale = -1.0 / min(-0.18, refracted.y);
    let target1 = p.xz + refracted.xz * min(25.0, max(0.0, depth) * slopeScale);
    let d1 = max(0.0, p.y - bed(target1));
    let refractPoint = p.xz + refracted.xz * min(25.0, 0.5 * (max(depth, 0.0) + d1) * slopeScale);
    let floorY = bed(refractPoint);
    let d = max(0.0, p.y - floorY);
    let len = d * slopeScale;
    
    let albedo = surfaceAlbedo(refractPoint, floorY, footprint * (1.0 + 0.10 * len), w);
    var normal=vec3f(0.,1.,0.);var travel=len;
     if(w.y>.5){let hit=poolRefract(p,refracted,len);normal=hit.xyz;travel=hit.w;}
     let floorPoint=p+refracted*travel;let floorLight=groundLambert(floorPoint,normal,lamp)+surfCaustic(floorPoint.xz,max(.02,-floorPoint.y),footprint,lamp)*max(0.,normal.y);
    let beam=exp(-mix(SURF_EXTINCTION,vec3f(.52,.12,.055),w.y+w.z)*(travel+max(0.,-floorPoint.y)/max(.2,f.sun.y)));
     let floorColor = albedo * floorLight * beam*(1.-.70*w.z) + scatter * (1.0 - exp(-SURF_EXTINCTION * len));
    transmission = mix(floorColor, scatter, smoothstep(19.0, 34.0, depth));
  }
  // Forward light through a curling crest: a short colour-selective path,
  // most evident with a low sun behind the wave.
  let crest = smoothstep(0.08, 1.05, input.displacement) * smoothstep(0.12, 0.85, length(slope));
  let thin = exp(-SURF_EXTINCTION * (0.75 + 2.0 * (1.0 - crest)));
  let forward = pow(surfUnit(dot(-v, f.sun.xyz)), 4.0) * max(0.0, f.sun.y);
  transmission += crest * forward * lamp.sun * thin * vec3f(0.010, 0.064, 0.079);

  let shear = smoothstep(0.085, 0.52, length(slope));
  let shallow = (1.0 - smoothstep(0.14, 1.38, undisturbed)) * smoothstep(-0.12, 0.28, undisturbed);
  let swash = (1.0 - smoothstep(0.025, 0.17, abs(depth))) * smoothstep(0.015, 0.28, abs(input.displacement));
  let noise = surfNoise(input.base * 2.7 + f.wind.zw * 0.034);
  let shoreline=(1.-smoothstep(.0,.47,abs(depth-.07)))*(.4+.6*smoothstep(-.06,.08,input.displacement));
   let breaking = (shallow*(.25+shear)+shoreline*.83+swash*.51)*(w.x+w.w)*smoothstep(.29,.64,noise);
  let lace=smoothstep(.19,.62,noise*.63+.37*surfNoise(input.base*11.7));
   let bubbles=clamp(max(max(breaking,rockWash(p,input.displacement)*(.45+.55*lace)),waves.foam*lace),0.,.89);
  let foam = surfLambert(n, lamp) * vec3f(0.72, 0.81, 0.83) * (0.72 + 0.25 * noise);
  let lit = mix(transmission * (1.0 - fresnel) + env * fresnel + direct, foam, bubbles);
  let air = mix(lit, surfFar(lit, -v, distance), select(0.0, 1.0, distance > 85.0));
  return vec4f(displayRGB(air), smoothstep(-aa, aa * 1.6, depth));
}
`,Z=`
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;
`,J=`@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;

`,Q=Y.replace(J,"");function ee(e,v){const c=[],t=[],i=new Map,m=e/2,s=e/4;function l(o,n){const r=`${o},${n}`,a=i.get(r);if(a!==void 0)return a;const y=c.length/2;return c.push(o,n),i.set(r,y),y}for(let o=0;o<v;o+=1){const n=2**o;for(let r=-m;r<m;r+=1)for(let a=-m;a<m;a+=1){if(o>0&&a>=-s&&a<s&&r>=-s&&r<s)continue;const h=l(a*n,r*n),d=l((a+1)*n,r*n),p=l((a+1)*n,(r+1)*n),x=l(a*n,(r+1)*n);if(o>0&&r===s&&a>=-s&&a<s){const f=l((a+.5)*n,r*n);t.push(h,f,x,f,p,x,f,d,p)}else if(o>0&&a===-s-1&&r>=-s&&r<s){const f=l((a+1)*n,(r+.5)*n);t.push(h,d,f,h,f,x,f,p,x)}else if(o>0&&r===-s-1&&a>=-s&&a<s){const f=l((a+.5)*n,(r+1)*n);t.push(h,d,f,d,p,f,h,f,x)}else if(o>0&&a===s&&r>=-s&&r<s){const f=l(a*n,(r+.5)*n);t.push(h,d,f,d,p,f,f,p,x)}else t.push(h,d,p,h,p,x)}}return{vertices:new Float32Array(c),indices:new Uint16Array(t)}}const I=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5,1,-.5],[.5,1,-.5],[.5,1,.5],[-.5,1,.5]],te=[[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0],[4,7,6,5],[0,1,2,3]];function L(e,v){const c=e/32*2*Math.PI,t=-1+v/16*2,i=.52*Math.pow(Math.max(2e-5,1-t*t),.36)*(1+.072*Math.sin(3*c+1.6*t)+.047*Math.sin(7*c-2*t)+.046*Math.sin(18*t+2*Math.sin(c)));return[Math.cos(c)*i+.085*t,t*.64+.34,Math.sin(c)*i]}function re(){const e=[];function v(t,i,m,s){const l=t[i],o=t[m],n=t[s],r=o[0]-l[0],a=o[1]-l[1],y=o[2]-l[2],h=n[0]-l[0],d=n[1]-l[1],p=n[2]-l[2],x=a*p-y*d,f=y*h-r*p,b=r*d-a*h,g=1/Math.hypot(x,f,b);for(const _ of[l,o,n])e.push(..._,x*g,f*g,b*g)}for(const[t,i,m,s]of te)v(I,t,i,m),v(I,t,m,s);const c=e.length/6;for(let t=0;t<32;t++)for(let i=0;i<16;i++)for(const[m,s]of[[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){const l=t+m,o=i+s,n=L(l,o),r=L(l+.01,o),a=L(l-.01,o),y=L(l,Math.min(16,o+.01)),h=L(l,Math.max(0,o-.01)),d=r.map((b,g)=>b-a[g]),p=y.map((b,g)=>b-h[g]),x=[p[1]*d[2]-p[2]*d[1],p[2]*d[0]-p[0]*d[2],p[0]*d[1]-p[1]*d[0]],f=Math.hypot(...x)||1;e.push(...n,...x.map(b=>b/f))}return{vertices:new Float32Array(e),boxVertexCount:c,rockVertexCount:e.length/6-c}}const ae=e=>e.toFixed(5),V=P.map(([e,v,c,,t,i,m])=>[e,c+i/2,v,t/2,i/2,m/2]),O=e=>V.map(v=>`vec3f(${v.slice(e,e+3).map(ae)})`).join(","),k=`const BOX_COUNT=${V.length};const centers=array<vec3f,BOX_COUNT>(${O(0)});const extents=array<vec3f,BOX_COUNT>(${O(3)});
fn sdBox(q:vec3f,b:vec3f)->f32{let d=abs(q)-b;return length(max(d,vec3f(0.)))+min(0.,max(d.x,max(d.y,d.z)));}
fn sceneDistance(p:vec3f)->f32{
 var d=1000.;if(f.beds.z>.5){for(var i=0;i<BOX_COUNT;i++){d=min(d,sdBox(p-centers[i],extents[i]));}}
 else if(f.misc.x>.5){d=min(.55*(p.y-bedReef(p.xz)),reefRockDistance(p));}
 return d;}
fn architecturalLight(p:vec3f,n:vec3f,l:vec3f)->vec2f{
 if(max(f.beds.z,f.misc.x)<.5 || any(abs(p.xz)>vec2f(90.))){return vec2f(1.);}
 let start=p+n*.026;var penumbra=1.;var t=.055;
 for(var j=0;j<20;j++){let d=sceneDistance(start+l*t);penumbra=min(penumbra,9.*d/t);t+=clamp(d,.045,12.);if(d<.006||t>68.){break;}}
 var ao=0.;for(var j=1;j<=4;j++){let r=.14*f32(j*j);ao+=max(0.,r-sceneDistance(start+n*r))/(r*f32(j+1));}
 return vec2f(clamp(penumbra,0.,1.),clamp(1.-ao*.66,.32,1.));}
// Exact slab intersection includes vertical risers and the sides of submerged pillars.
fn poolRefract(p:vec3f,ray:vec3f,maxT:f32)->vec4f{var hit=vec4f(0.,1.,0.,maxT);let inv=1./select(ray,vec3f(1e-6),abs(ray)<vec3f(1e-6));
 for(var i=0;i<BOX_COUNT;i++){let t0=(centers[i]-extents[i]-p)*inv;let t1=(centers[i]+extents[i]-p)*inv;
 let a=min(t0,t1);let b=max(t0,t1);let t=max(a.x,max(a.y,a.z));if(t>.0001 && t<hit.w && t<=min(b.x,min(b.y,b.z))){hit=vec4f(-sign(ray)*vec3f(a==vec3f(t)),t);}}
 return hit;}`;function F(e,v,c,t){const i=e.createBuffer({label:v,usage:t,size:c.byteLength+3&-4,mappedAtCreation:!0});return new Uint8Array(i.getMappedRange()).set(new Uint8Array(c.buffer,c.byteOffset,c.byteLength)),i.unmap(),i}async function ie(e,v,c,t,i,m){const s=e.createTexture({label:"Reef ground shadow and AO",size:[384,384],format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),l=s.createView(),o=await e.createComputePipelineAsync({layout:"auto",compute:{entryPoint:"bakeRelief",module:e.createShaderModule({label:"Reef SDF illumination",code:A+B+M+k+`
  @group(0) @binding(1) var outMap:texture_storage_2d<rgba8unorm,write>;
  @compute @workgroup_size(8,8) fn bakeRelief(@builtin(global_invocation_id) id:vec3u){let xz=((vec2f(id.xy)+.5)/384.-.5)*180.;let e=.20;
   let p=vec3f(xz.x,bedReef(xz),xz.y);let normal=normalize(vec3f(bedReef(xz-vec2f(e,0.))-bedReef(xz+vec2f(e,0.)),2.*e,bedReef(xz-vec2f(0.,e))-bedReef(xz+vec2f(0.,e))));
   let vis=architecturalLight(p,normal,select(f.moon.xyz,f.sun.xyz,f.sun.y>0.));textureStore(outMap,id.xy,vec4f(vis,0.,1.));}`})}}),n=e.createBindGroup({layout:o.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:v}},{binding:1,resource:l}]});let r=1/0,a=1/0,y=1/0;const h=e.createBindGroupLayout({label:"Surface frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}}]}),d=e.createBindGroup({label:"Surface frame",layout:h,entries:[{binding:0,resource:{buffer:v}},{binding:1,resource:l}]}),p=e.createPipelineLayout({label:"Surface layout",bindGroupLayouts:[h,m.sampleLayout,i.sampleLayout]}),x=e.createShaderModule({label:"Terrain, white models and water optics",code:A+B+M+j+k+Z+Q+H+$+K}),f=[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]}],b=[{arrayStride:24,attributes:[{shaderLocation:0,offset:0,format:"float32x3"},{shaderLocation:1,offset:12,format:"float32x3"}]},{arrayStride:32,stepMode:"instance",attributes:[{shaderLocation:2,offset:0,format:"float32x4"},{shaderLocation:3,offset:16,format:"float32x4"}]}];async function g(u,w,z,S,U){return e.createRenderPipelineAsync({label:u,layout:p,vertex:{module:x,entryPoint:w,buffers:S},fragment:{module:x,entryPoint:z,targets:[{format:t,blend:U}]},primitive:{topology:"triangle-list",cullMode:"none"},depthStencil:{format:"depth32float",depthWriteEnabled:!U,depthCompare:"greater-equal"}})}const _={color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha"},alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha"}},[W,X,q]=await Promise.all([g("Clipmap seabed","bedVertex","bedFragment",f),g("White models and exposed reef","modelVertex","modelFragment",b),g("Displaced sea, reflected sky and refracted bed","waterVertex","waterFragment",f,_)]),R=ee(40,14),G=re(),E=F(e,"Stitched clipmap vertices",R.vertices,GPUBufferUsage.VERTEX),C=F(e,"Stitched clipmap triangles",R.indices,GPUBufferUsage.INDEX),T=F(e,"White model and reef facets",G.vertices,GPUBufferUsage.VERTEX),N=F(e,"White model and reef placements",new Float32Array([...P,...D].flat()),GPUBufferUsage.VERTEX);return{encode(u,w){if(w[52]<.5)return;const z=w[33]>0?32:36;if(Math.hypot(w[z]-r,w[z+1]-a,w[z+2]-y)<8e-4)return;r=w[z],a=w[z+1],y=w[z+2];const S=u.beginComputePass();S.setPipeline(o),S.setBindGroup(0,n),S.dispatchWorkgroups(48,48),S.end()},draw(u){u.setBindGroup(0,d),u.setBindGroup(1,m.sampleGroup),u.setBindGroup(2,i.sampleGroup),u.setPipeline(W),u.setVertexBuffer(0,E),u.setIndexBuffer(C,"uint16"),u.drawIndexed(R.indices.length),u.setPipeline(X),u.setVertexBuffer(0,T),u.setVertexBuffer(1,N),u.draw(G.boxVertexCount,P.length),u.draw(G.rockVertexCount,D.length,G.boxVertexCount,P.length),u.setPipeline(q),u.setVertexBuffer(0,E),u.drawIndexed(R.indices.length)},destroy(){s.destroy(),E.destroy(),C.destroy(),T.destroy(),N.destroy()}}}export{ie as createSurface};

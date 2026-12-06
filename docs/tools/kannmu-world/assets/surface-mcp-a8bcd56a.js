import{B as N}from"./index-mcp-a8bcd56a.js";import{F as T}from"./shared-dWW6DLpO.js";import{oceanSampling as A}from"./ocean-mcp-a8bcd56a.js";import{S as B}from"./sky-air-BFOiJTpG.js";const D=`
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;

struct SurfaceSea {
  displacement: vec3f,
  slope: vec2f,
  foam: f32,
};
const seaPatch = array<f32, 4>(37.0, 73.0, 151.0, 307.0);
fn surfRotate(p: vec2f, angle: f32) -> vec2f {
  let c = cos(angle); let s = sin(angle);
  return vec2f(c * p.x - s * p.y, s * p.x + c * p.y);
}
fn surfaceSea(p: vec2f, depth: f32, footprint: f32, normals: bool) -> SurfaceSea {
  var result = SurfaceSea(vec3f(0.0), vec2f(0.0), 0.0);
  let movingDepth = max(depth, 0.0);
  let shallow = smoothstep(0.0, 0.8, movingDepth);
  if (shallow == 0.0 || footprint > 46.0) { return result; }
  for (var layer = 0; layer < 4; layer++) {
    let patchLength = seaPatch[layer];
    let resolved = 1.0 - smoothstep(patchLength * 0.012, patchLength * 0.096, footprint);
    if (resolved > 0.0) {
      if (!normals) {
        let d = oceanSampleDisplacement(p, layer);
        result.displacement += d.xyz * resolved;
      } else {
        let n = oceanSampleNormalFoam(p, layer);
        result.slope += n.xy * resolved;
        result.foam = max(result.foam, n.z * resolved);
      }
    }
  }
  result.displacement *= vec3f(shallow * shallow, shallow, shallow * shallow);
  result.slope *= shallow;
  result.foam *= shallow;
  return result;
}
`,I=`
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
  let modelWeight = select(max(w.y, w.z), w.w, origin.w > 1.5);
  let s = smoothstep(0.05, 0.9, modelWeight);
  let xz = origin.xy + surfRotate(p.xz * shape.xz, shape.w) * s;
  let pos = vec3f(xz.x, bed(origin.xy) + (p.y * shape.y + origin.z) * s, xz.y);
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
  let basalt = mix(vec3f(0.061, 0.072, 0.083), vec3f(0.18, 0.16, 0.145), band * 0.55 + grain * 0.45);
  return sand * w.x + vec3f(0.69, 0.70, 0.72) * w.y + salt * w.z + basalt * w.w
    + vec3f(0.11, 0.14, 0.15) * max(0.0, 1.0 - dot(w, vec4f(1.0)));
}
fn surfFar(rgb: vec3f, view: vec3f, distance: f32) -> vec3f {
  // Force the limiting horizon to the same radiance that the sky pass puts
  // behind it, rather than exposing the back edge of the clipmap/far plane.
  let ray = normalize(vec3f(view.x, max(view.y, 0.002), view.z));
  let broad = skySpecular(ray, 0.14);
  let haze = mix(broad, skyRadiance(ray), smoothstep(5400.0, 30000.0, distance) * 0.65);
  let amount = 1.0 - exp(-distance * mix(0.00026, 0.0019, f.moon.w * f.weather.x));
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
fn surfGloss(n: vec3f, v: vec3f, lamp: SurfLight, r: f32, f0: f32) -> vec3f {
  return lamp.sun * surfGGX(n, v, f.sun.xyz, r, f0) + lamp.moon * surfGGX(n, v, f.moon.xyz, r, f0)
    + lamp.flash * surfGGX(n, v, lamp.flashDir, max(r, 0.13), f0);
}
fn surfCaustic(p: vec2f, depth: f32, footprint: f32, lamp: SurfLight) -> vec3f {
  let attenuation = (1.0 - smoothstep(0.20, 0.82, footprint)) * exp(-depth * 0.69);
  if (attenuation < 0.004) { return vec3f(0.0); }
  // Project sunlight to the refracted seabed, then accumulate narrow ray-fold
  // bands in three directions. Their bandwidth broadens with pixel footprint.
  let sun = refract(-f.sun.xyz, vec3f(0., 1., 0.), 0.75019);
  let q = p + sun.xz * depth / min(-0.2, sun.y);
  let t = f.eye.w;
  let a = dot(q, vec2f(6.6, 2.4)); let b = dot(q, vec2f(-2.2, 6.1));
  let wave = sin(a + 1.15 * sin(b * 0.61 + t * 1.38) + t * 0.91)
    + sin(b - 1.34 * cos(a * 0.52 - t * 1.12) - t * 0.59) + 0.50 * cos(0.65 * (a + b) + t * 1.03);
  let ridge = 1.0 - smoothstep(0.011 + 0.12 * footprint, 0.18 + 0.32 * footprint, abs(wave - 0.38));
  return (lamp.sun * max(0.0, f.sun.y) + lamp.flash * 0.23) * ridge * attenuation * 0.24;
}

@fragment fn bedFragment(input: SurfacePoint) -> @location(0) vec4f {
  let p = input.world;
  let dx = dpdx(p); let dy = dpdy(p);
  let geoN = normalize(cross(dy, dx));
  let n = select(-geoN, geoN, geoN.y >= 0.0);
  let footprint = max(length(dx.xz), length(dy.xz));
  let delta = f.eye.xyz - p;
  let distance = length(delta); let v = delta / max(0.001, distance);
  let w = surfGroundWeight(); let lamp = surfLight(p);
  let color = surfaceAlbedo(p.xz, p.y, footprint, w);
  let seaLevel = f.misc.y;
  let runup = 0.35 + 0.57 * w.x + 0.19 * clamp(f.weather.w, 0.0, 2.0);
  let wet = max((1.0 - smoothstep(seaLevel - 0.03, seaLevel + runup, p.y)) * (1.0 - 0.8 * w.y), f.weather.z * 0.65);
  let smoothness = mix(0.64, mix(0.22, 0.11, w.x + w.z), wet);
  let wi = surfFresnel(dot(n, v), 0.025) * wet;
  let reflection = skySpecular(reflect(-v, n), smoothness);
  var rad = color * surfLambert(n, lamp) * mix(1.0, 0.66, wet) * (1.0 - wi)
    + reflection * wi + surfGloss(n, v, lamp, smoothness, 0.026) * (0.25 + 0.75 * wet);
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
  let stone = mix(vec3f(0.078, 0.092, 0.103), vec3f(0.185, 0.164, 0.143),
    0.62 * surfNoise(p.xz * 1.81 + vec2f(p.y)) + 0.38 * (0.5 + 0.5 * sin(p.y * 7.0 + p.x * 0.18)));
  let white = select(vec3f(0.78, 0.80, 0.83), vec3f(0.64, 0.66, 0.70), input.kind > 0.5);
  let color = select(white, stone, dark);
  let wet = 1.0 - smoothstep(f.misc.y, f.misc.y + 0.9, p.y);
  let ground = bed(p.xz);
  let contact = 0.68 + 0.32 * smoothstep(0., 1.5, p.y - ground);
  let rad = color * surfLambert(n, lamp) * contact * mix(1., 0.62, wet)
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
  let fresnel = select(1.0, surfFresnel(nv, 0.02037), dot(refracted, refracted) > 0.0);
  let wind = length(f.wind.xy);
  let r = clamp(0.058 + wind * 0.0095 + f.weather.z * 0.052 + 0.095 * smoothstep(0.34, 3.2, footprint), 0.035, 0.39);
  let direct = surfGloss(n, v, lamp, r, 0.02037);
  let env = skySpecular(normalize(vec3f(reflDir.x, abs(reflDir.y) + 0.001, reflDir.z)), r);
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
    let beam = exp(-SURF_EXTINCTION * (len + d / max(0.20, f.sun.y)));
    let albedo = surfaceAlbedo(refractPoint, floorY, footprint * (1.0 + 0.10 * len), w);
    let floorLight = surfLambert(vec3f(0.0, 1.0, 0.0), lamp) + surfCaustic(refractPoint, d, footprint, lamp);
    let floorColor = albedo * floorLight * beam + scatter * (1.0 - exp(-SURF_EXTINCTION * len));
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
  let breaking = (shallow * shear + swash * 0.31) * (w.x + w.w) * smoothstep(0.36, 0.66, noise);
  let bubbles = clamp(max(breaking, waves.foam * (0.77 + 0.23 * noise)), 0.0, 0.93);
  let foam = surfLambert(n, lamp) * vec3f(0.72, 0.81, 0.83) * (0.72 + 0.25 * noise);
  let lit = mix(transmission * (1.0 - fresnel) + env * fresnel + direct, foam, bubbles);
  let air = mix(lit, surfFar(lit, -v, distance), select(0.0, 1.0, distance > 85.0));
  return vec4f(displayRGB(air), smoothstep(-aa, aa * 1.6, depth));
}
`,k=`
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;
`,M=`@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;

`,V=D.replace(M,"");function O(o,v){const u=[],a=[],l=new Map,m=o/2,n=o/4;function i(f,e){const t=`${f},${e}`,r=l.get(t);if(r!==void 0)return r;const y=u.length/2;return u.push(f,e),l.set(t,y),y}for(let f=0;f<v;f+=1){const e=2**f;for(let t=-m;t<m;t+=1)for(let r=-m;r<m;r+=1){if(f>0&&r>=-n&&r<n&&t>=-n&&t<n)continue;const p=i(r*e,t*e),h=i((r+1)*e,t*e),d=i((r+1)*e,(t+1)*e),x=i(r*e,(t+1)*e);if(f>0&&t===n&&r>=-n&&r<n){const s=i((r+.5)*e,t*e);a.push(p,s,x,s,d,x,s,h,d)}else if(f>0&&r===-n-1&&t>=-n&&t<n){const s=i((r+1)*e,(t+.5)*e);a.push(p,h,s,p,s,x,s,d,x)}else if(f>0&&t===-n-1&&r>=-n&&r<n){const s=i((r+.5)*e,(t+1)*e);a.push(p,h,s,h,d,s,p,s,x)}else if(f>0&&r===n&&t>=-n&&t<n){const s=i(r*e,(t+.5)*e);a.push(p,h,s,h,d,s,s,d,x)}else a.push(p,h,d,p,d,x)}}return{vertices:new Float32Array(u),indices:new Uint16Array(a)}}const E=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5,1,-.5],[.5,1,-.5],[.5,1,.5],[-.5,1,.5]],X=[[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0],[4,7,6,5],[0,1,2,3]],z=[[-.49,-.2,-.28],[.06,-.32,-.51],[.52,-.13,-.12],[.42,-.27,.39],[-.32,-.12,.52],[-.36,.47,-.21],[.12,.59,-.36],[.39,.22,.04],[.14,.44,.36],[-.28,.3,.39],[-.1,.91,-.04]];function W(){const o=[];function v(a,l,m,n){const i=a[l],f=a[m],e=a[n],t=f[0]-i[0],r=f[1]-i[1],y=f[2]-i[2],p=e[0]-i[0],h=e[1]-i[1],d=e[2]-i[2],x=r*d-y*h,s=y*p-t*d,g=t*h-r*p,w=1/Math.hypot(x,s,g);for(const b of[i,f,e])o.push(...b,x*w,s*w,g*w)}for(const[a,l,m,n]of X)v(E,a,l,m),v(E,a,m,n);const u=o.length/6;for(let a=0;a<5;a+=1){const l=(a+1)%5;v(z,a,a+5,l+5),v(z,a,l+5,l),v(z,a+5,10,l+5)}return{vertices:new Float32Array(o),boxVertexCount:u,rockVertexCount:o.length/6-u}}const L=[[-21.4,-11.2,-.15,0,1.7,4.1,40,0],[21.5,-12,-.15,0,1.8,1.32,38.5,0],[-13,-33.5,-.2,0,16,2.64,1.35,0],[12.9,-33.5,-.2,0,16,2.7,1.35,0],[-21.1,-20,3.78,0,7.6,.4,18.9,0],[-17.8,-27.6,-.13,0,.7,4.06,.7,0],[-17.8,-12.4,-.13,0,.7,4.06,.7,0],[26.3,-11.8,-.1,0,6.6,3.45,11.5,0],[24.5,-14.1,3.32,0,12.3,.6,13.5,0],[-8,9,-.08,1,16,.3,1.8,0],[-8,7.5,-.08,1,16,.22,1.2,0],[-8,6.3,-.08,1,16,.17,1.2,0],[-8,5.2,-.08,1,16,.12,1,0],[8.6,10.1,-.16,0,10.8,1.2,1.1,0],[16.4,5,-.64,1,1.9,.94,9.2,0]],P=[[-24,-23,-1.04,2,10.2,5.9,7.2,.4],[-30.3,-26,-.3,2,6.5,5,5.3,-.8],[-34,-38,-1.7,2,7.5,5.6,9.2,.7],[-21,-32,-1.6,2,6.7,4.5,8.2,-.18],[24,-43,-1.6,2,11,6.5,10.5,-.4],[28.2,-49,-.32,2,9.1,3.85,7.2,.42],[36,-60,-.88,2,9.2,5.4,9.1,-.9],[39,-56.2,-1.1,2,5.6,5.1,7.7,.72],[-8.7,-5.8,-.75,2,5.7,2.9,4.7,-.49],[10,-13.6,-1.25,2,5.2,3.8,4.8,.2],[14.2,-17.5,-1.3,2,4.9,3.4,5,-.9],[-13,-19.9,-1.14,2,5.7,2.65,4.8,.7],[18,-34.5,-.45,2,5.7,3.8,4.9,.7],[9.5,-27.2,-1.05,2,3.4,2.8,4.45,.3]];function S(o,v,u,a){const l=o.createBuffer({label:v,usage:a,size:u.byteLength+3&-4,mappedAtCreation:!0});return new Uint8Array(l.getMappedRange()).set(new Uint8Array(u.buffer,u.byteOffset,u.byteLength)),l.unmap(),l}async function K(o,v,u,a,l,m){const n=o.createBindGroupLayout({label:"Surface frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}}]}),i=o.createBindGroup({label:"Surface frame",layout:n,entries:[{binding:0,resource:{buffer:v}}]}),f=o.createPipelineLayout({label:"Surface layout",bindGroupLayouts:[n,m.sampleLayout,l.sampleLayout]}),e=o.createShaderModule({label:"Terrain, white models and water optics",code:T+N+k+V+A+B+I}),t=[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]}],r=[{arrayStride:24,attributes:[{shaderLocation:0,offset:0,format:"float32x3"},{shaderLocation:1,offset:12,format:"float32x3"}]},{arrayStride:32,stepMode:"instance",attributes:[{shaderLocation:2,offset:0,format:"float32x4"},{shaderLocation:3,offset:16,format:"float32x4"}]}];async function y(c,C,_,U,R){return o.createRenderPipelineAsync({label:c,layout:f,vertex:{module:e,entryPoint:C,buffers:U},fragment:{module:e,entryPoint:_,targets:[{format:a,blend:R}]},primitive:{topology:"triangle-list",cullMode:"none"},depthStencil:{format:"depth24plus",depthWriteEnabled:!R,depthCompare:"less-equal"}})}const p={color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha"},alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha"}},[h,d,x]=await Promise.all([y("Clipmap seabed","bedVertex","bedFragment",t),y("White models and exposed reef","modelVertex","modelFragment",r),y("Displaced sea, reflected sky and refracted bed","waterVertex","waterFragment",t,p)]),s=O(40,14),g=W(),w=S(o,"Stitched clipmap vertices",s.vertices,GPUBufferUsage.VERTEX),b=S(o,"Stitched clipmap triangles",s.indices,GPUBufferUsage.INDEX),F=S(o,"White model and reef facets",g.vertices,GPUBufferUsage.VERTEX),G=S(o,"White model and reef placements",new Float32Array([...L,...P].flat()),GPUBufferUsage.VERTEX);return{draw(c){c.setBindGroup(0,i),c.setBindGroup(1,m.sampleGroup),c.setBindGroup(2,l.sampleGroup),c.setPipeline(h),c.setVertexBuffer(0,w),c.setIndexBuffer(b,"uint16"),c.drawIndexed(s.indices.length),c.setPipeline(d),c.setVertexBuffer(0,F),c.setVertexBuffer(1,G),c.draw(g.boxVertexCount,L.length),c.draw(g.rockVertexCount,P.length,g.boxVertexCount,L.length),c.setPipeline(x),c.setVertexBuffer(0,w),c.drawIndexed(s.indices.length)},destroy(){w.destroy(),b.destroy(),F.destroy(),G.destroy()}}}export{K as createSurface};

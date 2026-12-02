// Positions are in metres relative to the camera's current 32 m chunk. All
// previous-frame origins, including probe grids, use this same coordinate space.
struct Camera {
  eyeNear: vec4f,
  rightTanX: vec4f,
  upTanY: vec4f,
  forwardFar: vec4f,
};
struct Frame {
  camera: Camera,
  previous: Camera,
  grid: vec4f,       // absolute chunk residues modulo 9, time seconds
  tick: vec4f,       // frame number, screen history valid, probe history valid, reserved
  probes: array<vec4f, 3>,     // local position of first probe, spacing
  oldProbes: array<vec4f, 3>,
  haze: vec4f,      // fog range (metres), sky exposure in [0,1]
};
@group(0) @binding(0) var<uniform> u: Frame;
@group(0) @binding(1) var tiles: texture_3d<u32>;
@group(0) @binding(2) var field: texture_3d<f32>;
@group(0) @binding(3) var fieldSampler: sampler;
@group(0) @binding(4) var<storage, read> materials: array<u32>;

const SUN = normalize(vec3f(0.52,0.81,0.28));
const SUN_RADIANCE = 2.25;
const PI = 3.14159265;
const PLASTER_ALBEDO = 0.84;
fn hash32(input: u32) -> u32 {
  var x = input ^ (input >> 16u);
  x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu;
  return x ^ (x >> 16u);
}
fn random(x: u32) -> f32 { return f32(hash32(x) >> 8u) / 16777216.0; }
fn safeUnit(v: vec3f, fallback: vec3f) -> vec3f {
  return select(fallback, v * inverseSqrt(max(1e-12, dot(v,v))), dot(v,v) > 1e-10);
}
fn tangent(n: vec3f) -> vec3f {
  return normalize(cross(select(vec3f(0,1,0), vec3f(1,0,0), abs(n.y) > 0.9), n));
}
fn sky(dir: vec3f) -> f32 {
  return mix(0.64, 0.91, smoothstep(-0.15, 0.8, dir.y));
}
fn sunSample(seed: u32) -> vec3f {
  let a = 2.0 * PI * random(seed);
  let r = 0.009 * sqrt(random(seed + 47u));
  let t = tangent(SUN);
  return normalize(SUN + r*(cos(a)*t + sin(a)*cross(SUN,t)));
}
fn tileAt(cell: vec3i) -> u32 {
  let chunk = cell >> vec3u(3u);
  if (any(abs(chunk) > vec3i(4))) { return 0u; }
  let c = (chunk + vec3i(u.grid.xyz) + 9) % 9;
  let q = c*8 + (cell & vec3i(7));
  // Texture axes X,Z,Y match the unmodified worker payload's row order.
  return textureLoad(tiles, q.xzy, 0).x;
}
fn canonical(p: vec3f, code: u32) -> vec3f {
  switch ((code >> 8u) & 3u) {
    case 1u: { return vec3f(p.z,p.y,4.0-p.x); }
    case 2u: { return vec3f(4.0-p.x,p.y,4.0-p.z); }
    case 3u: { return vec3f(4.0-p.z,p.y,p.x); }
    default: { return p; }
  }
}
fn distanceLocal(p: vec3f, code: u32) -> f32 {
  let id = (code & 255u)-1u;
  let brick = vec3u(id%8u, (id/8u)%4u, id/32u);
  // Samples sit at voxel centres. Clamp within this brick before filtering so
  // no tap can bleed through a face into a different canonical module.
  let q = vec3f(brick*32u) + clamp(canonical(p,code)*8.0, vec3f(0.5), vec3f(31.5));
  return textureSampleLevel(field,fieldSampler,q/vec3f(textureDimensions(field)),0.0).x;
}
struct Hit { t: f32, code: u32, local: vec3f, clearance: f32 };
// Canal SDFs include water, bed and banks. Remove only the authored liquid
// footprint on optical paths, keeping the opaque floor at local y=.16 m.
fn opticalDistance(local: vec3f, code: u32, role: u32, d: f32) -> f32 {
  if ((role & 255u)!=1u) { return d; }
  let p=canonical(local,code); let q=p.xz-2.;
  let strip=1.04-abs(q); var inside=min(strip.x,strip.y); let ports=role>>8u;
  if ((ports&1u)!=0u) { inside=max(inside,min(strip.x,-q.y)); }
  if ((ports&2u)!=0u) { inside=max(inside,min(strip.y, q.x)); }
  if ((ports&4u)!=0u) { inside=max(inside,min(strip.x, q.y)); }
  if ((ports&8u)!=0u) { inside=max(inside,min(strip.y,-q.x)); }
  return max(d,min(inside,p.y-.16));
}
fn march(start: vec3f, direction: vec3f, limit: f32, optical: bool) -> Hit {
  let dir = safeUnit(direction, vec3f(0,1,0));
  let signs = select(vec3i(-1),vec3i(1),dir >= vec3f(0));
  let inv = vec3f(signs) / max(abs(dir),vec3f(1e-9));
  let stride = 4.0*abs(inv);
  var cell = vec3i(floor(start*0.25));
  var plane = (4.0*vec3f(cell+max(signs,vec3i(0)))-start)*inv;
  var entry = 0.0;
  var clearance = 1.0;
  for (var step=0u; step<96u && entry<limit; step++) {
    let exitT = min(min(plane.x,plane.y),plane.z);
    let code = tileAt(cell);
    if ((code & 255u)>1u) {
      let localStart = start - 4.0*vec3f(cell);
      var role=0u;
      if (optical) { role=materials[(code&255u)-1u]; }
      var t = entry + 0.001;
      for (var j=0u; j<80u && t<min(exitT,limit); j++) {
        let local = localStart+dir*t;
        var d = distanceLocal(local,code);
        if (optical) { d=opticalDistance(local,code,role,d); }
        clearance = min(clearance, d/max(0.10,t));
        if (d<0.035) { return Hit(t,code,local,0.0); }
        t += max(0.026,0.83*d);
      }
    }
    // Ties advance all crossed faces, including rays leaving an exact corner.
    let crossFace = plane <= vec3f(exitT+0.00001);
    cell += select(vec3i(0), signs, crossFace);
    plane += select(vec3f(0),stride,crossFace);
    entry = exitT;
  }
  return Hit(limit,0u,vec3f(0),clearance);
}
fn trace(start: vec3f,direction: vec3f,limit: f32) -> Hit { return march(start,direction,limit,false); }
// Four normal-offset samples estimate how much of a growing hemisphere is
// occupied. A neighbouring cell is looked up for each tap, including at seams.
fn contactVisibility(p: vec3f, n: vec3f) -> f32 {
  var sum=0.; var scale=0.16;
  for (var i=0u;i<4u;i++) {
    let q=p+n*scale; let cell=vec3i(floor(q*0.25)); let code=tileAt(cell);
    if ((code&255u)>1u) {
      let d=distanceLocal(q-4.*vec3f(cell),code);
      sum+=clamp((scale-d-0.045)/scale,0.,1.);
    }
    scale*=1.81;
  }
  return clamp(1.-0.18*sum,0.28,1.);
}
fn hitNormal(h: Hit, ray: vec3f) -> vec3f {
  let e = vec3f(0.07,0,0);
  let g = vec3f(distanceLocal(h.local+e.xyz,h.code)-distanceLocal(h.local-e.xyz,h.code),
    distanceLocal(h.local+e.yxz,h.code)-distanceLocal(h.local-e.yxz,h.code),
    distanceLocal(h.local+e.yzx,h.code)-distanceLocal(h.local-e.yzx,h.code));
  // Clamped SDF gradients vanish on some full cell faces.
  return safeUnit(g,-ray);
}
fn emission(h: Hit, n: vec3f) -> f32 {
  if (materials[(h.code & 255u)-1u]!=4u || n.y > -0.4) { return 0.0; }
  let p = abs(canonical(h.local,h.code)-vec3f(2,3.54,2));
  return select(0.0,2.0,all(p<vec3f(0.45,0.16,0.15)));
}
fn beam(p: vec3f,n: vec3f,seed: u32) -> f32 {
  let l = sunSample(seed);
  let cosine = max(0.0,dot(n,l));
  if (cosine<0.001) { return 0.0; }
  let h = trace(p + n*0.135 + l*0.025,l,96.0);
  let penumbra = smoothstep(0.0,0.014,h.clearance);
  return select(0.0, SUN_RADIANCE*cosine*penumbra, h.code==0u);
}

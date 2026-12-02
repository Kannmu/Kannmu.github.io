export const ddgiCompute = /* wgsl */`
struct Params {
  origin: vec3f, reach: f32,
  spacing: vec3f, rays: u32,
  dims: vec3u, frame: u32,
  start: u32, nodeCount: u32, clipToDistrict: u32, pad: u32,
};
struct Node { low: vec3f, escape: u32, high: vec3f, leaf: u32 };
struct Triangle { a: vec4f, e1: vec4f, e2: vec4f };
struct Face { irradiance: vec4f, moments: vec4f };
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var<storage, read> nodes: array<Node>;
@group(0) @binding(2) var<storage, read> triangles: array<Triangle>;
@group(0) @binding(3) var<storage, read> history: array<Face>;
@group(0) @binding(4) var<storage, read_write> next: array<Face>;
var<workgroup> samples: array<vec4f, 64>; // radiance + hit distance
var<workgroup> dirs: array<vec3f, 64>;

fn dominantFace(n: vec3f) -> u32 {
  let a = abs(n);
  let k = select(select(2u, 1u, a.y >= a.z), 0u, a.x >= max(a.y, a.z));
  return k * 2u + select(1u, 0u, n[k] >= 0.);
}
fn trace(o: vec3f, dir: vec3f) -> vec4f {
  var distance = p.reach;
  var hit = 0xffffffffu;
  let inv = select(vec3f(-1.), vec3f(1.), dir >= vec3f(0.)) / max(abs(dir), vec3f(1e-8));
  var i = 0u;
  while (i < p.nodeCount) {
    let node = nodes[i];
    let l = (node.low - o) * inv;
    let h = (node.high - o) * inv;
    let near = min(l, h);
    let far = max(l, h);
    if (max(0., max(near.x, max(near.y, near.z))) > min(distance, min(far.x, min(far.y, far.z)))) {
      i = node.escape; continue;
    }
    i++;
    if (node.leaf == 0xffffffffu) { continue; }
    let first = node.leaf & 0x00ffffffu;
    let last = first + (node.leaf >> 24u);
    for (var j = first; j <= last; j++) {
      let t = triangles[j];
      let hvec = cross(dir, t.e2.xyz);
      let det = dot(t.e1.xyz, hvec);
      if (abs(det) < 1e-7) { continue; }
      let s = o - t.a.xyz;
      let u = dot(s, hvec) / det;
      let q = cross(s, t.e1.xyz);
      let v = dot(dir, q) / det;
      let d = dot(t.e2.xyz, q) / det;
      if (u >= 0. && v >= 0. && u + v <= 1. && d > .012 && d < distance) {
        distance = d; hit = j;
      }
    }
  }
  if (hit == 0xffffffffu) {
    return vec4f(mix(vec3f(.012,.009,.009), vec3f(.038,.045,.066), dir.y * .5 + .5), distance);
  }
  let t = triangles[hit];
  var outgoing = vec3f(t.a.w, t.e1.w, t.e2.w);
  if (p.frame != 0u && max(outgoing.x, max(outgoing.y, outgoing.z)) < .07) {
    // Reuse only the previous completed sweep; never sample a partially updated neighbor.
    let normal = faceForward(normalize(cross(t.e1.xyz, t.e2.xyz)), dir, cross(t.e1.xyz, t.e2.xyz));
    let cell = round((o + dir * distance + normal * .12 - p.origin) / p.spacing);
    if (all(cell >= vec3f(0.)) && all(cell < vec3f(p.dims))) {
      let g = vec3u(cell);
      let probe = g.x + p.dims.x * (g.y + p.dims.y * g.z);
      outgoing += vec3f(.22, .17, .14) * history[probe * 6u + dominantFace(normal)].irradiance.rgb;
    }
  }
  return vec4f(outgoing, distance);
}

@compute @workgroup_size(64)
fn updateProbe(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32) {
  let probe = p.start + group.x;
  let cell = vec3u(probe % p.dims.x, (probe / p.dims.x) % p.dims.y, probe / (p.dims.x * p.dims.y));
  if (lane < p.rays) {
    // Rotated spherical Fibonacci set: one ray/lane, a different orientation per probe/sweep.
    let r = f32(lane);
    let z = 1. - 2. * (r + .5) / f32(p.rays);
    let phi = 6.2831853 * fract(r * .618033989 + f32(probe % 997u) * .38197 + f32(p.frame % 1021u) * .7548777);
    let ring = sqrt(max(0., 1. - z * z));
    let tilt = 6.2831853 * fract(f32(p.frame % 1019u) * .56984 + f32(probe % 991u) * .26544);
    let x = cos(phi) * ring;
    let dir = vec3f(x * cos(tilt) - z * sin(tilt), x * sin(tilt) + z * cos(tilt), sin(phi) * ring);
    dirs[lane] = dir;
    samples[lane] = trace(p.origin + vec3f(cell) * p.spacing, dir);
  }
  workgroupBarrier();
  if (lane >= 6u) { return; }
  let axis = lane / 2u;
  let sign = select(1., -1., (lane & 1u) != 0u);
  var light = vec3f(0.);
  var lightWeight = 0.;
  var possibleWeight = 0.;
  var moments = vec2f(0.);
  var depthWeight = 0.;
  for (var j = 0u; j < p.rays; j++) {
    let cosine = max(0., dirs[j][axis] * sign);
    let s = samples[j];
    possibleWeight += cosine;
    if (p.clipToDistrict != 0u) {
      // Only trust the ray up to the exit from the known triangle scene.
      // A missed lamp/wall in a streamed neighbor is not a trusted sky hit.
      let local = (vec3f(cell)+.5)*p.spacing;
      let edge = select(local,vec3f(p.dims)*p.spacing-local,dirs[j]>vec3f(0.));
      let t = edge/max(abs(dirs[j]),vec3f(.000001));
      if(s.w>min(t.x,min(t.y,t.z))+.01) {continue;}
    }
    light += s.rgb * cosine; lightWeight += cosine;
    // A narrower depth lobe preserves the occlusion of nearby walls.
    let w = pow(cosine, 16.);
    moments += vec2f(s.w, s.w * s.w) * w; depthWeight += w;
  }
  let prev = history[probe * 6u + lane];
  let weight = 1. / f32(min(p.frame + 1u, 10u));
  let irradiance = mix(prev.irradiance.rgb, light / max(lightWeight, .00001), weight);
  let depth = mix(prev.moments.xy, moments / max(depthWeight, .00001), weight);
  let confidence=mix(prev.irradiance.w,lightWeight/max(possibleWeight,.00001),weight);
  next[probe * 6u + lane] = Face(vec4f(irradiance, confidence), vec4f(depth, 0., 1.));
}`;

import{B as be}from"./index-mcp-a8bcd56a.js";import{a as Y,F as k}from"./shared-dWW6DLpO.js";const xe=[{length:37,rotation:0,choppiness:1.25,wind:1},{length:73,rotation:.41,choppiness:.92,wind:.72},{length:151,rotation:-.73,choppiness:.58,wind:.46},{length:307,rotation:1.17,choppiness:.32,wind:.28}],ve=xe.length,he=`
fn oceanCascadeUv(worldXZ: vec2f, cascade: i32) -> vec2f {
  let lengths = array<f32, 4>(37.0, 73.0, 151.0, 307.0);
  let rotations = array<f32, 4>(0.0, 0.41, -0.73, 1.17);
  let a = rotations[clamp(cascade, 0, 3)];
  let c = cos(a);
  let s = sin(a);
  let q = vec2f(c * worldXZ.x - s * worldXZ.y, s * worldXZ.x + c * worldXZ.y);
  return fract(q / lengths[clamp(cascade, 0, 3)] + vec2f(0.5));
}

fn oceanSampleDisplacement(worldXZ: vec2f, cascade: i32) -> vec4f {
  return textureSampleLevel(dispMap, seaSampler, oceanCascadeUv(worldXZ, cascade), cascade, 0.0);
}

fn oceanSampleNormalFoam(worldXZ: vec2f, cascade: i32) -> vec4f {
  return textureSampleLevel(normMap, seaSampler, oceanCascadeUv(worldXZ, cascade), cascade, 0.0);
}

fn oceanDisplacement(worldXZ: vec2f) -> vec3f {
  var d = vec3f(0.0);
  d += oceanSampleDisplacement(worldXZ, 0).xyz;
  d += oceanSampleDisplacement(worldXZ, 1).xyz;
  d += oceanSampleDisplacement(worldXZ, 2).xyz;
  d += oceanSampleDisplacement(worldXZ, 3).xyz;
  return d;
}

fn oceanNormal(worldXZ: vec2f) -> vec3f {
  var n = vec3f(0.0, 1.0, 0.0);
  let a = oceanSampleNormalFoam(worldXZ, 0);
  let b = oceanSampleNormalFoam(worldXZ, 1);
  let c = oceanSampleNormalFoam(worldXZ, 2);
  let d = oceanSampleNormalFoam(worldXZ, 3);
  n += vec3f(-a.x - b.x - c.x - d.x, 0.0, -a.y - b.y - c.y - d.y);
  return normalize(n * 0.25);
}

fn oceanFoam(worldXZ: vec2f) -> f32 {
  return max(max(oceanSampleNormalFoam(worldXZ, 0).z, oceanSampleNormalFoam(worldXZ, 1).z),
    max(oceanSampleNormalFoam(worldXZ, 2).z, oceanSampleNormalFoam(worldXZ, 3).z));
}

fn oceanWater(worldXZ: vec2f, seaLevel: f32) -> vec3f {
  let d = oceanDisplacement(worldXZ);
  return vec3f(worldXZ.x + d.x, seaLevel + d.y, worldXZ.y + d.z);
}

fn oceanSlope(worldXZ: vec2f, cascade: i32) -> vec2f {
  let e = 0.35 / array<f32, 4>(37.0, 73.0, 151.0, 307.0)[clamp(cascade, 0, 3)];
  let a = oceanSampleDisplacement(worldXZ + vec2f(e, 0.0), cascade).y;
  let b = oceanSampleDisplacement(worldXZ - vec2f(e, 0.0), cascade).y;
  let c = oceanSampleDisplacement(worldXZ + vec2f(0.0, e), cascade).y;
  let d = oceanSampleDisplacement(worldXZ - vec2f(0.0, e), cascade).y;
  return vec2f(a - b, c - d) / max(2.0 * e, 1e-4);
}
`,Me=he,we=`${k}
struct H0 { v: array<vec2f>, };
@group(1) @binding(0) var<storage, read_write> h0: H0;
const N: u32 = __N__;
const PI: f32 = 3.14159265359;
const G: f32 = 9.81;

fn hash2(p: vec2u, c: u32) -> vec2f {
  let q = vec2f(p) + vec2f(f32(c) * 17.17 + 0.13, f32(c) * 31.31 + 0.71);
  let a = fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453);
  let b = fract(sin(dot(q, vec2f(269.5, 183.3))) * 43758.5453);
  let r = sqrt(max(-2.0 * log(max(a, 1e-7)), 0.0));
  return vec2f(r * cos(6.2831853 * b), r * sin(6.2831853 * b));
}

fn jonswap(k: f32, angle: f32, cascade: u32) -> f32 {
  let windSpeed = array<f32, 4>(18.0, 18.0, 18.0, 18.0)[cascade];
  let windDir = array<f32, 4>(0.0, 0.41, -0.73, 1.17)[cascade];
  let kw = max(k * windSpeed * windSpeed / G, 1e-5);
  let peak = 3.3;
  let sigma = select(0.09, 0.07, kw > 1.0);
  let r = exp(-pow((sqrt(kw) - 1.0) / (sigma * 1.41421356), 2.0));
  let directional = pow(max(cos(angle - windDir), 0.0), 2.0);
  let phillips = 0.0081 * exp(-1.0 / (kw * kw)) / max(k * k * k * k, 1e-7);
  let spread = 0.35 + 0.65 * directional;
  let tma = tanh(k * array<f32, 4>(6.0, 12.0, 24.0, 48.0)[cascade]);
  return max(phillips * (1.0 + (peak - 1.0) * r) * spread * tma * tma, 0.0);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= N || gid.y >= N || gid.z >= 4u) { return; }
  let cascade = gid.z;
  let negX = (N - gid.x) % N;
  let negY = (N - gid.y) % N;
  let here = gid.z * N * N + gid.y * N + gid.x;
  let there = gid.z * N * N + negY * N + negX;
  let canonical = min(here, there);
  let q = vec2u(canonical % N, (canonical / N) % N);
  let lengths = array<f32, 4>(37.0, 73.0, 151.0, 307.0);
  let rotations = array<f32, 4>(0.0, 0.41, -0.73, 1.17);
  let a = rotations[cascade];
  let c = cos(a);
  let s = sin(a);
  let k0 = 6.2831853 * vec2f(select(f32(q.x), f32(q.x) - f32(N), q.x > N / 2u), select(f32(q.y), f32(q.y) - f32(N), q.y > N / 2u)) / lengths[cascade];
  let k = vec2f(c * k0.x - s * k0.y, s * k0.x + c * k0.y);
  let kmag = max(length(k), 1e-5);
  let amp = sqrt(max(jonswap(kmag, atan2(k.y, k.x), cascade), 0.0) * 0.5);
  let r = hash2(q, cascade);
  let h = r * amp;
  let pairValue = select(h, vec2f(h.x, -h.y), there > here);
  let value = select(pairValue, vec2f(h.x, 0.0), there == here);
  h0.v[here] = value;
}
`,Se=`${k}
struct H0 { v: array<vec2f>, };
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> h0: H0;
@group(1) @binding(1) var<storage, read_write> spectrum: Spectrum;
const N: u32 = __N__;
const PI2: f32 = 6.28318530718;
const G: f32 = 9.81;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= N || gid.y >= N || gid.z >= 4u) { return; }
  let c = gid.z;
  let index = c * N * N + gid.y * N + gid.x;
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  let sx = select(f32(gid.x), f32(gid.x) - f32(N), gid.x > N / 2u);
  let sy = select(f32(gid.y), f32(gid.y) - f32(N), gid.y > N / 2u);
  let lengths = array<f32, 4>(37.0, 73.0, 151.0, 307.0);
  let rotations = array<f32, 4>(0.0, 0.41, -0.73, 1.17);
  let a = rotations[c];
  let cs = cos(a);
  let sn = sin(a);
  let kk = PI2 * vec2f(sx, sy) / lengths[c];
  let k = vec2f(cs * kk.x - sn * kk.y, sn * kk.x + cs * kk.y);
  let kmag = max(length(k), 1e-5);
  let omega = sqrt(G * kmag * tanh(kmag * array<f32, 4>(6.0, 12.0, 24.0, 48.0)[c]));
  let h = h0.v[index];
  let neg = h0.v[c * N * N + ((N - gid.y) % N) * N + ((N - gid.x) % N)];
  let phase = omega * f.eye.w;
  let ep = vec2f(cos(phase), sin(phase));
  let em = vec2f(cos(phase), -sin(phase));
  let ht = vec2f(h.x * ep.x - h.y * ep.y, h.x * ep.y + h.y * ep.x) +
    vec2f(neg.x * em.x + neg.y * em.y, neg.y * em.x - neg.x * em.y);
  spectrum.v[index] = vec4f(ht, 0.0, 0.0);
}
`,Pe=`
struct Spectrum { v: array<vec4f>, };
@group(0) @binding(0) var<storage, read> source: Spectrum;
@group(0) @binding(1) var<storage, read_write> outputSpectrum: Spectrum;
struct Params { n: u32, logN: u32, pad0: u32, pad1: u32, };
@group(0) @binding(2) var<uniform> p: Params;

fn reverseBits(x: u32, bits: u32) -> u32 {
  var v = x;
  var r = 0u;
  for (var i = 0u; i < bits; i++) { r = (r << 1u) | (v & 1u); v = v >> 1u; }
  return r;
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let cells = p.n * p.n * 4u;
  if (gid.x >= cells) { return; }
  let per = p.n * p.n;
  let c = gid.x / per;
  let q = gid.x % per;
  let x = q % p.n;
  let y = q / p.n;
  let sx = reverseBits(x, p.logN);
  let sy = reverseBits(y, p.logN);
  outputSpectrum.v[c * per + sy * p.n + sx] = source.v[gid.x];
}
`,Ge=`
struct Spectrum { v: array<vec4f>, };
@group(0) @binding(0) var<storage, read> source: Spectrum;
@group(0) @binding(1) var<storage, read_write> outputSpectrum: Spectrum;
struct Params { n: u32, stage: u32, dimension: u32, inverse: u32, };
@group(0) @binding(2) var<uniform> p: Params;
const PI2: f32 = 6.28318530718;

fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn butterfly(a: vec4f, b: vec4f, tw: vec2f) -> vec4f {
  let x = cmul(b.xy, tw);
  let z = cmul(b.zw, tw);
  return vec4f(a.x + x.x, a.y + x.y, a.z + z.x, a.w + z.y);
}
fn butterflyMinus(a: vec4f, b: vec4f, tw: vec2f) -> vec4f {
  let x = cmul(b.xy, tw);
  let z = cmul(b.zw, tw);
  return vec4f(a.x - x.x, a.y - x.y, a.z - z.x, a.w - z.y);
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let cells = p.n * p.n * 4u;
  if (gid.x >= cells) { return; }
  let per = p.n * p.n;
  let cascade = gid.x / per;
  let q = gid.x % per;
  let x = q % p.n;
  let y = q / p.n;
  let m = 1u << (p.stage + 1u);
  let half = m >> 1u;
  var j: u32;
  var firstIndex: u32;
  var isFirst: bool;
  if (p.dimension == 0u) {
    j = x % half;
    let firstX = (x / m) * m + j;
    firstIndex = cascade * per + y * p.n + firstX;
    isFirst = (x % m) < half;
  } else {
    j = y % half;
    let firstY = (y / m) * m + j;
    firstIndex = cascade * per + firstY * p.n + x;
    isFirst = (y % m) < half;
  }
  let secondIndex = select(firstIndex + half, firstIndex + half * p.n, p.dimension == 1u);
  let angle = select(-1.0, 1.0, p.inverse == 1u) * PI2 * f32(j) / f32(m);
  let tw = vec2f(cos(angle), sin(angle));
  let a = source.v[firstIndex];
  let b = source.v[secondIndex];
  let plus = butterfly(a, b, tw);
  let minus = butterflyMinus(a, b, tw);
  outputSpectrum.v[gid.x] = select(minus, plus, isFirst);
}
`,Be=`${k}
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> spatial: Spectrum;
@group(1) @binding(1) var dispMap: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(2) var normMap: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(3) var<storage, read_write> foam: array<f32>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(4) var<uniform> p: Params;

fn sampleHeight(c: u32, x: u32, y: u32) -> f32 {
  let xx = x % p.n;
  let yy = y % p.n;
  return spatial.v[c * p.n * p.n + yy * p.n + xx].x / f32(p.n * p.n);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= p.n || gid.y >= p.n || gid.z >= 4u) { return; }
  let c = gid.z;
  let h = sampleHeight(c, gid.x, gid.y);
  let hx0 = sampleHeight(c, gid.x + p.n - 1u, gid.y);
  let hx1 = sampleHeight(c, gid.x + 1u, gid.y);
  let hz0 = sampleHeight(c, gid.x, gid.y + p.n - 1u);
  let hz1 = sampleHeight(c, gid.x, gid.y + 1u);
  let lengths = array<f32, 4>(37.0, 73.0, 151.0, 307.0);
  let dx = (hx1 - hx0) * 0.5 * f32(p.n) / lengths[c];
  let dz = (hz1 - hz0) * 0.5 * f32(p.n) / lengths[c];
  let chop = array<f32, 4>(1.25, 0.92, 0.58, 0.32)[c];
  let fold = smoothstep(0.32, 0.92, length(vec2f(dx, dz)) * chop);
  let index = c * p.n * p.n + gid.y * p.n + gid.x;
  let dt = clamp(f.forward.w, 0.0, 0.1);
  let oldFoam = foam[index];
  let newFoam = max(fold, oldFoam * exp(-dt * 1.7));
  foam[index] = newFoam;
  let displacement = vec3f(-dx * chop, h, -dz * chop);
  let normal = vec3f(dx, dz, newFoam);
  textureStore(dispMap, vec2i(i32(gid.x), i32(gid.y)), i32(c), vec4f(displacement, 1.0));
  textureStore(normMap, vec2i(i32(gid.x), i32(gid.y)), i32(c), vec4f(normal, 1.0));
}
`,Ne=`${k}${be}
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var<storage, read_write> probes: array<vec4f>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(3) var<uniform> p: Params;

fn sampleWave(worldXZ: vec2f) -> vec2f {
  let a = 0.41;
  let c = cos(a);
  let s = sin(a);
  let q = vec2f(c * worldXZ.x - s * worldXZ.y, s * worldXZ.x + c * worldXZ.y);
  let uv = fract(q / 37.0 + vec2f(0.5));
  let xy = vec2u(clamp(uv * f32(p.n), vec2f(0.0), vec2f(f32(p.n - 1u))));
  let d = textureLoad(dispMap, xy, 0u, 0u);
  let nf = textureLoad(normMap, xy, 0u, 0u);
  return vec2f(d.y, nf.z);
}

fn writeProbe(index: u32, worldXZ: vec2f) {
  let wave = sampleWave(worldXZ);
  let depthBelowSea = max(0.0, f.misc.y - bed(worldXZ));
  probes[index * 2u] = vec4f(worldXZ.x, f.misc.y + wave.x, worldXZ.y, wave.x);
  probes[index * 2u + 1u] = vec4f(depthBelowSea, wave.y, 0.0, 0.0);
}

@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x != 0u) { return; }
  let r = 6.0;
  writeProbe(0u, f.eye.xz + vec2f(0.0, r));
  writeProbe(1u, f.eye.xz + vec2f(0.0, -r));
  writeProbe(2u, f.eye.xz + vec2f(r, 0.0));
  writeProbe(3u, f.eye.xz + vec2f(-r, 0.0));
}
`,$=(e,r)=>e.replaceAll("__N__",String(r)),u=(e,r)=>Math.ceil(e/r),n=e=>{const r=globalThis.GPUBufferUsage;if(!r)throw new Error("WebGPU is unavailable");return r[e==="storage"?"STORAGE":e==="uniform"?"UNIFORM":e==="copySrc"?"COPY_SRC":e==="copyDst"?"COPY_DST":e==="mapRead"?"MAP_READ":"TEXTURE_BINDING"]},J=e=>{const r=globalThis.GPUTextureUsage;if(!r)throw new Error("WebGPU is unavailable");return r[e==="storage"?"STORAGE_BINDING":"TEXTURE_BINDING"]};function ze(e){const r=t=>({position:[e[t*8],e[t*8+1],e[t*8+2]],height:e[t*8+3],depth:e[t*8+4],foam:e[t*8+5]});return[r(0),r(1),r(2),r(3)]}async function De(e,r,t){if(t!==128&&t!==256)throw new RangeError("Ocean resolution must be 128 or 256");const o=t*t*ve,s=Math.log2(t),c=n("storage"),m=o*16,X=e.createBuffer({size:o*8,usage:c|n("copyDst")}),y=e.createBuffer({size:m,usage:c}),b=e.createBuffer({size:m,usage:c}),T=e.createBuffer({size:o*4,usage:c|n("copyDst")}),K=new Float32Array(o);e.queue.writeBuffer(T,0,K);const F=J("storage")|J("textureBinding"),A=e.createTexture({size:[t,t,4],dimension:"2d",format:"rgba16float",usage:F,label:"ocean-displacement"}),q=e.createTexture({size:[t,t,4],dimension:"2d",format:"rgba16float",usage:F,label:"ocean-normal-foam"}),w=A.createView({dimension:"2d-array",arrayLayerCount:4}),S=q.createView({dimension:"2d-array",arrayLayerCount:4}),x=e.features.has("float16-filterable"),R=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:x?"float":"unfilterable-float",viewDimension:"2d-array"}},{binding:1,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:x?"float":"unfilterable-float",viewDimension:"2d-array"}},{binding:2,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,sampler:{type:x?"filtering":"non-filtering"}}]}),Q=e.createSampler({addressModeU:"repeat",addressModeV:"repeat",magFilter:x?"linear":"nearest",minFilter:x?"linear":"nearest",mipmapFilter:"nearest"}),ee=e.createBindGroup({layout:R,entries:[{binding:0,resource:w},{binding:1,resource:S},{binding:2,resource:Q}]}),f=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Y}}]}),O=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]}),I=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]}),M=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),H=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:"rgba16float",viewDimension:"2d-array"}},{binding:2,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:"rgba16float",viewDimension:"2d-array"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),W=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"unfilterable-float",viewDimension:"2d-array"}},{binding:1,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"unfilterable-float",viewDimension:"2d-array"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),g=(a,i,l)=>e.createComputePipeline({layout:i,compute:{module:e.createShaderModule({code:a,label:l}),entryPoint:"main"},label:l});e.createPipelineLayout({bindGroupLayouts:[f]});const te=e.createPipelineLayout({bindGroupLayouts:[f,O]}),re=e.createPipelineLayout({bindGroupLayouts:[f,I]}),V=e.createPipelineLayout({bindGroupLayouts:[M]}),ae=e.createPipelineLayout({bindGroupLayouts:[f,H]}),ne=e.createPipelineLayout({bindGroupLayouts:[f,W]}),ie=g($(we,t),te,"ocean-init"),oe=g($(Se,t),re,"ocean-evolve"),se=g(Pe,V,"ocean-bit-reverse"),le=g(Ge,V,"ocean-fft"),ce=g(Be,ae,"ocean-post"),ue=g(Ne,ne,"ocean-probe"),P=e.createBindGroup({layout:f,entries:[{binding:0,resource:{buffer:r,size:Y}}]}),pe=e.createBindGroup({layout:O,entries:[{binding:0,resource:{buffer:X}}]}),de=e.createBindGroup({layout:I,entries:[{binding:0,resource:{buffer:X}},{binding:1,resource:{buffer:y}}]}),D=e.createBuffer({size:16,usage:n("uniform")|n("copyDst")});e.queue.writeBuffer(D,0,new Uint32Array([t,0,0,0]));const fe=e.createBindGroup({layout:H,entries:[{binding:0,resource:{buffer:b}},{binding:1,resource:w},{binding:2,resource:S},{binding:3,resource:{buffer:T}},{binding:4,resource:{buffer:D}}]}),Z=e.createBuffer({size:128,usage:c|n("copySrc")}),v=e.createBuffer({size:128,usage:n("mapRead")|n("copyDst")}),L=e.createBuffer({size:16,usage:n("uniform")|n("copyDst")});e.queue.writeBuffer(L,0,new Uint32Array([t,0,0,0]));const ge=e.createBindGroup({layout:W,entries:[{binding:0,resource:w},{binding:1,resource:S},{binding:2,resource:{buffer:Z}},{binding:3,resource:{buffer:L}}]}),G=Array.from({length:s*2},()=>e.createBuffer({size:16,usage:n("uniform")|n("copyDst")}));for(let a=0;a<G.length;a++){const i=a<s?0:1;e.queue.writeBuffer(G[a],0,new Uint32Array([t,a%s,i,1]))}const C=e.createBuffer({size:16,usage:n("uniform")|n("copyDst")});e.queue.writeBuffer(C,0,new Uint32Array([t,s,0,0]));const me=e.createBindGroup({layout:M,entries:[{binding:0,resource:{buffer:y}},{binding:1,resource:{buffer:b}},{binding:2,resource:{buffer:C}}]}),ye=G.map((a,i)=>{const l=i%2===0?b:y,p=i%2===0?y:b;return e.createBindGroup({layout:M,entries:[{binding:0,resource:{buffer:l}},{binding:1,resource:{buffer:p}},{binding:2,resource:{buffer:a}}]})}),j=e.createCommandEncoder({label:"ocean-init-encoder"}),h=j.beginComputePass({label:"ocean-init-pass"});h.setPipeline(ie),h.setBindGroup(0,P),h.setBindGroup(1,pe),h.dispatchWorkgroups(u(t,8),u(t,8),4),h.end(),e.queue.submit([j.finish()]),typeof e.queue.onSubmittedWorkDone=="function"&&await e.queue.onSubmittedWorkDone();let B=!1,N=!1,z=!1,_=null,E=null;return{encode:a=>{if(B)return;const i=a.beginComputePass({label:"ocean-frame"});i.setPipeline(oe),i.setBindGroup(0,P),i.setBindGroup(1,de),i.dispatchWorkgroups(u(t,8),u(t,8),4),i.end();const l=a.beginComputePass({label:"ocean-bit-reverse"});l.setPipeline(se),l.setBindGroup(0,me),l.dispatchWorkgroups(u(o,256)),l.end();for(const d of ye){const U=a.beginComputePass({label:"ocean-fft-stage"});U.setPipeline(le),U.setBindGroup(0,d),U.dispatchWorkgroups(u(o,256)),U.end()}const p=a.beginComputePass({label:"ocean-post"});if(p.setPipeline(ce),p.setBindGroup(0,P),p.setBindGroup(1,fe),p.dispatchWorkgroups(u(t,8),u(t,8),4),p.end(),N=!z,N){const d=a.beginComputePass({label:"ocean-probe"});d.setPipeline(ue),d.setBindGroup(0,P),d.setBindGroup(1,ge),d.dispatchWorkgroups(1),d.end(),a.copyBufferToBuffer(Z,0,v,0,128)}},afterSubmit:async()=>z?E:!N||B?_:(N=!1,z=!0,E=(async()=>{try{await v.mapAsync(globalThis.GPUMapMode?.READ??1);const a=new Float32Array(v.getMappedRange().slice(0));return v.unmap(),_=ze(a),_}finally{z=!1,E=null}})(),E),getProbes:()=>_,sampleLayout:R,sampleGroup:ee,displacement:w,normalFoam:S,destroy:()=>{if(!B){B=!0,A.destroy(),q.destroy(),X.destroy(),y.destroy(),b.destroy(),T.destroy(),Z.destroy(),v.destroy(),L.destroy(),D.destroy(),C.destroy();for(const a of G)a.destroy()}}}}function Ze(e,r){if(e.length!==r*r*2)throw new RangeError("spectrum must contain n*n complex values");let t=0;for(let o=0;o<r;o++)for(let s=0;s<r;s++){const c=2*(o*r+s),m=2*((r-o)%r*r+(r-s)%r);t=Math.max(t,Math.abs(e[c]-e[m]),Math.abs(e[c+1]+e[m+1]))}return t}function Le(e){if(e.length%2!==0)throw new RangeError("spectrum must contain complex pairs");let r=0;for(let t=0;t<e.length;t+=2)r+=e[t]*e[t]+e[t+1]*e[t+1];return r}export{xe as OCEAN_CASCADES,ve as OCEAN_CASCADE_COUNT,Me as OCEAN_SAMPLE_WGSL,Le as complexEnergy,De as createOcean,Ze as hermitianError,he as oceanSampling};

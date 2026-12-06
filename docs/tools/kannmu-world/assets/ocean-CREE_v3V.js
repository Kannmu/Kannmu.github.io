import{B as we,C as Se}from"./index-DWujXwts.js";import{a as Q,F as T}from"./shared-Woq8xh70.js";const F=[{length:7,rotation:0},{length:29,rotation:.41},{length:107,rotation:-.73},{length:311,rotation:1.17}],Pe=F.length,X=`const seaPatch=array<f32,4>(${F.map(e=>e.length.toFixed(1))});
const seaRotation=array<f32,4>(${F.map(e=>e.rotation.toFixed(2))});
fn seaRotate(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
fn shortShelter(depth:f32)->f32{return smoothstep(-.10,.47,depth)*(1.-.52*f.beds.z-.97*f.beds.w);}
fn seaShelter(depth:f32)->f32{return smoothstep(-0.29,0.82,depth)*(1.-0.89*f.beds.z-0.975*f.beds.w);}`,re=`
fn oceanCascadeUv(worldXZ: vec2f, cascade: i32) -> vec2f {
  let lengths = seaPatch;
  let rotations = seaRotation;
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
  let e = 0.35 / seaPatch[clamp(cascade, 0, 3)];
  let a = oceanSampleDisplacement(worldXZ + vec2f(e, 0.0), cascade).y;
  let b = oceanSampleDisplacement(worldXZ - vec2f(e, 0.0), cascade).y;
  let c = oceanSampleDisplacement(worldXZ + vec2f(0.0, e), cascade).y;
  let d = oceanSampleDisplacement(worldXZ - vec2f(0.0, e), cascade).y;
  return vec2f(a - b, c - d) / max(2.0 * e, 1e-4);
}
`,Ce=re,Ge=`${T}${X}
struct H0 { v: array<vec2f>, };
@group(1) @binding(0) var<storage, read_write> h0: H0;
const N: u32 = __N__;
const PI: f32 = 3.14159265359;
const G: f32 = 9.81;

fn hash(v:u32)->u32 {var x=(v^(v>>16u))*0x7feb352du;x=(x^(x>>15u))*0x846ca68bu;return x^(x>>16u);}
fn band(k:f32,c:u32)->f32 {
 let cuts=array<f32,3>(6.,1.60,0.42);var w=1.;
 if(c<3u){w*=smoothstep(cuts[c]*0.75,cuts[c]*1.25,k);}
 if(c>0u){w*=1.-smoothstep(cuts[c-1u]*0.75,cuts[c-1u]*1.25,k);}return w;
}
@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) id:vec3u){
 let c=id.z;let index=(c*N+id.y)*N+id.x;let dk=2.*PI/seaPatch[c];
 let q=select(vec2f(id.xy),vec2f(id.xy)-f32(N),id.xy>vec2u(N/2u));let k=seaRotate(q*dk,-seaRotation[c]);let m=length(k);
 if(m==0.||any(id.xy==vec2u(N/2u))){h0.v[index]=vec2f(0.);return;}
 let u=max(length(f.wind.xy),0.15);let kp=1.1*G/pow(u,1.8);
 let hs=0.46*pow(u/5.,1.53);let variance=hs*hs/16.;
 // The positive temporal exponential travels opposite k under an inverse transform.
 let alignment=max(0.,dot(-k/m,f.wind.xy/u));let spread=0.06/(2.*PI)+0.94*pow(alignment,4.)*8./(3.*PI);
 let density=2.*variance*kp*kp*exp(-pow(kp/m,2.))*spread*band(m,c)/pow(m,4.);
 let r=sqrt(-2.*log((f32(hash(index+839u)>>8u)+0.5)/16777216.));let phi=2.*PI*f32(hash(index+59843u)>>8u)/16777216.;
 h0.v[index]=vec2f(cos(phi),sin(phi))*r*(0.5*dk*sqrt(density));
}
`,Be=`${T}${X}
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
  let lengths = seaPatch;
  let rotations = seaRotation;
  let a = rotations[c];
  let cs = cos(a);
  let sn = sin(a);
  let kk = PI2 * vec2f(sx, sy) / lengths[c];
  let kmag=max(length(kk),1e-8);let omega=sqrt(G*kmag*tanh(kmag*72.));
  let h=h0.v[index];let neg=h0.v[c*N*N+((N-gid.y)%N)*N+((N-gid.x)%N)];
  let t=omega*f.eye.w;let co=cos(t);let si=sin(t);
  let ht=vec2f((h.x+neg.x)*co-(h.y+neg.y)*si,(h.x-neg.x)*si+(h.y-neg.y)*co);
  let unit=kk/kmag;
  spectrum.v[index]=vec4f(ht,unit.y*ht.x+unit.x*ht.y,unit.y*ht.y-unit.x*ht.x);
}
`,_e=`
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
`,Ee=`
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
`,ze=`${T}${X}
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> spatial: Spectrum;
@group(1) @binding(1) var dispMap: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(2) var normMap: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(3) var<storage, read_write> foam: array<f32>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(4) var<uniform> p: Params;

fn cell(c:u32,x:u32,y:u32)->vec4f{return spatial.v[(c*p.n+y%p.n)*p.n+x%p.n];}
@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) gid:vec3u){
 let c=gid.z;let x=gid.x;let y=gid.y;let h=cell(c,x,y);let scale=0.5*f32(p.n)/seaPatch[c];
 let dx=(cell(c,x+1u,y)-cell(c,x+p.n-1u,y))*scale;let dz=(cell(c,x,y+1u)-cell(c,x,y+p.n-1u))*scale;
 let chop=-1.52;let jac=(1.+chop*dx.z)*(1.+chop*dz.w)-chop*chop*dz.z*dx.w;
 let fold=1.-smoothstep(0.44,0.77,jac);let index=(c*p.n+y)*p.n+x;
 let newFoam=max(fold,foam[index]*exp(-f.forward.w*0.78));foam[index]=newFoam;
 let push=seaRotate(h.zw*chop,-seaRotation[c]);let displacement=vec3f(push.x,h.x,push.y);
 let normal=vec3f(seaRotate(vec2f(dx.x,dz.x),-seaRotation[c])/max(0.52,jac),newFoam);
  textureStore(dispMap, vec2i(i32(gid.x), i32(gid.y)), i32(c), vec4f(displacement, 1.0));
  textureStore(normMap, vec2i(i32(gid.x), i32(gid.y)), i32(c), vec4f(normal, 1.0));
}
`,Ue=`${T}${we}${Se}${X}
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var<storage, read_write> probes: array<vec4f>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(3) var<uniform> p: Params;

@group(1) @binding(4) var seaSampler:sampler;
${re}
fn writeProbe(index:u32,worldXZ:vec2f){
 let depth=f.misc.y-bed(worldXZ);let shelter=seaShelter(depth);
 var wave=vec2f(0.);for(var i=0;i<4;i++){let a=select(shelter,shortShelter(depth),i==0);wave.x+=oceanSampleDisplacement(worldXZ,i).y*a;wave.y=max(wave.y,oceanSampleNormalFoam(worldXZ,i).z*shelter);}
 let sea=f.misc.y+wave.x;var floorHeight=bed(worldXZ);
 if(f.beds.z>.5){floorHeight=poolProbeFloor(worldXZ,sea,floorHeight);}let depthBelowSea=max(0.,sea-floorHeight);
 let wet=vec3f(worldXZ.x,sea,worldXZ.y);wave.y=max(wave.y,rockWash(wet,wave.x));
 wave.y=max(wave.y,(f.beds.y+f.misc.x)*(1.-smoothstep(.02,.46,abs(depthBelowSea-.07)))*smoothstep(-.03,.12,wave.x)*select(0.,1.,depthBelowSea>0.));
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
`,ee=(e,r)=>e.replaceAll("__N__",String(r)),g=(e,r)=>Math.ceil(e/r),o=e=>{const r=globalThis.GPUBufferUsage;if(!r)throw new Error("WebGPU is unavailable");return r[e==="storage"?"STORAGE":e==="uniform"?"UNIFORM":e==="copySrc"?"COPY_SRC":e==="copyDst"?"COPY_DST":e==="mapRead"?"MAP_READ":"TEXTURE_BINDING"]},te=e=>{const r=globalThis.GPUTextureUsage;if(!r)throw new Error("WebGPU is unavailable");return r[e==="storage"?"STORAGE_BINDING":"TEXTURE_BINDING"]};function Ne(e){const r=t=>({position:[e[t*8],e[t*8+1],e[t*8+2]],height:e[t*8+3],depth:e[t*8+4],foam:e[t*8+5]});return[r(0),r(1),r(2),r(3)]}async function Le(e,r,t){if(t!==128&&t!==256)throw new RangeError("Ocean resolution must be 128 or 256");const n=t*t*Pe,s=Math.log2(t),c=o("storage"),m=n*16,M=e.createBuffer({size:n*8,usage:c|o("copyDst")}),y=e.createBuffer({label:"ocean-spectrum-a",size:m,usage:c}),b=e.createBuffer({label:"ocean-spatial-b",size:m,usage:c}),D=e.createBuffer({size:n*4,usage:c|o("copyDst")}),ae=new Float32Array(n);e.queue.writeBuffer(D,0,ae);const A=te("storage")|te("textureBinding"),O=e.createTexture({size:[t,t,4],dimension:"2d",format:"rgba16float",usage:A,label:"ocean-displacement"}),I=e.createTexture({size:[t,t,4],dimension:"2d",format:"rgba16float",usage:A,label:"ocean-normal-foam"}),h=O.createView({dimension:"2d-array",arrayLayerCount:4}),w=I.createView({dimension:"2d-array",arrayLayerCount:4}),q=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:"float",viewDimension:"2d-array"}},{binding:1,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:"float",viewDimension:"2d-array"}},{binding:2,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,sampler:{type:"filtering"}}]}),H=e.createSampler({addressModeU:"repeat",addressModeV:"repeat",magFilter:"linear",minFilter:"linear",mipmapFilter:"nearest"}),oe=e.createBindGroup({layout:q,entries:[{binding:0,resource:h},{binding:1,resource:w},{binding:2,resource:H}]}),d=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Q}}]}),$=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]}),W=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]}),R=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),j=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:"rgba16float",viewDimension:"2d-array"}},{binding:2,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:"rgba16float",viewDimension:"2d-array"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),V=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float",viewDimension:"2d-array"}},{binding:1,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float",viewDimension:"2d-array"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}},{binding:4,visibility:GPUShaderStage.COMPUTE,sampler:{type:"filtering"}}]}),f=(a,l,u)=>e.createComputePipeline({layout:l,compute:{module:e.createShaderModule({code:a,label:u}),entryPoint:"main"},label:u});e.createPipelineLayout({bindGroupLayouts:[d]});const ie=e.createPipelineLayout({bindGroupLayouts:[d,$]}),ne=e.createPipelineLayout({bindGroupLayouts:[d,W]}),Y=e.createPipelineLayout({bindGroupLayouts:[R]}),se=e.createPipelineLayout({bindGroupLayouts:[d,j]}),le=e.createPipelineLayout({bindGroupLayouts:[d,V]}),ce=f(ee(Ge,t),ie,"ocean-init"),ue=f(ee(Be,t),ne,"ocean-evolve"),pe=f(_e,Y,"ocean-bit-reverse"),de=f(Ee,Y,"ocean-fft"),fe=f(ze,se,"ocean-post"),ge=f(Ue,le,"ocean-probe"),S=e.createBindGroup({layout:d,entries:[{binding:0,resource:{buffer:r,size:Q}}]}),me=e.createBindGroup({layout:$,entries:[{binding:0,resource:{buffer:M}}]}),ye=e.createBindGroup({layout:W,entries:[{binding:0,resource:{buffer:M}},{binding:1,resource:{buffer:y}}]}),Z=e.createBuffer({size:16,usage:o("uniform")|o("copyDst")});e.queue.writeBuffer(Z,0,new Uint32Array([t,0,0,0]));const be=e.createBindGroup({layout:j,entries:[{binding:0,resource:{buffer:b}},{binding:1,resource:h},{binding:2,resource:w},{binding:3,resource:{buffer:D}},{binding:4,resource:{buffer:Z}}]}),C=e.createBuffer({size:128,usage:c|o("copySrc")}),x=e.createBuffer({size:128,usage:o("mapRead")|o("copyDst")}),L=e.createBuffer({size:16,usage:o("uniform")|o("copyDst")});e.queue.writeBuffer(L,0,new Uint32Array([t,0,0,0]));const xe=e.createBindGroup({layout:V,entries:[{binding:0,resource:h},{binding:1,resource:w},{binding:2,resource:{buffer:C}},{binding:3,resource:{buffer:L}},{binding:4,resource:H}]}),P=Array.from({length:s*2},()=>e.createBuffer({size:16,usage:o("uniform")|o("copyDst")}));for(let a=0;a<P.length;a++){const l=a<s?0:1;e.queue.writeBuffer(P[a],0,new Uint32Array([t,a%s,l,1]))}const k=e.createBuffer({size:16,usage:o("uniform")|o("copyDst")});e.queue.writeBuffer(k,0,new Uint32Array([t,s,0,0]));const ve=e.createBindGroup({layout:R,entries:[{binding:0,resource:{buffer:y}},{binding:1,resource:{buffer:b}},{binding:2,resource:{buffer:k}}]}),he=P.map((a,l)=>{const u=l%2===0?b:y,p=l%2===0?y:b;return e.createBindGroup({layout:R,entries:[{binding:0,resource:{buffer:u}},{binding:1,resource:{buffer:p}},{binding:2,resource:{buffer:a}}]})});let J=1/0,K=1/0,G=!1,B=!1,_=!1,E=null,z=null;return{encode:(a,l,u)=>{if(G)return;if(Math.hypot(l-J,u-K)>.09){const i=a.beginComputePass({label:"wind spectrum"});i.setPipeline(ce),i.setBindGroup(0,S),i.setBindGroup(1,me),i.dispatchWorkgroups(t/8,t/8,4),i.end(),J=l,K=u}const p=a.beginComputePass({label:"ocean-frame"});p.setPipeline(ue),p.setBindGroup(0,S),p.setBindGroup(1,ye),p.dispatchWorkgroups(g(t,8),g(t,8),4),p.end();const U=a.beginComputePass({label:"ocean-bit-reverse"});U.setPipeline(pe),U.setBindGroup(0,ve),U.dispatchWorkgroups(g(n,256)),U.end();for(const i of he){const N=a.beginComputePass({label:"ocean-fft-stage"});N.setPipeline(de),N.setBindGroup(0,i),N.dispatchWorkgroups(g(n,256)),N.end()}const v=a.beginComputePass({label:"ocean-post"});if(v.setPipeline(fe),v.setBindGroup(0,S),v.setBindGroup(1,be),v.dispatchWorkgroups(g(t,8),g(t,8),4),v.end(),B=!_,B){const i=a.beginComputePass({label:"ocean-probe"});i.setPipeline(ge),i.setBindGroup(0,S),i.setBindGroup(1,xe),i.dispatchWorkgroups(1),i.end(),a.copyBufferToBuffer(C,0,x,0,128)}},afterSubmit:async()=>_?z:!B||G?E:(B=!1,_=!0,z=(async()=>{try{await x.mapAsync(globalThis.GPUMapMode?.READ??1);const a=new Float32Array(x.getMappedRange().slice(0));return x.unmap(),E=Ne(a),E}finally{_=!1,z=null}})(),z),getProbes:()=>E,sampleLayout:q,sampleGroup:oe,displacement:h,normalFoam:w,destroy:()=>{if(!G){G=!0,O.destroy(),I.destroy(),M.destroy(),y.destroy(),b.destroy(),D.destroy(),C.destroy(),x.destroy(),L.destroy(),Z.destroy(),k.destroy();for(const a of P)a.destroy()}}}}function ke(e,r){if(e.length!==r*r*2)throw new RangeError("spectrum must contain n*n complex values");let t=0;for(let n=0;n<r;n++)for(let s=0;s<r;s++){const c=2*(n*r+s),m=2*((r-n)%r*r+(r-s)%r);t=Math.max(t,Math.abs(e[c]-e[m]),Math.abs(e[c+1]+e[m+1]))}return t}function Fe(e){if(e.length%2!==0)throw new RangeError("spectrum must contain complex pairs");let r=0;for(let t=0;t<e.length;t+=2)r+=e[t]*e[t]+e[t+1]*e[t+1];return r}export{F as OCEAN_CASCADES,Pe as OCEAN_CASCADE_COUNT,Ce as OCEAN_SAMPLE_WGSL,Fe as complexEnergy,Le as createOcean,ke as hermitianError,re as oceanSampling,X as tilesWGSL};

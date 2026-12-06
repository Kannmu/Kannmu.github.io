import{B as ke,C as Ne}from"./index-DvbYHn8n.js";import{a as ce,F as z}from"./shared-Woq8xh70.js";const T=[{length:7,rotation:0},{length:29,rotation:.41},{length:107,rotation:-.73},{length:311,rotation:1.17}],pe=T.length,R=`const seaPatch=array<f32,4>(${T.map(e=>e.length.toFixed(1))});
const seaRotation=array<f32,4>(${T.map(e=>e.rotation.toFixed(2))});
fn seaRotate(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
fn shortShelter(depth:f32)->f32{return smoothstep(-.10,.47,depth)*(1.-.52*f.beds.z-.97*f.beds.w);}
fn seaShelter(depth:f32)->f32{return smoothstep(-0.29,0.82,depth)*(1.-0.89*f.beds.z-0.975*f.beds.w);}`,j=2,de=`
fn oceanAtlasUv(worldXZ: vec2f, cascade: i32, side: f32) -> vec2f {
  let q = seaRotate(worldXZ, seaRotation[cascade]);
  let uv = fract(q / seaPatch[cascade] + vec2f(0.5));
  let pitch = side + ${j}.0;
  return vec2f(uv.x, (f32(cascade) * pitch + 1.0 + uv.y * side) / (4.0 * pitch));
}
fn oceanSampleDisplacement(worldXZ: vec2f, cascade: i32) -> vec4f {
  return textureSampleLevel(dispMap, seaSampler, oceanAtlasUv(worldXZ, cascade, f32(textureDimensions(dispMap).x)), 0.0);
}
fn oceanSampleNormalFoam(worldXZ: vec2f, cascade: i32) -> vec4f {
  return textureSampleLevel(normMap, seaSampler, oceanAtlasUv(worldXZ, cascade, f32(textureDimensions(normMap).x)), 0.0);
}
`,We=de,Me=`${z}${R}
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
 let alignment=max(0.,dot(-k/m,f.wind.xy/u));let a2=alignment*alignment;let spread=0.06/(2.*PI)+0.94*a2*a2*8./(3.*PI);
 let ratio=kp/m;let m2=m*m;
 let density=2.*variance*kp*kp*exp(-ratio*ratio)*spread*band(m,c)/(m2*m2);
 let r=sqrt(-2.*log((f32(hash(index+839u)>>8u)+0.5)/16777216.));let phi=2.*PI*f32(hash(index+59843u)>>8u)/16777216.;
 h0.v[index]=vec2f(cos(phi),sin(phi))*r*(0.5*dk*sqrt(density));
}
`,Ae=`${z}${R}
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
`,Ce=`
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
`,Le=`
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
`,Oe=`${z}${R}
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> spatial: Spectrum;
// Pack both signed fields in storage buffers, then transfer to ordinary 2D textures.
// This avoids storage-image array writes and typed array sampling in the Metal path.
@group(1) @binding(1) var<storage, read_write> displacementPixels: array<vec2u>;
@group(1) @binding(2) var<storage, read_write> normalPixels: array<vec2u>;
@group(1) @binding(3) var<storage, read_write> foam: array<f32>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(4) var<uniform> p: Params;

fn packPixel(v:vec4f)->vec2u{return vec2u(pack2x16float(v.xy),pack2x16float(v.zw));}
fn writePixel(i:u32,d:vec2u,m:vec2u){displacementPixels[i]=d;normalPixels[i]=m;}
fn cell(c:u32,x:u32,y:u32)->vec4f{return spatial.v[(c*p.n+y%p.n)*p.n+x%p.n];}
@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) gid:vec3u){
 let c=gid.z;let x=gid.x;let y=gid.y;let h=cell(c,x,y);let scale=0.5*f32(p.n)/seaPatch[c];
 let dx=(cell(c,x+1u,y)-cell(c,x+p.n-1u,y))*scale;let dz=(cell(c,x,y+1u)-cell(c,x,y+p.n-1u))*scale;
 let chop=-1.52;let jac=(1.+chop*dx.z)*(1.+chop*dz.w)-chop*chop*dz.z*dx.w;
 let fold=1.-smoothstep(0.44,0.77,jac);let index=(c*p.n+y)*p.n+x;
 let newFoam=max(fold,foam[index]*exp(-f.forward.w*0.78));foam[index]=newFoam;
 let push=seaRotate(h.zw*chop,-seaRotation[c]);let displacement=vec3f(push.x,h.x,push.y);
 let normal=vec3f(seaRotate(vec2f(dx.x,dz.x),-seaRotation[c])/max(0.52,jac),newFoam);

  let d=packPixel(vec4f(displacement,1.));let m=packPixel(vec4f(normal,1.));
  let base=c*(p.n+${j}u)*p.n+x;
  writePixel(base+(y+1u)*p.n,d,m);
  if(y==p.n-1u){writePixel(base,d,m);}
  if(y==0u){writePixel(base+(p.n+1u)*p.n,d,m);}
}
`,Fe=`${z}${ke}${Ne}${R}
@group(1) @binding(0) var dispMap: texture_2d<f32>;
@group(1) @binding(1) var normMap: texture_2d<f32>;
@group(1) @binding(2) var<storage, read_write> probes: array<vec4f>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(3) var<uniform> p: Params;

@group(1) @binding(4) var seaSampler:sampler;
${de}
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
  // Sample at fixed fractional texel positions independently of terrain and camera.
  // Alpha markers distinguish a transferred field from an untouched/zero texture.
  for(var c=0;c<4;c++){
    var energy=vec2f(0.);var valid=0.;
    for(var i=0u;i<32u;i++){
      let q=(vec2f(vec2u((i*13u)%37u,(i*17u)%41u))+vec2f(0.39,0.61))/vec2f(37.,41.)-0.5;
      let p=seaRotate(q*seaPatch[c],-seaRotation[c]);
      let d=oceanSampleDisplacement(p,c);let n=oceanSampleNormalFoam(p,c);
      if(d.w==1. && n.w==1. && abs(d.y)<=32. && all(abs(n.xy)<=vec2f(32.))){
        energy+=vec2f(d.y*d.y,dot(n.xy,n.xy));valid+=1.;
      }
    }
    probes[8+c]=vec4f(sqrt(energy/max(1.,valid)),valid,0.);
  }
  let r = 6.0;
  writeProbe(0u, f.eye.xz + vec2f(0.0, r));
  writeProbe(1u, f.eye.xz + vec2f(0.0, -r));
  writeProbe(2u, f.eye.xz + vec2f(r, 0.0));
  writeProbe(3u, f.eye.xz + vec2f(-r, 0.0));
}
`,fe=(e,a)=>e.replaceAll("__N__",String(a)),g=(e,a)=>Math.ceil(e/a),i=e=>{const a=globalThis.GPUBufferUsage;if(!a)throw new Error("WebGPU is unavailable");return a[e==="storage"?"STORAGE":e==="uniform"?"UNIFORM":e==="copySrc"?"COPY_SRC":e==="copyDst"?"COPY_DST":e==="mapRead"?"MAP_READ":"TEXTURE_BINDING"]};function De(e){const a=t=>({position:[e[t*8],e[t*8+1],e[t*8+2]],height:e[t*8+3],depth:e[t*8+4],foam:e[t*8+5]});return[a(0),a(1),a(2),a(3)]}async function je(e,a,t){if(t!==128&&t!==256)throw new RangeError("Ocean resolution must be 128 or 256");const o=t*t*pe,l=Math.log2(t),c=i("storage"),y=o*16,k=e.createBuffer({label:"ocean-h0",size:o*8,usage:c|i("copyDst")}),m=e.createBuffer({label:"ocean-spectrum-a",size:y,usage:c}),b=e.createBuffer({label:"ocean-spatial-b",size:y,usage:c}),N=e.createBuffer({size:o*4,usage:c|i("copyDst")}),ge=new Float32Array(o);e.queue.writeBuffer(N,0,ge);const V=(t+j)*pe,M={width:t,height:V,depthOrArrayLayers:1},A=t*8,Y=r=>e.createBuffer({label:r,size:A*V,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),C=Y("ocean-displacement-pixels"),L=Y("ocean-normal-foam-pixels"),J=r=>e.createTexture({label:r,size:M,format:"rgba16float",usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING}),O=J("ocean-displacement"),F=J("ocean-normal-foam"),D=O.createView(),I=F.createView(),K=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:1,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,sampler:{type:"filtering"}}]}),Q=e.createSampler({addressModeU:"repeat",magFilter:"linear",minFilter:"linear"}),ye=e.createBindGroup({layout:K,entries:[{binding:0,resource:D},{binding:1,resource:I},{binding:2,resource:Q}]}),f=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:ce}}]}),ee=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]}),te=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]}),X=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),re=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),ae=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float"}},{binding:1,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}},{binding:4,visibility:GPUShaderStage.COMPUTE,sampler:{type:"filtering"}}]}),d=(r,u,s)=>e.createComputePipeline({layout:u,compute:{module:e.createShaderModule({code:r,label:s}),entryPoint:"main"},label:s});e.createPipelineLayout({bindGroupLayouts:[f]});const me=e.createPipelineLayout({bindGroupLayouts:[f,ee]}),be=e.createPipelineLayout({bindGroupLayouts:[f,te]}),ie=e.createPipelineLayout({bindGroupLayouts:[X]}),xe=e.createPipelineLayout({bindGroupLayouts:[f,re]}),ve=e.createPipelineLayout({bindGroupLayouts:[f,ae]}),he=d(fe(Me,t),me,"ocean-init"),Pe=d(fe(Ae,t),be,"ocean-evolve"),we=d(Ce,ie,"ocean-bit-reverse"),Se=d(Le,ie,"ocean-fft"),Ge=d(Oe,xe,"ocean-post"),Be=d(Fe,ve,"ocean-probe"),h=e.createBindGroup({layout:f,entries:[{binding:0,resource:{buffer:a,size:ce}}]}),Ue=e.createBindGroup({layout:ee,entries:[{binding:0,resource:{buffer:k}}]}),Ee=e.createBindGroup({layout:te,entries:[{binding:0,resource:{buffer:k}},{binding:1,resource:{buffer:m}}]}),q=e.createBuffer({size:16,usage:i("uniform")|i("copyDst")});e.queue.writeBuffer(q,0,new Uint32Array([t,0,0,0]));const _e=e.createBindGroup({layout:re,entries:[{binding:0,resource:{buffer:b}},{binding:1,resource:{buffer:C}},{binding:2,resource:{buffer:L}},{binding:3,resource:{buffer:N}},{binding:4,resource:{buffer:q}}]}),Z=192,H=e.createBuffer({size:Z,usage:c|i("copySrc")}),x=e.createBuffer({size:Z,usage:i("mapRead")|i("copyDst")}),$=e.createBuffer({size:16,usage:i("uniform")|i("copyDst")});e.queue.writeBuffer($,0,new Uint32Array([t,0,0,0]));const Te=e.createBindGroup({layout:ae,entries:[{binding:0,resource:D},{binding:1,resource:I},{binding:2,resource:{buffer:H}},{binding:3,resource:{buffer:$}},{binding:4,resource:Q}]}),P=Array.from({length:l*2},()=>e.createBuffer({size:16,usage:i("uniform")|i("copyDst")}));for(let r=0;r<P.length;r++){const u=r<l?0:1;e.queue.writeBuffer(P[r],0,new Uint32Array([t,r%l,u,1]))}const W=e.createBuffer({size:16,usage:i("uniform")|i("copyDst")});e.queue.writeBuffer(W,0,new Uint32Array([t,l,0,0]));const ze=e.createBindGroup({layout:X,entries:[{binding:0,resource:{buffer:m}},{binding:1,resource:{buffer:b}},{binding:2,resource:{buffer:W}}]}),Re=P.map((r,u)=>{const s=u%2===0?b:m,p=u%2===0?m:b;return e.createBindGroup({layout:X,entries:[{binding:0,resource:{buffer:s}},{binding:1,resource:{buffer:p}},{binding:2,resource:{buffer:r}}]})});let ne=1/0,oe=1/0,w=!1,S=!1,G=!1,B=null,se=null,ue=0,U=null;return{encode:(r,u,s)=>{if(w)return;if(Math.hypot(u-ne,s-oe)>.09){const n=r.beginComputePass({label:"wind spectrum"});n.setPipeline(he),n.setBindGroup(0,h),n.setBindGroup(1,Ue),n.dispatchWorkgroups(t/8,t/8,4),n.end(),ne=u,oe=s}const p=r.beginComputePass({label:"ocean-frame"});p.setPipeline(Pe),p.setBindGroup(0,h),p.setBindGroup(1,Ee),p.dispatchWorkgroups(g(t,8),g(t,8),4),p.end();const E=r.beginComputePass({label:"ocean-bit-reverse"});E.setPipeline(we),E.setBindGroup(0,ze),E.dispatchWorkgroups(g(o,256)),E.end();for(const n of Re){const _=r.beginComputePass({label:"ocean-fft-stage"});_.setPipeline(Se),_.setBindGroup(0,n),_.dispatchWorkgroups(g(o,256)),_.end()}const v=r.beginComputePass({label:"ocean-post"});v.setPipeline(Ge),v.setBindGroup(0,h),v.setBindGroup(1,_e),v.dispatchWorkgroups(g(t,8),g(t,8),4),v.end(),r.copyBufferToTexture({buffer:C,bytesPerRow:A},{texture:O},M),r.copyBufferToTexture({buffer:L,bytesPerRow:A},{texture:F},M);const le=performance.now();if(S=!G&&le>=ue,S){ue=le+46;const n=r.beginComputePass({label:"ocean-probe"});n.setPipeline(Be),n.setBindGroup(0,h),n.setBindGroup(1,Te),n.dispatchWorkgroups(1),n.end(),r.copyBufferToBuffer(H,0,x,0,Z)}},afterSubmit:async()=>G?U:!S||w?B:(S=!1,G=!0,U=(async()=>{try{await x.mapAsync(globalThis.GPUMapMode?.READ??1);const r=new Float32Array(x.getMappedRange().slice(0));return x.unmap(),B=De(r),se=T.map((u,s)=>({heightRms:r[32+4*s],slopeRms:r[33+4*s],validSamples:r[34+4*s]})),B}finally{G=!1,U=null}})(),U),getProbes:()=>B,getField:()=>se,sampleLayout:K,sampleGroup:ye,displacement:D,normalFoam:I,destroy:()=>{if(!w){w=!0,O.destroy(),F.destroy(),C.destroy(),L.destroy(),k.destroy(),m.destroy(),b.destroy(),N.destroy(),H.destroy(),x.destroy(),$.destroy(),q.destroy(),W.destroy();for(const r of P)r.destroy()}}}}function Ve(e,a){if(e.length!==a*a*2)throw new RangeError("spectrum must contain n*n complex values");let t=0;for(let o=0;o<a;o++)for(let l=0;l<a;l++){const c=2*(o*a+l),y=2*((a-o)%a*a+(a-l)%a);t=Math.max(t,Math.abs(e[c]-e[y]),Math.abs(e[c+1]+e[y+1]))}return t}function Ye(e){if(e.length%2!==0)throw new RangeError("spectrum must contain complex pairs");let a=0;for(let t=0;t<e.length;t+=2)a+=e[t]*e[t]+e[t+1]*e[t+1];return a}export{T as OCEAN_CASCADES,pe as OCEAN_CASCADE_COUNT,We as OCEAN_SAMPLE_WGSL,Ye as complexEnergy,je as createOcean,Ve as hermitianError,de as oceanSampling,R as tilesWGSL};

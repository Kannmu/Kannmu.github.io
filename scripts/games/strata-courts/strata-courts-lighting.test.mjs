// STRATA_DAWN=file:///.../node_modules/webgpu/index.js enables native readbacks.
// This executes the production intersection, BRDF, water and cache shaders. Only
// the synthetic room and the small measurement/dispatch entry points are fixtures.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {SKY_BOUNDARY_Y} from '../../../docs/games/strata-courts/world-native-grid.js';
import {KIT_WATER} from '../../../docs/games/strata-courts/kit-catalog.js';

const base=new URL('../../../docs/games/strata-courts/',import.meta.url);
const close=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} ± ${tol}`);
const report=(t,name,v)=>t.diagnostic(`${name}: ${JSON.stringify(v)}`);

test('previous projection subtracts remote integer chunk origins before converting to float',async()=>{
  const {SDFWorld}=await import(new URL('sdf-gpu.js',base));
  const mock={matrix:new Float32Array(32),reprojected:true,d:{queue:{writeBuffer(){}}}};
  const c=-(2**23),last={eye:[31.875,3,7],chunk:[c,0,2],right:[0,0,-1],up:[0,1,0],front:[1,0,0],tx:.8,ty:.5};
  SDFWorld.prototype.writeHistory.call(mock,{eye:[.125,3,7],chunk:[c+1,0,2]},last);
  const m=mock.matrix;assert.deepEqual([...m.slice(16,20)],[-.125,3,7,1]);
  const v=[3.875,3,7,1],view=[0,1,2].map(r=>v.reduce((sum,k,i)=>sum+k*m[4*i+r],0));
  assert.deepEqual(view,[0,0,4]);
});

const fixtures=`
@group(0) @binding(40) var<storage,read_write> measurement:array<vec4f>;
const P=vec3f(8,0,8);const UP=vec3f(0,1,0);
fn surfaceKey(p:vec3f,n:vec3f)->vec2u{return levelKey(p,n,nearSurface(p));}
fn surfaceCache(p:vec3f,n:vec3f)->f32{
  let j=residentSlot(surfaceKey(p,n));if(j==CACHE_MISS){return 0.;}cacheTouch(j);return outgoing(surfaceSlots[j].value);
}
@compute @workgroup_size(1) fn illumination(){
  var lo=100.;var hi=0.;var mean=0.;var gi=vec3f(0.);
  for(var i=0u;i<128u;i++){
    let rand=vec2f((f32(i)+.5)/128.,fract(f32(i)*.618034));
    let v=transportDirect(P,UP,UP,rand);lo=min(lo,v);hi=max(hi,v);mean+=v/128.;
    let uv=lightNoise(vec2u(i,i/16u),3u);gi+=contribution(gatherRay(P+UP*RAY_BIAS,cosineRay(UP,uv)))/128.;
  }measurement[0]=vec4f(lo,mean,hi,sky(UP));measurement[1]=vec4f(gi,sky(vec3f(1,0,0)));
}
@compute @workgroup_size(1) fn secondary(){
  let d=vec3f(1,0,0);let a=gatherRay(P,d);let b=gatherRay(P,UP);
  measurement[0]=vec4f(a.l,a.hit,b.l,b.hit);measurement[1]=vec4f(transportDirect(a.p,a.n,-d,vec2f(.5)),0,0,0);
}
fn seedPatch(p:vec3f,n:vec3f,l:f32,fine:bool){
  let scale=select(1.,2.,fine);let a=normalClass(n)/2u;let x=(a+1u)%3u;let y=(a+2u)%3u;
  let f=fract(vec2f(p[x],p[y])*scale-.5);
  for(var i=0u;i<4u;i++){let uv=(vec2f(f32(i&1u),f32(i>>1u))-f)/scale;var delta=vec3f(0);delta[x]=uv.x;delta[y]=uv.y;delta[a]=-dot(n,delta)/n[a];
    let h=p+delta;let key=levelKey(h,n,fine);let dst=stampSlot(key);surfaceSlots[dst].key=key;surfaceSlots[dst].value=packSurfel(l,2u,h*scale,n);}
}
@compute @workgroup_size(1) fn seedSecondary(){
  let d=vec3f(1,0,0);let h=traceTransport(P,d,24.,true);seedPatch(P+d*h.t,fastNormal(h,d),2.,true);
}
@compute @workgroup_size(1) fn seedBed(){
  let p=vec3f(8.,WATER_LEVEL-2.,8.);for(var i=0u;i<2u;i++){
    let d=refract(select(-UP,normalize(vec3f(.9,-.35,0)),i==1u),UP,.75);let ro=p+d*RAY_BIAS;
    let h=traceTransport(ro,d,48.,true);if(h.word!=0u){seedPatch(ro+d*h.t,fastNormal(h,d),2.,true);}}
}
@compute @workgroup_size(64) fn stageRace(@builtin(global_invocation_id) id:vec3u){cacheStage(id.x,P,UP,0u,true);}
@compute @workgroup_size(1) fn raceCount(){
  var valid=0u;for(var i=0u;i<128u;i++){valid+=u32(activeCacheList[i].dst!=CACHE_MISS);}
  measurement[0]=vec4f(f32(valid),f32(activeCacheList[127].dst!=CACHE_MISS),surfaceCache(P,UP),0.);
}
const HIGH=P+20.*UP; // all but extremely grazing cosine samples hit the real roof within the resident halo
@compute @workgroup_size(1) fn stageHigh(){cacheStage(0u,HIGH,UP,0u,true);cacheStage(1u,HIGH+.1*vec3f(1,0,0),UP,0u,true);cacheStage(2u,HIGH,UP,0u,false);cacheStage(3u,HIGH,UP,2u,true);}
@compute @workgroup_size(1) fn highInfo(){let key=surfaceKey(HIGH,UP);let j=residentSlot(key);if(j!=CACHE_MISS){measurement[0]=vec4f(surfaceCache(HIGH,UP),f32(cacheSamples(surfaceSlots[j].value)),0,0);}}
@compute @workgroup_size(1) fn stageFixture(){
  cacheStage(0u,P,UP,0u,true);cacheStage(1u,P+.1*vec3f(1,0,0),UP,0u,true);
  cacheStage(2u,P,UP,0u,false);cacheStage(3u,P,UP,2u,true);
}
@compute @workgroup_size(1) fn cacheInfo(){
  let r=surfaceCache(P,UP);let j=residentSlot(surfaceKey(P,UP));
  var count=0u;if(j!=CACHE_MISS){count=cacheSamples(surfaceSlots[j].value);}
  measurement[0]=vec4f(r,f32(count),surfaceCache(P,-UP),surfaceCache(P+vec3f(1,0,0),UP));
  var ready=0.;for(var i=0u;i<4u;i++){ready+=f32(activeCacheList[i].dst!=CACHE_MISS);}
  measurement[1]=vec4f(ready,f32(activeCacheList[0].dst!=CACHE_MISS),f32(activeCacheList[2].dst!=CACHE_MISS),f32(activeCacheList[3].dst!=CACHE_MISS));
}
@compute @workgroup_size(1) fn lookupAtEye(){
  let key=surfaceKey(cam.eye.xyz,UP);let query=surfaceCache(cam.eye.xyz,UP);
  measurement[0]=vec4f(f32(key.x&65535u),f32(key.x>>16u),f32(key.y&65535u),f32(key.y>>16u));measurement[1]=vec4f(query);
}
@compute @workgroup_size(1) fn lru(){
  let key=surfaceKey(P,UP);let start=4u*cacheSet(key);let ages=array<u32,4>(2u,5u,6u,7u);
  for(var j=0u;j<4u;j++){
    surfaceSlots[start+j].key=key+vec2u(0,j);surfaceSlots[start+j].value=65536u|0x3c00u;
    atomicStore(&surfaceSlots[start+j].used,ages[j]);
  }
  let sampled=surfaceCache(P,UP);let victim=stampSlot(key+vec2u(0,99));
  measurement[0]=vec4f(sampled,f32(victim-start),f32(atomicLoad(&surfaceSlots[start].used)),f32(residentSlot(key)-start));
}
@compute @workgroup_size(1) fn reflectedFootprint(){
  for(var i=0u;i<4u;i++){
    let p=P+vec3f((f32(i&1u)-.5)*.5,0,(f32(i>>1u)-.5)*.5);let key=surfaceKey(p,UP);let dst=stampSlot(key);
    surfaceSlots[dst].key=key;surfaceSlots[dst].value=packSurfel(4.*f32(i&1u),3u,p*2.,UP);
  }
  measurement[0]=vec4f(sampleCacheSmooth(P-vec3f(.001,0,0),UP).x,sampleCacheSmooth(P+vec3f(.001,0,0),UP).x,
    sampleCacheSmooth(P+.30*UP,UP).x,sampleCacheSmooth(P,normalize(vec3f(.5,1,0))).x);
}
@compute @workgroup_size(1) fn tierFixture(){
  seedPatch(P,UP,1.5,false);let far=cacheProbe(P,UP);seedPatch(P,UP,2.5,true);let near=cacheProbe(P,UP);
  measurement[0]=vec4f(far.xy,near.xy);let delta=vec3f(.55,0,0);
  measurement[1]=vec4f(f32(all(levelKey(P,UP,false)==levelKey(P+delta,UP,false))),f32(any(levelKey(P,UP,true)!=levelKey(P+delta,UP,true))),
    f32(nearSurface(cam.eye.xyz+24.*UP)),f32(nearSurface(cam.eye.xyz+23.999*UP)));
}
@compute @workgroup_size(1) fn separatedEnergy(){
  let key=surfaceKey(P,UP);let slot=residentSlot(key);let v=surfaceSlots[slot].value;
  measurement[0]=vec4f(outgoing(v),outgoing(v)*diffusePart(slot),f32(cacheSamples(v)),f32(atomicLoad(&surfaceSlots[slot].used)&AGE_MASK));
}
@compute @workgroup_size(1) fn provisionalInfo(){measurement[0]=cacheProbe(P,UP);}
@compute @workgroup_size(1) fn noiseFixture(){
  var mismatches=0.;var distinct=0.;var seen:array<u32,8>;
  for(var i=0u;i<256u;i++){let p=vec2u(i%16u,i/16u);let a=lightNoise(p,3u).x;let b=lightNoise(p+vec2u(16,0),3u).x;
    mismatches+=f32(a!=b);let rank=u32(a*256.);seen[rank/32u]|=1u<<(rank%32u);}
  for(var j=0u;j<8u;j++){distinct+=f32(countOneBits(seen[j]));}measurement[0]=vec4f(distinct,mismatches,0,0);
}
@compute @workgroup_size(16,16) fn emitCold(@builtin(global_invocation_id) id:vec3u){
  queueCold(P+vec3f(1,0,0),UP,id.xy,0u);queueCold(P+vec3f(2,0,0),UP,id.xy,1u);queueCold(P+vec3f(3,0,0),UP,id.xy,2u);
}
@compute @workgroup_size(1) fn coldInfo(){var counts=vec4f(0);for(var i=0u;i<128u;i++){
  let p=activeCacheList[i].p.x;let leg=select(0u,u32(clamp(round(p+32.-P.x),0.,3.)),p<0.);counts[leg]+=1.;}measurement[0]=counts;}
var<workgroup> stats:array<vec4f,256>;
@compute @workgroup_size(16,16) fn risFixture(@builtin(local_invocation_index) i:u32,@builtin(local_invocation_id) lane:vec3u){
  let q=lane.xy;let a=vec2i(q);let b=vec2i(vec2u((q.x+1u)%16u,q.y));let l=reservoirGI(HIGH,UP,q,u32(cam.options.w),a,b);
  stats[i]=vec4f(l.x,l.x*l.x,l.z,f32(oldProposal(a).y!=0u));workgroupBarrier();
  for(var k=128u;k>0u;k/=2u){if(i<k){stats[i]+=stats[i+k];}workgroupBarrier();}if(i==0u){measurement[0]=stats[0]/256.;}
}
var<workgroup> pathCheck:array<vec2f,128>;
@compute @workgroup_size(128) fn continuedFixture(@builtin(local_invocation_index) i:u32){
  var sums=vec2f(0.);let point=BounceSample(P,0.,UP,0.,1.,1.,true,false);
  for(var rep=0u;rep<16u;rep++){sums+=continuedL(point,avalanche(i+128u*rep));}pathCheck[i]=sums;workgroupBarrier();
  for(var k=64u;k>0u;k/=2u){if(i<k){pathCheck[i]+=pathCheck[i+k];}workgroupBarrier();}
  if(i==0u){measurement[0]=vec4f(pathCheck[0]/2048.,0,0);}
}
@compute @workgroup_size(1) fn screenRange(){
  let d=normalize(vec3f(1,.24,0));let screenRay=gatherLocal(P,d,false);let cached=gatherRay(P,d);
  measurement[0]=vec4f(screenRay.l,screenRay.known,cached.l,cached.known);
  let prior=vec4f(.5,1.,3.,0.);measurement[1]=vec4f(screenSample(screenRay,4.,prior,false).x,screenSample(screenRay,4.,prior,true).x,0.,0.);
}
@compute @workgroup_size(1) fn opticalLegs(){
  let q=vec3f(8.,WATER_LEVEL-2.,8.);let rd=normalize(vec3f(.9,-.35,0));
  measurement[0]=vec4f(waterTerms(q,rd,vec2u(3,5)),waterReflectance(rd,UP)*sky(reflect(rd,UP)));
  measurement[1]=vec4f(waterTerms(q,-UP,vec2u(3,5)),0.);
}
@compute @workgroup_size(1) fn waterMeasurement(){
  let q=vec3f(8.,WATER_LEVEL-2.,8.);let n=vec3f(-1,0,0);
  measurement[0]=vec4f(caustic(q+UP,n),caustic(q+UP,UP));
  measurement[1]=vec4f(caustic(q+UP*.04,n),caustic(q+UP*5.6,n));
  let normalAt=waterNormal(q);measurement[2]=vec4f(normalAt,waterReflectance(vec3f(0,-1,0),normalAt));
  measurement[3]=vec4f(dot(waterTerms(q,-UP,vec2u(3,5)),vec3f(1)),sky(UP),waterReflectance(normalize(vec3f(.99,-.1,0)),UP),0.);
}
`;

test('GPU: measured surface transport, four-way cache, and independently gated water paths',{
  skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN to run actual GPU acceptance',timeout:120_000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
  const gpu=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]);
  const adapter=await gpu.requestAdapter({powerPreference:'high-performance'});assert.ok(adapter,'Dawn adapter');
  const device=await adapter.requestDevice(),errors=[];t.after(()=>device.destroy());
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
  const source=(await Promise.all(['scene','light'].map(n=>readFile(new URL(`sdf-${n}.wgsl`,base),'utf8')))).join('\n');
  const module=device.createShaderModule({code:`const WATER_LEVEL=${KIT_WATER};const SKY_BOUNDARY_Y=${SKY_BOUNDARY_Y};\n`+source+fixtures});
  const messages=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
  assert.deepEqual(messages.map(m=>`${m.lineNum}:${m.linePos} ${m.message}`),[]);
  const B=GPUBufferUsage,T=GPUTextureUsage,q=device.queue,res={};
  const buf=(binding,size,usage,label)=>{const buffer=device.createBuffer({label,size,usage});res[binding]={buffer};return buffer;};
  const S=B.STORAGE|B.COPY_DST;
  const cam=buf(0,192,B.UNIFORM|B.COPY_DST,'local fixture camera');
  const table=buf(1,8192,S,'fixture primitive list'),shapes=buf(2,8192,S,'fixture solids');
  const atlas=buf(6,(65536+32768)*4*16,S,'four-way surface cache');buf(7,128*64,S,'active list');
  const election=buf(8,98304*4,S,'set election');buf(36,128*32,S,'deferred cold hits');const blue=buf(10,256,S,'rank permutation');
  q.writeBuffer(blue,0,Uint8Array.from({length:256},(_,i)=>(i*103+17)&255));
  const reservoirs=[32,33].map(binding=>{const tex=device.createTexture({size:[16,16],format:'rgba32uint',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING|T.COPY_SRC|T.COPY_DST});res[binding]=tex.createView();return tex;});
  const out=buf(40,64,B.STORAGE|B.COPY_SRC,'measurement');
  const staging=device.createBuffer({size:64,usage:B.MAP_READ|B.COPY_DST});
  const volume=(k,n,format)=>{const v=device.createTexture({size:[n,n,n],dimension:'3d',format,usage:T.TEXTURE_BINDING|T.COPY_DST});res[k]=v.createView();return v;};
  const tiles=volume(4,72,'r16uint'),tags=volume(5,9,'rgba32sint');
  // Resolved empty neighbours are not unknown neighbours. Cover both ends of
  // every 56 m beam, then remove this halo explicitly in the streaming test.
  const halo=resident=>{const a=new Int32Array(9**3*4),mod=(i,n)=>(i%n+n)%n;
    if(resident)for(let y=-4;y<=4;y++)for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){
      a.set([mod(x,65536),mod(y,65536),mod(z,65536),256],4*(mod(x,9)+9*(mod(z,9)+9*mod(y,9))));
    }
    q.writeTexture({texture:tags},a,{bytesPerRow:9*16,rowsPerImage:9},[9,9,9]);};
  halo(true);
  q.writeTexture({texture:tiles,origin:[2,2,0]},new Uint16Array([2]),{},[1,1,1]);
  function pose({frame=1,time=0,chunk=[0,0,0],eye=[8,0,8],ripple=null,budget=4,w=1,h=1,samples=1,salt=0}={}){
    const data=new ArrayBuffer(192),f=new Float32Array(data),i=new Int32Array(data),u=new Uint32Array(data);
    f.set(eye);f[15]=time;i[19]=salt;f[43]=samples;u.set([w,h,frame,budget],20);for(let n=0;n<4;n++)f[27+4*n]=-100;
    if(ripple)f.set(ripple,24);i.set(chunk,44);q.writeBuffer(cam,0,data);
  }
  const box=(x0,y0,z0,x1,y1,z1,k=0)=>[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,k,(x1-x0)/2,(y1-y0)/2,(z1-z0)/2,0];
  const closed=[box(0,0,0,4,.1,4),box(0,3.9,0,4,4,4),box(0,0,0,.1,4,4),box(3.9,0,0,4,4,4),box(0,0,0,4,4,.1),box(0,0,3.9,4,4,4)];
  function scene(items=[],wet=false){
    q.writeBuffer(table,0,new Uint32Array([8,0,0,0,8,items.length,0,+wet,...items.map((_,i)=>i)]));
    if(items.length)q.writeBuffer(shapes,0,new Float32Array(items.flat()));
    q.writeTexture({texture:tags},new Int32Array([0,0,0,256|1|(+wet<<9)|(+wet<<17)]),{},[1,1,1]);
  }
  const shared=[0,1,2,4,5],layouts={illumination:[...shared,6,10,40],secondary:[...shared,6,40],
    stageFixture:[...shared,7,8,10,36],stageHigh:[...shared,7,8,10,36],highInfo:[0,6,40],stageRace:[...shared,7,8,10,36],raceCount:[0,6,7,40],seedSecondary:[...shared,6],seedBed:[...shared,6],opticalLegs:[...shared,6,36,40],
    updateRadianceCache:[...shared,6,7,8,10,36],cachePublish:[0,6,7],cacheInfo:[0,6,7,40],lookupAtEye:[0,6,40],lru:[0,6,40],
    tierFixture:[0,6,40],provisionalInfo:[0,6,40],separatedEnergy:[0,6,40],noiseFixture:[0,10,40],emitCold:[0,36],coldInfo:[7,40],risFixture:[...shared,6,10,32,33,36,40],
    continuedFixture:[...shared,6,40],screenRange:[...shared,6,40],reflectedFootprint:[0,6,40],waterMeasurement:[...shared,6,36,40]};
  const pipes={};await Promise.all(Object.entries(layouts).map(async([name,binds])=>{
    const p=await device.createComputePipelineAsync({layout:'auto',compute:{entryPoint:name,module}});
    pipes[name]=[p,device.createBindGroup({layout:p.getBindGroupLayout(0),entries:binds.map(binding=>({binding,resource:res[binding]}))})];
  }));
  function dispatch(enc,name,x=1){const [p,g]=pipes[name],pass=enc.beginComputePass();pass.setPipeline(p);pass.setBindGroup(0,g);pass.dispatchWorkgroups(x);pass.end();}
  async function measure(name,n=4){const enc=device.createCommandEncoder();dispatch(enc,name);enc.copyBufferToBuffer(out,0,staging,0,64);q.submit([enc.finish()]);
    await staging.mapAsync(GPUMapMode.READ);const a=Array.from(new Float32Array(staging.getMappedRange(),0,n));staging.unmap();return a;}
  function update(reset=false,entry='stageFixture'){const enc=device.createCommandEncoder();if(reset)enc.clearBuffer(atlas);enc.clearBuffer(election);
    for(const name of [entry,'updateRadianceCache','cachePublish'])dispatch(enc,name);q.submit([enc.finish()]);}
  pose();scene();const open=await measure('illumination',8);assert.ok(open[0]>1&&open[4]>1.6&&open[4]<3.5&&open[5]===0&&open[6]===0,`open sky/sun ${open}`);
  close(open[7],1.6,1e-4,'horizon sky');assert.ok(open[3]>3.39);
  // Independent expected hemispherical sky + diffuse area sun. The path solver
  // must not double-count its cached endpoint or drop inverse-depth probability.
  const extendedOpen=await measure('continuedFixture');const solar=.84*9.5*.78/Math.hypot(.42,.78,.46)/Math.PI;
  close(extendedOpen[0],open[4]+solar,.25,'long path reproduces a real exposed diffuse surface');
  const limited=await measure('screenRange',8);assert.deepEqual(limited.slice(0,2),[0,0]);assert.ok(limited[2]>1.6&&limited[3]===1);
  assert.deepEqual(limited.slice(4,6),[.5,0],'24 m screen misses use receiver GI only as provisional display, not a certified escape or a raw sample');
  // Centre the disk on the *physical* silhouette, the side/top mitre corner
  // 18 mm below the slab top (the ray starts 3 mm above the receiver).
  scene([box(0,2.95,0,2-.42/.78*(3.05-.018-2.003),3.05,4)]);const partial=await measure('illumination');
  assert.equal(partial[0],0);assert.ok(partial[1]>.32*open[1]&&partial[1]<.68*open[1]&&partial[2]>.95*open[2],`finite disk penumbra ${partial}`);
  scene(closed);const dark=await measure('illumination',8);assert.deepEqual(dark.slice(0,3),[0,0,0]);assert.deepEqual(dark.slice(4,7),[0,1,0],'sealed room: all rays hit, exactly zero artificial light');
  const extendedDark=await measure('continuedFixture');assert.equal(extendedDark[0],0,'no cache, sun, or sky source in a closed black enclosure');
  report(t,'bounded continuation open / sealed',[extendedOpen,extendedDark]);
  const wall=box(3.45,0,0,3.55,4,4);scene([wall]);const bounce=await measure('secondary',8);
  scene([wall,box(2.62,2.94,2.28,3.14,3.08,2.90)]);const blocked=await measure('secondary',8);
  assert.ok(bounce[0]===0&&bounce[1]===1&&bounce[2]>3.3&&bounce[3]===0&&bounce[4]>.4,`cold GI hit is not a solar estimator; independently measured wall sunlight ${bounce}`);
  assert.deepEqual(blocked.slice(0,2),[0,1]);assert.equal(blocked[4],0,'occluder on the wall-to-sun segment removes actual direct lighting');
  {const enc=device.createCommandEncoder();dispatch(enc,'seedSecondary');q.submit([enc.finish()]);}
  const fed=await measure('secondary');close(fed[0],2.,1e-5,'secondary hit reads FULL outgoing L, with no second sun nor extra albedo');
  report(t,'open / penumbra / sealed / one-bounce / secondary shadow / irradiance feedback',[open,partial,dark,bounce,blocked,fed]);

  halo(false);scene();pose();update(true);const provisional=await measure('illumination',8),uncertain=await measure('cacheInfo');
  const provisionalSlot=await measure('provisionalInfo');assert.ok(provisionalSlot[3]>.99);close(provisional[1],open[1],1e-4,'overhead-witnessed provisional display sun survives a one-page start');assert.equal(uncertain[1],1,'partially covered cache update is published immediately with count one');assert.ok(uncertain[0]>=0&&uncertain[0]<open[1]+open[4]);
  halo(false);const missing=await measure('illumination',8);assert.deepEqual(missing.slice(0,3),[0,0,0]);assert.deepEqual(missing.slice(4,7),[0,0,0],'rays originating in missing space do not invent illumination');
  pose({frame:2});update();const retained=await measure('provisionalInfo');close(retained[0],provisionalSlot[0],.001,'no evidence cannot erase the last same-plane measurement');assert.equal(retained[3],1);
  report(t,'one-page witnessed display sun / confidence-one provisional atlas',[provisional[1],uncertain]);halo(true);
  pose({budget:128});scene();{const enc=device.createCommandEncoder();enc.clearBuffer(atlas);enc.clearBuffer(election);
    for(const entry of ['stageRace','updateRadianceCache','cachePublish'])dispatch(enc,entry,2);q.submit([enc.finish()]);}
  const race=await measure('raceCount');assert.deepEqual(race.slice(0,2),[2,1],'two GPU workgroups publish exactly one elected lane per resolution');assert.ok(race[2]>1.6);
  pose();scene();update(true);const fresh=await measure('cacheInfo',8);assert.ok(fresh[0]>1.6&&fresh[0]<5.6);assert.deepEqual(fresh.slice(1),[1,0,0,1,0,0,0], 'one winner; no adjacent, opposite-face, water or rejected record');
  const separated=await measure('separatedEnergy');assert.ok(separated[1]>1.5&&separated[1]<separated[0]);
  close(separated[0]-separated[1],.84*9.5*.78/Math.hypot(.42,.78,.46)/Math.PI,.05,'world GI-only prior excludes independently estimated area sun');
  // At ground level some grazing rays legitimately need nonresident pages
  // before reaching y=22. Measure EMA on a high deck with a fully finite path.
  pose({eye:[8,20,8]});update(true,'stageHigh');for(let f=2;f<=24;f++){pose({frame:f,eye:[8,20,8]});update(false,'stageHigh');}
  const converged=await measure('highInfo');assert.ok(converged[1]>=21&&converged[1]<=24,`certified high deck sample count ${converged}`);
  q.writeTexture({texture:tiles,origin:[2,2,5]},new Uint16Array([2]),{},[1,1,1]);scene(closed);
  q.writeTexture({texture:tags},new Int32Array([0,0,0,256|1|16]),{},[1,1,1]);pose({frame:25,eye:[8,20,8]});update(false,'stageHigh');
  const decay=await measure('highInfo');close(decay[0]/converged[0],23/24,.001,'bounded EMA on a now dark gather');
  q.writeTexture({texture:tiles,origin:[2,2,5]},new Uint16Array([0]),{},[1,1,1]);scene(closed);pose({frame:25});
  update(true);const blackCache=await measure('cacheInfo');assert.deepEqual(blackCache,[0,1,0,0],'completely dark entry retains a real sample count');
  scene();pose();update(true);const local=await measure('lookupAtEye',8);
  pose({chunk:[1,0,0],eye:[-24,0,8]});assert.deepEqual(await measure('lookupAtEye',8),local,'identical physical surfel survives camera rebase');
  pose({chunk:[-8388608,41,20]});const remote=await measure('lookupAtEye',8);assert.notDeepEqual(remote.slice(0,4),local.slice(0,4));assert.equal(remote[4],0);
  pose({chunk:[-8388607,41,20],eye:[-24,0,8]});assert.deepEqual(await measure('lookupAtEye',8),remote,'no f32 precision loss even at remote origins');
  pose({chunk:[-8388607,41,20],eye:[-24,0,8],salt:47});assert.notDeepEqual((await measure('lookupAtEye',8)).slice(0,4),remote.slice(0,4),'i32 alias cannot share a surfel across high world epochs');
  pose({frame:51});const eviction=await measure('lru');assert.deepEqual(eviction,[1,1,51,0],'read refreshes age and evicts next least recently used way');
  const footprint=await measure('reflectedFootprint');
  close(footprint[0],1.992,.002,'left of metre boundary');close(footprint[1],2.008,.002,'right of metre boundary');
  assert.deepEqual(footprint.slice(2),[0,0],'reject reflected irradiance from a different plane or tilted normal');
  report(t,'cache fresh / converged / decay / remote key / LRU / reflected footprint',[fresh,converged,decay,remote.slice(0,4),eviction,footprint]);

  function clearAtlas(){const e=device.createCommandEncoder();e.clearBuffer(atlas);q.submit([e.finish()]);}clearAtlas();
  pose();assert.deepEqual(await measure('tierFixture',8),[1.5,2,2.5,1,1,1,0,1],'fine 0.5 m, fallback 1 m and exact 24 m tier cut');
  const noise=await measure('noiseFixture');assert.equal(noise[0],256);assert.ok(noise[1]>240,'adjacent dispatch tiles cannot repeat a blue rank pattern');
  pose({frame:76,w:32,h:16,budget:128});{const e=device.createCommandEncoder();dispatch(e,'emitCold',2);q.submit([e.finish()]);}
  pose({frame:77,w:32,h:16,budget:128,chunk:[1,0,0]});{const e=device.createCommandEncoder();dispatch(e,'stageRace',2);q.submit([e.finish()]);}
  const injections=await measure('coldInfo');assert.deepEqual(injections,[92,25,5,6],'exact GI/reflection/refraction queue ownership and signed rebase');
  scene();clearAtlas();let sumRIS=0,oldFraction=0;
  for(let f=1;f<=24;f++){
    pose({frame:f,w:32,h:16,samples:1+f%2});const m=await measure('risFixture');if(f>2){sumRIS+=m[0];oldFraction+=m[3];}assert.ok(m.every(Number.isFinite));
    const e=device.createCommandEncoder();e.copyTextureToTexture({texture:reservoirs[1]},{texture:reservoirs[0]},[16,16]);q.submit([e.finish()]);
  }
  assert.equal(oldFraction/22,1);close(sumRIS/22,open[4],.14,'reused directional sky preserves scalar energy rather than selecting the brightest donor');
  // The roof is 2 m above HIGH: nearly every open cosine sample is inside the
  // strict screen radius. Then install the same room AT that high deck, so old
  // reservoir donors are still present but every re-traced path is blocked.
  q.writeTexture({texture:tiles,origin:[2,2,5]},new Uint16Array([2]),{},[1,1,1]);scene(closed);q.writeTexture({texture:tags},new Int32Array([0,0,0,256|1|16]),{},[1,1,1]);pose({frame:25,w:32,h:16});const occludedRIS=await measure('risFixture');assert.deepEqual(occludedRIS,[0,0,0,1],'every old bright donor is re-evaluated behind the new occluder');
  q.writeTexture({texture:tiles,origin:[2,2,5]},new Uint16Array([0]),{},[1,1,1]);
  report(t,'D4 unique/different ranks, cold queue and reprojected RIS',[noise.slice(0,2),injections,sumRIS/22,open[4],occludedRIS]);
  const W=KIT_WATER,water=(d=.08)=>[box(0,W-.004,0,4,W,4,7),box(0,.01,0,4,W-d,4)];
  pose();
  // Snell's eta=.75 ray reaches this tiny patch at x≈2.27. Both a vertical
  // ray and an unrefracted grazing ray (x≈2.72) provably miss it.
  scene([box(0,W-.004,0,4,W,4,7),box(2.21,.01,1.8,2.38,W-.28,2.2)],true);
  async function warmBed(){const enc=device.createCommandEncoder();enc.clearBuffer(atlas);dispatch(enc,'seedBed');q.submit([enc.finish()]);}await warmBed();const optics=await measure('opticalLegs',8);close(optics[0],optics[3],1e-5,'missing reflection returns directional sky times Fresnel');
  assert.ok(optics[1]===0&&optics[2]>0,'bed Lout enters exactly once as diffuse transmission');assert.deepEqual(optics.slice(5,7),[0,0],'vertical transmission misses the offset submerged patch');
  scene([...water(),box(3.12,W+.20,1.70,3.24,W+.75,2.30)],true);const mirrorHit=await measure('opticalLegs');
  assert.ok(mirrorHit[0]<.8*mirrorHit[3],`an actual masonry hit replaces the sky in the mirror: ${mirrorHit}`);
  report(t,'offset refracted patch and masonry reflection',[optics,mirrorHit]);
  scene(water(),true);await warmBed();const wet=await measure('waterMeasurement',16);
  assert.ok(wet[0]>0&&wet[1]>0,`both light paths ${wet}`);assert.deepEqual(wet.slice(2,8),[0,0,0,0,0,0]);assert.deepEqual(wet.slice(8,11),[0,1,0]);
  close(wet[11],.0204,1e-5,'normal-incidence Fresnel');assert.ok(wet[14]>.5&&wet[12]>0);
  scene(water(.28),true);await warmBed();const deep=await measure('waterMeasurement',16),reflection=wet[11]*wet[13];
  close((deep[12]-reflection)/(wet[12]-reflection),Math.exp(-2.2*(.28-.08)),.003,'depth-dependent Beer attenuation of real bed');
  scene([...water(),box(0,W+1.6,0,1.05,W+1.65,4)],true);const skylit=await measure('waterMeasurement',2);
  assert.equal(skylit[0],0,'small roof blocks oblique sun');assert.ok(skylit[1]>0,'open overhead oculus still drives reflected diffuse sky');
  scene([...water(),box(0,W+1.6,0,4,W+1.65,4)],true);assert.deepEqual(await measure('waterMeasurement',2),[0,0],'covered water cannot paint caustics');
  scene([...water(),box(1.59,W+.44,1,1.78,W+.56,3)],true);assert.deepEqual(await measure('waterMeasurement',2),[0,0],'baffle on water-to-wall segment rejects both caustic lobes');
  scene();assert.deepEqual(await measure('waterMeasurement',2),[0,0],'dry geometry receives no caustics');
  pose({time:1.75});scene(water(),true);const timed=await measure('waterMeasurement',12);assert.ok(Math.abs(timed[0]-wet[0])+Math.abs(timed[1]-wet[1])>.001);
  assert.deepEqual(timed.slice(8,11),[0,1,0],'no idle ripples on the reflection normal');
  pose({time:.5,ripple:[7.45,W-2,8,0]});const disturbed=await measure('waterMeasurement',12);assert.ok(Math.abs(disturbed[8])>.015,'local footstep disturbs only the wavefront');
  report(t,'water [direct,sky] / skylight only / moving flux / bed shallow,deep / disturbed normal',[[wet[0],wet[1]],skylit,timed.slice(0,2),[wet[12],deep[12]],disturbed.slice(8,11)]);
  assert.deepEqual(errors,[]);report(t,'adapter',{vendor:adapter.info.vendor,device:adapter.info.description});
});

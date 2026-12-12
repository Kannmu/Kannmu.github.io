// STRATA_DAWN=file:///.../node_modules/webgpu/index.js enables native readbacks.
// This executes the production intersection, BRDF, water and cache shaders. Only
// the synthetic room and the small measurement/dispatch entry points are fixtures.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {KIT_WATER} from '../../../public/games/strata-courts/kit-catalog.js';

const base=new URL('../../../public/games/strata-courts/',import.meta.url);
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
@compute @workgroup_size(1) fn sampleTileRanks(){
  var horizontal=0u;var vertical=0u;var seen:array<u32,8>;
  for(var i=0u;i<256u;i++){
    let p=vec2u(i&15u,i>>4u);let a=lightNoise(p,3u).x;
    horizontal+=u32(a==lightNoise(p+vec2u(16,0),3u).x);
    vertical+=u32(a==lightNoise(p+vec2u(0,16),3u).x);
    let rank=u32(a*256.);seen[rank/32u]|=1u<<(rank%32u);
  }
  var bins=0u;for(var i=0u;i<8u;i++){bins+=countOneBits(seen[i]);}
  measurement[0]=vec4f(f32(horizontal),f32(vertical),f32(bins),0.);
}
@compute @workgroup_size(1) fn illumination(){
  var lo=100.;var hi=0.;var mean=0.;var gi=vec3f(0.);
  for(var i=0u;i<128u;i++){
    let rand=vec2f((f32(i)+.5)/128.,fract(f32(i)*.618034));
    let v=transportDirect(P,UP,UP,rand);lo=min(lo,v);hi=max(hi,v);mean+=v/128.;
    gi+=transportGI(P,UP,vec2u(i%16u,i/16u),2u).xyz/128.;
  }measurement[0]=vec4f(lo,mean,hi,sky(UP));measurement[1]=vec4f(gi,sky(vec3f(1,0,0)));
}
@compute @workgroup_size(1) fn secondary(){
  measurement[0]=vec4f(gatherRay(P,vec3f(1,0,0),36.,vec2f(.5)).xy,gatherRay(P,UP,36.,vec2f(.5)).xy);
}
@compute @workgroup_size(1) fn seedSecondary(){
  let d=vec3f(1,0,0);let h=traceTransport(P,d,36.,true);let p=P+d*h.t;let n=normal(h,d);
  let key=surfaceKey(p,n);let dst=stampSlot(key);surfaceSlots[dst].key=key;surfaceSlots[dst].value=packSurfel(2.,2u,p,n);
}
@compute @workgroup_size(64) fn stageRace(@builtin(global_invocation_id) id:vec3u){cacheStage(id.x,P,UP,0u,true);}
@compute @workgroup_size(1) fn raceCount(){
  var valid=0u;for(var i=0u;i<128u;i++){valid+=u32(activeCacheList[i].dst!=CACHE_MISS);}
  measurement[0]=vec4f(f32(valid),f32(activeCacheList[127].dst!=CACHE_MISS),surfaceCache(P,UP),0.);
}
@compute @workgroup_size(1) fn stageFixture(){
  cacheStage(0u,P,UP,0u,true);cacheStage(1u,P+.1*vec3f(1,0,0),UP,0u,true);
  cacheStage(2u,P,UP,0u,false);cacheStage(3u,P,UP,3u,true);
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
    surfaceSlots[start+j].key=key+vec2u(0,j);surfaceSlots[start+j].value=packSurfel(1.,1u,P,UP);
    atomicStore(&surfaceSlots[start+j].used,ages[j]);
  }
  let sampled=surfaceCache(P,UP);let victim=stampSlot(key+vec2u(0,99));
  measurement[0]=vec4f(sampled,f32(victim-start),f32(atomicLoad(&surfaceSlots[start].used)),f32(residentSlot(key)-start));
}
@compute @workgroup_size(1) fn reflectedFootprint(){
  for(var i=0u;i<4u;i++){
    let p=P+vec3f(f32(i&1u)-.5,0,f32(i>>1u)-.5);let key=surfaceKey(p,UP);let dst=stampSlot(key);
    surfaceSlots[dst].key=key;surfaceSlots[dst].value=packSurfel(4.*f32(i&1u),3u,p,UP);
  }
  measurement[0]=vec4f(reflectedLight(P-vec3f(.001,0,0),UP),reflectedLight(P+vec3f(.001,0,0),UP),
    reflectedLight(P+.30*UP,UP),reflectedLight(P,normalize(vec3f(.5,1,0))));
}
@compute @workgroup_size(1) fn opticalLegs(){
  let q=vec3f(8.,WATER_LEVEL-2.,8.);let rd=normalize(vec3f(.9,-.35,0));
  let a=waterTerms(q,rd,vec2u(3,5));let b=waterTerms(q,-UP,vec2u(3,5));
  measurement[0]=vec4f(a.mirror,a.bed,waterReflectance(rd,waterNormal(q))*sky(reflect(rd,waterNormal(q))));
  measurement[1]=vec4f(b.mirror,b.bed,0.);
}
@compute @workgroup_size(1) fn radiometry(){
  let up=vec3f(0,1,0);
  measurement[0]=vec4f(transmission(.2)*transmission(.3),transmission(.5),SKY_MEAN,sky(-up));
  var sum=0.;for(var i=0u;i<2048u;i++){
    sum+=sky(cosineRay(up,vec2f((f32(i)+.5)/2048.,fract(.618034*f32(i)))));
  }
  let r2=SUN_RADIUS*SUN_RADIUS;
  measurement[1]=vec4f(sum/2048.,(environment(SUN)-sky(SUN))*PI_L*r2/(1.+r2),waterReflectance(-up,up),waterReflectance(vec3f(1,0,0),up));
  // Bright samples would round to the same raw second moment in f16.
  let a=mergeMoments(vec2f(32.,0.),vec2f(32.125,0.),.5);
  measurement[2]=vec4f(a,mergeMoments(a,vec2f(32.25,0.),1./3.));
  var worst=0.;var bad=0.;
  for(var i=0u;i<2048u;i++){
    let n=cosineRay(select(up,-up,(i&1u)!=0u),vec2f((f32(i)+.5)/2048.,fract(.618034*f32(i))));
    let g=geometry(geometryWord(n,i%80u,i%8u));worst=max(worst,length(n-unOct(g.xy)));
    bad+=f32(g.z!=f32(i%80u)||g.w!=f32(i%8u));
  }
  measurement[3]=vec4f(worst,bad,geometry(geometryWord(up,7u,0u)).xy);
}
@compute @workgroup_size(1) fn wetIdentity(){
  let key=fieldKey(P,UP,true);let dst=stampSlot(key);
  surfaceSlots[dst].key=key;surfaceSlots[dst].value=packSurfel(2.,2u,P,UP);
  measurement[0]=vec4f(fieldLight(P,UP,true),surfaceCache(P,UP),fieldLight(P+.18*UP,UP,true),fieldLight(P,UP,true));
}
@compute @workgroup_size(1) fn waterMeasurement(){
  let q=vec3f(8.,WATER_LEVEL-2.,8.);let n=vec3f(-1,0,0);
  let zenith=poolExitance(q,UP,vec2f(0.),vec2u(0),0u);
  measurement[0]=vec4f(caustic(q+UP,n,SUN),zenith.x,caustic(q+UP,UP,SUN),zenith.x-sky(UP));
  measurement[1]=vec4f(caustic(q+17.*UP,n,SUN),caustic(q+UP,-n,SUN),caustic(q+UP,UP,SUN),0.);
  let normalAt=waterNormal(q);measurement[2]=vec4f(normalAt,waterReflectance(vec3f(0,-1,0),normalAt));
  let terms=waterTerms(q,-UP,vec2u(3,5));let through=refract(-UP,normalAt,.75);
  let bed=q+through*(RAY_BIAS+terms.distance);
  let incident=bedBeam(bed,UP,-through,q.y,lightNoise(vec2u(3,5),25u)).x;
  measurement[3]=vec4f(terms.bed.x/incident,sky(UP),waterReflectance(normalize(vec3f(.99,-.1,0)),UP),terms.distance);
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
  const source=(await Promise.all(['scene','light','frame'].map(n=>readFile(new URL(`sdf-${n}.wgsl`,base),'utf8')))).join('\n');
  const module=device.createShaderModule({code:`const WATER_LEVEL=${KIT_WATER};\n`+source+fixtures});
  const messages=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
  assert.deepEqual(messages.map(m=>`${m.lineNum}:${m.linePos} ${m.message}`),[]);
  const B=GPUBufferUsage,T=GPUTextureUsage,q=device.queue,res={};
  const buf=(binding,size,usage,label)=>{const buffer=device.createBuffer({label,size,usage});res[binding]={buffer};return buffer;};
  const S=B.STORAGE|B.COPY_DST;
  const cam=buf(0,192,B.UNIFORM|B.COPY_DST,'local fixture camera');
  const table=buf(1,8192,S,'fixture primitive list'),shapes=buf(2,8192,S,'fixture solids');
  const atlas=buf(6,2**18*16,S,'four-way surface cache');buf(7,128*64,S,'active list');
  const election=buf(8,65536*4,S,'set election');const blue=buf(10,256,S,'rank permutation');
  q.writeBuffer(blue,0,Uint8Array.from({length:256},(_,i)=>(i*103+17)&255));
  // Cold history binds the production reprojection inputs but contributes
  // no radiance to these isolated reflection/refraction measurements.
  buf(23,128,B.UNIFORM,'invalid previous pose');
  for(const [k,format] of [[21,'r32float'],[22,'r32uint'],[24,'rgba16float']]){
    res[k]=device.createTexture({size:[1,1],format,usage:T.TEXTURE_BINDING}).createView();
  }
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
  function pose({frame=1,time=0,chunk=[0,0,0],eye=[8,0,8],ripple=null,budget=4}={}){
    const data=new ArrayBuffer(192),f=new Float32Array(data),i=new Int32Array(data),u=new Uint32Array(data);
    f.set(eye);f[15]=time;u.set([1,1,frame,budget],20);for(let n=0;n<4;n++)f[27+4*n]=-100;
    if(ripple)f.set(ripple,24);i.set(chunk,44);q.writeBuffer(cam,0,data);
  }
  const box=(x0,y0,z0,x1,y1,z1,k=0)=>[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,k,(x1-x0)/2,(y1-y0)/2,(z1-z0)/2,0];
  const closed=[box(0,0,0,4,.1,4),box(0,3.9,0,4,4,4),box(0,0,0,.1,4,4),box(3.9,0,0,4,4,4),box(0,0,0,4,4,.1),box(0,0,3.9,4,4,4)];
  function scene(items=[],wet=false){
    q.writeBuffer(table,0,new Uint32Array([8,0,0,0,8,items.length,0,+wet,...items.map((_,i)=>i)]));
    if(items.length)q.writeBuffer(shapes,0,new Float32Array(items.flat()));
    q.writeTexture({texture:tags},new Int32Array([0,0,0,256|1|(+wet<<9)|(+wet<<17)]),{},[1,1,1]);
  }
  const shared=[0,1,2,4,5],layouts={radiometry:[40],wetIdentity:[0,6,40],sampleTileRanks:[0,10,40],illumination:[...shared,6,10,40],secondary:[...shared,6,40],
    stageFixture:[0,7,8],stageRace:[0,7,8],raceCount:[0,6,7,40],seedSecondary:[...shared,6],opticalLegs:[...shared,6,10,21,22,23,24,40],
    updateRadianceCache:[...shared,6,7,8,10],cachePublish:[0,6,7],cacheInfo:[0,6,7,40],lookupAtEye:[0,6,40],lru:[0,6,40],
    reflectedFootprint:[0,6,40],waterMeasurement:[...shared,6,10,21,22,23,24,40]};
  const pipes={};await Promise.all(Object.entries(layouts).map(async([name,binds])=>{
    const p=await device.createComputePipelineAsync({layout:'auto',compute:{entryPoint:name,module}});
    pipes[name]=[p,device.createBindGroup({layout:p.getBindGroupLayout(0),entries:binds.map(binding=>({binding,resource:res[binding]}))})];
  }));
  function dispatch(enc,name,x=1){const [p,g]=pipes[name],pass=enc.beginComputePass();pass.setPipeline(p);pass.setBindGroup(0,g);pass.dispatchWorkgroups(x);pass.end();}
  async function measure(name,n=4){const enc=device.createCommandEncoder();dispatch(enc,name);enc.copyBufferToBuffer(out,0,staging,0,64);q.submit([enc.finish()]);
    await staging.mapAsync(GPUMapMode.READ);const a=Array.from(new Float32Array(staging.getMappedRange(),0,n));staging.unmap();return a;}
  function update(reset=false){const enc=device.createCommandEncoder();if(reset)enc.clearBuffer(atlas);enc.clearBuffer(election);
    for(const name of ['stageFixture','updateRadianceCache','cachePublish'])dispatch(enc,name);q.submit([enc.finish()]);}
  pose();
  const photometry=await measure('radiometry',16);
  close(photometry[0],photometry[1],1e-6,'extinction composes along both legs');
  close(photometry[2],photometry[4],.001,'cosine sky quadrature');assert.equal(photometry[3],0);
  close(photometry[5],14,.0001,'disk integral matches solar irradiance');close(photometry[6],1/49,1e-6,'normal incidence');assert.equal(photometry[7],1);
  for(const [i,v] of [32.0625,.00390625,32.125,1/96].entries())close(photometry[i+8],v,.00001,'centered variance');
  assert.ok(photometry[12]<.0022,'octahedral direction error');assert.deepEqual(photometry.slice(13),[0,0,1]);
  report(t,'radiometry',photometry);
  const [horizontal,vertical,ranks]=await measure('sampleTileRanks');
  assert.equal(ranks,256,'each tile must retain the full rank permutation');
  assert.ok(horizontal<32&&vertical<32,`adjacent tiles repeat ${horizontal}/256 and ${vertical}/256 ranks`);
  scene();const open=await measure('illumination',8);assert.ok(open[0]>1&&Math.abs(open[4]-.79*photometry[4])<.09&&open[5]===0&&open[6]===0,`open sky/sun ${open}`);
  close(open[7],.735753,1e-4,'horizon sky');close(open[3],.560256,1e-4,'zenith sky');
  // Centre the disk on the *physical* silhouette, the side/top mitre corner
  // 18 mm below the slab top (the ray starts 3 mm above the receiver).
  scene([box(0,2.95,0,2-.42/.78*(3.05-.018-2.003),3.05,4)]);const partial=await measure('illumination');
  assert.equal(partial[0],0);assert.ok(partial[1]>.32*open[1]&&partial[1]<.68*open[1]&&partial[2]>.95*open[2],`finite disk penumbra ${partial}`);
  scene(closed);const dark=await measure('illumination',8);assert.deepEqual(dark.slice(0,3),[0,0,0]);assert.deepEqual(dark.slice(4,7),[0,1,0],'sealed room: all rays hit, exactly zero artificial light');
  const wall=box(3.45,0,0,3.55,4,4);scene([wall]);const bounce=await measure('secondary');
  scene([wall,box(2.62,2.94,2.28,3.14,3.08,2.90)]);const blocked=await measure('secondary');
  assert.ok(bounce[0]>.4&&bounce[1]===1&&Math.abs(bounce[2]-open[3])<.0001&&bounce[3]===0,`real lit secondary surface ${bounce}`);
  assert.deepEqual(blocked.slice(0,2),[0,1],'an occluder on only the secondary solar segment removes the return');
  {const enc=device.createCommandEncoder();dispatch(enc,'seedSecondary');q.submit([enc.finish()]);}
  const fed=await measure('secondary');close(fed[0],.79*2.,1e-5,'secondary hit scatters previous certified surface irradiance');
  report(t,'open / penumbra / sealed / one-bounce / secondary shadow / irradiance feedback',[open,partial,dark,bounce,blocked,fed]);

  halo(false);scene();pose();update(true);const provisional=await measure('illumination',8),uncertain=await measure('cacheInfo');
  close(provisional[1],open[1],1e-4,'first resident page still renders the provisional sun');assert.deepEqual(uncertain,[0,0,0,0],'incomplete paths never enter the persistent atlas');
  halo(false);const missing=await measure('illumination',8);assert.deepEqual(missing.slice(0,3),[0,0,0]);assert.deepEqual(missing.slice(4,7),[0,0,0],'rays originating in missing space do not invent illumination');
  report(t,'one-page provisional sun / uncertified atlas',[provisional[1],uncertain]);halo(true);
  pose({budget:128});scene();{const enc=device.createCommandEncoder();enc.clearBuffer(atlas);enc.clearBuffer(election);
    for(const entry of ['stageRace','updateRadianceCache','cachePublish'])dispatch(enc,entry,2);q.submit([enc.finish()]);}
  const race=await measure('raceCount');assert.deepEqual(race.slice(0,2),[1,1],'two GPU workgroups racing for one key publish only the elected lane');assert.ok(race[2]>.25&&race[2]<3.);
  pose();scene();update(true);const fresh=await measure('cacheInfo',8);assert.ok(fresh[0]>.25&&fresh[0]<3.);assert.deepEqual(fresh.slice(1),[1,0,0,1,0,0,0], 'one winner; no adjacent, opposite-face or rejected record');
  for(let f=2;f<=24;f++){pose({frame:f});update();}const converged=await measure('cacheInfo');assert.equal(converged[1],24);
  scene(closed);pose({frame:25});update();const decay=await measure('cacheInfo');close(decay[0]/converged[0],23/24,.001,'bounded EMA on a now dark gather');
  update(true);const blackCache=await measure('cacheInfo');assert.deepEqual(blackCache,[0,1,0,0],'completely dark entry retains a real sample count');
  scene();pose();update(true);const local=await measure('lookupAtEye',8);
  pose({chunk:[1,0,0],eye:[-24,0,8]});assert.deepEqual(await measure('lookupAtEye',8),local,'identical physical surfel survives camera rebase');
  pose({chunk:[-8388608,41,20]});const remote=await measure('lookupAtEye',8);assert.notDeepEqual(remote.slice(0,4),local.slice(0,4));assert.equal(remote[4],0);
  pose({chunk:[-8388607,41,20],eye:[-24,0,8]});assert.deepEqual(await measure('lookupAtEye',8),remote,'no f32 precision loss even at remote origins');
  pose({frame:51});const eviction=await measure('lru');assert.deepEqual(eviction,[1,1,51,0],'read refreshes age and evicts next least recently used way');
  const footprint=await measure('reflectedFootprint');
  close(footprint[0],1.996,.002,'left of metre boundary');close(footprint[1],2.004,.002,'right of metre boundary');
  assert.deepEqual(footprint.slice(2),[0,0],'reject reflected irradiance from a different plane or tilted normal');
  report(t,'cache fresh / converged / decay / remote key / LRU / reflected footprint',[fresh,converged,decay,remote.slice(0,4),eviction,footprint]);

  {const enc=device.createCommandEncoder();enc.clearBuffer(atlas);q.submit([enc.finish()]);}
  const separated=await measure('wetIdentity',4);
  for(const [i,v] of [2,0,0,2].entries())close(separated[i],v,1e-5,'wet, dry and offset surfaces stay separate across LRU touches');
  const W=KIT_WATER,water=(d=.08)=>[box(0,W-.004,0,4,W,4,7),box(0,.01,0,4,W-d,4)];
  pose();
  // Snell's eta=.75 ray reaches this tiny patch at x≈2.27. Both a vertical
  // ray and an unrefracted grazing ray (x≈2.72) provably miss it.
  scene([box(0,W-.004,0,4,W,4,7),box(2.21,.01,1.8,2.38,W-.28,2.2)],true);
  const optics=await measure('opticalLegs',8);close(optics[0],optics[3],1e-5,'missing reflection returns directional sky times Fresnel');
  assert.ok(optics[1]>0&&optics[2]>0);assert.deepEqual(optics.slice(5,7),[0,0],'vertical transmission misses the offset submerged patch');
  // Shade the wall explicitly: in direct sun it can outshine the sky.
  scene([...water(),box(3.12,W+.20,1.70,3.24,W+.75,2.30),box(2.4,W+.88,1.7,3.4,W+.98,2.8)],true);const mirrorHit=await measure('opticalLegs');
  assert.ok(mirrorHit[0]===0&&mirrorHit[3]>0,`an actual masonry hit replaces the sky in the mirror: ${mirrorHit}`);
  report(t,'offset refracted patch and masonry reflection',[optics,mirrorHit]);
  scene(water(),true);const wet=await measure('waterMeasurement',16);
  assert.ok(wet[0]>0&&wet[1]>0,`both light paths ${wet}`);assert.deepEqual(wet.slice(2,8),[0,0,0,0,0,0]);close(Math.hypot(...wet.slice(8,11)),1,1e-5,"unit wave normal");
  close(wet[11],1/49,1e-5,'normal-incidence Fresnel');close(wet[12],.75**2*(1-wet[11])*Math.exp(-1.24*wet[15]),1e-5,'absolute underwater radiance and Beer transport');assert.ok(wet[14]>.5&&wet[12]>0);
  scene(water(.28),true);const deep=await measure('waterMeasurement',16);
  close(deep[12]/wet[12],Math.exp(-1.24*(deep[15]-wet[15])),.003,'depth-dependent Beer attenuation of real bed');
  scene([...water(),box(0,W+1.6,0,1.05,W+1.65,4)],true);const skylit=await measure('waterMeasurement',2);
  assert.equal(skylit[0],0,'small roof blocks oblique sun');assert.ok(skylit[1]>0,'open overhead oculus still drives reflected diffuse sky');
  scene([...water(),box(0,W+1.6,0,4,W+1.65,4)],true);assert.deepEqual(await measure('waterMeasurement',2),[0,0],'covered water cannot paint caustics');
  scene([...water(),box(1.59,W+.44,1,1.78,W+.56,3)],true);assert.equal((await measure('waterMeasurement',2))[0],0,'baffle blocks the exact solar reflection segment');
  scene();assert.equal((await measure('waterMeasurement',2))[0],0,'dry geometry receives no caustics');
  pose({time:1.75});scene(water(),true);const timed=await measure('waterMeasurement',12);assert.ok(Math.abs(timed[0]-wet[0])+Math.abs(timed[1]-wet[1])>.001);
  assert.notDeepEqual(timed.slice(8,11),wet.slice(8,11),'flow changes the surface normal over time');
  pose({time:.5,ripple:[7.45,W-2,8,0]});const disturbed=await measure('waterMeasurement',12);assert.ok(Math.abs(disturbed[8])>.015,'local footstep disturbs only the wavefront');
  report(t,'water [direct,sky] / skylight only / moving flux / bed shallow,deep / disturbed normal',[[wet[0],wet[1]],skylit,timed.slice(0,2),[wet[12],deep[12]],disturbed.slice(8,11)]);
  assert.deepEqual(errors,[]);report(t,'adapter',{vendor:adapter.info.vendor,device:adapter.info.description});
});

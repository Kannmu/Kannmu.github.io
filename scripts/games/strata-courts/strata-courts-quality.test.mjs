import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {CityView,FrameQuality,resolutionCap,resolutionScale,renderBudget,createCaptureRenderer} from '../../../public/games/strata-courts/city-view.js';
import {SDFWorld,compileSDF,renderPassPlan} from '../../../public/games/strata-courts/sdf-gpu.js';

test('device size and DPR budgets precede every allocation',()=>{
  for(const [w,h] of [[393,852],[852,393],[430,932],[932,430],[1024,768]]){
    const cap=resolutionCap(w,h,3,true);assert.ok(cap<=1.25&&Math.max(w,h)*cap<=1024);assert.equal(resolutionScale(cap,5),cap*.55);
  }
  assert.equal(resolutionCap(360,740,3,true),1.25);assert.equal(resolutionCap(1600,900,2,false),1.2);
  assert.equal(resolutionCap(2160,3840,1,false),.5);assert.equal(resolutionCap(1600,900,2,false,800),.5);
});
test('sustained slow movement downshifts only GI first, never on a single stall',()=>{
  const q=new FrameQuality(),push=(n,dt)=>{while(n--)q.observe(dt,true);};
  push(40,11);push(1,90);push(40,11);assert.equal(q.tier,0);push(250,20);assert.equal(q.tier,q.max);
  push(24,7);assert.equal(q.tier,q.max,'do not reallocate on a glance at a blank wall');
  push(540,7);assert.equal(q.tier,0);
  push(8,40);assert.equal(q.tier,1,'adapt promptly to a sustained costly arrival');
  for(const moving of [false,true]){const full=renderBudget(0,false,moving);assert.deepEqual(renderBudget(1,false,moving),{...full,halfGI:true});
    assert.equal(full.giRays,moving?1:2);assert.equal(full.atrousSteps,moving?3:4);}
  assert.equal(renderBudget(2,false).pixelTier,1);assert.equal(renderBudget(5,true).pixelTier,5);assert.ok(renderBudget(0,true).halfGI);
});
test('title measures the first motion budget without reducing its primary resolution',()=>{
  const q=new FrameQuality();
  for(let i=0;i<16;i++)q.observe(52,true);
  assert.equal(q.tier,q.max);assert.equal(q.forFrame(false),1);
  assert.equal(q.forFrame(true),q.max);assert.equal(q.forFrame(false),q.max);
});
test('every visualization has its own real producer, with no geometry-only lighting work',()=>{
  const lit=renderPassPlan();assert.deepEqual(lit,['primary','cacheSelect','updateRadianceCache','cachePublish','traceWater','traceLighting','traceGI','svgfTemporal','svgfAtrous1','svgfAtrous2','svgfAtrous4','composeHDR','bloomDown1','bloomDown2','bloomDown3','exposure','taa','resolve']);
  assert.deepEqual(renderPassPlan(3),['inspect']);assert.deepEqual(renderPassPlan(13),['inspectDetail']);assert.deepEqual(renderPassPlan(18),['primary','inspectScreen']);
  for(const [mode,producer] of [[24,'cachePublish'],[25,'traceGI'],[26,'svgfTemporal']])assert.deepEqual(renderPassPlan(mode).slice(-2),[producer,'inspectScreen']);
});
test('a nearby missing side page cannot clip resident streets in other directions',()=>{
  const view=Object.assign(Object.create(CityView.prototype),{position:[-641,129,-65],chunk:[-21,4,-3],yaw:.8,pitch:1.04,canvas:{width:640,height:480},warmup:4});
  for(const certified of [0,4,96]){view.setVista(certified);const f=view.frame(150);assert.equal(view.vistaTarget,certified);assert.equal(f.far,140);assert.equal(f.right[1],0);assert.ok(f.up[1]>0);assert.deepEqual(f.eye,[31,1,31]);}
  assert.equal(view.warmup,4);
});

test('near-water bits cross signed XYZ chunk seams and disappear on eviction',()=>{
  const world=Object.assign(Object.create(SDFWorld.prototype),{d:{queue:{writeTexture(){}}},slots:[],wetMask:new Uint8Array(729),tagWords:new Uint32Array(729),wetCount:0,resident:new Map(),catalog:new Uint32Array([0,0,0,0,0,0,0,1])});
  const c=-(2**33)-4;
  const page=(x,y,z,wet=false)=>{const tiles=new Uint16Array(512);if(wet)tiles[511]=2;return {cx:x,cy:y,cz:z,tiles,indices:wet?[511]:[],octants:wet?128:0};};
  const shore=page(c+1,c+1,c+1),pool=page(c,c,c,true),idx=world.slot(shore.cx,shore.cy,shore.cz),mask=()=>world.tagWords[idx]>>9&255;
  world.install(shore);assert.equal(mask(),0);world.install(pool);assert.equal(mask(),1);world.drop(pool);assert.equal(mask(),0);
  world.install(pool);world.install(page(c+9,c,c));assert.equal(mask(),0,'overwriting a wrapped slot must not leave the old shore wet');
});

test('Dawn: true hit distances, moments, rejection, signed rebase, half-GI and deterministic offscreen resolve',{
  skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN to an installed Dawn module URL',timeout:120000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);const gpu=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]);
  const adapter=await gpu.requestAdapter({powerPreference:'high-performance'});assert.ok(adapter);
  const device=await adapter.requestDevice({requiredFeatures:adapter.features.has('timestamp-query')?['timestamp-query']:[]}),errors=[];
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message));const oldFetch=globalThis.fetch;
  globalThis.fetch=async url=>url.protocol==='file:'?new Response(await readFile(url)):oldFetch(url);t.after(()=>{globalThis.fetch=oldFetch;device.destroy();});
  const pipes=await compileSDF(device,await import('../../../public/games/strata-courts/sdf-kit.js')),world=new SDFWorld(device,pipes);world.timing=true;
  t.after(()=>world.destroy());const B=GPUBufferUsage,T=GPUTextureUsage,w=31,h=21,output=device.createTexture({size:[w,h],format:'rgba8unorm',usage:T.STORAGE_BINDING});t.after(()=>output.destroy());
  const target=output.createView(),remote=-(2**32)-1,tiles=new Uint16Array(512);tiles.fill(2,0,64);
  const pages=[];for(let x=-2;x<=3;x++)for(let y=-1;y<=2;y++)for(let z=-2;z<=2;z++)pages.push({cx:remote+x,cy:y,cz:z,tiles:y===0?tiles:new Uint16Array(512)});
  for(const c of pages)world.install(c);
  function deck(scene){
    const storage=(k,data)=>{const b=device.createBuffer({size:data.byteLength,usage:B.STORAGE|B.COPY_DST});device.queue.writeBuffer(b,0,data);scene.buffers.push(b);scene.res[k]={buffer:b};};
    // One 4m floor, top at global Y=-1m. Geometry, lighting and ray readback all use it.
    storage(1,new Uint32Array([8,0,0,0,8,1,0,0,0]));storage(2,new Float32Array([2,.5,2,0,2,.5,2,0]));
  }
  deck(world);world.resize(w,h);let previous;
  const frame=(x=31.98,lookUp=false,mode=0)=>({chunk:[remote+Math.floor(x/32),0,0],eye:[(x%32+32)%32,3,12],right:[1,0,0],tx:.65,up:lookUp?[0,0,1]:[0,0,-1],ty:.43,front:lookUp?[0,1,0]:[0,-1,0],far:36,time:0,ripples:[],inspect:mode});
  async function draw(f){await world.prepareInspection(f.inspect);world.draw(f,target,previous);previous=f;}
  async function read(t,channel){const bpp=t.bytes/(t.w*t.h),pitch=Math.ceil(bpp*t.w/256)*256;const buffer=device.createBuffer({size:pitch*t.h,usage:B.MAP_READ|B.COPY_DST});
    const enc=device.createCommandEncoder();enc.copyTextureToBuffer({texture:t.texture},{buffer,bytesPerRow:pitch},[t.w,t.h]);device.queue.submit([enc.finish()]);await buffer.mapAsync(GPUMapMode.READ);
    try{const a=new DataView(buffer.getMappedRange()),out=[];for(let y=0;y<t.h;y++)for(let x=0;x<t.w;x++){const off=y*pitch+x*bpp;
      if(bpp===4)out.push(a.getFloat32(off,true));else{const v=a.getUint16(off+channel*2,true),e=v>>10&31,m=v&1023;out.push((v>>15?-1:1)*(e===0?m*2**-24:e===31?(m?NaN:Infinity):(1+m/1024)*2**(e-15)));}}return out;
    }finally{buffer.unmap();buffer.destroy();}}
  for(let i=0;i<5;i++)await draw(frame());const d=await read(world.depth[world.bank],0);assert.ok(d.every(v=>v>=4&&v<5.4));
  assert.equal(world.matrix[23],1,'fixed camera integrates coverage at the same pixel');
  const original=await read(world.hist[world.bank],3);assert.ok(original.every(v=>v>=4.9));
  // Exercise an eviction and a wrapped upload while the visible floor is unchanged.
  const evicted=pages.find(c=>c.cx===remote-2&&c.cy===-1&&c.cz===-2);
  world.drop(evicted);
  world.install({...pages[0],cx:pages[0].cx+9});
  world.install({...pages[0],cx:pages[0].cx+18});
  assert.notEqual(world.resetCache,true,'ordinary residency changes must not clear the world cache');
  await draw(frame(32.03));assert.equal(world.matrix[23],0,'streaming and movement require reprojection');const kept=await read(world.hist[world.bank],3);assert.ok(kept.filter(v=>v>4).length>w*h*.9,'adjacent chunks beyond i32 retain camera-relative history through streaming');
  // Probe the very same previous-depth/normal/micro textures and reprojection
  // helper as SVGF and TAA; a JS reimplementation would not catch GPU ABI drift.
  const {shaderSource}=await import('../../../public/games/strata-courts/shader-source.js'),{KIT_WATER}=await import('../../../public/games/strata-courts/kit-catalog.js');
  const src=await shaderSource(new URL('../../../public/games/strata-courts/',import.meta.url));
  const check=device.createShaderModule({code:`const WATER_LEVEL=${KIT_WATER};\n`+src+`
    @group(0) @binding(31) var<storage,read_write> checks:array<u32>;
    @compute @workgroup_size(1) fn validateHistory(){let q=vec2i(cam.size.xy/2u);let g=previousGeom(q);let n=unOct(g.xy);
      let d=textureLoad(oldDepth,q,0).x;let p=oldPoint(q,d);checks[0]=u32(accepts(q,p,n,g,d));checks[1]=u32(accepts(q,p+.3*n,n,g,d));
      checks[2]=u32(accepts(q,p,-n,g,d));checks[3]=u32(accepts(q,p,n,g+vec4f(0,0,0,1),d));checks[4]=u32(accepts(vec2i(-1),p,n,g,d));}
    @compute @workgroup_size(1) fn validateSky(){checks[0]=bitcast<u32>(skyOpenness(vec3f(1,0,0),12.));checks[1]=bitcast<u32>(skyOpenness(vec3f(1,0,0),20.));}`});
  const validation=await device.createComputePipelineAsync({layout:'auto',compute:{module:check,entryPoint:'validateHistory'}});
  const results=device.createBuffer({size:20,usage:B.STORAGE|B.COPY_SRC}),resultRead=device.createBuffer({size:20,usage:B.MAP_READ|B.COPY_DST});
  const entries=[0,21,22,23].map(binding=>({binding,resource:world.res[binding]}));entries.push({binding:31,resource:{buffer:results}});
  const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(validation);pass.setBindGroup(0,device.createBindGroup({layout:validation.getBindGroupLayout(0),entries}));pass.dispatchWorkgroups(1);pass.end();enc.copyBufferToBuffer(results,0,resultRead,0,20);device.queue.submit([enc.finish()]);await resultRead.mapAsync(GPUMapMode.READ);
  assert.deepEqual([...new Uint32Array(resultRead.getMappedRange())],[1,0,0,0,0]);resultRead.unmap();results.destroy();resultRead.destroy();
  const mean=await read(world.hist[world.bank],1),m2=await read(world.hist[world.bank],2);assert.ok(m2.every((v,i)=>Number.isFinite(v)&&v>=0&&Number.isFinite(mean[i]))&&m2.some(v=>v>0),'non-negative central moments with a real sky signal');
  await draw(frame(32.03,true));assert.equal(world.matrix[23],0);assert.ok((await read(world.depth[world.bank],0)).every(v=>v===-1));assert.ok((await read(world.hist[world.bank],3)).every(v=>v===1),'sky cannot inherit floor history');
  const allocation=world.images.map(t=>t.texture);
  world.resize(w,h,true);await draw(frame(32.03));assert.equal(world.reprojected,false);assert.deepEqual(world.diagnostics().giSize,[16,11]);assert.equal(world.hdr.w,w);
  assert.ok(allocation.every((t,i)=>world.images[i].texture===t),'GI scale changes never allocate scratch images');
  assert.ok((await read(world.hist[world.bank],3)).every(v=>v===1));await draw(frame(32.03));assert.ok((await read(world.hist[world.bank],3)).some(v=>v>1.8));
  assert.equal(world.matrix[23],1);
  const storage=world.hdr.texture;
  world.sparseGI=true;await draw(frame(32.03));
  assert.deepEqual(world.diagnostics().giSize,[Math.ceil(w/3),Math.ceil(h/3)]);
  assert.ok(world.reprojected&&(await read(world.hist[world.bank],1)).every(Number.isFinite));
  world.sparseGI=false;await draw(frame(32.03));
  assert.equal(world.hdr.texture,storage,'motion must not reallocate or reset the half-rate texture');
  assert.ok(world.reprojected);
  const center=await world.probeCenter(frame(32.03));assert.equal(center.status,'hit');assert.ok(Math.abs(center.position[1]+1)<.001);assert.ok(center.normal[1]>.99);
  const skyPipe=await device.createComputePipelineAsync({layout:'auto',compute:{module:check,entryPoint:'validateSky'}});
  async function horizon(){const result=device.createBuffer({size:8,usage:B.STORAGE|B.COPY_SRC}),back=device.createBuffer({size:8,usage:B.MAP_READ|B.COPY_DST});
    const entries=[0,1,2,4,5].map(binding=>({binding,resource:world.res[binding]}));entries.push({binding:31,resource:{buffer:result}});const e=device.createCommandEncoder(),pass=e.beginComputePass();pass.setPipeline(skyPipe);pass.setBindGroup(0,device.createBindGroup({layout:skyPipe.getBindGroupLayout(0),entries}));pass.dispatchWorkgroups(1);pass.end();e.copyBufferToBuffer(result,0,back,0,8);device.queue.submit([e.finish()]);await back.mapAsync(GPUMapMode.READ);
    try{return [...new Float32Array(back.getMappedRange())];}finally{back.unmap();back.destroy();result.destroy();}}
  assert.deepEqual(await horizon(),[1,1],'an open horizontal vista must not turn black at its residency boundary');
  const roofTiles=tiles.slice();roofTiles.fill(2,128,192);world.install({cx:remote+1,cy:0,cz:0,tiles:roofTiles});assert.deepEqual(await horizon(),[0,0],'a closed overhead is not sky');
  world.install({cx:remote+1,cy:0,cz:0,tiles});
  for(let mode=1;mode<=26;mode++)await draw(frame(32.03,false,mode));
  await device.queue.onSubmittedWorkDone();await world.timed;
  const report=world.diagnostics();assert.equal(report.cacheBytes,4*1024**2);assert.equal(report.gbufferBytes,w*h*16);assert.equal(report.cacheBudget,w*h);
  assert.ok(report.textureBytes>report.gbufferBytes&&report.historyBytes>0);if(device.features.has('timestamp-query'))assert.ok(report.gpuFrameMs>=0&&report.timingFrame>0);
  const cap=await createCaptureRenderer(Promise.resolve({device,pipes}));const spec={width:w,height:h,mobile:false,far:36,frames:4,camera:{position:[remote*32+31.98,3,12],yaw:0,pitch:-Math.PI/2}};
  cap.load(spec,pages);deck(cap.world);const a=await cap.render(0);await cap.render(26);const b=await cap.render(0);
  for(let i=0;i<a.rgba.length;i+=4)assert.ok(a.rgba[i]===a.rgba[i+1]&&a.rgba[i]===a.rgba[i+2]&&a.rgba[i+3]===255,`non-neutral pixel ${i/4}`);
  assert.deepEqual(a.rgba,b.rgba,'history, cache, exposure and sample phase reset together');assert.ok(b.rgba.some((v,i)=>i%4!==3&&v>24));assert.equal(a.render.convergenceFrames,4);
  assert.deepEqual(errors,[]);t.diagnostic(JSON.stringify({driver:adapter.info.description,stablePixels:original.length,reused:kept.filter(v=>v>4).length,farHit:center.distance,giSize:report.giSize,cacheBytes:report.cacheBytes,frameMsAtTestSize:b.render.gpuFrameMs}));cap.close();
});

test('metric GPU page storage is bounded across 8 km of signed ring reuse',{
  skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN to a Dawn ESM URL',timeout:60000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);
  const {generateDistrict}=await import('../../../public/games/strata-courts/world-native.js');
  Object.assign(globalThis,globals);
  const gpu=create([]),adapter=await gpu.requestAdapter({powerPreference:'high-performance'});
  const device=await adapter.requestDevice(),world=new SDFWorld(device,{court:true}),errors=[];
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
  t.after(()=>{world.destroy();device.destroy();});
  world.resize(1920,1080,true);
  const bytes=()=>{const d=world.diagnostics();return d.bufferBytes+d.textureBytes;};
  const initial=bytes(),capacity=world.freePages.length;
  assert.ok(initial<134_000_000,`unexpected 1080p allocation ${initial}`);
  for(let cx=-128;cx<128;cx++){
    for(let cz=-1;cz<=1;cz++)for(let cy=-1;cy<=1;cy++)world.install(generateDistrict('memory-walk',cx,cz,cy));
    if(cx%8===0)await device.queue.onSubmittedWorkDone();
    assert.equal(bytes(),initial);
    assert.equal(world.freePages.length+world.pageSlots.size,capacity);
    assert.ok(world.resident.size<=81);
  }
  for(const page of [...world.resident.keys()])world.drop(page);
  await device.queue.onSubmittedWorkDone();
  assert.deepEqual(errors,[]);assert.equal(world.freePages.length,capacity);
  t.diagnostic(`${initial} explicit buffer and texture bytes across 2304 page uploads`);
});

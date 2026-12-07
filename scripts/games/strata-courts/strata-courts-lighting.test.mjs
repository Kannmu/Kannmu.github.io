// Set STRATA_DAWN to an installed standalone webgpu package's ESM URL. No browser,
// production build or project dependency is needed. Runs against the actual WGSL.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';

test('previous projection uses the signed chunk delta before converting to float',async()=>{
  const {SDFWorld}=await import('../../../docs/games/strata-courts/sdf-gpu.js');
  const mock={matrix:new Float32Array(20),reprojected:true,d:{queue:{writeBuffer(){}}}};
  const c=-(2**23),last={eye:[31.875,3,7],chunk:[c,0,2],right:[0,0,-1],up:[0,1,0],front:[1,0,0],tx:.8,ty:.5};
  SDFWorld.prototype.writeHistory.call(mock,{eye:[.125,3,7],chunk:[c+1,0,2]},last);
  const m=mock.matrix;assert.deepEqual([...m.slice(16)],[-.125,3,7,1]);
  const v=[3.875,3,7,1],view=[0,1,2].map(r=>v.reduce((sum,k,i)=>sum+k*m[4*i+r],0));
  assert.deepEqual(view,[0,0,4]);
});

test('native GPU: probe moments, lit water, reprojected history and rejection',{
  skip:!process.env.STRATA_DAWN && 'set STRATA_DAWN to a Dawn ESM URL',timeout:120_000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
  const gpu=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]);
  const adapter=await gpu.requestAdapter({powerPreference:'high-performance'});assert.ok(adapter);
  const device=await adapter.requestDevice(),errors=[];device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
  const fetchWeb=globalThis.fetch;globalThis.fetch=async url=>url.protocol==='file:'?new Response(await readFile(url)):fetchWeb(url);
  t.after(()=>{globalThis.fetch=fetchWeb;device.destroy();});
  const base=new URL('../../../docs/games/strata-courts/',import.meta.url);
  const {shaderSource}=await import(new URL('shader-source.js',base));
  const {KIT_WATER,KIT_DECK}=await import(new URL('kit-catalog.js',base));
  const height=(KIT_DECK+3.90)/2,floor=height-.95,bed=KIT_WATER-.24;
  const {SDFWorld,compileSDF}=await import(new URL('sdf-gpu.js',base));
  const pipes=await compileSDF(device);await Promise.all(['inspectDetail','centerProbe','inspectSurface','inspectScreen'].map(pipes.prepare));
  const world=new SDFWorld(device,pipes);t.after(()=>world.destroy());
  const B=GPUBufferUsage,T=GPUTextureUsage;
  const buffer=(label,size,usage,data)=>{const b=device.createBuffer({label,size,usage});if(data)device.queue.writeBuffer(b,0,data);return b;};
  const storage=(label,data)=>({buffer:buffer(label,data.byteLength,B.STORAGE|B.COPY_DST,data)});
  // Use elementary shapes to isolate lighting from WFC randomness: a full deck, a
  // wet tile, and the same wet tile underneath a roof above the receiver.
  const heads=[28,0,0,0,28,1,0,0,29,2,0,1,31,3,0,1,34,2,0,0,36,3,6,0,39,6,0,0];
  world.catalog=heads;world.res[1]=storage('Fixture headers',new Uint32Array([...heads,0,1,2,1,2,3,0,4,0,5,6,0,7,8,9,10,11]));
  world.res[2]=storage('Fixture shapes',new Float32Array([
    2,floor/2,2,0,2,floor/2,2,0, 2,bed/2,2,0,2,bed/2,2,0,
    2,KIT_WATER-.002,2,7,2,.002,2,0, 2,KIT_WATER+1.6,2,0,2,.15,2,0, 2.82,2,2,0,.02,2,2,0,
    2,3.93,2,8,.66,.018,.16,0, 2,3.,2,0,.14,.08,1.5,0,
    2,3.85,2,0,2,.15,2,0, .1,2,2,0,.1,2,2,0, 3.9,2,2,0,.1,2,2,0,
    2,2,.1,0,2,2,.1,0, 2,2,3.9,0,2,2,.1,0]));
  const w=48,h=32, output=device.createTexture({size:[w,h],format:'rgba8unorm',usage:T.STORAGE_BINDING|T.COPY_SRC}),target=output.createView();
  const frame=(x=12,time=0,mobile=false)=>({chunk:[Math.floor(x/32),0,0],eye:[(x%32+32)%32,4+floor,12],right:[1,0,0],up:[0,0,-1],front:[0,-1,0],tx:.65,ty:.45,far:40,time,mobile,inspect:0,ripples:[]});
  function page(cx,water=0){const tiles=new Uint16Array(512);tiles.fill(2,0,64);if(!cx)tiles[3+3*8]=water||2;return {cx,cy:0,cz:0,tiles};}
  world.resize(w,h);world.install(page(0,3));world.install(page(1));
  const src=`const WATER_LEVEL=${KIT_WATER}; const PROBE_HEIGHT=${height};\n`+await shaderSource(base)+`
    @group(0) @binding(24) var<storage,read_write> out:array<vec4f>;
    @compute @workgroup_size(1) fn sampleProbe(){let i=gridIndex(vec3i(2,0,2));
      let a=unpack2x16float(lightGrid[i+4]);let b=unpack2x16float(lightGrid[i+7]);out[0]=vec4f(a,b);
      out[1]=vec4f(chebyshev(a.y,b.y,.5),chebyshev(a.y,b.y,3.),caustic(vec3f(12.,WATER_LEVEL-.94,12.),vec3f(0.,-1.,0.)));}
    @compute @workgroup_size(1) fn sampleRelocated(){let i=gridIndex(vec3i(2,0,2));let n=vec3f(-1,0,0);
      out[0]=vec4f(indirect(vec3f(7.7,PROBE_HEIGHT-2.,7.),n),indirect(vec3f(9.4,PROBE_HEIGHT-2.,7.),n),
        f32(lightGrid[i+6]>>31u),f32(lightGrid[i+8]>>31u));}
    @compute @workgroup_size(1) fn sampleHistory(){
      let p=cam.eye.xyz+6.*cam.front.xyz;let up=vec3f(0.,1.,0.);let fresh=vec3f(.4,.1,.25);
      out[0]=accumulate(p,up,fresh);out[1]=accumulate(p-up,up,fresh);
      out[2]=accumulate(p,vec3f(1,0,0),fresh);out[3]=accumulate(p+40.*cam.right.xyz,up,fresh);out[4]=accumulate(p,up,vec3f(0));}
    @compute @workgroup_size(1) fn sampleWall(){let g=vec3i(2,0,2);let i=gridIndex(g);let n=vec3f(-1,0,0);
      out[0]=vec4f(indirect(vec3f(8.5,PROBE_HEIGHT-2.,8.),n),indirect(vec3f(9.8,PROBE_HEIGHT-2.,8.),n),
        unpack2x16float(lightGrid[i+3]).x,unpack2x16float(lightGrid[i+6]).x);
      let twist=vec3f(0,0,1);out[1]=vec4f(indirect(vec3f(8.5,PROBE_HEIGHT-2.,8.),twist),indirect(vec3f(9.8,PROBE_HEIGHT-2.,8.),twist),0,0);}
    @compute @workgroup_size(1) fn sampleClosed(){let p=vec3f(8,PROBE_HEIGHT-2.,8);let n=vec3f(0,1,0);var openings=0.;
      for(var j=0u;j<6u;j++){var d=vec3f(0);d[j/2]=select(1.,-1.,j%2==1);openings+=visible(p,d,6.);}
      out[0]=vec4f(indirect(p,n),visible(p,SUN,42.),lamps(p,n,vec2f(.5),1u),openings);}
    @compute @workgroup_size(1) fn sampleLamp(){let p=vec3f(12.,.1,12.);let n=vec3f(0,1,0);var lo=100.;var hi=0.;
      for(var j=0u;j<32u;j++){let v=lamps(p,n,vec2f(f32(j)/32.,.5),1u);lo=min(lo,v);hi=max(hi,v);}
      out[0]=vec4f(lo,lamps(p,n,vec2f(.5),32u),hi,0.);}
    @compute @workgroup_size(1) fn sampleRange(){let p=vec3f(12,3,12);let x=vec3f(1,0,0);let up=vec3f(0,1,0);
      out[0]=vec4f(knownRange(p,x,64.,0.),knownRange(p,-x,64.,0.),knownRange(p,up,64.,0.),knownRange(p,x,32.,0.));
      out[1]=vec4f(aerial(.8,p,x,8.,32.,0.),aerial(.8,p,x,32.,32.,0.),airLight(p,x,32.),airLight(p,up,6.));}
    @compute @workgroup_size(8,8) fn ages(@builtin(global_invocation_id) id:vec3u){let dims=textureDimensions(aoField);
      if(all(id.xy<dims)){out[id.x+dims.x*id.y]=textureLoad(aoField,id.xy,0);}}
  `;
  const module=device.createShaderModule({code:src});assert.deepEqual((await module.getCompilationInfo()).messages.filter(m=>m.type==='error'),[]);
  const results=buffer('Test result',16*w*h,B.STORAGE|B.COPY_SRC),readback=buffer('Test readback',16*w*h,B.MAP_READ|B.COPY_DST);
  world.res[24]={buffer:results};const readers={};
  async function check(name,bindings,count,x=1,y=1){
    const p=readers[name]??=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:name}});
    const bg=device.createBindGroup({layout:p.getBindGroupLayout(0),entries:bindings.map(binding=>({binding,resource:world.res[binding]}))});
    const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(p);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(x,y);pass.end();
    enc.copyBufferToBuffer(results,0,readback,0,16*count);device.queue.submit([enc.finish()]);await readback.mapAsync(GPUMapMode.READ);
    const data=new Float32Array(readback.getMappedRange(0,16*count).slice(0));readback.unmap();return [...data];
  }
  const probe=()=>check('sampleProbe',[0,1,2,4,5,6,24],2);
  const pose=f=>{world.packFrame(f);device.queue.writeBuffer(world.uniform,0,world.poseData);};
  await world.settleLighting(frame());const wet=await probe();
  assert.ok(wet[0]>6.8 && wet[1]>.8 && wet[1]<1.4 && wet[2]>45 && wet[3]<2,JSON.stringify(wet));
  assert.ok(wet[4]>.99 && wet[5]<.01,'distance moments reject a receiver behind the floor');
  assert.ok(wet[6]+wet[7]>.01,'sunlit water illuminates its receiver');const phases=[wet];
  for(let i=1;i<=16;i++){pose(frame(12,i*.5));phases.push(await probe());}
  const animated=phases.reduce((a,b)=>Math.abs(a[6]-wet[6])>Math.abs(b[6]-wet[6])?a:b);
  assert.ok(Math.abs(animated[6]-wet[6])>.01,'world-anchored interference changes over time');
  world.install(page(0,4));const shade=await probe();assert.deepEqual(shade.slice(6),[0,0],'roof above receiver occludes only source sunlight');
  world.install(page(0));const dry=await probe();assert.deepEqual(dry.slice(6),[0,0]);
  world.install(page(0,6));const lamp=await check('sampleLamp',[0,1,2,4,5,24],1);
  assert.ok(lamp[0]===0&&lamp[1]>.05&&lamp[1]<.9*lamp[2],'finite emitter penumbra: '+lamp);
  const range=await check('sampleRange',[0,1,2,4,5,6,24],2);
  assert.deepEqual(range.slice(0,4),[50,14,27,32]);assert.ok(Math.abs(range[4]-.8)<1e-5&&Math.abs(range[5]-range[6])<1e-5&&range[7]>range[6]+.2);
  assert.equal(world.certify({chunk:[0,0,0],eye:[12,3,12]}),5,'sphere reaches the missing page below before the axial ray exits');
  world.install(page(3));assert.deepEqual((await check('sampleRange',[0,1,2,4,5,6,24],2)).slice(0,4),[50,14,27,32],'distant resident island cannot extend trustworthy range');
  world.drop(world.slots[world.slot(3,0,0)]);
  const thin=page(0);thin.tiles[2+8*2]=5;world.install(thin);await world.settleLighting(frame());
  // Isolate a single donor without altering its two baked distance moments.
  const id=9*(2+8*(0+8*2));device.queue.writeBuffer(world.light,0,new Uint32Array(id));
  device.queue.writeBuffer(world.light,4*id,new Uint32Array(3).fill(0x3c003c00));
  device.queue.writeBuffer(world.light,4*(id+9),new Uint32Array(512*9-id-9));
  const wall=await check('sampleWall',[0,5,6,24],2);
  assert.deepEqual([wall[0],wall[1],wall[4],wall[5]],[1,0,1,0],'4 cm wall: face-on and grazing each retain visible energy and reject leakage');
  // Move the 4 cm wall onto the grid centre. Its probe must relocate to
  // the first free quadrant (-1,-1); test receivers along its actual +X axis.
  device.queue.writeBuffer(world.res[2].buffer,4*8*4,new Float32Array([2]));
  world.install(thin);await world.settleLighting(frame());
  device.queue.writeBuffer(world.light,0,new Uint32Array(id));
  device.queue.writeBuffer(world.light,4*id,new Uint32Array(3).fill(0x3c003c00));
  device.queue.writeBuffer(world.light,4*(id+9),new Uint32Array(512*9-id-9));
  const moved=await check('sampleRelocated',[0,5,6,24],1);
  assert.ok(Math.abs(moved[0]-1)<1e-6,'relocated donor lights the near side');
  assert.deepEqual(moved.slice(1),[0,1,1],'far side is dark and both offset flags survived publication');
  const sealed=page(0);sealed.tiles[2+8*2]=7;world.drop(thin);world.install(sealed);pose(frame());
  const unbaked=await check('sampleClosed',[0,1,2,4,5,6,24],1);assert.deepEqual(unbaked,[0,0,0,0],'sealed unbaked room: no indirect, sun, lamps, or openings');
  world.install(page(0));
  await world.settleLighting(frame());let prev=null;
  function draw(f){world.draw(f,target,prev);prev=f;}
  const ages=async()=>{const {aw,ah}=world,field=await check('ages',[17,24],aw*ah,Math.ceil(aw/8),Math.ceil(ah/8));return field.filter((_,k)=>k%4===3);};
  for(let i=0;i<8;i++)draw(frame(31.9));
  const staticAges=await ages();assert.ok(staticAges.every(a=>a>=7.99));
  const before=performance.now();for(let i=0;i<8;i++)draw(frame(31.95+i*.04));await device.queue.onSubmittedWorkDone();const frameMs=(performance.now()-before)/8;
  const moving=await ages(),reused=moving.filter(a=>a>1).length;assert.ok(reused>w*h*.65 && world.reprojected,'history survives a signed camera chunk rebase');
  const validation=await check('sampleHistory',[0,21,22,23,24],5);
  assert.ok(validation[3]>1,'same surface accepted');assert.deepEqual([validation[7],validation[11],validation[15]],[1,1,1],'depth, normal, out-of-bounds rejected');
  for(const [k,fresh] of [.4,.1,.25].entries())assert.ok(Math.abs(validation[k]-validation[16+k]-fresh/8)<.001,'EMA channels');
  for(const inspect of [1,8,17,18,19,22,23])draw({...frame(32.16),inspect});
  const center=await world.probeCenter(frame(32.16));assert.equal(center.status,'hit');assert.ok(Math.abs(center.position[1]-floor+2)<.001);
  world.resize(w,h,true);draw(frame(32.16,0,true));assert.ok((await ages()).every(a=>a===1),'resize invalidates history');
  draw(frame(32.16,0,true));assert.ok((await ages()).some(a=>a>1));
  draw(frame(100,0,true));assert.equal(world.reprojected,false,'teleport resets camera history');
  assert.equal(world.diagnostics().probeBytes,72**3*36);assert.deepEqual(errors,[]);
  t.diagnostic(JSON.stringify({vendor:adapter.info.vendor,driver:adapter.info.description,probeY:wet.slice(0,4),visibility:wet.slice(4,6),
    wall,unbaked,lamp:lamp.slice(0,3),range,wet:wet.slice(6),animated:animated.slice(6),shade:shade.slice(6),dry:dry.slice(6),staticPixels:staticAges.length,reused,validationAges:[3,7,11,15].map(i=>validation[i]),frameMs,...world.diagnostics()}));
});

// Native numeric tests: load the three unbundled production sources; no screenshot, JS
// reimplementation of the filter, or modified transport function stands in for a GPU pass.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {KIT_WATER} from '../../../docs/games/strata-courts/kit-catalog.js';
import {SKY_BOUNDARY_Y} from '../../../docs/games/strata-courts/world-native-grid.js';

const base=new URL('../../../docs/games/strata-courts/',import.meta.url);
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b} ± ${tol}`);
test('GPU: native checker holes, independent temporal statistics, Gaussian variance before each wavelet, and trimmed exposure',{
  skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN for native numeric shader readbacks',timeout:120_000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
  const gpu=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]),adapter=await gpu.requestAdapter({powerPreference:'high-performance'});
  assert.ok(adapter);const device=await adapter.requestDevice(),errors=[];t.after(()=>device.destroy());
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
  const src=(await Promise.all(['scene','light','frame'].map(n=>readFile(new URL(`sdf-${n}.wgsl`,base),'utf8')))).join('\n');
  const module=device.createShaderModule({code:`const WATER_LEVEL=${KIT_WATER}; const SKY_BOUNDARY_Y=${SKY_BOUNDARY_Y};\n`+src+`
    @group(0) @binding(40) var<storage,read_write> checks:array<vec4f>;
    @compute @workgroup_size(1) fn varianceProbe(){let p=vec2i(8);let c=loadTap(p);checks[0]=vec4f(gaussianVariance(c,p,planeGradient(c,p),0,0,false),0,0);}
    @compute @workgroup_size(1) fn fieldProbe(){checks[0]=textureLoad(fieldTex,vec2i(8),0);}
    @compute @workgroup_size(1) fn metaProbe(){let m=textureLoad(oldStats,vec2i(8),0);checks[0]=vec4f(unpackStats(m.x),0);checks[1]=vec4f(unpackStats(m.y),0);}
    @compute @workgroup_size(8,8) fn seedStats(@builtin(global_invocation_id) id:vec3u){textureStore(statsOut,id.xy,vec4u(packStats(1.,2.,4.),packStats(3.,5.,6.),0u,0u));}
    @compute @workgroup_size(1) fn checkerProbe(){var bad=0.;var observed=0.;var padded=0.;for(var y=0;y<15;y++){for(var x=0;x<15;x++){
      let p=vec2i(x,y);let has=sampled(p);if(has){observed+=1.;}let q=vec2i(x/2,y/rowStep());let at=checkerPixel(q,phaseNow());
      var visits=0u;for(var phase=0;phase<2*rowStep();phase++){visits+=u32(all(checkerPixel(q,phase)==p));}
      if(visits!=1u||(has&&(!inside(at)||any(at!=p)))){bad+=1.;}if(!inside(at)){padded+=1.;}
    }}checks[0]=vec4f(bad,observed,padded,0.);}`});
  assert.deepEqual((await module.getCompilationInfo()).messages.filter(m=>m.type==='error').map(m=>`${m.lineNum}:${m.linePos} ${m.message}`),[]);
  const B=GPUBufferUsage,T=GPUTextureUsage,q=device.queue,W=20,r={},pipes=new Map();
  const buf=(k,size,usage)=>{const b=device.createBuffer({size,usage});r[k]={buffer:b};return b;};
  const tex=(k,format,x=W,y=W)=>{const obj=device.createTexture({format,size:[x,y],usage:T.STORAGE_BINDING|T.TEXTURE_BINDING|T.COPY_DST});r[k]=obj.createView();return obj;};
  const camera=buf(0,192,B.UNIFORM|B.COPY_DST),prev=buf(23,128,B.UNIFORM|B.COPY_DST),meter=buf(19,8,B.STORAGE|B.COPY_SRC|B.COPY_DST),checks=buf(40,32,B.STORAGE|B.COPY_SRC);
  const depth=tex(13,'r32float'),geom=tex(14,'rgba32float'),direct=tex(15,'rgba32float'),gi=tex(16,'rgba32float',8,16),filtered=tex(17,'rgba16float');
  const od=tex(21,'r32float'),og=tex(22,'rgba32float'),field=tex(24,'rgba32float'),hdr=tex(26,'r32float'),meta=tex(34,'rg32uint'),nextMeta=tex(35,'rg32uint');
  const upload=(tex,fn,n=4,x=W,y=W)=>{const a=new Float32Array(x*y*n);for(let j=0;j<y;j++)for(let i=0;i<x;i++)a.set(fn(i,j),n*(i+x*j));q.writeTexture({texture:tex},a,{bytesPerRow:4*n*x},[x,y]);};
  function pose(phase=0,quarter=false,size=16,tx=0){const b=new ArrayBuffer(192),f=new Float32Array(b),u=new Uint32Array(b);f[4]=f[9]=f[14]=1;f[7]=tx;u.set([size,size,phase+1,0],20);f[41]=+quarter;q.writeBuffer(camera,0,b);}
  const history=new Float32Array(32);history[0]=history[5]=history[10]=history[15]=history[19]=1;history[20]=history[21]=-.5;history[22]=.85;q.writeBuffer(prev,0,history);
  async function run(name,bindings,groups=1,stride=0){const key=name+stride;if(!pipes.has(key))pipes.set(key,await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:name,...(stride?{constants:{STRIDE:stride}}:{})}}));
    const p=pipes.get(key),bg=device.createBindGroup({layout:p.getBindGroupLayout(0),entries:bindings.map(binding=>({binding,resource:r[binding]}))});
    const e=device.createCommandEncoder(),pass=e.beginComputePass();pass.setPipeline(p);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(stride?Math.ceil(groups/2):groups,groups);pass.end();q.submit([e.finish()]);}
  async function read(b,n){const dst=device.createBuffer({size:n*4,usage:B.MAP_READ|B.COPY_DST}),e=device.createCommandEncoder();e.copyBufferToBuffer(b,0,dst,0,n*4);q.submit([e.finish()]);await dst.mapAsync(GPUMapMode.READ);
    try{return Array.from(new Float32Array(dst.getMappedRange()));}finally{dst.unmap();dst.destroy();}}
  const probe=async(name,bindings,n=4)=>{await run(name,[...bindings,40]);return read(checks,n);};
  const fieldAt=async()=>{r[24]=filtered.createView();const data=await probe('fieldProbe',[24]);r[24]=field.createView();return data;};
  const metaAt=async()=>{r[34]=nextMeta.createView();const data=await probe('metaProbe',[34],8);r[34]=meta.createView();return data;};
  pose(0,false,20);for(const t of [depth,od])upload(t,()=>[1],1);for(const t of [geom,og])upload(t,()=>[0,0,1,0]);
  const wave={};for(const stride of [1,2,4,8]){for(const which of [0,1]){
    // The only nonzero variance is one native pixel to the right of centre.
    // At strides 2/4/8 this is NOT a wavelet tap; neither a centre-only nor a
    // dilated prefilter can see it. True 1:2:1 x 1:2:1 convolution gives 8.
    upload(field,(x,y)=>{const l=x===8&&y===8?1:4,v=x===9&&y===8?64:0;return [l,l,which?0:v,which?v:0];});
    const v=await probe('varianceProbe',[0,14,24]);near(v[which],8,.0001,'3x3 Gaussian narrow footprint');near(v[1-which],0,.0001,'no cross-channel noise');
    await run('svgfAtrous',[0,14,17,24],3,stride);const pixel=await fieldAt();
    if(stride<=2||which===1)assert.ok(pixel[which]>2.5,`stride ${stride} channel ${which} not filtered: ${pixel}`);
    else near(pixel[which],1,.0001,'direct stable after two levels');near(pixel[1-which],1,.001,'quiet channel must keep its edge');
    wave[`${stride}/${which}`]=pixel.slice(0,2);
  }}
  // A steep *continuous* plane changes forward depth by much more than the
  // absolute depth tolerance in one pixel. Rejecting abs(dz) would erase its
  // horizontal donors. Conversely a parallel offset slab must not contribute.
  pose(0,false,20,.65);const axisZ=x=>2.53/(.6+.8*.65*((x+.5)/20*2-1));
  upload(geom,(x,y)=>[.8/1.4,0,axisZ(x),0]);upload(field,(x,y)=>[x===8?1:4,x===8?1:4,32,32]);
  await run('svgfAtrous',[0,14,17,24],3,1);const slope=await fieldAt();assert.ok(slope[0]>1.7&&slope[1]>1.7,`lost continuous sloped surface ${slope}`);
  upload(geom,(x,y)=>[.8/1.4,0,axisZ(x)+(x===8?0:1.5),0]);await run('svgfAtrous',[0,14,17,24],3,1);
  const seam=await fieldAt();near(seam[0],1,.0001,'reject parallel slab across real tangent discontinuity');near(seam[1],1,.0001,'indirect also excludes wrong parallel plane');
  for(const t of [geom,og])upload(t,()=>[0,0,1,0]);
  // Every valid pixel of the odd-size grid has exactly one measurement across
  // the two (half-rate) or four (quarter-rate) phases; padding is never sampled.
  const counts=[];for(const quarter of [false,true]){let total=0;for(let phase=0;phase<(quarter?4:2);phase++){
    pose(phase,quarter,15);const [invalid,num]=await probe('checkerProbe',[0]);assert.equal(invalid,0);total+=num;counts.push(num);
  }assert.equal(total,225);}
  const temporal=[0,13,14,15,16,17,22,23,24,34,35];pose(1);upload(field,()=>[.75,2,0,0]);upload(direct,()=>[4,0,0,0]);
  upload(gi,()=>[80,0,0,1],4,8,16);r[35]=meta.createView();await run('seedStats',[35],2);r[35]=nextMeta.createView();
  await run('svgfTemporal',temporal,2);const kept=await fieldAt(),ages=await metaAt();
  near(kept[0],1.4,.003,'feedback uses filtered previous direct');near(kept[1],2,.001,'checker hole uses validated reprojected GI, not neighboring fireflies');
  near(ages[0],1.6,.005,'moments use true independent old raw mean');near(ages[1],3.04,.02,'parallel temporal variance');assert.equal(ages[2],5);assert.deepEqual(ages.slice(4,7),[3,5,6],'a reused hole cannot add a GI observation');
  upload(og,()=>[0,0,1,9]);upload(geom,(x,y)=>[0,0,1,x===7&&y===8?9:0]);upload(gi,(x,y)=>[x===3&&y===8?100:4,0,0,1],4,8,16);
  await run('svgfTemporal',temporal,2);const filled=await fieldAt(),fresh=await metaAt();near(filled[1],4,.0001,'ignore wrong-material donor in bilateral hole fill');assert.equal(fresh[2],1);assert.equal(fresh[6],0);
  // 25 dark + 25 bright outliers do not affect a steady keyed exposure. A
  // separate step then measures the actual adaptation rate (not just its sign).
  upload(field,()=>[0,.5,0,0]);upload(hdr,(x,y)=>{const i=x+16*y;return [i<25?.0001:i>=231?10000:.25];},1);
  await run('exposure',[0,19,23,24,26]);const steady=await read(meter,2);near(steady[0],.72,.0001,'trimmed meter rejects both tails');near(steady[1],.5,.0001,'indirect scatter normalization');
  // Isolate adaptation in EV space. A modest transition avoids the single-
  // frame cut limiter; .85s is one time constant, including for a long frame.
  upload(hdr,()=>[.25*2**.1],1);await run('exposure',[0,19,23,24,26]);const step=await read(meter,2);near(step[0],.72*2**(-.1*(1-1/Math.E)),.0001,'0.85 s adaptation in logarithmic EV space');
  upload(hdr,()=>[10],1);await run('exposure',[0,19,23,24,26]);const cut=await read(meter,2);near(Math.log2(step[0]/cut[0]),.1,.00002,'a strong scene cut cannot pump more than 0.1 EV in one step');
  q.writeBuffer(meter,0,new Float32Array(2));await run('exposure',[0,19,23,24,26]);near((await read(meter,2))[0],.35,.0001,'bright-court minimum exposure is unchanged');
  upload(hdr,()=>[.005],1);q.writeBuffer(meter,0,new Float32Array(2));await run('exposure',[0,19,23,24,26]);const interior=await read(meter,2);near(interior[0],(.18/.005)**.72,.002,'dark rooms adapt beyond the old ceiling without lifting black');
  upload(hdr,(x,y)=>[x+16*y<32?1:.001],1);q.writeBuffer(meter,0,new Float32Array(2));await run('exposure',[0,19,23,24,26]);near((await read(meter,2))[0],4,.0002,'a broad bright aperture limits gain; isolated fireflies do not');
  // Fractional cutoff: exactly .4 rank of each tail's 26th sample remains,
  // not zero (round up) or a full sample (round down/winsorisation).
  q.writeBuffer(meter,0,new Float32Array(2));upload(hdr,(x,y)=>{const i=x+16*y;return [i<26?.001:i>=230?1:.25];},1);
  await run('exposure',[0,19,23,24,26]);const edge=await read(meter,2);
  near(edge[0],.18/Math.exp((.4*Math.log(.001)+204*Math.log(.25))/204.8),.0001,'exact fractional truncation');
  assert.deepEqual(errors,[]);t.diagnostic(JSON.stringify({driver:adapter.info.description,wave,counts,kept,ages,filled,fresh,steady,step,edge}));
});

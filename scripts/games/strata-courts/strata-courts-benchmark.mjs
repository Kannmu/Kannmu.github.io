// Real GPU timings at a pinned internal size; never infer GPU time from display FPS.
// Install the test-only `webgpu` package outside the repo and point STRATA_DAWN at its ESM URL.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const {values: v} = parseArgs({options:{seed:{type:'string',default:'sun-court'}, width:{type:'string',default:'1920'},
  height:{type:'string',default:'1080'}, frames:{type:'string',default:'48'}, warmup:{type:'string',default:'12'},
  'half-gi':{type:'boolean'}, 'max-ms':{type:'string'}, source:{type:'string'}, replay:{type:'string'}, accept:{type:'string'}, adapter:{type:'string'}, tier:{type:'string'}}});
function count(k,lo,hi) {const n=Number(v[k]);if (!Number.isInteger(n)||n<lo||n>hi) throw Error(`Invalid --${k}`);return n;}
const w=count('width',16,4096),h=count('height',16,2160),frames=count('frames',2,512),warm=count('warmup',1,128);
const accept=v.accept,weak=v['half-gi']||accept==='weak';
if(accept&&(!['native','weak'].includes(accept)||w!==1920||h!==1080||frames<60||warm<32||v.replay||v.tier!==undefined||v.seed!=='sun-court'||(accept==='native'&&weak)))
  throw Error('Use --accept native|weak --seed sun-court --width 1920 --height 1080 --frames 60 --warmup 32 (no replay)');
const budget=v['max-ms']===undefined?null:Number(v['max-ms']);
if (budget!==null&&(!(budget>0)||!Number.isFinite(budget))) throw Error('Invalid --max-ms');
const url=v.source?pathToFileURL(resolve(v.source)+sep):new URL('../../../docs/games/strata-courts/',import.meta.url);
const load=s=>import(new URL(s,url));
if (!process.env.STRATA_DAWN) throw Error('Set STRATA_DAWN to a test-only webgpu ESM URL');
const {create,globals}=await import(process.env.STRATA_DAWN); Object.assign(globalThis,globals);
const options=[];if(process.env.STRATA_GPU_BACKEND)options.push('backend='+process.env.STRATA_GPU_BACKEND);if(v.adapter)options.push('adapter='+v.adapter);
const gpu=create(options);
const adapter=await gpu.requestAdapter({powerPreference:'high-performance'});
if (!adapter) throw Error('No WebGPU adapter');
const device=await adapter.requestDevice({requiredFeatures:['timestamp-query','shader-f16'].filter(f=>adapter.features.has(f))});
const originalFetch=globalThis.fetch;
globalThis.fetch=url=>url.protocol==='file:'?readFile(url).then(b=>new Response(b)):originalFetch(url);
const errors=[];device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
const quant=(seq,p)=>[...seq].sort((a,b)=>a-b)[Math.ceil(seq.length*p)-1];
const distribution=a=>a.length?{samples:a.length,p50:quant(a,.50),p95:quant(a,.95),max:Math.max(...a)}:null;
let world,output;
try {
  const [{SDFWorld,compileSDF},{generate},{renderBudget}]=await Promise.all([load('sdf-gpu.js'),load('district-native-job.js'),load('city-view.js')]);
  if(accept&&(!/3050.ti.laptop/i.test(adapter.info.device)||adapter.info.vendor!=='nvidia'||!adapter.info.description.includes('D3D12')||!device.features.has('timestamp-query')))throw Error('Target requires RTX 3050 Ti Laptop D3D12 hardware timestamps');
  const settings=renderBudget(v.tier===undefined?weak?1:0:count('tier',0,11),false,true);
  const audit=v.replay?JSON.parse(await readFile(v.replay,'utf8')):null;
  const seed=audit?.seed??v.seed, home=generate({seed,cx:0,cy:0,cz:0,detail:true,home:true});
  const spawn=home.spawn, camera=audit?.scene?.camera??{position:[home.cx*32+spawn.x,home.cy*32+spawn.y+1.65,home.cz*32+spawn.z],yaw:spawn.yaw,pitch:spawn.pitch??0};
  if(!Array.isArray(camera.position)||camera.position.length!==3||![...camera.position,camera.yaw,camera.pitch].every(Number.isFinite))throw Error('Invalid replay camera');
  const chunk=camera.position.map(v=>Math.floor(v/32)), eye=camera.position.map((v,k)=>v-32*chunk[k]);
  const districts=audit?.scene?.districts??Array.from({length:27},(_,i)=>[chunk[0]+i%3-1,chunk[1]+Math.floor(i/9)-1,chunk[2]+Math.floor(i/3)%3-1]);
  const far=audit?.scene?.far??48,hash=createHash('sha256');
  world=new SDFWorld(device,await compileSDF(device));world.timing=true;
  for(const [cx,cy,cz] of districts){const page=(cx===home.cx&&cy===home.cy&&cz===home.cz)?home:generate({seed,cx,cy,cz,detail:true});
    hash.update(JSON.stringify([cx,cy,cz])).update(new Uint8Array(page.tiles.buffer,page.tiles.byteOffset,page.tiles.byteLength));world.install(page);
  }
  world.steps=settings.atrousSteps;world.giRays=settings.giRays;world.cacheLimit=settings.cacheLimit;
  world.resize(w,h,settings.halfGI,0);
  output=device.createTexture({label:'Benchmark resolve target',size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.STORAGE_BINDING});
  const target=output.createView(),queue=[],gpuTimes=[],passTimes=new Map();let prev,diag;
  for(let i=0;i<warm+frames;i++) {
    // Slow deterministic pan: no history-reset teleports; not a cheap static frame or a converged idle tab.
    const yaw=camera.yaw+.11*Math.sin(i/24), pitch=camera.pitch, sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const ty=Math.max(Math.tan(53*Math.PI/360),Math.min(Math.tan(82*Math.PI/360),.76*h/w));
    const f={eye,chunk,tx:ty*w/h,ty,right:[cy,0,-sy],up:[sy*sp,cp,cy*sp],front:[-sy*cp,sp,-cy*cp],time:i/60,
      far,ripples:[],inspect:0,mobile:false,moving:true};
    world.draw(f,target,prev); const submitted=performance.now();prev=f;
    await device.queue.onSubmittedWorkDone();const dt=performance.now()-submitted;
    await world.timed; diag=world.diagnostics();
    if(errors.length) throw Error(errors.join('\n'));
    if(i<warm) continue;
    queue.push(dt);if(diag.timingFrame===i+1&&diag.frame===i+1&&Number.isFinite(diag.gpuFrameMs)&&diag.gpuFrameMs>0)gpuTimes.push(diag.gpuFrameMs);
    else if(accept||budget!==null)throw Error(`Missing or stale hardware timestamps on frame ${i+1}`);
    for(const [name,ms] of Object.entries(diag.gpuPassMs??{}))if(Number.isFinite(ms)){
      if(!passTimes.has(name))passTimes.set(name,[]); passTimes.get(name).push(ms);
    }
  }
  const {vendor,architecture,device:deviceID,description}=adapter.info;
  const report={seed,spawn,chunk,scene:{camera,districts,far},pageSHA256:hash.digest('hex'),internalSize:[w,h],warmup:warm,frames,halfGI:settings.halfGI,settings,rendererSource:url.href,
    rawGPUms:gpuTimes,rawQueueMs:queue,rawPassMs:Object.fromEntries(passTimes),
    adapter:{vendor,architecture,deviceID,description},queueCompletionMs:distribution(queue),gpuFrameMs:distribution(gpuTimes),
    gpuPassMs:Object.fromEntries([...passTimes].map(([k,a])=>[k,distribution(a)])),lastFrame:diag};
  if(accept){const {p50,p95}=report.gpuFrameMs,s=diag.giSize;
    report.acceptance={preset:accept,adapterCostNotWeakDevice:accept==='weak',primary:w===diag.internalSize[0]&&h===diag.internalSize[1],
      giFractionOK:s[0]*s[1]===w*h/(weak?4:2),resident27:diag.residentChunks===27,timingsComplete:gpuTimes.length===frames,
      withinBudget:weak?p95<6:p50<=10.5&&p95<=12};
    if(!['primary','giFractionOK','resident27','timingsComplete','withinBudget'].every(k=>report.acceptance[k]))process.exitCode=1;
  }
  console.log(JSON.stringify(report,null,2));
  if(budget!==null && (!report.gpuFrameMs || gpuTimes.length!==frames || report.gpuFrameMs.p95>budget))process.exitCode=1;
} finally {globalThis.fetch=originalFetch;output?.destroy();world?.destroy();device.destroy();}

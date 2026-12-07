// Real renderer outputs only. Run separately from the timing benchmark. Analysis: python -B strata-courts-motion-metrics.py OUT.
// --smoke records 8 frames for plumbing checks; it can never certify a 60-frame run.
import {createHash} from 'node:crypto';
import {appendFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {crc32,deflateSync} from 'node:zlib';
import {counterDelta,counterNames,countCheck,key,neighborhood,pose,walkRoute} from './strata-courts-roam-route.mjs';

const {values:v}=parseArgs({options:{out:{type:'string'},source:{type:'string'},seed:{type:'string',default:'sun-court'},width:{type:'string',default:'640'},height:{type:'string',default:'360'},smoke:{type:'boolean'}}});
const w=Number(v.width),h=Number(v.height),frames=v.smoke?8:60,warm=v.smoke?2:32;
if(!v.out||!Number.isInteger(w)||!Number.isInteger(h)||w<256||h<144||w>1920||h>1080)throw Error('Use --out NEW-DIRECTORY [--width 640 --height 360]');
if(!process.env.STRATA_DAWN)throw Error('Set STRATA_DAWN to the native Dawn module URL');
const base=v.source?pathToFileURL(resolve(v.source)+sep):new URL('../../../docs/games/strata-courts/',import.meta.url),load=name=>import(new URL(name,base));
const dir=resolve(v.out);await mkdir(dir); // Refuse to mix partial, old and new captures.
const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
const gpu=create(['backend='+(process.env.STRATA_GPU_BACKEND||'d3d12')]),adapter=await gpu.requestAdapter({powerPreference:'high-performance'});
if(!adapter||adapter.info.vendor!=='nvidia'||!/3050.ti.laptop/i.test(adapter.info.device)||!adapter.info.description.includes('D3D12'))throw Error('Expected RTX 3050 Ti Laptop D3D12');
const device=await adapter.requestDevice({requiredFeatures:['timestamp-query','shader-f16'].filter(f=>adapter.features.has(f))}),errors=[];
device.addEventListener('uncapturederror',event=>errors.push(event.error.message));device.lost.then(info=>errors.push('device lost: '+info.message));
const originalFetch=globalThis.fetch;globalThis.fetch=url=>url.protocol==='file:'?readFile(url).then(b=>new Response(b)):originalFetch(url);
const sha=data=>createHash('sha256').update(data).digest('hex');
function png(rgba){
  const chunk=(type,data)=>{const head=Buffer.alloc(8),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);head.write(type,4);tail.writeUInt32BE(crc32(data,crc32(head.subarray(4))));return Buffer.concat([head,data,tail]);};
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr.set([8,6],8);
  const raw=Buffer.alloc((4*w+1)*h);for(let y=0;y<h;y++)rgba.copy(raw,(4*w+1)*y+1,4*w*y,4*w*(y+1));
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:1})),chunk('IEND',Buffer.alloc(0))]);
}
// Read actual field, geometry, depth and meter after resolve, without adding COPY_SRC usage to the implementation.
// Little endian record: f32 ray depth, f32 filtered direct light, f16 oct normal xy, f16 surface kind + micro ID.
const witness=`@group(0) @binding(0) var depth:texture_2d<f32>;
@group(0) @binding(1) var geom:texture_2d<f32>; @group(0) @binding(2) var field:texture_2d<f32>;
@group(0) @binding(3) var<storage,read> meter:array<f32>;
@group(0) @binding(4) var<storage,read_write> output:array<u32>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){let size=textureDimensions(depth);if(any(id.xy>=size)){return;}
let at=4u*(id.y*size.x+id.x);let p=vec2i(id.xy);let g=textureLoad(geom,p,0);output[at]=bitcast<u32>(textureLoad(depth,p,0).x);
output[at+1u]=bitcast<u32>(textureLoad(field,p,0).x);output[at+2u]=pack2x16float(g.xy);output[at+3u]=pack2x16float(g.zw);
if(at==0u){let end=4u*size.x*size.y;output[end]=bitcast<u32>(meter[0]);output[end+1u]=bitcast<u32>(meter[1]);}}`;
let world,target,storage,back;const started=new Date().toISOString();
try{
  const [{SDFWorld,compileSDF},{generate},{NativeLand},{renderBudget}]=await Promise.all([load('sdf-gpu.js'),load('district-native-job.js'),load('spatial-native.js'),load('city-view.js')]);
  const home=generate({seed:v.seed,cx:0,cy:0,cz:0,home:true,detail:true}),all=new Map(),residents=new Map(),land=new NativeLand();
  function get(c){const k=key(c);if(!all.has(k))all.set(k,k===key([home.cx,home.cy,home.cz])?home:generate({seed:v.seed,cx:c[0],cy:c[1],cz:c[2],detail:true}));return all.get(k);}
  for(const c of neighborhood([home.cx,home.cy,home.cz]))land.install(get(c));
  const route=walkRoute(land,home);world=new SDFWorld(device,await compileSDF(device));world.timing=true;
  const settings=renderBudget(0,false,true);world.giRays=settings.giRays;world.steps=settings.atrousSteps;world.cacheLimit=settings.cacheLimit;
  world.resize(w,h,settings.halfGI,0);target=device.createTexture({label:'Roaming lit RGBA',size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.STORAGE_BINDING});
  const gbufferFormat=world.diagnostics().gbufferFormat??'kind-micro';
  if(!['kind-micro','axial-kind32'].includes(gbufferFormat))throw Error('Unsupported G-buffer: '+gbufferFormat);
  // Keep the true r32float ray distance for both ABIs. Canonicalize only surface identity.
  const code=gbufferFormat==='axial-kind32'?witness.replace('pack2x16float(g.zw)','pack2x16float(select(vec2f(-1.,0.),vec2f(f32(u32(g.w)&31u),floor(g.w/32.)),g.z>=0.))'):witness;
  const view=target.createView(),mod=device.createShaderModule({code});
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module:mod,entryPoint:'main'}});
  const bytes=w*h*16+8,pitch=Math.ceil(w*4/256)*256,off=Math.ceil(bytes/256)*256;
  storage=device.createBuffer({size:bytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});back=device.createBuffer({size:off+pitch*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  let previous,priorDiag,previousRegion;const countersOK=[];
  for(let i=-warm;i<frames;i++){
    const f=pose(route,Math.max(i,0)/(frames-1),w,h,i+warm),events={installs:[],drops:[]};
    if(key(f.residency)!==previousRegion){
      const wanted=new Map(neighborhood(f.residency).map(c=>[key(c),c]));
      for(const [k,p] of residents)if(!wanted.has(k)){world.drop(p);if(world.resident.has(p))throw Error('drop did not evict '+k);residents.delete(k);events.drops.push(k);}
      for(const [k,c] of wanted)if(!residents.has(k)){const p=get(c);world.install(p);if(!world.resident.has(p))throw Error('install did not reside '+k);residents.set(k,p);events.installs.push(k);}
      previousRegion=key(f.residency);
    }
    world.draw(f,view,previous);previous=f;
    await device.queue.onSubmittedWorkDone();await world.timed;
    if(errors.length)throw Error(errors.join('\n'));
    const d=world.diagnostics(),delta=counterDelta(priorDiag,d);priorDiag=d;
    if(d.frame!==i+warm+1||d.residentChunks!==27||d.mode!==0||!d.passes.includes('resolve'))throw Error('Wrong renderer frame/mode/residency');
    if(i<0)continue;
    const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipe);
    const resources=[world.depth[world.bank].view,world.geom[world.bank].view,world.res[24],{buffer:world.exposure},{buffer:storage}];
    pass.setBindGroup(0,device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:resources.map((resource,binding)=>({binding,resource}))}));pass.dispatchWorkgroups(Math.ceil(w/8),Math.ceil(h/8));pass.end();
    enc.copyBufferToBuffer(storage,0,back,0,bytes);enc.copyTextureToBuffer({texture:target},{buffer:back,offset:off,bytesPerRow:pitch},[w,h]);device.queue.submit([enc.finish()]);
    await back.mapAsync(GPUMapMode.READ);let rgba,fields,exposure,air;
    try{const b=Buffer.from(back.getMappedRange());fields=Buffer.from(b.subarray(0,bytes-8));exposure=b.readFloatLE(bytes-8);air=b.readFloatLE(bytes-4);
      rgba=Buffer.allocUnsafe(w*h*4);for(let y=0;y<h;y++)b.copy(rgba,4*w*y,off+pitch*y,off+pitch*y+4*w);
    }finally{back.unmap();}
    if(errors.length)throw Error(errors.join('\n'));
    const stem=String(i).padStart(3,'0'),pixels=png(rgba),packed=deflateSync(fields,{level:1});
    await Promise.all([writeFile(join(dir,stem+'.png'),pixels,{flag:'wx'}),writeFile(join(dir,stem+'.field.z'),packed,{flag:'wx'})]);
    const counts=Object.fromEntries(counterNames.map(k=>[k,d[k]??null])),ok=countCheck(delta,events,d);countersOK.push(ok);
    const row={index:i,serial:d.frame,phase:d.haltonPhase,pose:f,events,counts,delta,countersOK:ok,historyReprojected:d.historyReprojected,giSize:d.giSize,exposure,air,
      timingFrame:d.timingFrame,gpuFrameMs:d.gpuFrameMs,rgbaSHA256:sha(rgba),fieldSHA256:sha(fields),png:stem+'.png',field:stem+'.field.z'};
    await appendFile(join(dir,'frames.jsonl'),JSON.stringify(row)+'\n');
  }
  const {vendor,device:deviceID,architecture,description}=adapter.info;
  const manifest={started,finished:new Date().toISOString(),gbufferFormat,smoke:!!v.smoke,frames,w,h,warm,seed:v.seed,source:base.href,adapter:{vendor,deviceID,architecture,description},settings,
    route,initialHome:[home.cx,home.cy,home.cz],pages:[...all].map(([key,p])=>({key,sha256:sha(Buffer.from(p.tiles.buffer,p.tiles.byteOffset,p.tiles.byteLength))})),allCountersOK:countersOK.every(Boolean)};
  await writeFile(join(dir,'capture.json'),JSON.stringify(manifest,null,2),{flag:'wx'});console.log(JSON.stringify({dir,frames,smoke:manifest.smoke,allCountersOK:manifest.allCountersOK}));
  if(!v.smoke&&!manifest.allCountersOK)process.exitCode=1;
}finally{globalThis.fetch=originalFetch;target?.destroy();storage?.destroy();back?.destroy();world?.destroy();device.destroy();}

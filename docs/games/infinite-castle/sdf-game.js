import {ROT,seedNumber,waves,modules} from './sdf-lattice.js';
import {primitiveBuffer,spans} from './sdf-shape.js';
import {Pages,pageSlot,cameraFrame} from './sdf-pages.js';
import {Traveller} from './sdf-traveller.js';
import {D,L,bake,profile,reduce,bounce} from './sdf-cascade.js';
import {primary,lighting,resolve,present} from './sdf-rays.js';
import {GpuFrameTiming} from './frame-timing.js';

const err=(code,msg)=>Object.assign(Error(msg),{code});
async function pipeline(d,label,code,formats){const module=d.createShaderModule({label,code});
  const descriptor={label,layout:'auto'};
  try {return await (formats?d.createRenderPipelineAsync({...descriptor,vertex:{module,entryPoint:'vertex'},fragment:{module,entryPoint:'main',targets:formats.map(format=>({format}))}}):d.createComputePipelineAsync({...descriptor,compute:{module,entryPoint:'main'}}));}
  catch(e){const log=await module.getCompilationInfo();throw Error(`${label}: ${log.messages.map(m=>`${m.lineNum}:${m.linePos} ${m.message}`).join('; ')||e.message}`);}}
export async function createGame(canvas,seedText,{coarse=false,wellEntry=false,onError=()=>{},onWake=()=>{}}={}){
  const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});if(!a)throw err('unsupported','WebGPU adapter unavailable');
  let d;if(a.features.has('timestamp-query'))try{d=await a.requestDevice({requiredFeatures:['timestamp-query']});}catch{/* optional */}d??=await a.requestDevice();
  const format=navigator.gpu.getPreferredCanvasFormat(),seed=seedNumber(seedText),wave=waves(seed),queue=d.queue;
  let disposed=false,paused=false,pages,context,timer,targets=[],dirty=true,rebuilt=-1e6,frame=0,lastPose,scale=1,bounceIndex=0,centres,flight=0,redrawPending=false;
  const stats={gpuMs:null,cpuMs:null,chunks:0,bytes:0,scale,width:0,height:0,steps:104,cascades:L,atlasMiB:5};
  const dispose=()=>{if(disposed)return;disposed=true;pages?.dispose();timer?.dispose();context?.unconfigure();d.destroy();};
  try{
    const pipes=await Promise.all([['Distance bricks',bake],['Directional surface integrals',profile],['Radiance hierarchy',reduce],['Diffuse transport',bounce],['Primary SDF rays',primary,['rgba16float','rgba16float']],['Half resolution light',lighting,['rgba16float']],['Reproject and filter',resolve,['rgba16float']],['Display',present,[format]]].map(([label,code,f])=>pipeline(d,label,code,f)));
    d.addEventListener('uncapturederror',e=>{if(!disposed){console.error(e.error.message);onError(e.error);}});d.lost.then(info=>{if(!disposed)onError(err('context',info.message));});
    const U=GPUBufferUsage,T=GPUTextureUsage;const buffer=(data,usage=U.STORAGE)=>{const b=d.createBuffer({size:typeof data==='number'?data:data.byteLength,usage:usage|U.COPY_DST});if(typeof data!=='number')queue.writeBuffer(b,0,data);return b;};
    const scene=buffer(116*4,U.UNIFORM),prims=buffer(primitiveBuffer),ranges=buffer(Uint32Array.from(spans.flat())),bases=buffer(Float32Array.from(ROT.flatMap(b=>b.flatMap(v=>[...v,0]))));
    const cells=buffer(343*512*4),tags=buffer(343*16),nodes=buffer(D**3*L*16),profiles=buffer(modules.length*6*4),diffuse=[0,1].map(()=>buffer(D**3*L*4));
    const atlas=d.createTexture({label:'32 cubed material / distance bricks',size:[160,256,32],dimension:'3d',format:'rgba8unorm',usage:T.STORAGE_BINDING|T.TEXTURE_BINDING});const brick=atlas.createView();
    const samp=d.createSampler({minFilter:'linear',magFilter:'linear'});const resources=[scene,prims,ranges,bases,cells,tags,nodes,profiles,brick,samp,diffuse[0],diffuse[1]];
    function group(i,slots,over={}){return d.createBindGroup({layout:pipes[i].getBindGroupLayout(0),entries:slots.map(binding=>{const r=over[binding]??resources[binding];return {binding,resource:r instanceof GPUBuffer?{buffer:r}:r};})});}
    const bakeGroup=group(0,[1,2,8]),profileGroup=group(1,[7,8]);
    const reduceGroups=Array.from({length:L},(_,l)=>group(2,[0,3,4,5,6,7,12],{12:buffer(new Uint32Array([l,0,0,0]),U.UNIFORM)}));
    const diffuseGroups=[0,1].map(i=>group(3,[0,6,10,11],{10:diffuse[i],11:diffuse[1-i]}));
    const rayGroups=[0,1].map(i=>group(4,[0,1,2,3,4,5,6,8,9,10],{10:diffuse[i]}));let lightGroups,resolveGroups,outputGroups;
    function compute(enc,i,b,x,y=1,z=1){const p=enc.beginComputePass();p.setPipeline(pipes[i]);p.setBindGroup(0,b);p.dispatchWorkgroups(x,y,z);p.end();}
    const init=d.createCommandEncoder();compute(init,0,bakeGroup,40,64,8);compute(init,1,profileGroup,modules.length,6);queue.submit([init.finish()]);
    pages=new Pages(seed,(p,chunk)=>{const slot=pageSlot(p);queue.writeBuffer(cells,slot*2048,chunk);queue.writeBuffer(tags,slot*16,new Int32Array([...p,1]));dirty=true;},()=>{if(!paused&&!disposed)onWake();},onError);
    const spawn=await pages.entry(wellEntry),entry=[spawn.x,spawn.y,spawn.z].map(v=>Math.floor(v/48));
    await Promise.all(Array.from({length:27},(_,i)=>pages.get(entry.map((c,k)=>c+Math.floor(i/3**k)%3-1))));
    await queue.onSubmittedWorkDone();context=canvas.getContext('webgpu');if(!context)throw err('unsupported','WebGPU canvas unavailable');context.configure({device:d,format,alphaMode:'opaque'});
    timer=d.features.has('timestamp-query')?new GpuFrameTiming(d):null;
    let color,geo,low,hist;
    function resize(){const pixelRatio=Math.min(devicePixelRatio||1,coarse?1.5:2);const w=Math.max(2,Math.min(d.limits.maxTextureDimension2D,Math.round((canvas.clientWidth||640)*pixelRatio*scale)));const h=Math.max(2,Math.min(d.limits.maxTextureDimension2D,Math.round((canvas.clientHeight||360)*pixelRatio*scale)));
      if(targets.length&&canvas.width===w&&canvas.height===h)return;
      targets.forEach(t=>t.destroy());targets=[];canvas.width=w;canvas.height=h;const texture=(width=w,height=h)=>{const t=d.createTexture({size:[width,height],format:'rgba16float',usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING});targets.push(t);return t.createView();};
      color=texture();geo=[texture(),texture()];low=texture(Math.ceil(w/2),Math.ceil(h/2));hist=[texture(),texture()];lastPose=null;
      lightGroups=[0,1].map(i=>[0,1].map(b=>group(5,[0,1,2,3,6,8,9,10,13,14],{10:diffuse[b],13:geo[i],14:color})));
      resolveGroups=[0,1].map(i=>group(6,[0,13,14,15,16,17],{13:geo[i],14:color,15:low,16:hist[1-i],17:geo[1-i]}));outputGroups=[0,1].map(i=>group(7,[16],{16:hist[i]}));Object.assign(stats,{width:w,height:h,scale});}
    const uniforms=new Float32Array(116),ui=new Uint32Array(uniforms.buffer),si=new Int32Array(uniforms.buffer);uniforms.set(wave.flat(),68);
    function draw(p,time){if(paused||disposed)return;if(flight>=2){redrawPending=true;return;}const now=performance.now(),pos=[p.x,p.y,p.z];resize();pages.focus(pos);const cam=cameraFrame(p.up?p:{...p,up:spawn.up});const prev=lastPose||{...cam,pos};const W=canvas.width,H=canvas.height;
      uniforms.set([...pos,time,...cam.right,((frame%4)-1.5)/2,...cam.top,0,...cam.forward,0,...prev.pos,0,...prev.right,0,...prev.top,0,...prev.forward,0,W,H,.71,0]);ui.set([frame,seed,+!!lastPose,0],36);
      const snap=pos.map(v=>Math.floor(v/24));const moved=!centres||snap.some((v,i)=>v!==centres[i]);if(moved||dirty&&(now-rebuilt>160)){centres=snap;for(let l=0;l<L;l++)si.set(pos.map(v=>Math.floor(v/(6*(1<<l)))-16),40+l*4);dirty=false;rebuilt=now;}
      queue.writeBuffer(scene,0,uniforms);const enc=d.createCommandEncoder();const slot=timer?.begin(enc,now);if(rebuilt===now){for(let l=0;l<L;l++)compute(enc,2,reduceGroups[l],8,8,8);}
      if(frame<12||frame%4===0||rebuilt===now){compute(enc,3,diffuseGroups[bounceIndex],8,8,8*L);bounceIndex=1-bounceIndex;}
      const k=frame&1;function render(i,group,views,stamp=false){const rp=enc.beginRenderPass({colorAttachments:views.map(view=>({view,loadOp:'clear',clearValue:{r:0,g:0,b:0,a:0},storeOp:'store'})),...(stamp&&slot?{timestampWrites:{querySet:slot.queries,endOfPassWriteIndex:1}}:{})});rp.setPipeline(pipes[i]);rp.setBindGroup(0,group);rp.draw(3);rp.end();}
      render(4,rayGroups[bounceIndex],[color,geo[k]]);render(5,lightGroups[k][bounceIndex],[low]);render(6,resolveGroups[k],[hist[k]]);render(7,outputGroups[k],[context.getCurrentTexture().createView()],true);timer?.finish(enc,slot);queue.submit([enc.finish()]);timer?.read(slot);
      lastPose={...cam,pos};stats.frames=++frame;stats.chunks=pages.cache.size;stats.bytes=stats.chunks*2048;stats.cpuMs=performance.now()-now;stats.gpuMs=timer?.samples.at(-1)?.ms??null;
      // Do not queue seconds of stale camera poses on a busy GPU.
      flight++;queue.onSubmittedWorkDone().then(()=>{flight--;if(redrawPending&&!disposed&&!paused)onWake();redrawPending=false;},()=>{flight--;});
      if(frame%30===0&&timer?.samples.length>=4){const sorted=timer.samples.map(s=>s.ms).sort((a,b)=>a-b),mid=sorted[sorted.length>>1];if(mid>15.9&&scale>.51)scale=Math.max(.5,scale-.08);else if(mid<8.5&&scale<1)scale=Math.min(1,scale+.04);}
    }
    return {spawn,stats,draw,createPlayer(pose){return new Traveller(pages,{...spawn,...pose});},setPaused(flag){paused=pages.paused=flag;if(!flag){lastPose=null;pages.pump();}},dispose};
  }catch(error){dispose();throw error;}
}

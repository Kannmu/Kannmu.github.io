import { compileSDF, SDFWorld } from './sdf-gpu.js';
import { packReadbackPixels, rgbaRowPitch } from '../shared/frame-capture.mjs';
const tiers=[1,.92,.84,.76,.65,.55];
export function resolutionCap(w,h,dpr,mobile,limit=8192){return Math.min(dpr,mobile?1.25:3,Math.min(limit,mobile?1024:1920)/Math.max(w,h),mobile?Infinity:1080/Math.min(w,h));}
export const resolutionScale=(cap,tier)=>cap*tiers[Math.min(tier,tiers.length-1)];
// Keep silhouettes, direct shadows and reconstruction at full resolution on the first step.
export const renderBudget=(tier,coarse,moving=false)=>({halfGI:coarse||tier>0,pixelTier:Math.max(0,tier-Number(!coarse)),
  giRays:!coarse&&!moving&&tier<=1?2:1,atrousSteps:!coarse&&!moving&&tier<=1?4:3,cacheLimit:coarse?1024:4096});
function cameraFrame({position,chunk,yaw,pitch},w,h,far,time,ripples,mobile,inspect){
  const a=w/h,ty=Math.max(Math.tan(64*Math.PI/360),Math.min(Math.tan(82*Math.PI/360),.76/a));
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  return {eye:position.map((v,k)=>v-32*chunk[k]),chunk,right:[cy,0,-sy],up:[sy*sp,cp,cy*sp],front:[-sy*cp,sp,-cy*cp],tx:ty*a,ty,far,time,ripples,mobile,inspect};
}
export class FrameQuality {
  constructor(){this.max=tiers.length+1;this.tier=0;this.priming=true;this.reset();}
  forFrame(playing){
    // Measure the required motion budget on the live title. Keep its
    // primary rays sharp until the first gesture, then use the estimate
    // immediately. Pausing later cannot restart this calibration.
    if(playing)this.priming=false;
    return this.priming?Math.min(1,this.tier):this.tier;
  }
  reset(){this.samples=[];this.fast=0;this.slow=0;}
  observe(dt,active){
    if(!active||!(dt>0)){this.reset();return false;}
    // Reject individual stalls. A run of expensive frames on entry should
    // not cost two seconds before the first useful movement budget.
    const budget=12,old=this.tier;
    this.samples.push(dt);
    this.slow=dt>2*budget?this.slow+1:0;
    if(this.samples.length<24&&this.slow<8)return false;
    this.slow=0;
    const ordered=this.samples.sort((a,b)=>a-b),tail=ordered[Math.floor(ordered.length*.84)];
    this.samples.length=0;
    this.fast=tail<budget*.65?this.fast+1:0;
    if(tail>budget){
      // First shed GI samples. Thereafter use the measured cost per pixel
      // to avoid a series of expensive reallocations during the same run.
      let next=this.tier+1;
      if(this.tier>0){const scale=resolutionScale(1,this.tier-1)*Math.sqrt(budget/tail);
        while(next<this.max&&tiers[next-1]>scale)next++;}
      this.tier=Math.min(this.max,next);
    }else if(this.fast>=3){
      // A brief look at a wall must not resize and then immediately
      // discard every history texture when turning back into a large hall.
      this.fast=0;this.tier=Math.max(0,this.tier-1);
    }
    return old!==this.tier;}
}
export async function prepareCityView(earlyDevice){let device;try{if(earlyDevice)device=await earlyDevice;else{const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});if(!a)throw Error('WebGPU unavailable');device=await a.requestDevice({requiredFeatures:['shader-f16','timestamp-query'].filter(f=>a.features.has(f))});}return {device,pipes:await compileSDF(device)};}catch(e){device?.destroy();throw e;}}
export class CityView {
  static async create(canvas,coarse,ready=prepareCityView()){const prepared=await ready;try{return new CityView(canvas,coarse,prepared);}catch(e){prepared.device.destroy();throw e;}}
  constructor(canvas,coarse,{device,pipes}){this.canvas=canvas;this.coarse=coarse;this.device=device;this.context=canvas.getContext('webgpu');if(!this.context)throw Error('WebGPU canvas unavailable');
    this.context.configure({device,format:'rgba8unorm',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT,alphaMode:'opaque'});
    this.world=new SDFWorld(device,pipes);this.inFlight=0;this.ripples=[];this.quality=new FrameQuality();this.renderStats={calls:0,modules:0,width:0,height:0};this.vistaTarget=0;this.dirty=true;this.pose({x:0,y:0,z:0,pitch:0,yaw:0});
    this.error=e=>this.onError?.(e.error);device.addEventListener('uncapturederror',this.error);device.lost.then(()=>{this.lost=true;this.dirty=false;});}
  refresh(){this.dirty=true;this.warmup=!this.inspect||[15,16,17,19,24,25,26].includes(this.inspect)?32:1;}
  pose({x,y,z,pitch,yaw}){if(this.position&&this.position[0]===x&&this.position[1]===y&&this.position[2]===z&&pitch===this.pitch&&yaw===this.yaw)return;
    this.position=[x,y,z];this.chunk=this.position.map(v=>Math.floor(v/32));this.pitch=pitch;this.yaw=yaw;this.poseChanged=true;this.refresh();}
  ripple(x,y,z,t){this.ripples.unshift([x,y,z,t]);this.ripples.length=Math.min(4,this.ripples.length);this.refresh();}
  setInspection(v){if(this.inspect!==v){this.inspect=v;this.refresh();}}
  setDiagnostics(enabled){if(this.world.timing!==!!enabled){this.world.timing=!!enabled;if(enabled)this.refresh();}}
  diagnostics(){return {...this.world.diagnostics(),qualityTier:this.frameQualityTier??this.quality.tier,farTarget:this.vistaTarget,
    gpuQueueCompletionMs:this.gpuQueueCompletionMs??null,busy:!!this.busy};}
  async probeCenter(){if(this.dead||this.lost)throw Error('Renderer unavailable');return this.world.probeCenter();}
  setVista(v){this.vistaTarget=Math.max(0,v);}
  install(c){this.world.install(c);this.recount();this.refresh();}drop(c){this.world.drop(c);this.recount();this.refresh();}
  recount(){let n=0;for(const ids of this.world.resident.values())n+=ids.length;this.renderStats.modules=n;}
  resize(){this.refresh();}restore(){this.world.history=false;this.quality.reset();this.refresh();}
  frame(now){
    // A nearby absent side page cannot truncate a resident long street. Primary rays stop at their own first missing page.
    return cameraFrame(this,this.canvas.width,this.canvas.height,140,now/1000,this.ripples,this.coarse,this.inspect);}
  draw(now,active=true){if(!this.dirty||this.inFlight>=2||this.preparing||this.dead||this.lost)return false;const c=this.canvas,w=c.clientWidth,h=c.clientHeight;if(!w||!h){this.dirty=false;return false;}
    const prepare=this.world.prepareInspection(this.inspect);
    if(prepare){this.preparing=true;prepare.then(()=>{this.preparing=false;if(!this.dead&&!this.lost){this.refresh();this.onWake?.();}},e=>{this.preparing=false;this.dirty=false;if(!this.dead)this.onError?.(e);});return false;}
    // Do not queue a second expensive title frame ahead of the first
    // playable one once we have priced the movement budget.
    if(!active&&this.quality.priming&&this.quality.tier>1&&this.inFlight)return false;
    const moving=active&&this.poseChanged&&!this.inspect,tier=this.quality.forFrame(active&&!this.inspect);
    const {halfGI,pixelTier,giRays,atrousSteps,cacheLimit}=renderBudget(tier,this.coarse,moving),scale=resolutionScale(resolutionCap(w,h,globalThis.devicePixelRatio||1,this.coarse,this.device.limits.maxTextureDimension2D),pixelTier),x=Math.max(1,Math.floor(w*scale)),y=Math.max(1,Math.floor(h*scale));
    if(c.width!==x)c.width=x;if(c.height!==y)c.height=y;this.world.giRays=giRays;this.world.steps=atrousSteps;this.world.cacheLimit=cacheLimit;this.world.resize(x,y,halfGI,this.inspect);
    // At the movement limit, reduce diffuse work rather than taking
    // another step down in silhouette resolution. Settling restores the
    // complete half-rate field in place, without losing temporal history.
    this.world.sparseGI=moving&&tier===this.quality.max;
    const frame=this.frame(now),calls=this.world.draw(frame,this.context.getCurrentTexture().createView(),this.previousFrame);
    this.previousFrame=frame;Object.assign(this.renderStats,{calls,width:x,height:y});
    const first=this.world.serial===1,submittedAt=this.world.submittedAt;this.frameQualityTier=tier;this.inFlight++;this.busy=true;this.gpuQueueCompletionMs=null;
    this.device.queue.onSubmittedWorkDone().then(()=>{this.busy=--this.inFlight>0;if(this.dead)return;
      const prime=this.quality.priming&&!this.inspect&&!this.coarse;
      // A queued frame from the previous tier cannot price the new one.
      if(tier===this.quality.tier&&this.quality.observe(performance.now()-submittedAt,moving||prime)){
        this.refresh();this.onWake?.();
      }
      if(first)this.onFirstGPUFrame?.();
      if(this.world.timing){this.gpuQueueCompletionMs=performance.now()-submittedAt;this.onDiagnosticsFrame?.();}
    }).catch(e=>{this.busy=--this.inFlight>0;if(!this.dead)this.onError?.(e);});
    this.poseChanged=false;this.dirty=--this.warmup>0;
    return true;}
  dispose(){if(this.dead)return;this.dead=true;this.device.removeEventListener('uncapturederror',this.error);this.world.destroy();this.context.unconfigure();this.device.destroy();}
}

// Capture uses the same pipelines and camera projection without touching the canvas or game state.
export async function createCaptureRenderer(ready=prepareCityView()){
  const {device,pipes}=await ready;
  return new CaptureRenderer(device,pipes);
}

class CaptureRenderer {
  constructor(device,pipes){
    this.device=device;this.pipes=pipes;
    this.onError=e=>{this.error=e.error;};device.addEventListener('uncapturederror',this.onError);
    device.lost.then(info=>{this.error??=Error(info.message||'Capture device lost');});
  }
  check(){if(this.closed||this.error)throw Error('Capture renderer unavailable',{cause:this.error});}
  load(spec,pages){
    this.check();
    const {width:w,height:h,camera,far,mobile}=spec,T=GPUTextureUsage,B=GPUBufferUsage;
    const pitch=rgbaRowPitch(w);
    this.world?.destroy();this.output?.destroy();this.readback?.destroy();
    this.world=new SDFWorld(this.device,this.pipes);
    this.world.timing=true;const budget=renderBudget(0,mobile);this.world.steps=budget.atrousSteps;this.world.giRays=budget.giRays;this.world.cacheLimit=budget.cacheLimit;
    for(const chunk of pages)this.world.install(chunk);
    this.output=this.device.createTexture({label:'Capture RGBA',size:[w,h],format:'rgba8unorm',usage:T.STORAGE_BINDING|T.COPY_SRC});
    this.target=this.output.createView();
    this.readback=this.device.createBuffer({label:'Capture pixels',size:pitch*h,usage:B.MAP_READ|B.COPY_DST});
    this.spec=spec;this.pitch=pitch;this.lighting=false;this.previousFrame=null;
    this.frame=cameraFrame({...camera,chunk:camera.position.map(v=>Math.floor(v/32))},w,h,far,0,[],mobile,0);
    this.world.resize(w,h,mobile,1);
  }
  async render(mode){
    this.check();
    const {world,device,pitch,readback}=this,{width,height,mobile}=this.spec;
    const frame={...this.frame,inspect:mode};
    await world.prepareInspection(mode);
    world.resize(width,height,mobile,mode);
    // Reset all stochastic state, including world cache and adapted meter. A view's
    // bytes cannot depend on which diagnostic or camera was captured just before it.
    world.history=false;world.resetCache=true;world.resetExposure=true;this.previousFrame=null;
    const rounds=(mode===0||[15,16,17,19,24,25,26].includes(mode))?(this.spec.frames??32):1;
    let lastSubmission;
    for(let i=0;i<rounds;i++){
      const sample={...frame,sampleIndex:i,measure:i===rounds-1};
      world.draw(sample,this.target,this.previousFrame);this.previousFrame=sample;
      lastSubmission=world.submittedAt;
      // Bound the command backlog so a large capture doesn't monopolize the GPU.
      if((i&3)===3&&i!==rounds-1)await device.queue.onSubmittedWorkDone();
    }
    this.lighting=rounds>1;const complete=device.queue.onSubmittedWorkDone().then(()=>performance.now()-lastSubmission);
    const enc=device.createCommandEncoder({label:'Copy capture pixels'});
    enc.copyTextureToBuffer({texture:this.output},{buffer:readback,bytesPerRow:pitch},[width,height]);
    device.queue.submit([enc.finish()]);
    const [gpuQueueCompletionMs]=await Promise.all([complete,readback.mapAsync(GPUMapMode.READ),world.timed]);
    try{
      this.check();
      const rgba=packReadbackPixels(new Uint8Array(readback.getMappedRange()),width,height,pitch);
      return {rgba,render:{...world.diagnostics(),gpuQueueCompletionMs,qualityTier:0,convergenceFrames:rounds,lightingSettled:this.lighting,readbackBytes:readback.size,outputBytes:width*height*4}};
    }finally{readback.unmap();}
  }
  probe(){this.check();return this.world.probeCenter(this.frame);}
  diagnostics(){return {...this.world.diagnostics(),lightingSettled:this.lighting};}
  close(){
    if(this.closed)return;this.closed=true;
    this.output?.destroy();this.readback?.destroy();this.world?.destroy();
    this.device.removeEventListener('uncapturederror',this.onError);this.device.destroy();
  }
}

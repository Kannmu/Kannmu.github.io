import { compileSDF, SDFWorld } from './sdf-gpu.js';
const tiers=[1,.92,.84,.76,.65,.55];
export function resolutionCap(w,h,dpr,mobile,limit=8192){return Math.min(dpr,mobile?1.25:3,Math.min(limit,mobile?1024:1920)/Math.max(w,h),mobile?Infinity:1080/Math.min(w,h));}
export const resolutionScale=(cap,tier)=>cap*tiers[tier];
export class FrameQuality {
  constructor(mobile=false){this.max=mobile?5:4;this.tier=0;this.reset();}
  reset(){this.samples=[];this.previous=0;}
  observe(now,active){const dt=now-this.previous;this.previous=active?now:0;if(!active||!(dt>0&&dt<250)){this.samples.length=0;return false;}
    this.samples.push(dt);if(this.samples.length<24)return false;const median=this.samples.sort((a,b)=>a-b)[12];this.samples.length=0;const old=this.tier;
    if(median>16.5)this.tier=Math.min(this.max,this.tier+1);else if(median<=16.1)this.tier=Math.max(0,this.tier-1);return old!==this.tier;}
}
export async function prepareCityView(earlyDevice){let device;try{if(earlyDevice)device=await earlyDevice;else{const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});if(!a)throw Error('WebGPU unavailable');device=await a.requestDevice({requiredFeatures:a.features.has('shader-f16')?['shader-f16']:[]});}return {device,pipes:await compileSDF(device)};}catch(e){device?.destroy();throw e;}}
export class CityView {
  static async create(canvas,coarse,ready=prepareCityView()){const prepared=await ready;try{return new CityView(canvas,coarse,prepared);}catch(e){prepared.device.destroy();throw e;}}
  constructor(canvas,coarse,{device,pipes}){this.canvas=canvas;this.coarse=coarse;this.device=device;this.context=canvas.getContext('webgpu');if(!this.context)throw Error('WebGPU canvas unavailable');
    this.context.configure({device,format:'rgba8unorm',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT,alphaMode:'opaque'});
    this.world=new SDFWorld(device,pipes);this.ripples=[];this.quality=new FrameQuality(coarse);this.renderStats={calls:0,triangles:0,modules:0,width:0,height:0};this.fogFar=this.vistaTarget=32;this.dirty=true;this.pose({x:0,y:0,z:0,pitch:0,yaw:0});
    this.error=e=>this.onError?.(e.error);device.addEventListener('uncapturederror',this.error);device.lost.then(()=>{this.lost=true;this.dirty=false;});}
  refresh(){this.dirty=true;this.warmup=4;}
  pose({x,y,z,pitch,yaw}){if(this.position&&this.position[0]===x&&this.position[1]===y&&this.position[2]===z&&pitch===this.pitch&&yaw===this.yaw)return;
    this.position=[x,y,z];this.chunk=this.position.map(v=>Math.floor(v/32));this.pitch=pitch;this.yaw=yaw;this.poseChanged=true;this.refresh();}
  ripple(x,y,z,t){this.ripples.unshift([x,y,z,t]);this.ripples.length=Math.min(4,this.ripples.length);this.refresh();}
  setInspection(v){if(this.inspect!==v){this.inspect=v;this.refresh();}}
  setDiagnostics(enabled){if(this.world.timing!==!!enabled){this.world.timing=!!enabled;if(enabled)this.refresh();}}
  diagnostics(){return {...this.world.diagnostics(),qualityTier:this.frameQualityTier??this.quality.tier,farTarget:this.vistaTarget,
    gpuQueueCompletionMs:this.gpuQueueCompletionMs??null,busy:!!this.busy};}
  async probeCenter(){if(this.dead||this.lost)throw Error('Renderer unavailable');return this.world.probeCenter();}
  setVista(v){this.vistaTarget=Math.max(12,Math.min(140,v));if(this.fogFar!==this.vistaTarget)this.dirty=true;}
  install(c){this.world.install(c);this.recount();this.refresh();}drop(c){this.world.drop(c);this.recount();this.refresh();}
  recount(){let n=0;for(const ids of this.world.resident.values())n+=ids.length;this.renderStats.modules=n;}
  resize(){this.refresh();}restore(){this.world.history=false;this.quality.reset();this.refresh();}
  frame(now){const a=this.canvas.width/this.canvas.height,ty=Math.max(Math.tan(53*Math.PI/360),Math.min(Math.tan(82*Math.PI/360),.76/a));
    const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);const d=this.vistaTarget-this.fogFar;this.fogFar+=Math.abs(d)<.15?d:d*.35;
    return {eye:this.position.map((v,k)=>v-32*this.chunk[k]),chunk:this.chunk,right:[cy,0,-sy],up:[sy*sp,cp,cy*sp],front:[-sy*cp,sp,-cy*cp],tx:ty*a,ty,far:Math.max(32,this.fogFar+6),time:now/1000,ripples:this.ripples,mobile:this.coarse,inspect:this.inspect};}
  draw(now,active=true){if(!this.dirty||this.busy||this.preparing||this.dead||this.lost)return false;const c=this.canvas,w=c.clientWidth,h=c.clientHeight;if(!w||!h){this.dirty=false;return false;}
    const prepare=this.world.prepareInspection(this.inspect);
    if(prepare){this.preparing=true;prepare.then(()=>{this.preparing=false;if(!this.dead&&!this.lost){this.refresh();this.onWake?.();}},e=>{this.preparing=false;this.dirty=false;if(!this.dead)this.onError?.(e);});return false;}
    const tier=this.quality.tier,scale=resolutionScale(resolutionCap(w,h,globalThis.devicePixelRatio||1,this.coarse,this.device.limits.maxTextureDimension2D),tier),x=Math.max(1,Math.floor(w*scale)),y=Math.max(1,Math.floor(h*scale));
    if(c.width!==x)c.width=x;if(c.height!==y)c.height=y;this.world.resize(x,y,this.coarse,this.inspect);const frame=this.frame(now);const calls=this.world.draw(frame,this.context.getCurrentTexture().createView());Object.assign(this.renderStats,{calls,width:x,height:y});
    const first=this.world.serial===1,submittedAt=this.world.submittedAt;this.frameQualityTier=tier;this.busy=true;this.gpuQueueCompletionMs=null;
    this.device.queue.onSubmittedWorkDone().then(()=>{this.busy=false;if(this.dead)return;
      if(first)this.onFirstGPUFrame?.();
      if(submittedAt!=null){this.gpuQueueCompletionMs=performance.now()-submittedAt;this.onDiagnosticsFrame?.();}
    }).catch(e=>{this.busy=false;if(!this.dead)this.onError?.(e);});
    const adapt=this.quality.observe(now,active&&this.poseChanged);this.poseChanged=false;this.dirty=adapt||--this.warmup>0||this.world.baking||this.fogFar!==this.vistaTarget;return true;}
  dispose(){if(this.dead)return;this.dead=true;this.device.removeEventListener('uncapturederror',this.error);this.world.destroy();this.context.unconfigure();this.device.destroy();}
}

import { createLighting } from './gpu-light.js';
import { KIT_CATALOG } from './kit-catalog.js';

function require(condition, message) { if (!condition) throw Error(message); }

export async function run() {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  require(adapter, 'No WebGPU adapter');
  const device = await adapter.requestDevice();
  const gpuErrors = [];
  device.addEventListener('uncapturederror', e => gpuErrors.push(e.error.message));
  device.pushErrorScope('validation');
  // Test instrumentation, not a production readback path.
  const fields = [];
  let probePipeline;
  let sceneBindings;
  const probeGroups=[];
  const compute=device.createComputePipelineAsync.bind(device);
  device.createComputePipelineAsync=async desc=>{
    const pipeline=await compute(desc);
    if(desc.compute.entryPoint==='updateProbes') probePipeline=pipeline;
    return pipeline;
  };
  const bind=device.createBindGroup.bind(device);
  device.createBindGroup=desc=>{
    const g=bind(desc), out=desc.entries.find(e=>e.binding===6)?.resource?.buffer;
    if(out && fields.includes(out)) {
      probeGroups[fields.indexOf(out)]=g; sceneBindings=desc.entries.filter(e=>e.binding<5);
    }
    return g;
  };
  const createBuffer = device.createBuffer.bind(device);
  device.createBuffer = desc => {
    if (!desc.label?.startsWith('DDGI field ')) return createBuffer(desc);
    const b = createBuffer({ ...desc, usage: desc.usage | GPUBufferUsage.COPY_SRC });
    fields[Number(desc.label.slice(-1))] = b;
    return b;
  };
  const waterID=KIT_CATALOG.find(v=>v.role==='water').id;
  const sdf = new Float16Array((waterID+1)*32768).fill(4);
  for (let z=0;z<32;z++) for (let y=0;y<32;y++) for (let x=0;x<32;x++) {
    const q=[Math.abs((x+0.5)/8-2.85)-0.85,Math.abs((y+0.5)/8-0.65)-0.34,Math.abs((z+0.5)/8-0.4)-0.38];
    sdf[32768+x+32*(y+32*z)] = Math.hypot(...q.map(v=>Math.max(v,0))) + Math.min(Math.max(...q),0);
    sdf[waterID*32768+x+32*(y+32*z)] = (y+.5)/8-.29;
  }
  const lighting = await createLighting({ device, format:'rgba8unorm', sdf:new Uint16Array(sdf.buffer) });
  const w=33,h=19;
  lighting.resize(w,h);
  const img = (format,usage=0) => device.createTexture({size:[w,h],format,usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | usage});
  const albedo = img('rgba8unorm'), normal=img('rgba16float'), depth=img('depth32float'), target=img('rgba8unorm', GPUTextureUsage.COPY_SRC);
  const views=Object.fromEntries(Object.entries({ albedo,normal,depth,target }).map(([k,v])=>[k,v.createView()]));
  const c={ position:[0.1,9.5,-1.15], forward:[0,-1,0], right:[1,0,0], up:[0,0,-1], near:0.1,far:240,tanHalfFovY:0.13 };
  const clear=(material=0) => {
    const encoder=device.createCommandEncoder(); const linear=9.5;
    const pass=encoder.beginRenderPass({colorAttachments:[{view:views.albedo,loadOp:'clear',storeOp:'store',clearValue:[0.64,0.64,0.64,material/255]},
      {view:views.normal,loadOp:'clear',storeOp:'store',clearValue:[0,1,0,0.8]}],
      depthStencilAttachment:{view:views.depth,depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:(c.far-c.near*c.far/linear)/(c.far-c.near)}});
    pass.end(); device.queue.submit([encoder.finish()]);
  };
  let tick=0;
  const draw=async () => {
    const e=device.createCommandEncoder(); lighting.encode(e,{...views,camera:c,time:tick++/60});
    device.queue.submit([e.finish()]); await device.queue.onSubmittedWorkDone();
  };
  async function pixels() {
    const b=device.createBuffer({size:256*h,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const e=device.createCommandEncoder(); e.copyTextureToBuffer({texture:target},{buffer:b,bytesPerRow:256},[w,h]);
    device.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ);
    const out=new Uint8Array(b.getMappedRange()).slice(); b.unmap(); b.destroy();
    return [...out.slice(Math.floor(h/2)*256+Math.floor(w/2)*4,Math.floor(h/2)*256+Math.floor(w/2)*4+4)];
  }
  async function probes() {
    const src=fields[(tick-1)&1]; const b=device.createBuffer({size:src.size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const e=device.createCommandEncoder(); e.copyBufferToBuffer(src,0,b,0,src.size); device.queue.submit([e.finish()]);
    await b.mapAsync(GPUMapMode.READ); const out=new Float32Array(b.getMappedRange()).slice(); b.unmap(); b.destroy(); return out;
  }
  const tiles=new Uint16Array(512); tiles[64]=2;
  lighting.install({cx:0,cy:0,cz:0,tiles}); clear(); await draw();
  const firstFrame=await pixels();
  for(let i=0;i<16;i++) await draw();
  const shadow=await pixels();
  lighting.drop(0,0,0); lighting.resize(w+2,h); lighting.resize(w,h); await draw();
  const sun=await pixels();
  require(sun[0]>shadow[0]+15,`No SDF shadow contrast: ${shadow} vs ${sun}`);
  require(sun[0]>=sun[1] && sun[1]>=sun[2] && sun[0]-sun[2]<=14 && sun[3]===255,`Non-warm-white illumination ${sun}`);
  for (let i=0;i<16;i++) await draw();
  const before=await probes(); let valid=0;
  for (let i=0;i<1536;i++) if (before[i*24+3]===1 && before[i*24+2]>0 && before[i*24]>0) valid++;
  require(valid===1536,`Incomplete 2/4/8m probe volumes: ${valid}`);
  c.position[0]+=2; await draw(); const after=await probes(); let preserved=0;
  for (let y=0;y<8;y++) for (let z=0;z<8;z++) for (let x=0;x<7;x++) {
    const i=x+8*(z+8*y);
    if (after[i*24]===before[(i+1)*24] && after[i*24+3]===1) preserved++;
  }
  require(preserved>350,`Cascade scroll lost converged probes: ${preserved}/448`);
  const far=-32*10000000;
  c.position=[far+0.1,9.5,far-1.15]; lighting.install({cx:-10000000,cy:0,cz:-10000000,tiles}); await draw();
  const rebased=await pixels(); require(rebased[0]+15<sun[0],`Far torus lost blocker: ${rebased}`);
  clear(4); await draw(); const glow=await pixels();
  clear(1); await draw(); const water=await pixels();
  require(glow[0]>shadow[0]+30 && water[2]>water[0],`Special materials: ${glow} ${water}`);
  // Hold geometry, rotation and the target probes' own history fixed. Only
  // irradiance read at secondary ray hits changes between these two dispatches.
  c.position=[12,10,12]; tiles.fill(2); lighting.install({cx:0,cy:0,cz:0,tiles});
  await draw(); await draw();
  const writeIndex=(tick-1)&1, phase=(tick-1)%16;
  async function feedback(level) {
    const seeded=new Float32Array(1536*24);
    for(let i=0;i<1536;i++) {
      const k=i%512, due=((5*(k%8)+3*Math.floor(k/64)+7*(Math.floor(k/8)%8)+Math.floor(i/512))&15)===phase;
      for(let d=0;d<6;d++) seeded.set([level,50,2500,due?0:1],i*24+d*4);
    }
    device.queue.writeBuffer(fields[1-writeIndex],0,seeded);
    const e=device.createCommandEncoder(); const p=e.beginComputePass();
    p.setPipeline(probePipeline);p.setBindGroup(0,probeGroups[writeIndex]);p.dispatchWorkgroups(24);p.end();
    device.queue.submit([e.finish()]); return probes();
  }
  const dark=await feedback(0.1), bright=await feedback(1.6); let feedbackDelta=0,feedbackRays=0;
  for(let i=0;i<1536;i++) {
    const k=i%512;
    if(((5*(k%8)+3*Math.floor(k/64)+7*(Math.floor(k/8)%8)+Math.floor(i/512))&15)!==phase || dark[i*24+3]===0) continue;
    for(let axis=0;axis<6;axis++) {
      const delta=bright[i*24+axis*4]-dark[i*24+axis*4];
      if(delta>0.005) feedbackRays++;
      feedbackDelta=Math.max(feedbackDelta,delta);
    }
  }
  require(feedbackDelta>0.1 && feedbackRays>24,`No measured previous-frame hit feedback: ${feedbackDelta}, ${feedbackRays}`);
  // Compare the actual torus, trilinear brick, and DDA used by production
  // against the analytic box, including all world-to-module quarter turns.
  tiles.fill(0);
  for(let turn=0;turn<4;turn++) tiles[64+turn]=2|(turn<<8);
  tiles[64+4]=waterID+1;
  lighting.install({cx:0,cy:0,cz:0,tiles}); await draw();
  const rays=[];
  for(let turn=0;turn<4;turn++) for(const localZ of [.40,.85,1.8]) {
    let x=2.85,z=localZ;
    for(let i=0;i<turn;i++) [x,z]=[4-z,x];
    rays.push(`vec3f(${turn*4+x},20.,${z})`);
  }
  const scene=await (await fetch('./gpu-light-scene.wgsl')).text();
  const module=device.createShaderModule({code:scene+`
    @group(0) @binding(14) var<storage,read_write> results:array<vec4f>;
    @compute @workgroup_size(1) fn sampleRay(@builtin(global_invocation_id) id:vec3u) {
      let origins=array<vec3f,12>(${rays.join(',')});
      let h=trace(origins[id.x],vec3f(0,-1,0),24.);
      results[id.x]=vec4f(h.t,f32(h.code),h.clearance,smoothstep(0.,0.014,h.clearance));
      if (id.x==0u) {
        let p=vec3f(18,5,2); let d=vec3f(0,-1,0);
        let waterFace=march(p,d,2.,false);let bed=march(p,d,2.,true);
        let contact=contactVisibility(vec3f(2.85,4.27,.4),vec3f(0,1,0));
        let free=contactVisibility(vec3f(2.85,8.0,.4),vec3f(0,1,0));
        results[12]=vec4f(waterFace.t,bed.t,contact,free);
      }
    }`});
  const testPipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'sampleRay'}});
  const values=device.createBuffer({size:13*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
  const read=device.createBuffer({size:values.size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const bg=device.createBindGroup({layout:testPipeline.getBindGroupLayout(0),entries:[...sceneBindings,{binding:14,resource:{buffer:values}}]});
  const enc=device.createCommandEncoder();const pass=enc.beginComputePass();pass.setPipeline(testPipeline);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(12);pass.end();
  enc.copyBufferToBuffer(values,0,read,0,values.size);device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
  const rayHits=new Float32Array(read.getMappedRange()).slice();read.unmap();read.destroy();values.destroy();
  const rotations=[];
  for(let turn=0;turn<4;turn++) {
    const [t,code,,,missT,missCode,,partial,,,,open]=rayHits.slice(turn*12,turn*12+12);
    require(Math.abs(t-(20-4-0.99))<0.065 && code===(2|(turn<<8)),`Rotation ${turn} hit ${t} / ${code}`);
    require(missT===24 && missCode===0 && partial>0.02 && partial<0.95 && open>0.99,`Penumbra ${turn}: ${partial} ${open}`);
    rotations.push({turn,distance:t,penumbra:partial});
  }
  const [surfaceT,bedT,contact,free]=rayHits.slice(48,52);
  require(bedT-surfaceT>.10 && Math.abs(bedT-.84)<.04 && contact<.69 && free>.99,`Water/contact ${[surfaceT,bedT,contact,free]}`);
  const err=await device.popErrorScope(); require(!err && !gpuErrors.length, `${err?.message} ${gpuErrors}`);
  lighting.destroy(); for (const t of [albedo,normal,depth,target]) t.destroy(); device.destroy();
  return {adapter:[adapter.info.vendor,adapter.info.architecture,adapter.info.description],firstFrame,sun,shadow,rebased,water,glow,validProbes:valid,preservedFineProbes:preserved,feedbackDelta,feedbackLobes:feedbackRays,rotations,surfaceT,bedT,contact,free,submittedFrames:tick,gpuErrors};
}

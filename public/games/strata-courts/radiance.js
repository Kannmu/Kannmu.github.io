import {SUN,TILE} from './district.js';

const disk = Array.from({length:64}, (_,i) => {
  const t = 2*Math.PI*i*.61803398875, r = Math.sqrt((i+.5)/64);
  return `vec2f(${r*Math.cos(t)},${r*Math.sin(t)})`;
});
export const source = text => `const solarPoints=array<vec2f,64>(${disk});\n${text}`;
const LIMIT = 16384;
const LINEAR = 'r16float';

// Service whole regions independent of visibility. Keep the ordering within a
// cell stable, also while the camera crosses a floating-origin boundary.
function next(cells) {
  let best = Infinity, pick;
  for (const c of cells) {
    const rank = c.samples < 16 ? c.samples-16 : (c.samples-16)*(1+c.d);
    if (rank < best && c.samples < 4096) { best = rank; pick = c; }
  }
  if (!pick) return null;
  const list = [pick];
  let end = pick.start+pick.count;
  for (let i = cells.indexOf(pick)+1; i<cells.length; i++) {
    const c = cells[i];
    if (c.samples !== pick.samples || end-pick.start >= LIMIT || (pick.samples >= 16 && c.d !== pick.d)) break;
    end += c.count;
    list.push(c);
  }
  return {list,index:pick.start,end};
}

export class Radiance {
  constructor(device,format) { this.device=device; this.format=format; }
  async prepare(text) {
    const {device,format} = this;
    const module = device.createShaderModule({code:source(text)});
    const surface = (vertex,fragment,write) => device.createRenderPipelineAsync({
      layout:'auto', vertex:{module,entryPoint:vertex},
      primitive:write ? {topology:'triangle-strip',cullMode:'back'} : {},
      fragment:{module,entryPoint:fragment,targets:[{format:LINEAR}]}, multisample:{count:4},
      depthStencil:{format:'depth24plus',depthWriteEnabled:write,depthCompare:write?'greater':'equal'},
    });
    [this.solve,this.lens,this.sky,this.sensor] = await Promise.all([
      device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'transport'}}),
      surface('project','expose',true), surface('horizon','atmosphere',false),
      device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'screen'},
        fragment:{module,entryPoint:'develop',targets:[{format}]}}),
    ]);
    this.result = device.createBuffer({size:LIMIT*8,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
    return this;
  }
  // Maintain the old view while the perimeter of the incoming domain gets
  // its first complete angular sweeps. Light values and counts travel together.
  install(region) {
    const {device,scene:prev} = this, U = GPUBufferUsage;
    const buffer = data => {
      const buf = device.createBuffer({size:data.byteLength,usage:U.STORAGE|U.COPY_DST});
      device.queue.writeBuffer(buf,0,data);
      return buf;
    };
    const frame = device.createBuffer({size:96,usage:U.UNIFORM|U.COPY_DST});
    const field = device.createBuffer({size:region.owner.length*8,usage:U.STORAGE|U.COPY_DST|U.COPY_SRC});
    if (prev) {
      const cmd = device.createCommandEncoder();
      const overlap = new Map(prev.cells.map(c=>[c.key,c]));
      for (const c of region.cells) {
        const old = overlap.get(c.key);
        if (!old) continue;
        if (old.count !== c.count) throw Error('Unstable surface coordinates');
        cmd.copyBufferToBuffer(prev.field,old.start*8,field,c.start*8,old.count*8);
        c.samples = old.samples;
      }
      device.queue.submit([cmd.finish()]);
    }
    device.queue.writeBuffer(frame,60,new Float32Array([region.width]));
    device.queue.writeBuffer(frame,80,new Float32Array([...SUN,1/TILE]));
    const data = [frame,buffer(region.charts),field,buffer(region.grid),buffer(region.tree),buffer(region.owner)];
    const bind = (pipeline,list) => device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
      entries:list.map((buffer,binding)=>({binding,resource:{buffer}}))});
    for (const cell of region.cells) cell.samples ??= 0;
    const scene = {frame,field,data,cells:region.cells,width:region.width,count:region.charts.length/24,
      i:region.oi,j:region.oj,gather:bind(this.solve,[...data,this.result]),
      read:bind(this.lens,data.slice(0,4)),air:bind(this.sky,[frame])};
    if (prev) this.incoming = scene;
    else this.scene = scene;
    this.bindSensor(scene);
  }
  commit() {
    if (!this.incoming || this.incoming.cells.some(c=>c.samples<16)) return;
    for (const buffer of this.scene.data) buffer.destroy();
    this.scene = this.incoming;
    this.incoming = null;
    return this.scene;
  }
  bindSensor(scene) {
    if (!this.linear || !scene) return;
    scene.sensor = this.device.createBindGroup({layout:this.sensor.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:scene.frame}},{binding:7,resource:this.linear.createView()},
    ]});
  }
  resize(width,height) {
    const usage = GPUTextureUsage.RENDER_ATTACHMENT, size = [width,height];
    const attachment = format => this.device.createTexture({format,size,sampleCount:4,usage});
    this.depth?.destroy(); this.color?.destroy(); this.linear?.destroy();
    this.depth = attachment('depth24plus');
    this.color = attachment(LINEAR);
    this.linear = this.device.createTexture({format:LINEAR,size,usage:usage|GPUTextureUsage.TEXTURE_BINDING});
    this.bindSensor(this.scene);
    this.bindSensor(this.incoming);
  }
  async prime() {
    // Keep the first frame off screen until every chart has seen the sky
    // and neighbouring surfaces, including those behind the observer.
    const {device,scene} = this;
    while (scene.cells.some(c=>c.samples<16 || (c.d<=2 && c.samples<40))) {
      for (let i=0;i<8;i++) {
        const cmd = device.createCommandEncoder();
        this.advance(cmd);
        device.queue.submit([cmd.finish()]);
      }
      await device.queue.onSubmittedWorkDone();
    }
  }
  advance(cmd,limit=LIMIT,timestampWrites) {
    const scene = this.incoming ?? this.scene;
    const task = scene.pending ??= next(scene.cells);
    if (!task) return false;
    const start = task.index, end = Math.min(task.end,start+limit,start+LIMIT);
    this.device.queue.writeBuffer(scene.frame,64,new Uint32Array([start,end,8,0]));
    const pass = cmd.beginComputePass({timestampWrites});
    pass.setPipeline(this.solve);
    pass.setBindGroup(0,scene.gather);
    pass.dispatchWorkgroups(Math.ceil((end-start)/64));
    pass.end();
    cmd.copyBufferToBuffer(this.result,0,scene.field,start*8,(end-start)*8);
    task.index = end;
    if (end >= task.end) {
      for (const c of task.list) c.samples += 8;
      scene.pending = null;
    }
    return true;
  }
  draw(cmd,target,pose,timestampWrites) {
    const {pitch,yaw,eye,fov=69,exposure=.39} = pose;
    const s=Math.sin(yaw), c=Math.cos(yaw), u=Math.sin(pitch), v=Math.cos(pitch);
    const fy=1/Math.tan(fov*Math.PI/360), fx=fy*target.height/target.width;
    const scene = this.scene;
    this.device.queue.writeBuffer(scene.frame,0,new Float32Array([...eye,exposure,c,0,s,fx,-s*u,v,c*u,fy,s*v,u,-c*v,scene.width]));
    const pass = cmd.beginRenderPass({timestampWrites:timestampWrites && {querySet:timestampWrites.querySet,
      beginningOfPassWriteIndex:timestampWrites.beginningOfPassWriteIndex},
      colorAttachments:[{view:this.color.createView(),resolveTarget:this.linear.createView(),
        loadOp:'clear',storeOp:'discard',clearValue:[0,0,0,1]}],
      depthStencilAttachment:{view:this.depth.createView(),depthClearValue:0,depthLoadOp:'clear',depthStoreOp:'discard'}});
    pass.setPipeline(this.lens); pass.setBindGroup(0,scene.read); pass.draw(4,scene.count);
    pass.setPipeline(this.sky); pass.setBindGroup(0,scene.air); pass.draw(3);
    pass.end();
    const output = cmd.beginRenderPass({timestampWrites:timestampWrites && {querySet:timestampWrites.querySet,
      endOfPassWriteIndex:timestampWrites.endOfPassWriteIndex},
      colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
    output.setPipeline(this.sensor); output.setBindGroup(0,scene.sensor); output.draw(3);
    output.end();
  }
}

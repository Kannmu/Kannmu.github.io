const version = new URL(import.meta.url).search;
export async function resource(path, signal) {
  const response = await fetch(new URL(path + version, import.meta.url), {signal});
  if (!response.ok) throw Error(path + ' ' + response.status);
  return response;
}

export async function renderer(canvas, onLost) {
  const adapter = await navigator.gpu?.requestAdapter({});
  if (!adapter) throw Error('WebGPU');
  const device = await adapter.requestDevice();
  device.lost.then(onLost);
  const context = canvas.getContext('webgpu');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({device, format, alphaMode:'opaque'});
  const U = GPUBufferUsage;
  const buffer = (size, usage=U.STORAGE) => device.createBuffer({size,usage});
  const params = buffer(128,U.UNIFORM|U.COPY_DST);
  const create = async path => {
    const code = await (await resource(path)).text();
    const module = device.createShaderModule({code});
    const errors = (await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
    if (errors.length) throw Error(errors.map(m=>path+' '+m.lineNum+' '+m.message).join('\n'));
    return module;
  };
  const [module, radix] = await Promise.all(['splats.wgsl','sort.wgsl'].map(create));
  const compute = (module,entryPoint) => device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint}});
  const blend = {srcFactor:'one',dstFactor:'one-minus-src-alpha',operation:'add'};
  const [unpack,project,histogram,prefix,scatter,paint,finish] = await Promise.all([
    compute(module,'unpack'),compute(module,'project'),compute(radix,'histogram'),
    compute(radix,'prefix'),compute(radix,'scatter'),
    device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'billboard'},
      primitive:{topology:'triangle-strip'},fragment:{module,entryPoint:'blend',
        targets:[{format:'rgba16float',blend:{color:blend,alpha:blend}}]}}),
    device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'triangle'},
      fragment:{module,entryPoint:'finish',targets:[{format}]}})
  ]);
  const bind = (pipe, resources) => device.createBindGroup({layout:pipe.getBindGroupLayout(0),
    entries:Object.entries(resources).map(([binding,item])=>({binding:Number(binding),
      resource:item instanceof GPUBuffer ? {buffer:item} : item}))});
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
  const shifts=[0,4,8,12].map(n=>{
    const shift=buffer(4,U.UNIFORM|U.COPY_DST);
    device.queue.writeBuffer(shift,0,new Uint32Array([n]));
    return shift;
  });
  let texture, resolve, scene;
  function resize(width,height) {
    if(texture?.width===width && texture.height===height) return;
    canvas.width=width;
    canvas.height=height;
    texture?.destroy();
    texture=device.createTexture({size:[width,height],format:'rgba16float',
      usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
    resolve=bind(finish,{2:params,8:texture.createView(),9:sampler});
  }
  function dispatch(pass,pipeline,group,count) {
    pass.setPipeline(pipeline);
    pass.setBindGroup(0,group);
    pass.dispatchWorkgroups(count);
  }
  async function upload(data,count) {
    const head=new DataView(data);
    if(head.getUint32(0,true)!==0x5053474e || head.getUint32(4,true)!==3 ||
       head.getUint32(8,true)!==count || head.getUint16(12,true)!==3073 ||
       data.byteLength!==16+29*count) throw Error('SPZ');
    const tiles=Math.ceil(count/1024), n=tiles*1024;
    await device.queue.onSubmittedWorkDone();
    scene?.destroy();
    const raw=buffer((data.byteLength+7)&~3,U.STORAGE|U.COPY_DST);
    const padded=new Uint8Array(raw.size);
    padded.set(new Uint8Array(data));
    device.queue.writeBuffer(raw,0,padded);
    const cloud=buffer(64*n), ellipses=buffer(32*n);
    const a=buffer(8*n),b=buffer(8*n),offsets=buffer((tiles+1)*16*4);
    const args=buffer(16,U.STORAGE|U.INDIRECT|U.COPY_DST);
    const encoder=device.createCommandEncoder();
    const pass=encoder.beginComputePass();
    dispatch(pass,unpack,bind(unpack,{0:raw,1:cloud}),tiles*4);
    pass.end();
    device.queue.submit([encoder.finish()]);
    raw.destroy();
    const projectGroup=bind(project,{1:cloud,2:params,3:ellipses,4:a,5:args});
    const paintGroup=bind(paint,{2:params,6:a,7:ellipses});
    const steps=shifts.map((shift,i)=>{
      const input=i%2?b:a, output=i%2?a:b;
      return [bind(histogram,{0:input,2:offsets,3:shift}),bind(prefix,{0:input,2:offsets}),
        bind(scatter,{0:input,1:output,2:offsets,3:shift})];
    });
    scene={
      destroy(){for(const item of [cloud,ellipses,a,b,offsets,args]) item.destroy();},
      render(view){
        device.queue.writeBuffer(params,0,new Float32Array([...view.slice(0,27),count,view[27],0,0,0]));
        device.queue.writeBuffer(args,0,new Uint32Array([4,0,0,0]));
        const encoder=device.createCommandEncoder();
        const pass=encoder.beginComputePass();
        dispatch(pass,project,projectGroup,tiles*4);
        for(const [hist,scan,move] of steps){
          dispatch(pass,histogram,hist,tiles);
          dispatch(pass,prefix,scan,16);
          dispatch(pass,scatter,move,tiles);
        }
        pass.end();
        function render(target,pipeline,group,indirect) {
          const rp=encoder.beginRenderPass({colorAttachments:[{view:target.createView(),
            clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}]});
          rp.setPipeline(pipeline);
          rp.setBindGroup(0,group);
          if(indirect) rp.drawIndirect(args,0);
          else rp.draw(3);
          rp.end();
        }
        render(texture,paint,paintGroup,true);
        render(context.getCurrentTexture(),finish,resolve,false);
        device.queue.submit([encoder.finish()]);
      }
    };
  }
  return {resize,upload,render:view=>scene.render(view),done:()=>device.queue.onSubmittedWorkDone()};
}

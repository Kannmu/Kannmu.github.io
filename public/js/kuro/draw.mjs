// Both renderers sample the same bounded expression lattice. Pose time comes
// from Web Audio (or an exact film frame number), never from a frame counter.
export function poseAt(frames, seconds, clock, reduced=false) {
  const p=Math.max(0,seconds*25), i=Math.floor(p), f=p-i;
  const mix=k=>(frames?.[3*i+k]||0)*(1-f)+(frames?.[3*i+3+k]||0)*f;
  const blink=Math.min(...[2.12,5.51,5.84,10.2].map(t=>Math.abs(clock%12.6-t)));
  // Negative lid phase opens the eyes for emphasis. Blinks take precedence.
  const accent=Math.max(0,(mix(0)-.7)*2.5);
  return [5*mix(0),frames?3*mix(1):1,Math.max(-accent,4-blink*36)||0,
    reduced?0:2.2*Math.sin(clock*1.8),reduced?0:mix(2)];
}

export function paint(ctx,poster,atlas,[x,y,blink,lift,tilt=0]) {
  const l=Math.floor(x), t=Math.floor(y), r=Math.min(5,l+1), b=Math.min(3,t+1);
  ctx.save();
  ctx.translate(320,480);ctx.rotate(tilt);ctx.translate(-320,-480);
  ctx.translate(0,-lift);ctx.scale(1,1+(lift+Math.abs(tilt)*320)/640);
  ctx.drawImage(poster,0,0,640,640);
  ctx.imageSmoothingEnabled=false;
  // Weighted over-composition: each new layer has alpha w / accumulated weight.
  let total=0;
  for(const [col,wx] of [[l,1-x+l],[r,x-l]]) for(const [row,wy] of [[t,1-y+t],[b,y-t]]) {
    const w=wx*wy;
    if(w<=0) continue;
    total+=w;ctx.globalAlpha=w/total;
    ctx.drawImage(atlas,176*col,128*row,176,128,232,352,176,128);
  }
  if(blink>0) for(const k of [Math.floor(blink),Math.ceil(blink)]) {
    ctx.globalAlpha=k<=blink?1:blink%1;
    ctx.drawImage(atlas,224*(k%4),512+44*Math.floor(k/4),224,44,208,248,224,44);
  }
  if(blink<0) {
    ctx.globalAlpha=-blink;
    ctx.drawImage(atlas,224,556,224,44,208,248,224,44);
  }
  ctx.restore();
}

export function cpu(canvas,poster,atlas) {
  const ctx=canvas.getContext('2d');
  return {kind:'canvas',draw(pose){ctx.clearRect(0,0,640,640);paint(ctx,poster,atlas,pose);},dispose(){}};
}

const shader=`
@group(0) @binding(0) var base:texture_2d<f32>;
@group(0) @binding(1) var tiles:texture_2d<f32>;
struct State { pose:vec4f, tilt:f32 }
@group(0) @binding(2) var<uniform> state:State;
@vertex fn vertex(@builtin(vertex_index) id:u32)->@builtin(position) vec4f {
  return vec4f(f32((id<<1u)&2u)*2.-1.,f32(id&2u)*2.-1.,0.,1.);
}
fn eye(p:vec2i,i:i32)->vec4f {return textureLoad(tiles,p+vec2i(224*(i%4),512+44*(i/4)),0);}
fn lip(p:vec2i,i:vec2i)->vec4f {return textureLoad(tiles,p+vec2i(176,128)*min(i,vec2i(5,3)),0);}
@fragment fn fragment(@builtin(position) coord:vec4f)->@location(0) vec4f {
  let pose=state.pose;let c=cos(state.tilt);let s=sin(state.tilt);
  let pivot=vec2f(320,480);
  let uv=mat2x2f(c,-s,s,c)*(coord.xy-pivot)+pivot;
  let p=vec2i(i32(uv.x),i32((uv.y+pose.w)*640./(640.+pose.w+abs(state.tilt)*320.)));
  let m=p-vec2i(232,352);
  if(all(m>=vec2i(0)) && all(m<vec2i(176,128))) {
    let i=vec2i(pose.xy);let f=fract(pose.xy);
    return mix(mix(lip(m,i),lip(m,i+vec2i(1,0)),f.x),mix(lip(m,i+vec2i(0,1)),lip(m,i+vec2i(1)),f.x),f.y);
  }
  let e=p-vec2i(208,248);
  if(pose.z>0. && all(e>=vec2i(0)) && all(e<vec2i(224,44))) {
    let k=i32(pose.z);return mix(eye(e,k),eye(e,min(4,k+1)),fract(pose.z));
  }
  let color=textureLoad(base,p/2,0);
  if(pose.z<0. && all(e>=vec2i(0)) && all(e<vec2i(224,44))) {return mix(color,eye(e,5),-pose.z);}
  return color;
}`;

export async function gpu(canvas,poster,atlas,lost) {
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'low-power'});
  if(!adapter) return;
  const device=await adapter.requestDevice();
  try {
    const format=navigator.gpu.getPreferredCanvasFormat();
    const module=device.createShaderModule({code:shader});
    const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vertex'},
      fragment:{module,entryPoint:'fragment',targets:[{format}]}});
    const textures=[poster,atlas].map(image=>{
      const size=[image.naturalWidth,image.naturalHeight];
      const texture=device.createTexture({size,format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
      device.queue.copyExternalImageToTexture({source:image},{texture,premultipliedAlpha:true},size);
      return texture;
    });
    const buffer=device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      ...textures.map((t,binding)=>({binding,resource:t.createView()})),{binding:2,resource:{buffer}},
    ]});
    const ctx=canvas.getContext('webgpu');
    ctx.configure({device,format,alphaMode:'premultiplied'});
    device.lost.then(info=>{if(info.reason!=='destroyed') lost();});
    return {kind:'webgpu',dispose(){device.destroy();},draw(pose){
      device.queue.writeBuffer(buffer,0,new Float32Array(pose));
      const encoder=device.createCommandEncoder();
      const pass=encoder.beginRenderPass({colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'}]});
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end();
      device.queue.submit([encoder.finish()]);
    }};
  } catch(error) {device.destroy();throw error;}
}

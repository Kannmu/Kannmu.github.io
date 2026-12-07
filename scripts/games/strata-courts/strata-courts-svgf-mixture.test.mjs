// An actual checker / temporal / three-level wavelet sequence. Keep the noisy
// radiance mean known exactly instead of treating a smooth-looking PNG as truth.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {SKY_BOUNDARY_Y} from '../../../docs/games/strata-courts/world-native-grid.js';
const base=process.env.STRATA_FRAME_SOURCE?pathToFileURL(resolve(process.env.STRATA_FRAME_SOURCE)+sep):new URL('../../../docs/games/strata-courts/',import.meta.url);
test('GPU: sparse constant-radiance mixture, occluded neighbour, and light shutoff',{
  skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN for numeric GPU readbacks',timeout:120_000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);const gpu=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]);
  const adapter=await gpu.requestAdapter({powerPreference:'high-performance'});assert.ok(adapter);const d=await adapter.requestDevice(),errors=[];t.after(()=>d.destroy());d.addEventListener('uncapturederror',e=>errors.push(e.error.message));
  const {KIT_WATER}=await import(new URL('kit-catalog.js',base));const src=(await Promise.all(['scene','light','frame'].map(n=>readFile(new URL(`sdf-${n}.wgsl`,base),'utf8')))).join('\n');
  const module=d.createShaderModule({code:`const WATER_LEVEL=${KIT_WATER}; const SKY_BOUNDARY_Y=${SKY_BOUNDARY_Y};\n`+src+`
    @group(0) @binding(41) var<storage,read_write> energyOut:array<f32>;
    @compute @workgroup_size(8,8) fn makePlane(@builtin(global_invocation_id) id:vec3u){if(any(id.xy>=cam.size.xy)){return;}
      let range=select(1.,2.,id.x>=32u&&id.x<64u);let rd=frameRay(vec2i(id.xy));textureStore(depthOut,id.xy,vec4f(range/rd.z));
      // Same material and orientation; only the real axial depth break separates the unlit slab.
      textureStore(geomOut,id.xy,vec4f(0,0,range,0));}
    @compute @workgroup_size(8,8) fn sparseLight(@builtin(global_invocation_id) id:vec3u){if(any(id.xy>=textureDimensions(fieldOut))){return;}
      // Each 8x8 compact tile has exactly one value 1 per frame, the rest zero.
      // Scramble the rotation per tile, but keep the sparse arm's average exactly 1/64.
      let f=cam.size.z-1u;let tile=id.xy/8u;let phase=(17u*f+avalanche(tile.x+113u*tile.y))&63u;
      let code=(id.x&7u)+8u*(id.y&7u);var value=0.;if(id.x<16u&&f<128u){value=f32(code==phase);}if(id.x>=32u){value=.125;}
      textureStore(fieldOut,id.xy,vec4f(value,1.,value,1.));}
    @compute @workgroup_size(8,8) fn sampleOutput(@builtin(global_invocation_id) id:vec3u){if(any(id.xy>=cam.size.xy)){return;}
      energyOut[id.y*cam.size.x+id.x]=textureLoad(fieldTex,id.xy,0).y;}`});
  assert.deepEqual((await module.getCompilationInfo()).messages.filter(m=>m.type==='error').map(m=>`${m.lineNum}: ${m.message}`),[]);
  const W=96,H=32,B=GPUBufferUsage,T=GPUTextureUsage,q=d.queue,buf=(size,usage)=>d.createBuffer({size,usage}),tex=(format,width=W)=>d.createTexture({format,size:[width,H],usage:T.TEXTURE_BINDING|T.STORAGE_BINDING}).createView();
  const cam=buf(192,B.UNIFORM|B.COPY_DST),prev=buf(128,B.UNIFORM|B.COPY_DST),output=buf(W*H*4,B.STORAGE|B.COPY_SRC),read=buf(W*H*4,B.MAP_READ|B.COPY_DST);
  const depth=tex('r32float'),g=tex('rgba16float'),direct=tex('rgba16float'),gi=tex('rgba16float',W/2),work=[tex('rgba16float'),tex('rgba16float')];
  const history=[tex('rgba16float'),tex('rgba16float')],stats=[tex('rg32uint'),tex('rg32uint')];const R=[{buffer:cam}];R[11]=R[13]=depth;R[12]=R[14]=R[22]=g;R[15]=direct;R[16]=gi;R[23]={buffer:prev};R[41]={buffer:output};
  const entries={makePlane:[0,11,12],sparseLight:[0,17],svgfTemporal:[0,13,14,15,16,17,22,23,24,34,35],svgfAtrous:[0,14,17,24],sampleOutput:[0,24,41]};const pipes={};
  for(const ep of Object.keys(entries))for(const stride of ep==='svgfAtrous'?[1,2,4]:[0]){pipes[ep+stride]=await d.createComputePipelineAsync({layout:'auto',compute:{entryPoint:ep,module,...(stride?{constants:{STRIDE:stride}}:{})}});}
  const groups=new Map();function pass(enc,name,b,step=0){const pipe=pipes[name+step],key=name+step+'/'+b;if(!groups.has(key))groups.set(key,d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:entries[name].map(binding=>({binding,resource:R[binding]}))}));
    const p=enc.beginComputePass();p.setPipeline(pipe);p.setBindGroup(0,groups.get(key));p.dispatchWorkgroups(Math.ceil(W/(name==='sparseLight'||step?16:8)),Math.ceil(H/8));p.end();}
  const camera=new ArrayBuffer(192),f32=new Float32Array(camera),u32=new Uint32Array(camera),mat=new Float32Array(32);f32[4]=f32[7]=f32[9]=f32[11]=f32[14]=1;
  mat[0]=mat[5]=mat[10]=mat[15]=mat[24]=mat[29]=1;const samples={};
  for(let f=0;f<=192;f++){const b=f&1;u32.set([W,H,f+1,0],20);q.writeBuffer(cam,0,camera);const i=((f-1+16)%16)+1;let x=0;for(let j=0;j<5;j++)x+=((i>>j)&1)*2**(-j-1);
    mat[19]=+(f>0&&f!==192);mat[20]=x-.5;mat[21]=i%3/3+Math.floor(i/3)%3/9+Math.floor(i/9)/27-.5;mat[22]=1/60;mat[23]=(f-1)&3;q.writeBuffer(prev,0,mat);
    const e=d.createCommandEncoder();pass(e,'makePlane',b);R[17]=gi;pass(e,'sparseLight',b);R[24]=history[b^1];R[17]=work[0];R[34]=stats[b^1];R[35]=stats[b];pass(e,'svgfTemporal',b);
    R[24]=work[0];R[17]=history[b];pass(e,'svgfAtrous',b,1);R[24]=history[b];R[17]=work[1];pass(e,'svgfAtrous',b,2);R[24]=work[1];R[17]=work[0];pass(e,'svgfAtrous',b,4);
    const record=[0,63,95,127,159,191,192].includes(f);if(record){R[24]=work[0];pass(e,'sampleOutput',b);e.copyBufferToBuffer(output,0,read,0,W*H*4);}q.submit([e.finish()]);
    if(record){await read.mapAsync(GPUMapMode.READ);const a=new Float32Array(read.getMappedRange()),arm=[];let dark=0,constantError=0;for(let j=0;j<a.length;j++){const px=j%W;
      if(px<32)arm.push(a[j]);else if(px<64)dark=Math.max(dark,Math.abs(a[j]));else constantError=Math.max(constantError,Math.abs(a[j]-.125));}read.unmap();
      const mean=arm.reduce((s,n)=>s+n,0)/arm.length,sd=Math.sqrt(arm.reduce((s,n)=>s+(n-mean)**2,0)/arm.length);samples[f]={mean,sd,dark,constantError};}
  }
  t.diagnostic(JSON.stringify({driver:adapter.info.description,samples}));for(const row of Object.values(samples)){assert.equal(row.dark,0,'parallel dark slab never acquires neighbouring light');assert.ok(row.constantError<.0005,'constant .125 arm has unit DC gain');}
  assert.ok(Math.abs(samples[0].mean-1/64)<.003&&samples[0].sd<.01,'fresh sparse mixtures cannot lock to black or isolate fireflies');
  for(const n of [63,95,127])assert.ok(Math.abs(samples[n].mean-1/64)<.001,`sparse radiance mean biased at frame ${n}: ${samples[n].mean}`);
  assert.ok(samples[191].mean<.5*samples[127].mean,'blocked illumination must decay over 32 new checker observations');assert.equal(samples[192].mean,0,'a disocclusion cannot retain old light');assert.deepEqual(errors,[]);
});

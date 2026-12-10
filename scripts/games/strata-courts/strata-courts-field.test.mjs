// An arbitrary field sample is stricter than checking only roots: two different
// functions may have identical zero sets. Exercise every production instruction.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {primitives,primitiveDistance,PRIMITIVE_NAMES} from '../../../public/games/strata-courts/sdf-kit.js';

test('native GPU: CPU and WGSL signed fields agree throughout and outside every primitive', {
  skip:!process.env.STRATA_DAWN && 'set STRATA_DAWN to a Dawn ESM URL',timeout:120_000
}, async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
  const instance=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]);
  const adapter=await instance.requestAdapter({powerPreference:'high-performance'});assert.ok(adapter);
  const device=await adapter.requestDevice();t.after(()=>device.destroy());
  const scene=await readFile(new URL('../../../public/games/strata-courts/sdf-scene.wgsl',import.meta.url),'utf8');
  const module=device.createShaderModule({code:scene+`
    @group(0) @binding(40) var<storage,read> queries:array<vec4f>;
    @group(0) @binding(41) var<storage,read_write> answers:array<f32>;
    @compute @workgroup_size(64) fn evalFields(@builtin(global_invocation_id) id:vec3u){
      if(id.x>=arrayLength(&queries)){return;}
      let q=queries[id.x];let s=shapes[u32(q.w)];answers[id.x]=density(s,q.xyz-s.c.xyz,vec3<bool>(false));
    }`});
  assert.deepEqual((await module.getCompilationInfo()).messages.filter(m=>m.type==='error').map(m=>m.message),[]);
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'evalFields'}});
  const rows=[];let rng=0x75d30bc9;
  const random=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return (rng>>>0)/2**32;};
  for(let op=0;op<primitives.length/8;op++){
    const k=8*op;
    for(let i=0;i<256;i++){
      const p=[0,1,2].map(a=>primitives[k+a]+(random()*2-1)*(primitives[k+4+a]+.15));
      // Probe the near-edge band too, not just uniformly distributed interiors.
      if(i%3===0){const a=i%7%3;p[a]=primitives[k+a]+(i%2?1:-1)*(primitives[k+4+a]+(random()-.5)*.045);}
      rows.push(...p,op);
    }
  }
  const queries=new Float32Array(rows),n=queries.length/4,B=GPUBufferUsage;
  const buf=(size,usage,data)=>{const b=device.createBuffer({size,usage});if(data)device.queue.writeBuffer(b,0,data);return b;};
  const shapes=buf(primitives.byteLength,B.STORAGE|B.COPY_DST,primitives),input=buf(queries.byteLength,B.STORAGE|B.COPY_DST,queries);
  const out=buf(n*4,B.STORAGE|B.COPY_SRC),read=buf(n*4,B.COPY_DST|B.MAP_READ);
  const group=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[[2,shapes],[40,input],[41,out]].map(([binding,buffer])=>({binding,resource:{buffer}}))});
  const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setBindGroup(0,group);pass.setPipeline(pipe);pass.dispatchWorkgroups(Math.ceil(n/64));pass.end();enc.copyBufferToBuffer(out,0,read,0,n*4);device.queue.submit([enc.finish()]);
  await read.mapAsync(GPUMapMode.READ);const result=new Float32Array(read.getMappedRange()),worst={error:0};
  for(let i=0;i<n;i++){
    const [x,y,z,op]=queries.subarray(4*i,4*i+4),expected=primitiveDistance(op,x,y,z),error=Math.abs(expected-result[i]);
    assert.ok(Number.isFinite(error),String([op,x,y,z,expected,result[i]]));
    if(error>worst.error)Object.assign(worst,{error,op,type:PRIMITIVE_NAMES[primitives[op*8+3]],x,y,z,cpu:expected,gpu:result[i]});
  }
  read.unmap();for(const b of [read,input,shapes,out])b.destroy();
  t.diagnostic(JSON.stringify({samples:n,distinctOps:primitives.length/8,worst}));
  assert.ok(worst.error<1e-4,JSON.stringify(worst));
});

"""Exercise the actual production WGSL against the CPU kernel and analytic ray fixtures."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


CHECK = """async () => {
  const [sh,k,ray,j,rays,casc] = await Promise.all(['shape','kernel','intersections','joinery','rays','cascade'].map(n=>import(`./sdf-${n}.js`)));
  const adapter=await navigator.gpu?.requestAdapter(); if (!adapter) throw Error('A real WebGPU adapter is required');
  const dev=await adapter.requestDevice();
  const compile=async (label,code)=>{
    const module=dev.createShaderModule({label,code});
    const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
    if(errors.length)throw Error(label+': '+errors.map(m=>`${m.lineNum}:${m.linePos} ${m.message}`).join('; '));
    return module;
  };
  for(const name of ['primary','inspectPrimary','probe','lighting','resolve','bloom','present'])await compile(name,rays[name]);
  for(const name of ['bake','reduce','bounce'])await compile(name,casc[name]);
  const q=dev.queue, U=GPUBufferUsage;
  function buffer(data){const b=dev.createBuffer({size:data.byteLength,usage:U.STORAGE|U.COPY_DST});q.writeBuffer(b,0,data);return b;}
  const samples=[], rows=[], expected=[];
  const parts=sh.primitives.slice();let random=0xf08de543;
  const rand=()=>(random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296;
  // Every root, also its cuts/blends; include points inside, at and outside its bounds.
  for(const [start,count] of sh.spans)for(let i=start;i<start+count;i+=1+k.operandCount(parts[i])){
    const a=parts[i],b=k.solidBounds(parts,i);
    for(let n=0;n<3;n++){
      const p=[0,1,2].map(d=>Math.fround(n===0?a[d]:b[d]+(rand()*1.08-.04)*(b[d+3]-b[d])));
      samples.push([i,...p]);expected.push(k.solidDistance(parts,i,...p));
    }
  }
  const shape=(c,h,{kind=0,r=0,pitch=0,n=0}={})=>[...c,kind,1,0,0,h[0],0,1,0,h[1],0,0,1,h[2],1,r,pitch,n];
  function add(a,children=[]){const i=parts.length;a[3]|=children.length<<8;parts.push(a,...children);return i;}
  function hit(i,p,d,answer,why){const b=k.solidBounds(parts,i);rows.push({i,p,d,b,answer,why});}
  const cube=add(shape([0,0,0],[1,1,1]));hit(cube,[-3,.2,0],[1,0,0],2,'box entry');hit(cube,[0,0,0],[1,0,0],10,'inside origin');
  const round=add(shape([0,0,0],[1,1,1],{r:.1}));hit(round,[-3,.98,0],[1,0,0],2.04,'rounded edge');hit(round,[-3,.99,.99],[1,0,0],10,'round corner miss');
  const tooth=add(shape([0,0,0],[.1,.1,.1],{pitch:.5,n:2,r:.02}));hit(tooth,[-.50,0,0],[1,0,0],.4,'inside repeated tooth sees next entry');
  const ring=add(shape([0,0,0],[1,1,1]),[shape([0,0,0],[.4,1.1,.4],{kind:k.DIFFERENCE})]);
  hit(ring,[0,2,0],[0,-1,0],10,'through hole');hit(ring,[0,0,0],[1,0,0],.4,'cavity wall');hit(ring,[-.6,0,0],[1,0,0],1,'cut beyond inside start');
  const unionCuts=add(shape([0,0,0],[1,1,1]),[-.23,.23].map(x=>shape([x,0,0],[.35,1.1,.4],{kind:k.DIFFERENCE})));
  hit(unionCuts,[0,0,0],[1,0,0],.58,'overlapping cutter intervals');
  const roof=add(shape([0,0,0],[2.15,.28,2.4],{kind:k.ROOF,pitch:-.215,n:.069}));
  for(const u of [0,.333,1.203,2.15]){
    const t=Math.abs(u)/2.15, y=.16-.60*t+.21*t*t+.012*(1-Math.cos(2*Math.PI*u/.215));
    const cap=j.RIDGE_RISE*Math.max(0,1-(u/j.RIDGE_HALF)**2)**2;
    hit(roof,[u,1,0],[0,-1,0],1-y-.069-cap,'tile crown');hit(roof,[u,y,-3],[0,0,1],.6,'grazing roof channel');
  }
  const turned=add(shape([0,0,0],[.3,.5,.3],{kind:k.TURNED}));hit(turned,[1,0,0],[-1,0,0],.7,'turned radial face');
  const extended=add(shape([0,0,0],[.5,.5,.5]),[shape([1,0,0],[.3,.3,.3],{kind:k.SMOOTH_UNION,r:.1})]);
   hit(extended,[2,0,0],[-1,0,0],.7,'smooth-union operand extent');
   const roundCavity=add(shape([0,0,0],[1,1,1]),[shape([0,0,0],[.4,1.1,.4],{kind:k.DIFFERENCE,r:.1})]);
   hit(roundCavity,[0,0,0],[1,0,0],.4,'implicit rounded cutter');
   const touchCuts=add(shape([0,0,0],[1,1,1]),[-.3,.3].map(x=>shape([x,0,0],[.3,1,.4],{kind:k.DIFFERENCE})));
   hit(touchCuts,[-.3,0,0],[1,0,0],.9,'touching cutter intervals');
   hit(cube,[-3,1,0],[1,0,0],2,'stationary axis on exact face');
   const treeRays=[];
   for(const [id,[,count]] of sh.spans.entries())if(count)for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
     for(const fixtures of [false,true])for(const offset of [0,1.12,-2.62]){
       const p=[offset,offset,offset],d=[0,0,0];p[axis]=side*4;d[axis]=-side;
       treeRays.push([...p,id,...d,fixtures?-2:-3,0,0,0,0,0,0,0,0]);
     }
   }
   const inputs=Float32Array.from([...samples.flatMap(([i,...p])=>[...p,i,0,0,0,-1,0,0,0,0,0,0,0,0]),
    ...rows.flatMap(({i,p,d,b})=>[...p,i,...d,10,...b.slice(0,3),0,...b.slice(3),0]),...treeRays.flat()]);
  const length=inputs.length/16;const input=buffer(inputs),ps=buffer(ray.packIntersectionPrimitives(parts));
   const shapeSpans=buffer(Uint32Array.from(sh.spans.flat())),tree=buffer(sh.bvhBuffer);
   const bounds=buffer(Float32Array.from(parts.flatMap((_,i)=>{
     const b=k.solidBounds(parts,i).map((v,axis)=>v+(axis<3?-1:1)*.00003);
     return [...b.slice(0,3),0,...b.slice(3),0];
   })));
  const out=dev.createBuffer({size:length*4,usage:U.STORAGE|U.COPY_SRC});const read=dev.createBuffer({size:length*4,usage:U.COPY_DST|U.MAP_READ});
  const mod=await compile('kernel probe',sh.shapeWGSL+ray.intersections+`
    struct In { p:vec4f,d:vec4f,b:vec4f,c:vec4f };@group(0) @binding(23) var<storage,read> examples:array<In>;
    @group(0) @binding(24) var<storage,read_write> output:array<f32>;
     struct Bounds { lo:vec4f,hi:vec4f };@group(0) @binding(25) var<storage,read> referenceBounds:array<Bounds>;
     fn compareBvh(id:u32,p:vec3f,d:vec3f,fixtures:bool)->f32 {
       let hit=intersectModule(id,p,d,0.,10.,fixtures).x;let inv=reciprocal(d);
       let range=spans[id];var expected=10.;var i=range.x;
       while(i<range.x+range.y){
         let a=prims[i];let b=referenceBounds[i];let s=interval(p,inv,b.lo.xyz,b.hi.xyz);
         if((fixtures||(u32(a.c.w)&2u)==0u)&&s.x<=expected&&s.y>=max(s.x,0.)){
           expected=min(expected,solidHit(i,p,d,0.,expected,s));
         }
         i+=1u+operands(a);
       }
       return abs(hit-expected);
     }
    @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g:vec3u){if(g.x>=arrayLength(&examples)){return;}
    let e=examples[g.x];let i=u32(e.p.w);
     if(e.d.w<-1.){output[g.x]=compareBvh(i,e.p.xyz,e.d.xyz,e.d.w==-2.);return;}
     if(e.d.w<0.){output[g.x]=expression(i,e.p.xyz);return;}
    let span=interval(e.p.xyz,reciprocal(e.d.xyz),e.b.xyz,e.c.xyz);output[g.x]=solidHit(i,e.p.xyz,e.d.xyz,0.,e.d.w,span);}`);
  const pipe=await dev.createComputePipelineAsync({layout:'auto',compute:{module:mod}});
  const group=dev.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[[1,ps],[2,shapeSpans],[18,tree],[23,input],[24,out],[25,bounds]].map(([binding,buffer])=>({binding,resource:{buffer}}))});
  const enc=dev.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(length/64));pass.end();enc.copyBufferToBuffer(out,0,read,0,length*4);q.submit([enc.finish()]);
  await read.mapAsync(GPUMapMode.READ);const result=new Float32Array(read.getMappedRange());let worst=0;
  for(let i=0;i<samples.length;i++){const err=Math.abs(result[i]-expected[i]);if(!(err<.00002))throw Error(`SDF parity: sample ${samples[i]}, CPU ${expected[i]}, GPU ${result[i]}`);worst=Math.max(worst,err);}
  for(const [k,row] of rows.entries()){const actual=result[k+samples.length];if(!(Math.abs(actual-row.answer)<.00025))throw Error(`${row.why}: expected ${row.answer}, GPU ${actual}`);}
  let worstBvh=0;
   for(const [i,row] of treeRays.entries()){
     const error=result[samples.length+rows.length+i];
     if(!(error<.00002))throw Error(`BVH parity: ${row.slice(0,8)}, error ${error}`);
     worstBvh=Math.max(worstBvh,error);
   }
   read.unmap();
   // Shared volume requires the inward point to be inside both solids.
   // Burial tests the exact surface point. Mere contact is neither.
   const coverParts=[],coverTree=[],coverInputs=[],coverExpected=[];
   function coverCase(why,x,h,expected,{fixture=false,enabled=true,cut=false,ownerHalf=.2}={}){
     const id=coverExpected.length,owner=coverParts.length;
     coverParts.push(shape([-ownerHalf,0,0],[ownerHalf,.25,.25]));
     const other=coverParts.length;
     const b=shape([x,0,0],[h,.2,.2],{kind:fixture?2:0});
     if(cut)b[3]|=1<<8;
     coverParts.push(b);
     if(cut)coverParts.push(shape([0,0,0],[.021,.25,.25],{kind:k.DIFFERENCE}));
     coverTree.push({id,owner,other,x,h,ownerHalf});
     coverInputs.push(id,owner,Number(enabled),0);
     coverExpected.push({why,expected});
   }
   coverCase('nearby, separated faces',.06,.04,0);
   coverCase('exact contact, no shared volume or burial',.04,.04,0);
    coverCase('burial without overlap at the inward sample',.038,.04,2);
    coverCase('shared inward volume, exact surface only touches',-.04,.04,1);
    coverCase('burial does not make an exterior inward sample shared',.01,.04,2,{ownerHalf:.001});
   coverCase('interpenetration, both sides covered',.01,.04,3);
   coverCase('the CSG opening clears both sides',.01,.04,0,{cut:true});
   coverCase('fixture participation on',.01,.04,3,{fixture:true});
   coverCase('fixture participation off',.01,.04,0,{fixture:true,enabled:false});
   const auditTree=coverTree.flatMap(({id})=>[0,0,0,coverTree.length+id*2,0,0,0,coverTree.length+id*2+2]);
   for(const {id,owner,other,x,h,ownerHalf} of coverTree){
     const first=coverTree.length+id*2;
     auditTree.push(-2*ownerHalf-.00003,-.25003,-.25003,owner+1,.00003,.25003,.25003,first+1,
       x-h-.00003,-.20003,-.20003,other+1,x+h+.00003,.20003,.20003,first+2);
   }
   const coverMod=await compile('coverage fixture',rays.probe+`
     @group(0) @binding(23) var<storage,read> coverInputs:array<vec4u>;
     @group(0) @binding(24) var<storage,read_write> coverOutput:array<f32>;
     @compute @workgroup_size(1) fn coverFixture(@builtin(global_invocation_id) g:vec3u){
       let t=coverInputs[g.x];let c=coverCounts(t.x,t.y,vec3f(0.),vec3f(1.,0.,0.),t.z!=0u);
       coverOutput[g.x]=f32(c.x+2u*c.y);
     }`);
   const coverPipe=await dev.createComputePipelineAsync({layout:'auto',compute:{module:coverMod,entryPoint:'coverFixture'}});
   const coverGroup=dev.createBindGroup({layout:coverPipe.getBindGroupLayout(0),entries:[
     [1,buffer(ray.packIntersectionPrimitives(coverParts))],[18,buffer(Float32Array.from(auditTree))],
     [23,buffer(Uint32Array.from(coverInputs))],[24,out],
   ].map(([binding,buffer])=>({binding,resource:{buffer}}))});
   const coverBytes=coverExpected.length*4,coverEnc=dev.createCommandEncoder(),coverPass=coverEnc.beginComputePass();
   coverPass.setPipeline(coverPipe);coverPass.setBindGroup(0,coverGroup);coverPass.dispatchWorkgroups(coverExpected.length);coverPass.end();
   coverEnc.copyBufferToBuffer(out,0,read,0,coverBytes);q.submit([coverEnc.finish()]);
   await read.mapAsync(GPUMapMode.READ,0,coverBytes);const coverResult=new Float32Array(read.getMappedRange(0,coverBytes));
   for(const [i,{why,expected}] of coverExpected.entries())if(coverResult[i]!==expected)
     throw Error(`Inspection coverage: ${why}, expected ${expected}, GPU ${coverResult[i]}`);
   read.unmap();
   // Cross a negative page boundary, including the zero word and IDs above 63.
   const {topologyWord}=await import('./sdf-lattice.js'),{shapeWord}=await import('./sdf-assembly.js');
   const tags=new Int32Array(7**3*4),stock=new Uint32Array(7**3*512);
   tags.set([-1,0,0,1],6*4); tags[3]=1;
   const words=Uint32Array.from({length:1024},(_,i)=>i===0?0:(topologyWord(i%sh.spans.length,i%4)|((i*13&255)<<11)|((i*23&8191)<<19))>>>0);
   stock.set(words.subarray(0,512),6*512); stock.set(words.subarray(512),0);
   const packedMod=await compile('resident fixture',casc.pagesWGSL+`
     @group(0) @binding(24) var<storage,read_write> decoded:array<vec2u>;
     @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g:vec3u){let i=i32(g.x);
       decoded[i]=resident(vec3i((i&7)+8*(i/512-1),(i>>3)&7,(i>>6)&7));}`);
   const packedPipe=await dev.createComputePipelineAsync({layout:'auto',compute:{module:packedMod}});
   const packedGroup=dev.createBindGroup({layout:packedPipe.getBindGroupLayout(0),entries:[[4,buffer(stock)],[5,buffer(tags)],[24,out]]
     .map(([binding,buffer])=>({binding,resource:{buffer}}))});
   const packedEnc=dev.createCommandEncoder(),packedPass=packedEnc.beginComputePass();
   packedPass.setPipeline(packedPipe);packedPass.setBindGroup(0,packedGroup);packedPass.dispatchWorkgroups(16);packedPass.end();
   packedEnc.copyBufferToBuffer(out,0,read,0,words.length*8);q.submit([packedEnc.finish()]);
   await read.mapAsync(GPUMapMode.READ,0,words.length*8);const decoded=new Uint32Array(read.getMappedRange(0,words.length*8));
   for(const [i,word] of words.entries())if(decoded[2*i]!==shapeWord(word)||decoded[2*i+1]!==word)throw Error(`Packed resident mismatch at ${i}`);
   read.unmap();dev.destroy();return {residentWords:words.length,distanceSamples:samples.length,absoluteError:worst,analyticRays:rows.length,
     bvhRays:treeRays.length,bvhError:worstBvh,coverageCases:coverExpected.length};
}"""


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--channel', default='msedge')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3] / 'public/games/infinite-castle'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel=args.channel)
                page = browser.new_page()
                page.goto(f'http://127.0.0.1:{server.server_port}/sdf-kernel.js')
                print(json.dumps(page.evaluate(CHECK)))
                browser.close()
        finally:
            server.shutdown()

// Deterministic metre-space probes, independent closed-form landmarks first,
// then adversarial oblique rays through every interned shape on the real device.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {primitives as p,ops,modules,recipeXZ,inverseWord} from '../../../public/games/strata-courts/sdf-kit.js';
import {primitiveHit,raycastTile} from '../../../public/games/strata-courts/spatial-native.js';
import {KIT_MODULES} from '../../../public/games/strata-courts/kit-catalog.js';
import {packTile} from '../../../public/games/strata-courts/world-native-grid.js';
const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
const opOf=(kind,predicate=()=>true)=>{for(let i=0;i<p.length;i+=8)if(p[i+3]===kind&&predicate(i))return i/8;throw Error('Missing primitive '+kind);};
const close=(a,b,m)=>assert.ok(a===b||Math.abs(a-b)<1e-4,`${m}: ${a} vs ${b}`);
function landmarks(){const list=[];const add=(label,op,q,v,t)=>list.push({label,op,q,v,t});
  for(const k of [1,2,5,6,10,12,13]){const op=opOf(k),i=8*op,b=p[i+5],r=p[i+7],zx=[2,6,13].includes(k),h=zx?p[i+4]:p[i+6];
    for(const slice of [.075,.50,.92])for(const a of [-.61,-.125,.375,.744]){
      const x=a*r,tr=h*slice,stepped=k===12||k===13,R=r+(stepped?.1*Math.floor(slice*3):0),y=-b-.8;
      const crown=horizontal=>b-(stepped?.32:.16)-r+Math.sqrt(Math.max(0,R*R-horizontal*horizontal));
      const height=Math.max(-b,crown(x),k===10&&Math.abs(tr)<R?crown(tr):-Infinity);
      add('circular crown k'+k,op,[zx?tr:x,y,zx?x:tr],[0,1,0],height-y);
    }}
  {const op=opOf(14),i=8*op,b=p[i+5],r=p[i+7];add('oculus transmits the full sky axis',op,[0,-b-.5,0],[0,1,0],Infinity);
    add('inner shaft wall survives both horizontal bores',op,[0,b-.03,0],[1,0,0],.98);
    add('uncapped groin has a curved haunch',op,[-1.28,-b-.5,-1.28],[0,1,0],2*b+.5-.16-r+Math.sqrt(r*r-1.28**2));}
  {const op=opOf(11),i=8*op,b=p[i+5];
    add('coffer pocket bottom',op,[-1.5,-b-.7,-1.5],[0,1,0],1);add('coffer rib bottom',op,[-1,-b-.7,-1.5],[0,1,0],.7);
    add('coffer interior diagonal rib exit',op,[-1.5,-b+.1,-1.5],unit([1,0,1]),.39*Math.SQRT2);}
  for(const k of [4,18]){const op=opOf(k,i=>p[i+7]>0&&p[i+7]<1),i=8*op,base=p[i+7];
    for(let n=0;n<12;n++){const z=4-(n+.5)/3,top=base+(k===4?(n+1)/6:(4-z)/2+.96);
      add('tread or parapet '+n,op,[0,3.8-p[i+1],z-p[i+2]],[0,-1,0],3.8-top);}}
  {const op=opOf(3,i=>(p[i+7]&1)!==0),i=8*op;
    for(const z of [-.417,-.19,0,.37,.419])add('cylinder chord',op,[-2,0,z],[1,0,0],2-Math.sqrt(.42**2-z*z));
    add('square base, not cylinder',op,[-2,-p[i+5]+.08,.54],[1,0,0],2-.58);}
  {const op=opOf(3,i=>(p[i+7]&2)!==0),i=8*op;
    for(const s of [-.034,-.010,0,.014,.034,.049,.097]){const z=.18,y=p[i+5]-.19+s/.55;
      const flare=Math.max(0,s)+Math.max(.035-Math.abs(s),0)**2/(4*.035);
      add('smooth quadratic collar',op,[-2,y,z],[1,0,0],2-Math.sqrt(.42**2+.84*flare-z*z));}}
  {let op=-1,q,v;for(let i=0;i<p.length&&op<0;i+=8){if(![0,9].includes(p[i+3]))continue;const axes=[];
      for(let j=0;j<3;j++){if(p[i+j]+p[i+4+j]<3.99999)axes.push([j,1]);else if(p[i+j]-p[i+4+j]>.00001)axes.push([j,-1]);}
      if(axes.length<2)continue;q=[0,0,0];v=[0,0,0];for(const [j,s] of axes.slice(0,2)){q[j]=s*(p[i+j+4]+.5);v[j]=-s;}op=i/8;}
    add('18 mm mitred diagonally approached arris',op,q,unit(v),(.5+.018/2)*Math.SQRT2);}
  return list;
}
// Production metric shells are not old catalogue primitives: append the same
// rows to the device test and measure the outer silhouette as well as the bore.
const shells=Float32Array.from([0,0,0,24,3,1.5,6,2.5, 0,0,0,25,6,1.5,3,-2.5]);
function shellChecks(){const list=[];for(let i=0;i<2;i++)for(const u of [0,.5,1.4,2.8,3.2]){
  const ray=(y,dy,t)=>list.push({label:`vault ${i} at ${u}`,op:i,q:i?[0,y,u]:[u,y,0],v:[0,dy,0],t});
  const sky=u>=3||(i===1&&u<1.15);
  ray(3,-1,sky?Infinity:4.5-Math.sqrt(9-u*u));
  ray(-2,1,sky?Infinity:.5+Math.sqrt(Math.max(0,6.25-u*u)));
}return list;}
test('real outer vault curves, clear clerestories and continuous haunches',()=>{
  for(const s of shellChecks())close(primitiveHit(s.op,s.q,s.v,15,shells),s.t,s.label);
});
function rng(){let seed=0x5c5bfff;return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};}
test('closed CSG landmarks give independently predicted metric distances',t=>{
  const list=landmarks();for(const {label,op,q,v,t:expected} of list)close(primitiveHit(op,q,v,15),expected,label);t.diagnostic(`${list.length} measured sites: crowns, returns, coffer ribs, treads, bevels, shaft and smooth capital`);
});
test('compiled 1 m broad phase is conservative for signed D4 poses, incl. six full-face shadow certificates',t=>{
  const rand=rng();let count=0;
  for(const a of KIT_MODULES)for(let variant=0;variant<8;variant++){
    const w=packTile(a.id,variant&3,3,variant>>2),u=[4*rand(),4*rand(),4*rand()],d=unit([2*rand()-1,2*rand()-1,2*rand()-1]);
    const [x,z]=recipeXZ(u[0],u[2],inverseWord(w)),[X,Z]=recipeXZ(2+d[0],2+d[2],inverseWord(w));let ref=Infinity;
    const h=4*a.id;for(let n=modules[h],end=n+modules[h+1];n<end;n++){const op=ops[n],i=8*op;ref=Math.min(ref,primitiveHit(op,u.map((v,j)=>v-p[i+j]),d,8));}
    close(raycastTile(w,x,u[1],z,X-2,d[1],Z-2,8,false,true)?.distance??Infinity,ref,a.name);count++;
    const cert=modules[h+2];for(let j=0;j<6;j++)if(cert&(1<<j)){
      const axis=j>>1,q=[4*rand(),4*rand(),4*rand()];q[axis]=j%2?3.98:.02;
      assert.ok([...ops.subarray(modules[h],modules[h]+modules[h+1])].some(o=>{const i=8*o;return p[i+3]!==7&&primitiveHit(o,q.map((v,k)=>v-p[i+k]),d,.00001)===0;}),`false opaque plane ${a.name} axis ${j}`);
    }
  }t.diagnostic(`${count} oriented programs checked against unfiltered solid intersections`);
});
const kernel=`
struct Query{q:vec4f,dir:vec4f}
@group(0) @binding(30) var<storage,read> queries:array<Query>;
@group(0) @binding(31) var<storage,read_write> measures:array<f32>;
@compute @workgroup_size(64) fn measure(@builtin(global_invocation_id) id:vec3u){let i=id.x;if(i>=arrayLength(&queries)){return;}
  let r=queries[i];let s=shapes[u32(r.q.w)];let q=r.q.xyz;let v=r.dir.xyz;var ab=vec2f(0.,15.);
  for(var j=0u;j<3u;j++){ab=intersectSpan(ab,sliceSpan(q[j],v[j],s.h[j]));}var t=INF;if(ab.x<=ab.y){t=section(s,q,v,ab);}measures[i]=t;
}`;
test('GPU: hardware WGSL and CPU closed intersections agree within 0.1 mm on every primitive',{skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN for hardware readback'},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);const gpu=create([]),adapter=await gpu.requestAdapter();assert.ok(adapter);
  const device=await adapter.requestDevice();t.after(()=>device.destroy());
  const code=await readFile(new URL('../../../public/games/strata-courts/sdf-scene.wgsl',import.meta.url),'utf8'),shader=device.createShaderModule({code:code+kernel});
  assert.deepEqual((await shader.getCompilationInfo()).messages.filter(m=>m.type==='error').map(m=>m.message),[]);
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'measure'}}),list=landmarks(),rand=rng();
  for(let i=0;i<p.length;i+=8)for(let j=0;j<32;j++){
    const pos=unit([rand()*2-1,rand()*2-1,rand()*2-1]).map(v=>v*3.4),target=pos.map((_,j)=>(rand()*2.2-1.1)*p[i+j+4]);
    const q=pos.map(Math.fround),v=unit(target.map((v,k)=>v-q[k])).map(Math.fround);
    list.push({label:'oblique op '+i/8,op:i/8,q,v,t:primitiveHit(i/8,q,v,15)});}
  function buffer(size,usage,data){const b=device.createBuffer({size,usage});if(data)device.queue.writeBuffer(b,0,data);return b;}
  const packed=new Float32Array(p.length+shells.length);packed.set(p);packed.set(shells,p.length);
  for(const q of shellChecks())list.push({...q,op:p.length/8+q.op});
  const B=GPUBufferUsage,bytes=list.length*4,shape=buffer(packed.byteLength,B.STORAGE|B.COPY_DST,packed),data=Float32Array.from(list.flatMap(s=>[...s.q,s.op,...s.v,0]));
  const input=buffer(data.byteLength,B.STORAGE|B.COPY_DST,data),out=buffer(bytes,B.STORAGE|B.COPY_SRC),staging=buffer(bytes,B.MAP_READ|B.COPY_DST);
  const bg=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[[2,shape],[30,input],[31,out]].map(([binding,buffer])=>({binding,resource:{buffer}}))});
  const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(Math.ceil(list.length/64));pass.end();enc.copyBufferToBuffer(out,0,staging,0,bytes);device.queue.submit([enc.finish()]);
  await staging.mapAsync(GPUMapMode.READ);const result=new Float32Array(staging.getMappedRange());let max=0;
  list.forEach((s,i)=>{const hit=result[i]>1e10?Infinity:result[i];close(hit,s.t,`${s.label} ${i}`);if(Number.isFinite(hit))max=Math.max(max,Math.abs(hit-s.t));});
  staging.unmap();t.diagnostic(`${adapter.info.description}: ${list.length} rays; worst absolute discrepancy ${max.toExponential(3)} m`);
});

// The catalogue test above does not exercise production span packing, signed
// torus addressing, the COURT specialization, or the end of resident space.
test('GPU: generated estates agree with the independent CPU walker across signed page seams',{
  skip:!process.env.STRATA_DAWN&&'set STRATA_DAWN for hardware readback',timeout:60000
},async t=>{
  const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
  const {SDFWorld}=await import('../../../public/games/strata-courts/sdf-gpu.js');
  const {NativeLand}=await import('../../../public/games/strata-courts/spatial-native.js');
  const {generate}=await import('../../../public/games/strata-courts/district-native-job.js');
  const gpu=create([]),adapter=await gpu.requestAdapter(),device=await adapter.requestDevice();t.after(()=>device.destroy());
  const source=await readFile(new URL('../../../public/games/strata-courts/sdf-scene.wgsl',import.meta.url),'utf8');
  const module=device.createShaderModule({code:source+`
    @group(0) @binding(30) var<storage,read> dirs:array<vec4f>;
    @group(0) @binding(31) var<storage,read_write> depths:array<vec4f>;
    @compute @workgroup_size(64) fn estate(@builtin(global_invocation_id) id:vec3u){
      let d=dirs[id.x];let h=traceTransport(cam.eye.xyz,d.xyz,96.,d.w!=0.);
      var n=vec3f(0);if(h.word!=0u){n=normal(h,d.xyz);}depths[id.x]=vec4f(h.t,n);
    }`});
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'estate',constants:{COURT:1}}});
  const count=4096,bytes=count*16,B=GPUBufferUsage;
  const input=device.createBuffer({size:bytes,usage:B.STORAGE|B.COPY_DST});
  const output=device.createBuffer({size:bytes,usage:B.STORAGE|B.COPY_SRC});
  const back=device.createBuffer({size:bytes,usage:B.COPY_DST|B.MAP_READ});
  const dirs=new Float32Array(count*4),rand=rng();
  for(let i=0;i<count;i++){
    const d=i<6?[0,1,2].map(k=>k===i%3?(i<3?1:-1):0):unit([2*rand()-1,2*rand()-1,2*rand()-1]);
    dirs.set([...d,i%2],4*i);
  }
  device.queue.writeBuffer(input,0,dirs);
  for(const seed of ['sun-court','cistern','terrace','lantern']){
    const world=new SDFWorld(device,{court:true}),land=new NativeLand();
    const home=generate({seed,cx:0,cy:0,cz:0,home:true,detail:true}),{x,y,z}=home.spawn;
    const eye=[x,y+1.65,z].map(Math.fround),chunk=[-65537,0,589824];
    for(let i=0;i<27;i++){
      const a=i%3-1,b=Math.floor(i/9)-1,c=Math.floor(i/3)%3-1;
      const page=generate({seed,cx:home.cx+a,cy:b,cz:home.cz+c,detail:true});
      land.install({...page,cx:a,cz:c});world.install({...page,cx:chunk[0]+a,cz:chunk[2]+c});
    }
    world.w=world.h=1;world.packFrame({chunk,eye,far:96,right:[1,0,0],up:[0,1,0],front:[0,0,1],tx:1,ty:1,time:0,ripples:[]});
    device.queue.writeBuffer(world.uniform,0,world.poseData);
    world.res[30]={buffer:input};world.res[31]={buffer:output};
    const entries=[0,1,2,4,5,30,31].map(binding=>({binding,resource:world.res[binding]}));
    const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipe);
    pass.setBindGroup(0,device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries}));pass.dispatchWorkgroups(count/64);pass.end();
    enc.copyBufferToBuffer(output,0,back,0,bytes);device.queue.submit([enc.finish()]);await back.mapAsync(GPUMapMode.READ);
    const result=new Float32Array(back.getMappedRange());let worst=0,unknown=0;
    for(let i=0;i<dirs.length;i+=4){
      const d=dirs.subarray(i,i+3),hit=land.raycast(...eye,...d,96,true,false,!dirs[i+3]);
      if(hit?.unknown)unknown++;
      const expected=hit?.unknown?-hit.distance:hit?.distance??96,delta=Math.abs(expected-result[i]);
      assert.ok(delta<.001,`${seed} ${d} kind ${hit?.kind}: ${result[i]} vs ${expected}`);worst=Math.max(worst,delta);
      if(hit&&!hit.unknown)assert.ok(Math.abs(Math.hypot(...result.subarray(i+1,i+4))-1)<1e-4,`non-unit normal ${seed} ${i}`);
    }
    back.unmap();world.destroy();t.diagnostic(`${seed}: ${count} rays, ${unknown} frontier exits, worst error ${worst.toExponential(3)} m`);
  }
});

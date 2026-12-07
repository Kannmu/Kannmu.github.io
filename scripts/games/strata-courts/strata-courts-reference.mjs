// Offline scalar diffuse reference; no atlas, TAA, SVGF or RIS inside the reference integrator.
// Example: STRATA_DAWN=file:///.../webgpu/index.js node strata-courts-reference.mjs --replay inspect.json --radius 2 --spp 8192 --out result.json
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
// Treat signed numeric camera arguments as values, not unknown short options.
const raw=process.argv.slice(2),args=[];for(let i=0;i<raw.length;i++){const k=raw[i];if(['--position','--yaw','--pitch'].includes(k)&&/^-([\d.]|Infinity)/.test(raw[i+1]??''))args.push(k+'='+raw[++i]);else args.push(k);}
const {values:v}=parseArgs({args,options:Object.fromEntries('source replay seed position yaw pitch width height far radius frames spp bounces batches pixels deadline out'.split(' ').map(k=>[k,{type:'string'}]).concat([['help',{type:'boolean'}]]))});
if(v.help){console.log('Use --replay capture-inspect.json OR --seed SEED --position X,Y,Z --yaw RADIANS --pitch RADIANS. Defaults: generated spawn, --width 640 --height 360 --frames 92 --radius 2 --bounces 12 --spp 2048 --batches 16 --deadline 180. --pixels "X,Y;X,Y" selects native pixels instead of an even 16x12 coverage grid. --out FILE writes JSON. --source overrides the game source root; set STRATA_DAWN to an external native webgpu ESM URL.');process.exit(0);}
if(!process.env.STRATA_DAWN)throw Error('Set STRATA_DAWN to a native webgpu ESM URL');
const replay=v.replay?JSON.parse(await readFile(v.replay,'utf8')):null;
const integer=(s,k,min,max)=>{const a=Number(s);if(!Number.isSafeInteger(a)||a<min||a>max)throw Error(`Invalid ${k}: ${s}`);return a;};
const num=(k,fallback,a,b)=>integer(v[k]??fallback,k,a,b);
const width=num('width',replay?.scene?.width??640,16,1920),height=num('height',replay?.scene?.height??360,16,1080);
const spp=num('spp',2048,128,65536),batches=num('batches',16,8,64),bounces=num('bounces',12,1,16),frames=num('frames',92,1,300),radius=num('radius',2,0,4);
if(spp%batches||spp/batches%64)throw Error('spp/batches must be a multiple of 64');
const sampleBatch=spp/batches,groups=sampleBatch/64,far=Number(v.far??replay?.scene?.far??48);if(!(far>0&&far<=256))throw Error('far must be in (0,256] m');
const deadline=num('deadline',180,5,600),start=Date.now(),clock=setTimeout(()=>{console.error('Reference deadline exceeded');process.exit(2);},deadline*1000);clock.unref();
const base=v.source?pathToFileURL(resolve(v.source)+sep):new URL('../../../docs/games/strata-courts/',import.meta.url),load=s=>import(new URL(s,base));
const requested=v.pixels?v.pixels.split(';').map(s=>s.split(',').map(Number)):Array.from({length:192},(_,i)=>[Math.floor((i%16+.5)*width/16),Math.floor((Math.floor(i/16)+.5)*height/12)]);
if(!requested.length||requested.length>256||requested.some(p=>p.length!==2||p.some((x,k)=>!Number.isInteger(x)||x<0||x>=[width,height][k])))throw Error('Use 1..256 native pixels in the viewport');
// Actual sampled checker, including odd-width handling. Report any one-pixel shift.
const points=requested.map(([x,y])=>{if((x&1)!==((y+frames-1)&1))x+=x+1<width?1:-1;return [x,y];});
if(new Set(points.map(String)).size!==points.length)throw Error('Requested points alias on the last checker phase');
const auditSource=`
@group(0) @binding(40) var<storage,read> sites:array<vec2u>;
@group(0) @binding(41) var<storage,read_write> groupsOut:array<vec4f>;
@group(0) @binding(42) var<uniform> audit:vec4u; // first sample, groups per point, depth limit, scramble
@group(0) @binding(43) var<storage,read_write> facts:array<vec4f>;
var<workgroup> partial:array<vec4f,64>;
fn scalarRand(a:u32)->f32{return (f32(avalanche(a)>>8u)+.5)/16777216.;}
@compute @workgroup_size(64) fn referencePaths(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
  let site=id.y;let q=sites[site];let p=vec2i(q);var seed=avalanche((audit.x+id.x)^avalanche(site)^audit.w);
  var dir=frameRay(p);let d=depthAt(p);let g=geomAt(p);let k=kindOf(g);var pos=cam.eye.xyz+dir*d;var n=unOct(g.xy);
  if(id.x==0u){let result=textureLoad(giTex,vec2i(p.x/2,p.y),0);let filtered=textureLoad(fieldTex,p,0);
    facts[3u*site]=vec4f(pos,d);facts[3u*site+1u]=vec4f(n,k);facts[3u*site+2u]=vec4f(result.x,filtered.y,result.w,0);}
  var indirect=0.;var depthSum=0.;var unknown=false;var positive=false;var throughput=1.;
  // Start at exactly the production G-buffer receiver. Exclude its own sun: it is not GI.
  if(d>=0.&&k!=7.){for(var leg=1u;leg<=audit.z;leg++){
    seed=avalanche(seed+0x9e3779b9u);let uv=vec2f(scalarRand(seed),scalarRand(seed^0xc2b2ae3du));let ro=pos+n*RAY_BIAS;
    dir=cosineRay(n,uv);throughput*=ALBEDO;let exitSky=skyDistance(ro,dir);let end=min(256.,exitSky);
    let h=traceTransport(ro,dir,end,true);
    if(h.word==0u){if(h.t>=0.&&exitSky<=256.){let l=throughput*sky(dir);indirect+=l;depthSum+=f32(leg)*l;}else{unknown=true;}break;}
    pos=ro+dir*h.t;n=normal(h,dir);let next=pos+RAY_BIAS*n;
    let solar=sunSample(vec2f(scalarRand(seed^0x165667b1u),scalarRand(seed^0x27d4eb2du)));let nl=max(0.,dot(n,solar));
    if(nl>0.){let dist=skyDistance(next,solar);if(dist<=256.){let vis=shadowTrace(next,solar,dist);
      if(vis==0.){let l=throughput*ALBEDO*SUN_POWER/PI_L*nl;indirect+=l;depthSum+=f32(leg)*l;}else if(vis<0.){unknown=true;}}
      else{unknown=true;}}
  }}positive=indirect>0.;partial[lane]=vec4f(indirect,depthSum,f32(unknown),f32(positive));workgroupBarrier();
  for(var s=32u;s>0u;s/=2u){if(lane<s){partial[lane]+=partial[lane+s];}workgroupBarrier();}
  if(lane==0u){groupsOut[site*audit.y+id.x/64u]=partial[0];}
}`;
const {create,globals}=await import(process.env.STRATA_DAWN);Object.assign(globalThis,globals);
const gpu=create(process.env.STRATA_GPU_BACKEND?['backend='+process.env.STRATA_GPU_BACKEND]:[]),adapter=await gpu.requestAdapter({powerPreference:'high-performance'});if(!adapter)throw Error('No adapter');
const device=await adapter.requestDevice({requiredFeatures:['shader-f16'].filter(f=>adapter.features.has(f))}),errors=[];device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
const original=globalThis.fetch;globalThis.fetch=u=>u.protocol==='file:'?readFile(u).then(b=>new Response(b)):original(u);
let world,target;
try{
  const [{SDFWorld,compileSDF,specializeShapeRows},{generate},{KIT_WATER},{SKY_BOUNDARY_Y},{shaderSource},{primitives}]=await Promise.all(['sdf-gpu.js','district-native-job.js','kit-catalog.js','world-native-grid.js','shader-source.js','sdf-kit.js'].map(load));
  const seed=v.seed??replay?.seed??'sun-court',home=generate({seed,cx:0,cy:0,cz:0,home:true,detail:true});
  const cam=replay?.scene?.camera??replay?.camera??{},position=v.position?v.position.split(',').map(Number):cam.position??[32*home.cx+home.spawn.x,32*home.cy+home.spawn.y+1.65,32*home.cz+home.spawn.z];
  const yaw=Number(v.yaw??cam.yaw??home.spawn.yaw),pitch=Number(v.pitch??cam.pitch??home.spawn.pitch??0);
  if(position.length!==3||![...position,yaw,pitch].every(Number.isFinite))throw Error('Invalid camera XYZ/yaw/pitch');
  const chunk=position.map(z=>Math.floor(z/32)),residency=position.map(z=>Math.floor((z+2)/32));const districts=[];
  if(v.radius===undefined&&replay?.scene?.districts){districts.push(...replay.scene.districts);}else for(let y=-radius;y<=radius;y++)for(let z=-radius;z<=radius;z++)for(let x=-radius;x<=radius;x++)districts.push([residency[0]+x,residency[1]+y,residency[2]+z]);
  if(!districts.length||districts.length>729||districts.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isSafeInteger(x))))throw Error('Invalid real district list');
  world=new SDFWorld(device,await compileSDF(device));const sha=createHash('sha256');for(const [cx,cy,cz] of districts){const pg=generate({seed,cx,cy,cz,detail:true});world.install(pg);sha.update(JSON.stringify([cx,cy,cz])).update(new Uint8Array(pg.tiles.buffer,pg.tiles.byteOffset,pg.tiles.byteLength));}
  if(world.resident.size!==districts.length)throw Error('District list collides in streaming ring');
  world.resize(width,height,false,0);world.giRays=1;world.steps=3;world.cacheLimit=8192;
  target=device.createTexture({size:[width,height],format:'rgba8unorm',usage:GPUTextureUsage.STORAGE_BINDING});const view=target.createView(),ty=Math.max(Math.tan(53*Math.PI/360),Math.min(Math.tan(82*Math.PI/360),.76*height/width));
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);let prev;
  for(let i=0;i<frames;i++){const f={eye:position.map((z,k)=>z-32*chunk[k]),chunk,right:[cy,0,-sy],up:[sy*sp,cp,cy*sp],front:[-sy*cp,sp,-cy*cp],tx:ty*width/height,ty,far,time:i/60,ripples:[],inspect:0,moving:true};world.draw(f,view,prev);prev=f;await device.queue.onSubmittedWorkDone();if(errors.length)throw Error(errors.join('\n'));}
  // Read the submitted renderer's meter, not a guessed exposure or an ABI
  // ceiling from an older shader. Irradiance comparisons remain scene-linear.
  const meterRead=device.createBuffer({size:8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),meterCmd=device.createCommandEncoder();
  meterCmd.copyBufferToBuffer(world.exposure,0,meterRead,0,8);device.queue.submit([meterCmd.finish()]);await meterRead.mapAsync(GPUMapMode.READ);
  let meter;try{const [exposure,air]=new Float32Array(meterRead.getMappedRange());meter={exposure,air};}finally{meterRead.unmap();meterRead.destroy();}
  const library=await shaderSource(base),src=specializeShapeRows?.(library,primitives.byteLength,device.limits.maxUniformBufferBindingSize)??library;
  const prefix=`const WATER_LEVEL=${KIT_WATER};\nconst SKY_BOUNDARY_Y=${SKY_BOUNDARY_Y}.0;\n`,module=device.createShaderModule({code:prefix+src+auditSource});
  const bad=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');if(bad.length)throw Error(bad.map(m=>`${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'referencePaths'}}),B=GPUBufferUsage;
  const buf=(size,usage)=>device.createBuffer({size,usage}),sites=buf(points.length*8,B.STORAGE|B.COPY_DST),cfg=buf(16,B.UNIFORM|B.COPY_DST),size=groups*points.length*16,infoSize=48*points.length;
  const output=buf(size,B.STORAGE|B.COPY_SRC),facts=buf(infoSize,B.STORAGE|B.COPY_SRC),read=buf(size+infoSize,B.MAP_READ|B.COPY_DST);device.queue.writeBuffer(sites,0,new Uint32Array(points.flat()));
  const bindings=[0,1,2,4,5,13,14,16,24].map(binding=>({binding,resource:world.res[binding]}));bindings.push(...[sites,output,cfg,facts].map((buffer,i)=>({binding:40+i,resource:{buffer}})));
  const bg=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:bindings}),obs=points.map(()=>[]);let meta;
  for(let b=0;b<batches;b++){device.queue.writeBuffer(cfg,0,new Uint32Array([b*sampleBatch,groups,bounces,0x5d3633a1]));const e=device.createCommandEncoder(),pass=e.beginComputePass();pass.setPipeline(pipe);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(groups,points.length);pass.end();e.copyBufferToBuffer(output,0,read,0,size);e.copyBufferToBuffer(facts,0,read,size,infoSize);device.queue.submit([e.finish()]);await read.mapAsync(GPUMapMode.READ);
    try{if(errors.length)throw Error(errors.join('\n'));const a=new Float32Array(read.getMappedRange());meta=Array.from(a.slice(size/4));for(let i=0;i<points.length;i++){const totals=[0,0,0,0];for(let j=0;j<groups;j++)for(let k=0;k<4;k++)totals[k]+=a[4*(groups*i+j)+k];obs[i].push(totals.map(x=>x/sampleBatch));}}finally{read.unmap();}}
  const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
  function stats(series){const x=series.map(a=>a[0]),avg=mean(x),se=Math.sqrt(x.reduce((s,n)=>s+(n-avg)**2,0)/(x.length-1)/x.length);const df=batches-1,z=1.959964,t=z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df);
    return {mean:avg,halfWidth95:t*se,batchMeans:x,positiveFraction:mean(series.map(a=>a[3])),unknownFraction:mean(series.map(a=>a[2])),energyWeightedBounces:avg?mean(series.map(a=>a[1]))/avg:null};}
  const values=points.map((native,i)=>{const r=meta.slice(i*12,i*12+12);return {requested:requested[i],native,position:r.slice(0,3).map((a,k)=>a+32*chunk[k]),depth:r[3],normal:r.slice(4,7),kind:r[7],eligible:r[3]>=0&&r[7]!==7,productionGI:r[8],filteredGI:r[9],confidence:r[10],reference:stats(obs[i])};});const valid=values.map((p,i)=>p.eligible?i:-1).filter(i=>i>=0);
  const aggregate=valid.length?{...stats(Array.from({length:batches},(_,b)=>Array.from({length:4},(_,k)=>mean(valid.map(i=>obs[i][b][k]))))),productionGI:mean(valid.map(i=>values[i].productionGI)),filteredGI:mean(valid.map(i=>values[i].filteredGI))}:null;
  const report={seed,meter,camera:{position,yaw,pitch},width,height,far,frames,spp,bounces,batches,resident:districts.length,pageSHA256:sha.digest('hex'),source:base.href,productionShaderSHA256:createHash('sha256').update(prefix+src).digest('hex'),shaderSHA256:createHash('sha256').update(prefix+src+auditSource).digest('hex'),adapter:{vendor:adapter.info.vendor,model:adapter.info.device,driver:adapter.info.description},elapsedSec:(Date.now()-start)/1000,eligible:valid.length,limitations:'Scalar opaque diffuse GI only; no primary sun, specular, atmosphere, water or caustics. Missing/capped paths return zero, not sky. Finite bounce/256m truncation and unresolved residency biases are outside the 95% independent-batch MC sampling interval. Zero observed positives is not proof of zero illumination.',aggregate,points:values};const text=JSON.stringify(report,null,2)+'\n';if(v.out)await writeFile(v.out,text,{flag:'wx'});else process.stdout.write(text);
}finally{clearTimeout(clock);globalThis.fetch=original;target?.destroy();world?.destroy();device.destroy();}

import { summarizeDistrict } from './world-native-summary.js';
import { modules, ops, primitives } from './sdf-kit.js';
import { ARCH_SPRING, WINDOW_SILL, FLIGHT_GUARD } from './kit-catalog.js';
const mod=(v,n)=>(v%n+n)%n,groups=n=>Math.ceil(n/8);
const bindings={
  probe:[0,1,2,4,5,6,8,9],publishProbes:[0,7,8,9],
  primary:[0,1,2,4,5,6,12,14],occlusion:[0,1,2,4,5,6,10,13,15,16],meter:[0,13,19],
  present:[0,1,2,4,5,6,13,15,17,18,19],inspect:[0,1,2,4,5,18],
  inspectDetail:[0,1,2,4,5,6,18],inspectSurface:[0,1,2,4,5,12,14],inspectScreen:[0,13,15,17,18],
  centerProbe:[0,1,2,4,5,20]
};
const lit=['primary','occlusion','meter','present'],probes=['probe','publishProbes'];
const legacy=['inspect'],detail=['inspectDetail'],surface=['inspectSurface','inspectScreen'];
const ao=['inspectSurface','occlusion','inspectScreen'];
const path=mode=>!mode?lit:mode<8?legacy:mode===17||mode===19?ao:mode===18?surface:detail;
const centerBytes=80;
// Periodic 16x16 void-and-cluster rank tile. Packed as bytes for the AO rotation.
const BLUE_RANKS='zS3ZBFU8qPRBFGKcMa3EEqF7q/KS3xBpw4y4SPYDdEP+EWQvdrqHLFLmJdVni+VaJsJL0hdE+dGbB3mkG8o2k7KF7ZauXAxvOrP8V0K2Dd0+AWgg3IHHouFfK43pdZ9gfM+gVDjxKE4afs4LxiJJ868p6r0JbbSK9bw9pmaG1hhTcT9/mddAngJs20/uNbmVDt7FE/hdH+hYLpAenQVj/ao0kVCsMr940LH3c8DiRX3Yau8hctOOFkaCD1YwicgqTQa3hOMKZf+jJ8znp14VmnfLWzelTLsz4GuUSgj7teSpHPqYGeuAWQCwOcGDbiQ7YYhHvnDJI5fUevAd2lGP7A==';
export async function compileSDF(device){
  const url=new URL(import.meta.url),files=['sdf-scene.wgsl','sdf-light.wgsl','sdf-frame.wgsl'];
  const parts=await Promise.all(files.map(async f=>{const r=await fetch(new URL(f+url.search,url));if(!r.ok)throw Error(`${f}: HTTP ${r.status}`);return r.text();}));
  const module=device.createShaderModule({label:'Analytic city',code:`const ARCH_SPRING=${ARCH_SPRING}; const WINDOW_SILL=${WINDOW_SILL}; const FLIGHT_GUARD=${FLIGHT_GUARD};\n`+parts.join('\n')});
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
  if(errors.length)throw Error(errors.map(e=>`${e.lineNum}:${e.linePos} ${e.message}`).join('\n'));
  const pipes={},pending=new Map();
  pipes.prepare=name=>{
    if(pipes[name])return;
    if(!pending.has(name)){
      const compute={module,entryPoint:name};
      if(name==='inspectDetail'||name==='centerProbe')compute.constants={TRACK_TRACE:true};
      pending.set(name,device.createComputePipelineAsync({label:name,layout:'auto',compute}).then(p=>{pipes[name]=p;pending.delete(name);}));
    }
    return pending.get(name);
  };
  await Promise.all([...probes,...lit,...legacy].map(pipes.prepare));
  return pipes;
}
export class SDFWorld {
  constructor(device,pipes){
    this.d=device;this.p=pipes;this.res=[];this.buffers=[];this.textures=[];this.cache=new Map();this.slots=new Array(729);this.resident=new Map();this.pending=new Map();this.serial=0;this.poseData=new ArrayBuffer(192);this.f=new Float32Array(this.poseData);this.u=new Uint32Array(this.poseData);this.i=new Int32Array(this.poseData);
    const B=GPUBufferUsage,T=GPUTextureUsage;
    const buf=(k,label,size,usage,data)=>{const b=device.createBuffer({label,size,usage:usage|B.COPY_DST});if(data)device.queue.writeBuffer(b,0,data);this.buffers.push(b);this.res[k]={buffer:b};return b;};
    const volume=(k,label,n,format)=>{const t=device.createTexture({label,size:[n,n,n],dimension:'3d',format,usage:T.TEXTURE_BINDING|T.COPY_DST});this.textures.push(t);this.res[k]=t.createView();return t;};
    const words=new Uint32Array(modules.length+ops.length);words.set(modules);for(let n=0;n<modules.length;n+=4)words[n]+=modules.length;words.set(ops,modules.length);
    this.uniform=buf(0,'Local frame',192,B.UNIFORM);buf(1,'Prototype addresses',words.byteLength,B.STORAGE,words);buf(2,'Analytic solids',primitives.byteLength,B.STORAGE,primitives);
    this.tiles=volume(4,'WFC words',72,'r16uint');this.tags=volume(5,'Chunk occupancy',9,'rgba32sint');
    this.light=buf(6,'Directional irradiance',72**3*12,B.STORAGE);this.res[7]=this.res[6];
    buf(8,'Probe result',2*8**3*12,B.STORAGE);this.work=buf(9,'Changed districts',32,B.STORAGE);
    buf(10,'Spatial blue noise',256,B.STORAGE,Uint8Array.from(atob(BLUE_RANKS),c=>c.charCodeAt(0)));
    buf(19,'Auto exposure',4,B.STORAGE);this.zeroDistrict=new Uint32Array(8**3*3);
  }
  pass(enc,name,x,y,z=1,resources=this.res){let group=this.cache.get(name),p=this.p[name];if(!group){group=this.d.createBindGroup({layout:p.getBindGroupLayout(0),entries:bindings[name].map(binding=>({binding,resource:resources[binding]}))});if(!bindings[name].includes(18))this.cache.set(name,group);}const pass=enc.beginComputePass({label:name});pass.setPipeline(p);pass.setBindGroup(0,group);pass.dispatchWorkgroups(x,y,z);pass.end();}
  prepareInspection(mode){const names=path(mode);if(mode>=8&&names.some(name=>!this.p[name]))return Promise.all(names.map(this.p.prepare));}
  resize(w,h,mobile=false,inspect=0){
    this.w=w;this.h=h;if(inspect&&inspect!==17&&inspect!==18&&inspect!==19||w===this.surface?.width&&h===this.surface.height&&mobile===this.mobile)return;
    this.mobile=mobile;this.cache.clear();
    this.aw=mobile?Math.ceil(w/2):w;this.ah=mobile?Math.ceil(h/2):h;
    const surface=(old,k,label,size)=>{old?.destroy();const t=this.d.createTexture({label,size,format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING});this.res[k]=this.res[k+1]=t.createView();return t;};
    this.surface=surface(this.surface,12,'Luminance, depth and normal',[w,h]);
    this.terms=surface(this.terms,14,'Linear direct and indirect light',[w,h]);
    this.ao=surface(this.ao,16,'SDF occlusion',[this.aw,this.ah]);
  }
  slot(cx,cy,cz){return mod(cx,9)+9*(mod(cy,9)+9*mod(cz,9));}
  invalidate(c){for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){const cx=c.cx+x,cy=(c.cy??0)+y,cz=c.cz+z,other=this.slots[this.slot(cx,cy,cz)];if(other&&other.cx===cx&&(other.cy??0)===cy&&other.cz===cz)this.pending.set(other,3);}}
  install(c){
    const {cx,cy=0,cz,tiles}=c,s=this.slot(cx,cy,cz),prior=this.slots[s];
    if(prior){this.resident.delete(prior);this.pending.delete(prior);if(prior.cx!==cx||(prior.cy??0)!==cy||prior.cz!==cz)this.invalidate(prior);}
    const {indices,octants}=c.indices?c:summarizeDistrict(tiles),origin=[mod(cx,9),mod(cz,9),mod(cy,9)],q=this.d.queue;
    q.writeTexture({texture:this.tiles,origin:origin.map(v=>v*8)},tiles,{bytesPerRow:16,rowsPerImage:8},[8,8,8]);
    q.writeTexture({texture:this.tags,origin},new Int32Array([mod(cx,65536),mod(cy,65536),mod(cz,65536),256|octants]),{},[1,1,1]);
    if(!prior||prior.cx!==cx||(prior.cy??0)!==cy||prior.cz!==cz)this.clearLight(c);
    this.slots[s]=c;this.resident.set(c,indices);this.invalidate(c);
  }
  clearLight(c){this.d.queue.writeBuffer(this.light,this.slot(c.cx,c.cy??0,c.cz)*this.zeroDistrict.byteLength,this.zeroDistrict);}
  drop(c){const s=this.slot(c.cx,c.cy??0,c.cz);if(this.slots[s]!==c)return;this.slots[s]=null;this.resident.delete(c);this.pending.delete(c);this.clearLight(c);this.d.queue.writeTexture({texture:this.tags,origin:[mod(c.cx,9),mod(c.cz,9),mod(c.cy??0,9)]},new Int32Array(4),{},[1,1,1]);this.invalidate(c);}
  probeJobs(frame){
    const list=[];for(const [c,rounds] of this.pending){const p=[c.cx-frame.chunk[0],(c.cy??0)-frame.chunk[1],c.cz-frame.chunk[2]],d=p.reduce((s,v,i)=>s+(v+.5-frame.eye[i]/32)**2,0);list.push({c,p,d,rounds});}
    list.sort((a,b)=>b.rounds-a.rounds||a.d-b.d);const jobs=list.slice(0,frame.mobile?1:2);
    if(jobs.length)this.d.queue.writeBuffer(this.work,0,new Int32Array(jobs.flatMap(({c,p,rounds})=>{if(rounds>1)this.pending.set(c,rounds-1);else this.pending.delete(c);return [...p,0];})));
    this.baking=this.pending.size>0;return jobs.length;
  }
  packFrame(frame){
    const {f,u,i,w,h}=this;f.set([...frame.eye,frame.far,...frame.right,frame.tx,...frame.up,frame.ty,...frame.front,frame.time]);i.set(frame.chunk.map(v=>mod(v,589824)),16);u.set([w,h,this.serial,0],20);for(let n=0;n<4;n++){const r=frame.ripples[n];f.set(r?[r[0]-frame.chunk[0]*32,r[1]-frame.chunk[1]*32,r[2]-frame.chunk[2]*32,r[3]]:[0,0,0,-100000],24+n*4);}f.set([frame.inspect||0,+frame.mobile,0,0],40);
  }
  runProbes(enc,jobs){
    // Stage every probe result before publishing any; a workgroup never reads partial updates.
    if(jobs){this.pass(enc,'probe',2,2,2*jobs);this.pass(enc,'publishProbes',2,2,2*jobs);}
  }
  async settleLighting(frame){
    this.packFrame(frame);this.d.queue.writeBuffer(this.uniform,0,this.poseData);
    let submissions=0;
    while(this.pending.size){
      const jobs=this.probeJobs(frame),enc=this.d.createCommandEncoder({label:'Capture light probes'});
      this.runProbes(enc,jobs);this.d.queue.submit([enc.finish()]);
      if(++submissions%8===0)await this.d.queue.onSubmittedWorkDone();
    }
    await this.d.queue.onSubmittedWorkDone();
  }
  draw(frame,target){
    const {w,h}=this;this.packFrame(frame);this.d.queue.writeBuffer(this.uniform,0,this.poseData);
    const mode=frame.inspect||0,bake=!mode||mode===16||mode===19;
    if(!bake)this.baking=false;
    const jobs=bake?this.probeJobs(frame):0,names=path(mode),start=this.timing?performance.now():null;
    const enc=this.d.createCommandEncoder({label:'SDF city frame'});this.res[18]=target;
    this.runProbes(enc,jobs);
    for(const name of names){
      if(name==='occlusion')this.pass(enc,name,groups(this.aw),groups(this.ah));
      else if(name==='meter')this.pass(enc,name,1,1);
      else this.pass(enc,name,groups(w),groups(h));
    }
    const commands=enc.finish();this.cpuEncodeMs=start==null?null:performance.now()-start;
    this.d.queue.submit([commands]);this.submittedAt=start==null?null:performance.now();
    this.serial++;this.frameChunk=frame.chunk;this.frameFar=frame.far;this.frameMode=mode;this.framePasses=names;this.frameProbeJobs=jobs;
    return names.length+(jobs?2:0);
  }
  diagnostics(){
    const {surface,ao,tiles,tags}=this;
    const volumeBytes=(t,b)=>t.width*t.height*t.depthOrArrayLayers*b;
    return {mode:this.frameMode??0,frame:this.serial,internalSize:[this.w??0,this.h??0],aoSize:ao?[ao.width,ao.height]:null,
      passes:[...(this.frameProbeJobs?probes:[]),...(this.framePasses??[])],farDistance:this.frameFar??null,
      probeQueue:this.pending.size,probeJobs:this.frameProbeJobs??0,residentChunks:this.resident.size,cpuEncodeMs:this.cpuEncodeMs??null,
      bufferBytes:this.buffers.reduce((bytes,b)=>bytes+b.size,0),
      textureBytes:volumeBytes(tiles,2)+volumeBytes(tags,16)+(surface?volumeBytes(surface,16)+volumeBytes(ao,8):0)};
  }
  async probeCenter(frame){
    if(this.dead||(!frame&&!this.frameChunk))throw Error('No submitted frame to inspect');
    if(this.probing)throw Error('A center ray is already pending');
    if(frame)this.packFrame(frame);
    const pose=this.poseData.slice(0),origin=frame?.chunk??this.frameChunk;
    this.probing=true;
    try{
      await this.p.prepare('centerProbe');
      if(this.dead)throw Error('Renderer disposed');
      if(!this.center){
        const B=GPUBufferUsage;
        const buffer=(label,size,usage)=>{const b=this.d.createBuffer({label,size,usage});this.buffers.push(b);return b;};
        const params=buffer('Center ray pose',pose.byteLength,B.UNIFORM|B.COPY_DST);
        const result=buffer('Center ray result',centerBytes,B.STORAGE|B.COPY_SRC);
        const readback=buffer('Center ray readback',centerBytes,B.MAP_READ|B.COPY_DST);
        this.center={params,result,readback,resources:{0:{buffer:params},1:this.res[1],2:this.res[2],4:this.res[4],5:this.res[5],20:{buffer:result}}};
      }
      const {params,result,readback,resources}=this.center;
      this.d.queue.writeBuffer(params,0,pose);
      const enc=this.d.createCommandEncoder({label:'Center ray readback'});
      this.pass(enc,'centerProbe',1,1,1,resources);
      enc.copyBufferToBuffer(result,0,readback,0,centerBytes);
      this.d.queue.submit([enc.finish()]);
      await readback.mapAsync(GPUMapMode.READ);
      try{
        const data=readback.getMappedRange(),u=new Uint32Array(data),i=new Int32Array(data),f=new Float32Array(data);
        const word=u[0],flags=u[3];
        const info={status:word?'hit':'miss',crossedMissing:!!(flags&1),crossedOccupied:!!(flags&2),steps:u[7],farDistance:f[17]};
        if(!word)return info;
        const cell=origin.map((v,k)=>v*8+i[4+k]);
        return {...info,word,op:u[1],primitive:u[2],cell,chunk:cell.map(v=>Math.floor(v/8)),
          position:origin.map((v,k)=>v*32+f[8+k]),distance:f[11],normal:[f[12],f[13],f[14]],residual:f[15],entryDistance:f[16]};
      }finally{readback.unmap();}
    }catch(error){throw new Error('Center ray readback failed',{cause:error});}
    finally{this.probing=false;}
  }
  destroy(){this.dead=true;for(const t of [...this.buffers,...this.textures,this.surface,this.terms,this.ao])t?.destroy();this.cache.clear();this.resident.clear();this.pending.clear();}
}

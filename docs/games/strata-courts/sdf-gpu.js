import { summarizeDistrict } from './world-native-summary.js';
import { shaderSource } from './shader-source.js';
import { modules, ops, primitives } from './sdf-kit.js';
import { KIT_WATER } from './kit-catalog.js';
import { tileId, SKY_BOUNDARY_Y } from './world-native-grid.js';
const mod=(v,n)=>(v%n+n)%n,groups=n=>Math.ceil(n/8);
const scene=[0,1,2,4,5],cachePasses=['cacheSelect','updateRadianceCache','cachePublish'];
const bindings={
  primary:[...scene,11,12],cacheSelect:[...scene,7,8,10,13,14,36],updateRadianceCache:[...scene,6,7,8,10,36],cachePublish:[0,6,7],
  traceLighting:[...scene,6,10,13,14,17,36],traceGI:[...scene,6,10,13,14,17,22,23,32,33,36],svgfTemporal:[0,13,14,15,16,17,22,23,24,34,35],
  svgfAtrous:[0,14,17,24],composeHDR:[...scene,13,14,15,19,24,25],bloomDown:[25,26],exposure:[0,19,23,24,26],
  taa:[0,13,14,22,23,25,26,27],resolve:[0,18,19,26,28,29,30],
  inspect:[...scene,18],inspectDetail:[...scene,18],inspectScreen:[0,6,13,14,16,18,24],centerProbe:[...scene,20]
};
const entry=name=>name.replace(/(svgfAtrous|bloomDown)\d+$/,'$1');
export function renderPassPlan(mode=0,steps=3){
  if(mode>0&&mode<8)return ['inspect'];
  if((mode>=8&&mode<=14)||(mode>=20&&mode<=23))return ['inspectDetail'];
  if(mode===18)return ['primary','inspectScreen'];
  const passes=['primary',...cachePasses];
  if(mode!==24){
    if(![17,19,25].includes(mode))passes.push('traceLighting');passes.push('traceGI');
    if(![17,19,25].includes(mode)){
      passes.push('svgfTemporal');for(let i=0;i<(mode===26?1:steps);i++)passes.push('svgfAtrous'+(1<<i));
    }
  }
  return passes.concat(mode?'inspectScreen':['composeHDR','bloomDown1','bloomDown2','bloomDown3','exposure','taa','resolve']);
}
const centerBytes=80;
// Compact 16×16 void-and-cluster ranks for azimuth and radial strata.
const BLUE_RANKS='zS3ZBFU8qPRBFGKcMa3EEqF7q/KS3xBpw4y4SPYDdEP+EWQvdrqHLFLmJdVni+VaJsJL0hdE+dGbB3mkG8o2k7KF7ZauXAxvOrP8V0K2Dd0+AWgg3IHHouFfK43pdZ9gfM+gVDjxKE4afs4LxiJJ868p6r0JbbSK9bw9pmaG1hhTcT9/mddAngJs20/uNbmVDt7FE/hdH+hYLpAenQVj/ao0kVCsMr940LH3c8DiRX3Yau8hctOOFkaCD1YwicgqTQa3hOMKZf+jJ8znp14VmnfLWzelTLsz4GuUSgj7teSpHPqYGeuAWQCwOcGDbiQ7YYhHvnDJI5fUevAd2lGP7A==';
// The raw WGSL ABI remains an unsized storage array for geometry probes. The
// compute renderer specializes exactly group 0 / binding 2 when the complete
// two-vec4f struct, row count and adapter limit all match. Symbol names may
// be compacted by the production packet; any unrecognized ABI stays storage.
export function specializeShapeRows(source,bytes,limit){
  if(!Number.isSafeInteger(bytes)||bytes<=0||bytes%32||!(bytes<=limit))return source;
  const decl=/(@group\(0\)\s*@binding\(2\)\s*)var<storage,\s*read>\s+(\w+)\s*:\s*array<(\w+)>;/g;
  const rows=[...source.matchAll(decl)];if(rows.length!==1)return source;
  const [whole,slot,name,type]=rows[0];const layout=new RegExp(`\\bstruct\\s+${type}\\s*\\{\\s*\\w+\\s*:\\s*vec4f\\s*,\\s*\\w+\\s*:\\s*vec4f\\s*,?\\s*\\}`);
  if(!layout.test(source))return source;
  return source.replace(whole,`${slot}var<uniform> ${name}:array<${type},${bytes/32}>;`);
}
export async function compileSDF(device){
  const source=await shaderSource(new URL(import.meta.url));
  const computeSource=specializeShapeRows(source,primitives.byteLength,device.limits.maxUniformBufferBindingSize);
  const module=device.createShaderModule({label:'Analytic city transport',code:`const WATER_LEVEL=${KIT_WATER};\nconst SKY_BOUNDARY_Y=${SKY_BOUNDARY_Y}.0;\n`+computeSource});
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
  if(errors.length)throw Error(errors.map(e=>`${e.lineNum}:${e.linePos} ${e.message}`).join('\n'));
  const pipes={},pending=new Map();
  pipes.prepare=name=>{
    if(pipes[name])return;if(!pending.has(name)){
      const ep=entry(name),compute={module,entryPoint:ep};
      if(ep==='svgfAtrous')compute.constants={STRIDE:Number(name.slice(ep.length))};
      if(ep==='bloomDown')compute.constants={FIRST_BLOOM:Number(name.endsWith('1'))};
      if(ep==='inspectDetail'||ep==='centerProbe')compute.constants={TRACK_TRACE:1};
      pending.set(name,device.createComputePipelineAsync({label:name,layout:'auto',compute}).then(p=>{pipes[name]=p;}).finally(()=>pending.delete(name)));
    }return pending.get(name);
  };
  await Promise.all([...renderPassPlan(0,4),'inspect'].map(pipes.prepare));return pipes;
}
const cacheSize=98304*4,workLimit=8192;
export class SDFWorld {
  constructor(device,pipes){
    this.d=device;this.p=pipes;this.res=[];this.buffers=[];this.cache=new Map();this.slots=new Array(729);this.resident=new Map();this.serial=0;
    this.poseData=new ArrayBuffer(192);this.f=new Float32Array(this.poseData);this.u=new Uint32Array(this.poseData);this.i=new Int32Array(this.poseData);
    const B=GPUBufferUsage,T=GPUTextureUsage;
    const buf=(k,label,size,usage,data)=>{const b=device.createBuffer({label,size,usage:usage|B.COPY_DST});if(data)device.queue.writeBuffer(b,0,data);this.buffers.push(b);this.res[k]={buffer:b};return b;};
    const volume=(k,label,n,format)=>{const t=device.createTexture({label,size:[n,n,n],dimension:'3d',format,usage:T.TEXTURE_BINDING|T.COPY_DST});this.res[k]=t.createView();return t;};
    const words=new Uint32Array(modules.length+ops.length);words.set(modules);for(let n=0;n<modules.length;n+=4)words[n]+=modules.length;words.set(ops,modules.length);
    this.uniform=buf(0,'Local frame',192,B.UNIFORM);buf(1,'Prototype addresses',words.byteLength,B.STORAGE,words);buf(2,'Analytic solids',primitives.byteLength,B.STORAGE|B.UNIFORM,primitives);
    this.tiles=volume(4,'WFC words',72,'r16uint');this.tags=volume(5,'Chunk occupancy',9,'rgba32sint');
    this.light=buf(6,'Near / far outgoing radiance',cacheSize*16,B.STORAGE);this.work=buf(7,'Active surface cache list',workLimit*64,B.STORAGE);this.election=buf(8,'Surface set election',cacheSize,B.STORAGE);
    this.cold=buf(36,'Secondary hit requests',workLimit*32,B.STORAGE);
    this.pageInstalls=this.pageDrops=this.cacheClears=this.historyInvalidations=0;
    buf(10,'Spatial blue noise',256,B.STORAGE,Uint8Array.from(atob(BLUE_RANKS),c=>c.charCodeAt(0)));
    this.exposure=buf(19,'Auto exposure and air scatter',8,B.STORAGE|B.COPY_SRC);this.lastCamera=buf(23,'Previous camera projection and origin',128,B.UNIFORM);this.matrix=new Float32Array(32);
    this.bank=0;this.history=false;this.wetMask=new Uint8Array(729);this.tagWords=new Uint32Array(729);this.wetCount=0;this.catalog=modules;this.images=[];this.steps=3;this.giRays=1;this.cacheLimit=workLimit;
  }
  prepareInspection(mode){const names=renderPassPlan(mode,this.steps);if(names.some(name=>!this.p[name]))return Promise.all(names.map(this.p.prepare));}
  get history(){return !!this.historyValid;}
  set history(value){if(this.historyValid&&!value)this.historyInvalidations++;this.historyValid=value;}
  resize(w,h,halfGI=false,mode=0){
    const resized=w!==this.w||h!==this.h;
    if(resized)this.history=false;
    this.w=w;this.h=h;this.halfGI=halfGI;
    if((mode>0&&mode<15)||(mode>=20&&mode<=23))return;
    // The compressed texture stores samples of the *native* pixel lattice, not
    // a rescaled camera. Changing its phase count must not destroy native history.
    const aw=Math.ceil(w/2),ah=halfGI?Math.ceil(h/2):h;
    const nativeReady=this.depth?.[0].w===w&&this.depth[0].h===h;
    if(nativeReady&&this.aw===aw&&this.ah===ah)return;
    this.cache.clear();this.aw=aw;this.ah=ah;
    if(nativeReady){const obsolete=new Set([this.gi,...this.paths]);for(const t of obsolete)t.texture.destroy();this.images=this.images.filter(t=>!obsolete.has(t));}
    else{for(const t of this.images)t.texture.destroy();this.images=[];this.history=false;}
    const tex=(label,format='rgba16float',x=w,y=h)=>{const texture=this.d.createTexture({label,format,size:[x,y],usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC});
      const obj={texture,view:texture.createView(),w:x,h:y,bytes:x*y*(format==='r32float'?4:format==='rgba32uint'?16:8)};this.images.push(obj);return obj;};
    this.gi=tex('Checkerboard indirect sample',undefined,aw,ah);this.paths=[0,1].map(i=>tex('GI path '+i,'rgba32uint',aw,ah));
    if(nativeReady)return;
    const pair=(label,format)=>[0,1].map(i=>tex(label+' '+i,format));
    this.depth=pair('Primary ray t','r32float');this.geom=pair('Oct normal, primitive and micro ID');this.hist=pair('First-level filtered direct and indirect');this.moments=pair('Independent direct and GI temporal moments','rg32uint');
    this.taa=pair('TAA scene-linear luminance','r32float');this.direct=tex('Direct, emission / specular, caustic');
    this.filter=pair('A trous field');this.hdr=tex('HDR before temporal resolve','r32float');
    this.mips=[1,2,3].map(i=>tex('Karis bloom level '+i,'r32float',Math.ceil(w/(2**i)),Math.ceil(h/(2**i))));
  }
  slot(cx,cy,cz){return mod(cx,9)+9*(mod(cy,9)+9*mod(cz,9));}
  // Conservative water neighbourhood for caustics: one flag per 16m octant.
  // Recompute only pages touched by a changed pool, verifying full signed page ownership.
  writeTag(c,force=false){
    const {cx,cy=0,cz}=c,s=this.slot(cx,cy,cz);let near=0;
    if(this.wetCount)for(let bit=0;bit<8;bit++){const ox=2*cx+(bit&1),oz=2*cz+(bit>>1&1),oy=2*cy+(bit>>2);
      search:for(let y=oy-1;y<=oy;y++)for(let z=oz-1;z<=oz+1;z++)for(let x=ox-1;x<=ox+1;x++){
        const a=Math.floor(x/2),b=Math.floor(y/2),d=Math.floor(z/2),other=this.slot(a,b,d),page=this.slots[other];
        if(this.wetMask[other]&(1<<((x&1)+2*(z&1)+4*(y&1)))&&page?.cx===a&&(page.cy??0)===b&&page.cz===d){near|=1<<bit;break search;}
      }}
    const raw=(this.tagWords[s]&~(255<<9))|(near<<9);if(!force&&raw===this.tagWords[s])return;this.tagWords[s]=raw;
    this.d.queue.writeTexture({texture:this.tags,origin:[mod(cx,9),mod(cz,9),mod(cy,9)]},new Int32Array([mod(cx,65536),mod(cy,65536),mod(cz,65536),raw]),{},[1,1,1]);
  }
  wetChanged(c){for(let y=0;y<=1;y++)for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++){
    const a=c.cx+x,b=(c.cy??0)+y,d=c.cz+z,p=this.slots[this.slot(a,b,d)];if(p?.cx===a&&(p.cy??0)===b&&p.cz===d)this.writeTag(p);}}
  install(c){
    this.coveragePose=null;this.pageInstalls++;const {cx,cy=0,cz,tiles}=c,s=this.slot(cx,cy,cz),prior=this.slots[s],oldWet=this.wetMask[s];
    if(prior)this.resident.delete(prior);
    const {indices,octants}=c.indices?c:summarizeDistrict(tiles),origin=[mod(cx,9),mod(cz,9),mod(cy,9)];
    let wet=0;for(const n of indices){const h=tileId(tiles[n])*4,bit=1<<((n>>2&1)+(n>>4&2)+(n>>6&4));if(this.catalog[h+3])wet|=bit;}
    this.d.queue.writeTexture({texture:this.tiles,origin:origin.map(v=>v*8)},tiles,{bytesPerRow:16,rowsPerImage:8},[8,8,8]);
    this.slots[s]=c;this.resident.set(c,indices);this.wetMask[s]=wet;this.wetCount+=Number(!!wet)-Number(!!oldWet);
    this.tagWords[s]=256|octants|wet<<17;this.writeTag(c,true);if(oldWet)this.wetChanged(prior);if(wet)this.wetChanged(c);
  }
  drop(c){const s=this.slot(c.cx,c.cy??0,c.cz);if(this.slots[s]!==c)return;this.pageDrops++;this.coveragePose=null;
    const wet=this.wetMask[s];this.wetMask[s]=this.tagWords[s]=0;this.slots[s]=null;this.resident.delete(c);
    this.d.queue.writeTexture({texture:this.tags,origin:[mod(c.cx,9),mod(c.cz,9),mod(c.cy??0,9)]},new Int32Array(4),{},[1,1,1]);if(wet){this.wetCount--;this.wetChanged(c);}}
  packFrame(frame){
    const {f,u,i,w,h}=this,index=frame.sampleIndex??this.serial;this.phase=index;f.set([...frame.eye,frame.far,...frame.right,frame.tx,...frame.up,frame.ty,...frame.front,frame.time]);
    i.set(frame.chunk.map(v=>mod(v,589824)),16);
    const high=frame.chunk.map(v=>Math.floor((v+2**31)/2**32));i[19]=Math.imul(high[0],0x9e3779b9)^Math.imul(high[1],0x85ebca77)^Math.imul(high[2],0xc2b2ae3d);
    const home=frame.eye.map((v,k)=>frame.chunk[k]+Math.floor((v+2)/32));let guide=0,best=Infinity;
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const cx=home[0]+dx,cz=home[2]+dz,p=this.slots[this.slot(cx,home[1],cz)];
      if(!p?.daylightNode||p.cx!==cx||(p.cy??0)!==home[1]||p.cz!==cz)continue;
      const x=p.daylightNode[0]-frame.chunk[0]*8,z=p.daylightNode[1]-frame.chunk[2]*8;
      const dist=(4*x-frame.eye[0])**2+(4*z-frame.eye[2])**2;
      if(dist<best&&Math.abs(x)<128&&Math.abs(z)<128){best=dist;guide=0x40000000|(x&255)|((z&255)<<8);}
    }
    u.set([w,h,index+1,Math.min(w*h,this.cacheLimit)],20);i.set([...frame.chunk,guide],44);
    for(let n=0;n<4;n++){const r=frame.ripples[n];f.set(r?[r[0]-frame.chunk[0]*32,r[1]-frame.chunk[1]*32,r[2]-frame.chunk[2]*32,r[3]]:[0,0,0,-100000],24+n*4);}
    f.set([frame.inspect||0,Number(!!this.halfGI),this.certify(frame),this.giRays],40);
  }
  certify({eye,chunk}){
    const pose=[...chunk,...eye];if(this.coveragePose?.every((v,k)=>v===pose[k]))return this.certified;
    // Visit concentric chunk shells. Once their outside is farther than the
    // nearest absent AABB, the radius is exact (including the -2 m lattice shift).
    const home=eye.map(v=>Math.floor((v+2)/32)),local=eye.map((v,k)=>v+2-home[k]*32);
    let best=Infinity;
    for(let n=0;n<=5&&best>Math.max(0,(n-1)*32);n++)for(let y=-n;y<=n;y++)for(let z=-n;z<=n;z++)for(let x=-n;x<=n;x++){
      if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))!==n)continue;
      const cx=chunk[0]+home[0]+x,cy=chunk[1]+home[1]+y,cz=chunk[2]+home[2]+z,c=this.slots[this.slot(cx,cy,cz)];
      if(c&&c.cx===cx&&(c.cy??0)===cy&&c.cz===cz)continue;
      const gap=(d,v)=>Math.max(0,Math.abs(d*32+16-v)-16);best=Math.min(best,Math.hypot(gap(x,local[0]),gap(y,local[1]),gap(z,local[2])));
    }
    this.coveragePose=pose;return this.certified=best;
  }
  startTimer(measure){
    if(!this.timing||!measure||!this.d.features.has('timestamp-query')||this.timer?.busy)return null;
    if(!this.timer){const B=GPUBufferUsage,n=64;const query=this.d.createQuerySet({type:'timestamp',count:n});
      const result=this.d.createBuffer({label:'Frame timestamps',size:n*8,usage:B.QUERY_RESOLVE|B.COPY_SRC});
      const read=this.d.createBuffer({label:'Frame timestamp readback',size:n*8,usage:B.MAP_READ|B.COPY_DST});this.buffers.push(result,read);this.timer={query,result,read};}
    this.timer.names=[];return this.timer;
  }
  pass(enc,name,x,y,z=1,res=this.res,timer=null){
    const p=this.p[name],key=name+':'+this.bank;let group=this.cache.get(key);
    if(!group){const indices=bindings[entry(name)];group=this.d.createBindGroup({label:name,layout:p.getBindGroupLayout(0),entries:indices.map(binding=>({binding,resource:res[binding]}))});
      if(!indices.includes(18)&&res===this.res)this.cache.set(key,group);}
    const desc={label:name};if(timer){const at=timer.names.length*2;timer.names.push(name);desc.timestampWrites={querySet:timer.query,beginningOfPassWriteIndex:at,endOfPassWriteIndex:at+1};}
    const pass=enc.beginComputePass(desc);pass.setPipeline(p);pass.setBindGroup(0,group);pass.dispatchWorkgroups(x,y,z);pass.end();
  }
  draw(frame,target,previous){
    const start=this.timing?performance.now():null,mode=frame.inspect||0,names=renderPassPlan(mode,this.steps);
    this.packFrame(frame);this.d.queue.writeBuffer(this.uniform,0,this.poseData);const r=this.res,b=this.bank^=1;
    this.reprojected=!!(this.history&&previous&&this.frameMode===mode);this.writeHistory(frame,previous);r[18]=target;
    // A changed resident page invalidates coverage, not the immutable world keys.
    if(this.lastSteps!==this.steps){this.cache.clear();this.lastSteps=this.steps;}
    const enc=this.d.createCommandEncoder({label:'Analytic city frame'}),timer=this.startTimer(frame.measure!==false);
    // Clear invalidated state only for consumers, inside the timestamped frame range.
    let field=this.hist?.[b];const usesField=names.includes('primary');
    if(usesField){r[11]=r[13]=this.depth[b].view;r[12]=r[14]=this.geom[b].view;r[21]=this.depth[b^1].view;r[22]=this.geom[b^1].view;
      r[32]=this.paths[b^1].view;r[33]=this.paths[b].view;r[34]=this.moments[b^1].view;r[35]=this.moments[b].view;
      r[15]=this.direct.view;r[16]=this.gi.view;r[24]=field.view;r[27]=this.taa[b^1].view;this.mips.forEach((m,k)=>r[28+k]=m.view);}
    for(const name of names){let x=groups(this.w),y=groups(this.h);
      if(cachePasses.includes(name)){x=Math.ceil(this.u[23]/64);y=1;if(name==='cacheSelect'){if(this.resetCache){enc.clearBuffer(this.light);enc.clearBuffer(this.cold);this.cacheClears++;this.resetCache=false;}enc.clearBuffer(this.election);}}
      if(name==='traceLighting')r[17]=this.direct.view;
      if(name==='traceGI'){r[17]=this.gi.view;x=groups(this.aw);y=groups(this.ah);}
      if(name==='svgfTemporal'){field=this.filter[0];r[24]=this.hist[b^1].view;r[17]=field.view;}
      if(name.startsWith('svgfAtrous')){x=Math.ceil(this.w/16);r[24]=field.view;field=name==='svgfAtrous1'?this.hist[b]:this.filter[Number(name==='svgfAtrous2'||name==='svgfAtrous8')];r[17]=field.view;}
      if(name==='inspectScreen')r[24]=(mode===26?this.filter[0]:field).view;
      if(name==='composeHDR'){if(this.resetExposure){enc.clearBuffer(this.exposure);this.resetExposure=false;}r[24]=field.view;r[25]=this.hdr.view;}
      if(name.startsWith('bloomDown')){const k=Number(name.at(-1))-1,dest=this.mips[k];r[26]=(k?this.mips[k-1]:this.hdr).view;r[25]=dest.view;x=groups(dest.w);y=groups(dest.h);}
      if(name==='exposure'){r[26]=this.hdr.view;x=y=1;}if(name==='taa'){r[26]=this.hdr.view;r[25]=this.taa[b].view;}
      if(name==='resolve')r[26]=this.taa[b].view;
      this.pass(enc,name,x,y,1,r,timer);
    }
    if(timer){const count=2*names.length;enc.resolveQuerySet(timer.query,0,count,timer.result,0);enc.copyBufferToBuffer(timer.result,0,timer.read,0,8*count);}
    const commands=enc.finish();this.cpuEncodeMs=start==null?null:performance.now()-start;this.d.queue.submit([commands]);this.submittedAt=performance.now();
    this.serial++;this.prevPhase=this.phase;this.history=names.includes('svgfTemporal');this.frameChunk=frame.chunk;this.frameFar=frame.far;this.frameMode=mode;this.framePasses=names;
    if(timer){const frameNumber=this.serial;timer.busy=true;this.timed=timer.read.mapAsync(GPUMapMode.READ).then(()=>{
      try{const a=new BigUint64Array(timer.read.getMappedRange());this.gpuPassMs=Object.fromEntries(names.map((s,i)=>[s,Number(a[2*i+1]-a[2*i])/1e6]));
        this.gpuFrameMs=Number(a[names.length*2-1]-a[0])/1e6;this.timingFrame=frameNumber;}finally{timer.read.unmap();}
    }).catch(()=>{this.gpuPassMs=null;this.gpuFrameMs=null;}).finally(()=>{timer.busy=false;});}
    return names.length;
  }
  writeHistory(frame,previous){
    const m=this.matrix;let valid=this.reprojected;
    if(valid){const p=previous,eye=p.eye.map((v,k)=>v+32*(p.chunk[k]-frame.chunk[k]));valid=Math.hypot(...eye.map((v,k)=>v-frame.eye[k]))<32;
      for(const [row,axis,scale] of [[0,p.right,1/p.tx],[1,p.up,1/p.ty],[2,p.front,1]]){
        let t=0;for(let k=0;k<3;k++){m[4*k+row]=axis[k]*scale;t-=eye[k]*axis[k]*scale;}m[12+row]=t;}
      m[15]=1;m.set(eye,16);m.set(p.right.map(v=>v*p.tx),24);m.set(p.up.map(v=>v*p.ty),28);
      const i=((this.prevPhase??0)%16)+1;let x=0;for(let k=0;k<5;k++)x+=((i>>k)&1)*2**(-k-1);
      m[20]=x-.5;m[21]=(i%3)/3+(Math.floor(i/3)%3)/9+Math.floor(i/9)/27-.5;
    }
    m[23]=(this.prevPhase??0)&3;m[22]=frame.sampleIndex!=null||!previous?1/60:Math.min(1,Math.max(0,frame.time-previous.time));this.reprojected=valid;m[19]=+valid;this.d.queue.writeBuffer(this.lastCamera,0,m);
  }
  diagnostics(){const sum=t=>(t??[]).reduce((a,v)=>a+v.bytes,0),gbufferBytes=sum(this.geom)+sum(this.depth),historyBytes=gbufferBytes/2+(sum(this.hist)+sum(this.taa)+sum(this.moments)+sum(this.paths))/2+128;
    const allocations={pageWordsAndTags:72**3*2+9**3*16,primary:gbufferBytes,rawDirect:this.direct?.bytes??0,rawGI:this.gi?.bytes??0,
      reservoirs:sum(this.paths),moments:sum(this.moments),feedback:sum(this.hist),waveletScratch:sum(this.filter),taa:sum(this.taa),hdr:this.hdr?.bytes??0,bloom:sum(this.mips)};
    return {gbufferFormat:'axial-kind32',mode:this.frameMode??0,frame:this.serial,internalSize:[this.w??0,this.h??0],giSize:this.gi?[this.gi.w,this.gi.h]:null,
      passes:this.framePasses??[],farDistance:this.frameFar??null,cameraCertifiedRadius:this.certified??null,farTarget:this.certified??null,
      residentChunks:this.resident.size,cpuEncodeMs:this.cpuEncodeMs??null,gpuFrameMs:this.gpuFrameMs??null,gpuPassMs:this.gpuPassMs??null,timingFrame:this.timingFrame??null,
      bufferCount:this.buffers.length,textureAllocations:allocations,textureCount:2+this.images.length,bufferBytes:this.buffers.reduce((bytes,b)=>bytes+b.size,0),textureBytes:72**3*2+9**3*16+sum(this.images),
      gbufferBytes,cacheBytes:this.light.size,cacheWorkBytes:this.work.size+this.election.size+this.cold.size,cacheBudget:this.framePasses?.includes('cacheSelect')?this.u[23]:0,cacheCapacity:cacheSize,
      cacheCascades:[{cellMeters:.5,radiusMeters:24,capacity:262144},{cellMeters:1,capacity:131072}],giPhases:this.halfGI?4:2,reservoirBytes:sum(this.paths),momentBytes:sum(this.moments),
      cacheClears:this.cacheClears,historyInvalidations:this.historyInvalidations,pageInstalls:this.pageInstalls,pageDrops:this.pageDrops,
      historyBytes,historyReprojected:this.reprojected??false,giRays:this.giRays,atrousSteps:this.steps,haltonPhase:this.phase==null?null:this.phase%16};
  }
  async probeCenter(frame){
    if(this.dead||(!frame&&!this.frameChunk))throw Error('No submitted frame to inspect');
    if(this.probing)throw Error('A center ray is already pending');
    const origin=frame?.chunk??this.frameChunk;let pose;
    if(frame){const saved=this.poseData.slice(0),phase=this.phase;this.packFrame(frame);pose=this.poseData.slice(0);this.u.set(new Uint32Array(saved));this.phase=phase;}
    else pose=this.poseData.slice(0);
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
        const info={status:word?'hit':'miss',crossedMissing:!!(flags&1),crossedOccupied:!!(flags&2),steps:u[7],farDistance:f[17],knownDistance:f[18],cameraCertifiedRadius:f[19]};
        if(!word)return info;
        const cell=origin.map((v,k)=>v*8+i[4+k]);
        return {...info,word,op:u[1],primitive:u[2],cell,chunk:cell.map(v=>Math.floor(v/8)),
          position:origin.map((v,k)=>v*32+f[8+k]),distance:f[11],normal:[f[12],f[13],f[14]],residual:f[15],entryDistance:f[16]};
      }finally{readback.unmap();}
    }catch(error){throw new Error('Center ray readback failed',{cause:error});}
    finally{this.probing=false;}
  }
  destroy(){this.dead=true;this.timer?.query.destroy();for(const b of this.buffers)b.destroy();for(const t of this.images)t.texture.destroy();this.tiles.destroy();this.tags.destroy();this.cache.clear();this.resident.clear();}
}

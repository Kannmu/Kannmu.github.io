import { summarizeDistrict } from './world-native-summary.js';
import { modules, ops, primitives } from './sdf-kit.js';
const mod=(v,n)=>(v%n+n)%n, groups=n=>Math.ceil(n/8);
// Toroidal farthest-point ranks; permuting the tile per frame does not correlate
// neighbouring hemisphere samples the way white pixel hashes do.
function ranks(){const best=new Float32Array(256).fill(Infinity),rank=new Uint32Array(256);let at=113;
  for(let i=0;i<256;i++){rank[at]=i;best[at]=-1;let high=-2,next=0;for(let j=0;j<256;j++){let x=Math.abs((j&15)-(at&15)),y=Math.abs((j>>4)-(at>>4));x=Math.min(x,16-x);y=Math.min(y,16-y);best[j]=Math.min(best[j],x*x+y*y);const score=best[j]+((j*193+i*71)&255)*.0001;if(score>high){high=score;next=j;}}at=next;}return rank;}
const bindings={bake:[1,2,3],probe:[0,1,2,3,4,5,6,7,8],commitProbe:[6,7],pretrace:[0,3,4,5,9],primary:[0,1,2,3,4,5,10,11],indirect:[0,1,2,3,4,5,6,12,13,14],filter1:[0,13,15],filter2:[0,13,15],illuminate:[0,1,2,3,4,5,12,15,16],meter:[0,17,19],present:[0,17,18,19]};
export async function compileSDF(device){const url=new URL(import.meta.url);const files=['sdf-scene.wgsl','sdf-light.wgsl','sdf-frame.wgsl'];const parts=await Promise.all(files.map(async f=>{const r=await fetch(new URL(f+url.search,url));if(!r.ok)throw Error(`${f}: HTTP ${r.status}`);return r.text();}));
  const half=device.features.has('shader-f16');const module=device.createShaderModule({label:'Analytic city',code:(half?'enable f16;\nalias Light=f16;':'alias Light=f32;')+'\n'+parts.join('\n')});
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');if(errors.length)throw Error(errors.map(e=>`${e.lineNum}:${e.linePos} ${e.message}`).join('\n'));
  return Object.fromEntries(await Promise.all(Object.keys(bindings).map(async name=>[name,await device.createComputePipelineAsync({label:name,layout:'auto',compute:{module,entryPoint:name}})])));}
export class SDFWorld {
  constructor(device,pipes){this.d=device;this.p=pipes;this.res=[];this.buffers=[];this.targets=[];this.staticTextures=[];this.cache=new Map();this.slots=new Array(729);this.resident=new Map();this.serial=0;this.jobCursor=0;this.jobs=new Int32Array(32*4);this.zero=new Uint32Array(512*3);this.poseData=new ArrayBuffer(256);this.f=new Float32Array(this.poseData);this.u=new Uint32Array(this.poseData);this.i=new Int32Array(this.poseData);
    const B=GPUBufferUsage,T=GPUTextureUsage;
    const buf=(k,label,size,usage,data)=>{const b=device.createBuffer({label,size,usage:usage|B.COPY_DST});if(data)device.queue.writeBuffer(b,0,data);this.buffers.push(b);this.res[k]={buffer:b};return b;};
    const volume=(k,label,n,format)=>{const t=device.createTexture({label,size:[n,n,n],dimension:'3d',format,usage:T.COPY_DST|T.TEXTURE_BINDING});this.staticTextures.push(t);this.res[k]=t.createView();return t;};
    const words=new Uint32Array(modules.length+ops.length+256);words.set(modules);for(let n=0;n<modules.length;n+=4)words[n]+=modules.length;words.set(ops,modules.length);this.blue=words.length-256;words.set(ranks(),this.blue);
    this.uniform=buf(0,'Camera in local metres',256,B.UNIFORM);buf(1,'Prototype addresses',words.byteLength,B.STORAGE,words);buf(2,'Analytic primitives',primitives.byteLength,B.STORAGE,primitives);buf(3,'16³ R8 lower bounds and 4³ masks',modules.length/4*1088*4,B.STORAGE);
    this.tiles=volume(4,'WFC words',72,'r16uint');this.tags=volume(5,'Signed chunk tags and octants',9,'rgba32sint');this.grid=buf(6,'Six cosine lobes per tile',72**3*12,B.STORAGE);buf(7,'Jacobi probe results',32*16,B.STORAGE);this.work=buf(8,'Visible probe cells',32*16,B.STORAGE);buf(19,'Adapted exposure',4,B.STORAGE);
    const enc=device.createCommandEncoder();this.pass(enc,'bake',16,modules.length/4);device.queue.submit([enc.finish()]);
  }
  pass(enc,name,x,y=1,key=''){const cacheKey=name+key;let group=this.cache.get(cacheKey);const p=this.p[name];if(!group){group=this.d.createBindGroup({layout:p.getBindGroupLayout(0),entries:bindings[name].map(binding=>({binding,resource:this.res[binding]}))});if(name!=='present')this.cache.set(cacheKey,group);}
    const pass=enc.beginComputePass({label:name});pass.setPipeline(p);pass.setBindGroup(0,group);pass.dispatchWorkgroups(x,y);pass.end();}
  resize(w,h){if(w===this.w&&h===this.h)return;this.w=w;this.h=h;this.history=false;this.cache.clear();for(const t of this.targets)t.destroy();this.targets=[];
    const tex=(name,format,div=1)=>{const t=this.d.createTexture({label:name,size:[Math.ceil(w/div),Math.ceil(h/div)],format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING});this.targets.push(t);return t.createView();};const r=this.res;r[9]=r[10]=tex('Safe start','r32float',4);r[11]=r[12]=tex('Depth / oct normal / material','rg32uint');this.gi=[tex('Indirect A','rgba16float',2),tex('Indirect B','rgba16float',2)];this.scratch=tex('Indirect filter','rgba16float',2);this.filtered=tex('Indirect resolve','rgba16float',2);r[16]=r[17]=tex('Linear luminance','r32float');}
  slot(cx,cy,cz){return mod(cx,9)+9*(mod(cy,9)+9*mod(cz,9));}
  install(c){const {cx,cy=0,cz,tiles}=c,s=this.slot(cx,cy,cz);const prior=this.slots[s];if(prior&&prior!==c)this.resident.delete(prior);const {indices:ids,octants:mask}=c.indices?c:summarizeDistrict(tiles);
    const origin=[mod(cx,9),mod(cz,9),mod(cy,9)];const q=this.d.queue;q.writeTexture({texture:this.tiles,origin:origin.map(v=>v*8)},tiles,{bytesPerRow:16,rowsPerImage:8},[8,8,8]);q.writeTexture({texture:this.tags,origin},new Int32Array([mod(cx,65536),mod(cy,65536),mod(cz,65536),mask]),{},[1,1,1]);q.writeBuffer(this.grid,s*512*12,this.zero);this.slots[s]=c;this.resident.set(c,ids);this.history=false;}
  drop(c){const s=this.slot(c.cx,c.cy??0,c.cz);if(this.slots[s]!==c)return;this.slots[s]=null;this.resident.delete(c);this.d.queue.writeTexture({texture:this.tags,origin:[mod(c.cx,9),mod(c.cz,9),mod(c.cy??0,9)]},new Int32Array(4),{},[1,1,1]);this.history=false;}
  probes(frame){const entries=[];let total=0;const [cx,cy,cz]=frame.chunk;for(const [c,ids] of this.resident){const x=c.cx-cx,y=(c.cy??0)-cy,z=c.cz-cz;const front=x*frame.front[0]+y*frame.front[1]+z*frame.front[2];if(ids.length&&x*x+y*y+z*z<7&&front>=-1){total+=ids.length;entries.push([x,y,z,ids,total]);}}
    const count=Math.floor(Math.min(total,frame.mobile?8:32)/8)*8;if(!count)return 0;for(let j=0;j<count;j++){let i=(this.jobCursor+j)%total;for(const [x,y,z,ids,end] of entries){if(i>=end)continue;const k=ids[i-end+ids.length];this.jobs.set([8*x+(k&7),8*y+(k>>6),8*z+(k>>3&7),0],j*4);break;}}
    this.jobCursor=(this.jobCursor+count)%total;this.d.queue.writeBuffer(this.work,0,this.jobs,0,count*4);return count;}
  draw(frame,target){const {f,u,i,w,h}=this,old=this.previous??frame;f.set([...frame.eye,frame.far,...frame.right,frame.tx,...frame.up,frame.ty,...frame.front,frame.time]);i.set(frame.chunk.map(v=>mod(v,589824)),16);u.set([w,h,this.serial,this.blue],20);
    f.set([...old.eye.map((v,k)=>v+32*(old.chunk[k]-frame.chunk[k])),Number(this.history),...old.right,old.tx,...old.up,old.ty,...old.front,0],24);
    for(let n=0;n<4;n++){const r=frame.ripples[n];f.set(r?[r[0]-frame.chunk[0]*32,r[1]-frame.chunk[1]*32,r[2]-frame.chunk[2]*32,r[3]]:[0,0,0,-100000],40+n*4);}f.set([+frame.inspect,+frame.mobile,0,0],56);this.d.queue.writeBuffer(this.uniform,0,this.poseData);
    const enc=this.d.createCommandEncoder({label:'SDF city frame'}),run=(name,x,y,key)=>this.pass(enc,name,groups(x),groups(y),key),r=this.res,jobs=this.probes(frame);
    if(jobs){run('probe',jobs,1);run('commitProbe',jobs,1);}run('pretrace',Math.ceil(w/4),Math.ceil(h/4));run('primary',w,h);
    const slot=this.serial&1,a=this.gi[slot],b=this.gi[1-slot],hw=Math.ceil(w/2),hh=Math.ceil(h/2);r[13]=a;r[14]=b;run('indirect',hw,hh,slot);r[13]=this.scratch;r[15]=a;run('filter1',hw,hh,slot);r[13]=this.filtered;r[15]=this.scratch;run('filter2',hw,hh);r[15]=this.filtered;run('illuminate',w,h);run('meter',1,1);r[18]=target;run('present',w,h);
    this.d.queue.submit([enc.finish()]);this.previous=frame;this.history=true;this.serial++;return jobs?10:8;}
  destroy(){for(const t of [...this.buffers,...this.targets,...this.staticTextures])t.destroy();this.cache.clear();this.resident.clear();}
}

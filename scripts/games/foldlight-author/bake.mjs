import { Worker, parentPort, workerData, isMainThread } from 'node:worker_threads';
import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { packAtlas } from './atlas.mjs';
import { availableParallelism } from 'node:os';
import { KIT_MODULES } from '../../../docs/games/foldlight/kit-catalog.js';

// A fresh worker owns all native WASM allocations for a short batch of solids.
if(!isMainThread) {
  const {model}=await import('./model.mjs');
  const {brick}=await import('./field.mjs');
  for(const id of workerData){
    const lods=[0,1,2].map(l=>model(KIT_MODULES[id],l));
    const field=brick(lods[0]),bounds=[4,4,4,0,0,0];
    for(const {position} of lods) for(let i=0;i<position.length;i++) {
      const a=i%3;bounds[a]=Math.min(bounds[a],position[i]);bounds[a+3]=Math.max(bounds[a+3],position[i]);
    }
    if(!id) bounds.fill(0);
    parentPort.postMessage({id,field,lods,bounds},[field.buffer,...lods.flatMap(l=>Object.values(l).map(v=>v.buffer))]);
  }
} else {
  const outputs=new Array(KIT_MODULES.length);
  const jobs=KIT_MODULES.map(m=>m.id);
  async function lane(){
    while(jobs.length){
      const batch=jobs.splice(0,5), worker=new Worker(new URL(import.meta.url),{workerData:batch});
      await new Promise((resolve,reject)=>{
        worker.on('message',entry=>{outputs[entry.id]=entry;});
        worker.once('error',reject);worker.once('exit',code=>code===0?resolve():reject(Error(`Authoring worker ${batch} exited ${code}`)));
      });
    }
  }
  await Promise.all(Array.from({length:Math.min(8,availableParallelism())},lane));
  const zipParts=parts=>gzipSync(Buffer.concat(parts.map(p=>Buffer.from(p.buffer,p.byteOffset,p.byteLength))),{level:9,mtime:0});
  const location=new URL('../../../docs/games/foldlight/assets/',import.meta.url);
  await mkdir(location,{recursive:true});
  const mesh=zipParts(packAtlas(outputs,false)), preview=zipParts(packAtlas(outputs,true));
  const fields=zipParts(outputs.map(m=>m.field));
  await Promise.all([writeFile(new URL('architecture.fkm',location),mesh),writeFile(new URL('architecture-preview.fkm',location),preview),writeFile(new URL('architecture.fks',location),fields)]);
  console.log(JSON.stringify({modules:outputs.length,triangles:[0,1,2].map(l=>outputs.reduce((t,m)=>t+m.lods[l].index.length/3,0)),meshBytes:mesh.length,previewBytes:preview.length,fieldBytes:fields.length}));
}

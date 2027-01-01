// Astro integration: stage immutable resources on Pages, not in git history.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { hash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { quantize } from './quantize.mjs';

const digest = b => hash('sha256',b);
const motionHash = '5a6ef2726e3983113683c93842ba86e2dd7f9c6e7036b04a3de5b8aac4ad6865';
async function motion() {
  const cache = join(tmpdir(),`kannmu-${motionHash}.onnx`);
  const local = await readFile(process.env.KURO_MOVES || cache).catch(()=>null);
  if (local && digest(local)===motionHash) return local;
  const url='https://huggingface.co/darlow/pocket-avatar/resolve/main/photo/m/moves-5a6ef272.onnx';
  for (let i=0;i<2;i++) {
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
      if (!response.ok) continue;
      const bytes=Buffer.from(await response.arrayBuffer());
      if (digest(bytes)!==motionHash) continue;
      await writeFile(cache,bytes);
      return bytes;
    } catch { /* An upstream outage must not stop unrelated site builds. */ }
  }
  console.warn('Kuro: moves unavailable; using Callable lip projection without head motion.');
}

function languageSubset(js,data) {
  // Keep only the EN/JA dictionaries, phonemes and female variant. Source & GPL in credits.
  const chunks=[];
  let offset=0;
  const code=js.replace(/loadPackage\(\{files:\[.*?\],remote_package_size:\d+\}\)/,table=>{
    const files=[];
    for(const [,name,start,end] of table.matchAll(/filename:"([^"]+)",start:(\d+),end:(\d+)/g)) {
      if(!/\/(?:en_dict|ja_dict|phontab|phonindex|phondata|intonations|lang\/gmw\/en(?:-US)?|lang\/jpx\/ja|voices\/!v\/f3)$/.test(name)) continue;
      const chunk=data.subarray(+start,+end);
      chunks.push(chunk);
      files.push({filename:name,start:offset,end:offset+=chunk.length});
    }
    return `loadPackage(${JSON.stringify({files,remote_package_size:offset})})`;
  });
  if(offset<500000 || offset>2500000) throw Error('Unexpected voice archive');
  return {code,bytes:Buffer.concat(chunks)};
}

export async function assets() {
  const files=new Map(), manifest={};
  function put(id,bytes,purpose,ext='bin') {
    const packed=ext==='bin'?gzipSync(bytes,{level:9}):Buffer.from(bytes);
    const sha256=digest(packed), url=`assets/${id}-${sha256.slice(0,16)}.${ext}`;
    files.set(url,packed);
    manifest[id]={url,bytes:packed.length,sha256,purpose};
  }
  const local=name=>readFile(new URL(name,import.meta.url));
  const model=motion();
  const nano='node_modules/callable-lipsync/', es='node_modules/@echogarden/espeak-ng-emscripten/';
  const cfg=JSON.parse(await local('mouth.json'));
  const mouth=Buffer.concat(await Promise.all(Object.keys(cfg.parts).map(k=>readFile(`${nano}models/nano/${k}.onnx`))));
  if(digest(mouth)!=='2c4e6ddcdb0aa3c2a670b4168981b2dbf382af162d9b590192e68f8a00b45f66') throw Error('Callable model changed');
  put('mouth',mouth,'Callable nano');
  put('engine',await readFile(nano+'js/engine.js'),'Callable engine','mjs');
  put('wasm',await readFile('public/tools/kannmu-culling/runtime/ort/ort-wasm-simd-threaded.wasm'),'ORT 1.31.1 SIMD');
  put('atlas',await local('tiles.webp'),'Kuro jaw and eyelids','webp');
  const {code,bytes}=languageSubset(await readFile(es+'espeak-ng.js','utf8'),await readFile(es+'espeak-ng.data'));
  put('voice',code,'eSpeak NG for English and Japanese','mjs');
  put('dict',bytes,'English and Japanese speech data');
  put('mux',await readFile('node_modules/webm-muxer/build/webm-muxer.mjs'),'WebM export only','mjs');
  const weights=await model;
  let motionBytes;
  if(weights) {
    const {bytes,runs,size}=quantize(weights);
    motionBytes=Uint8Array.from(bytes);
    put('moves',bytes,'Pocket Avatar motion, symmetric int8');
    cfg.quant={runs,size};
  }
  const config=Buffer.from(JSON.stringify({...cfg,...JSON.parse(await local('condition.json'))}));
  put('config',config,'Kuro conditions and projection');
  const {bakeGuides}=await import('./guides.mjs');
  await bakeGuides(put,mouth,config,motionBytes);
  for(const [name,file] of Object.entries({'GPL':es+'COPYING','Callable':nano+'NOTICE','WebM': 'node_modules/webm-muxer/LICENSE'})) files.set(name+'.txt',await readFile(file));
  files.set('manifest.json',Buffer.from(JSON.stringify(manifest,null,2)));
  return files;
}
export default function kuroAssets() {
  return { name:'kuro',hooks:{
    async 'astro:build:done'({dir}) {
      const root=join(fileURLToPath(dir),'js/kuro');
      await mkdir(join(root,'assets'),{recursive:true});
      const files=await assets();
      for(const [path,bytes] of files) await writeFile(join(root,path),bytes);
      // One response for the player and its immutable asset index, even on a
      // new document. Keep manifest.json available for inspection and dev.
      const index=JSON.parse(files.get('manifest.json'));
      const player=await readFile('public/js/kuro/kuro.mjs','utf8');
      await writeFile(join(root,'kuro.mjs'),`${player}\nmanifest=Promise.resolve(${JSON.stringify(index)});\n`);
    },
    'astro:server:setup'({server}) {
      let loading;
      server.middlewares.use('/js/kuro/',async(req,res,next)=>{
        const key=req.url.slice(1).split('?')[0];
        if(!/^(manifest\.json|assets\/|\w+\.txt)/.test(key)) return next();
        const bytes=(await (loading??=assets())).get(key);
        if(!bytes) return next();
        const ext=key.split('.').pop();
        res.setHeader('Content-Type',({txt:'text/plain',json:'application/json',webp:'image/webp',mjs:'text/javascript'})[ext] || 'application/octet-stream');
        res.end(bytes);
      });
    },
  }};
}

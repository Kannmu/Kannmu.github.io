// Pocket Avatar v1.7.1, Steve Darlow, Apache-2.0. Fixed-portrait changes: CHANGES.md.
import { loadOnnxWasm } from '../../tools/shared/onnx-wasm.mjs';
import { sha256Hex } from '../../tools/shared/sha256.mjs';

import { unpack } from './assets.mjs';
import { createFace, project, synthVoice } from './speech.mjs';

let catalog, face, voice;
const path = name => new URL(catalog[name].url,import.meta.url);
const read=name=>unpack(catalog[name],name,bytes=>postMessage({bytes,name}));
async function init() {
  const [ort, {Engine}, mouth, config, weights]=await Promise.all([
    loadOnnxWasm({async wasmLoader(info) {
      const bytes=await read('wasm');
      if(bytes.length!==info.bytes || await sha256Hex(bytes)!==info.sha256) throw Error('ORT');
      return bytes;
    }}),import(path('engine')),read('mouth'),read('config'),catalog.moves && read('moves'),
  ]);
  return createFace(ort,Engine,mouth,config,weights);
}
async function loadVoice() {
  const [{default:load},bytes]=await Promise.all([import(path('voice')),read('dict')]);
  const mod=await load({getPreloadedPackage:()=>bytes.buffer});
  return new mod.eSpeakNGWorker();
}
async function speak({lang,text,rate}) {
  const e=await (voice??=loadVoice());
  return synthVoice(e,lang,text,rate);
}
let turn=Promise.resolve();
self.onmessage=({data})=>{
  turn=turn.then(async()=>{
    const {id,manifest,op,samples}=data;
    catalog??=manifest;
    try {
      if(op!=='voice') await (face??=init());
      const out=op==='voice'?await speak(data):samples?await project(await face,samples):true;
      postMessage({id,out});
    } catch(error) {
      if(op==='voice') voice=null; else face=null;
      postMessage({id,error:String(error)});
    }
  });
};

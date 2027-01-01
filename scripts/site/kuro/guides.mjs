// Only short public lines are baked, never visitor text. One same-origin clip per visit.
import { readFile } from 'node:fs/promises';
import * as ort from 'onnxruntime-web/wasm';
import { Engine } from 'callable-lipsync/engine';
import load from '@echogarden/espeak-ng-emscripten';
import { createEngine } from '../../../public/js/tts/engine.mjs';
import { createFace, project, resample, synthVoice } from '../../../public/js/kuro/speech.mjs';
import { guides } from '../../../public/js/kuro/guides.mjs';

export async function bakeGuides(put,mouth,config,weights) {
  ort.env.wasm.numThreads=1;
  const face=await createFace(ort,Engine,Uint8Array.from(mouth),config,weights);
  const cn=await createEngine(readFile);
  const es=await load();
  const en=new es.eSpeakNGWorker();
  for(const [key,pair] of Object.entries(guides)) for(const [i,text] of pair.entries()) {
    const {pcm,hz}=i?{pcm:cn.synthesize(text,1),hz:24000}:synthVoice(en,'en',text,1);
    const audio=resample(pcm,hz,16000);
    const frames=await project(face,audio);
    // Frame count (float triples at 25 Hz), poses, then mono PCM16 at 16 kHz.
    const header=Buffer.alloc(4);header.writeUInt32LE(frames.length);
    const samples=Int16Array.from(audio,x=>Math.round(Math.min(1,Math.max(-1,x))*32767));
    put(`${key}-${i?'zh':'en'}`,Buffer.concat([header,Buffer.from(frames.buffer),Buffer.from(samples.buffer)]),text);
  }
}

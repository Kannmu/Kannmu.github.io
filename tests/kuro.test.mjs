import test from 'node:test';
import assert from 'node:assert/strict';
import {poseAt} from '../public/js/kuro/draw.mjs';
import {quantize} from '../scripts/site/kuro/quantize.mjs';

test('mouth interpolation follows the audio clock and closes at silence',()=>{
  assert.deepEqual(poseAt([0,0,0,1,1,1],.02,1,true),[2.5,1.5,0,0,0]);
  assert.deepEqual(poseAt(null,0,2.12,true),[0,1,4,0,0]);
});
test('motion quantization retains protobuf offsets and per-group polarity',()=>{
  const graph=Buffer.concat([Buffer.from([58,136,4,42,133,4,16,10,74,128,4]),Buffer.alloc(512)]);
  graph.writeUInt16LE(0x3c00,11);graph.writeUInt16LE(0xc000,267);
  const {runs,size,bytes}=quantize(graph);
  assert.deepEqual(runs,[[11,523]]);
  assert.equal(bytes.readInt8(size+4),127);
  assert.equal(bytes.readInt8(size+136),-127);
  assert.equal(bytes.readFloatLE(size+132),2*bytes.readFloatLE(size));
  assert.deepEqual(bytes.subarray(0,11),graph.subarray(0,11));
});

test('Kuro uses one spelling in all sample languages, catalog and speech',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {createEngine}=await import('../public/js/tts/engine.mjs');
  const voice=await createEngine(readFile);
  const name=voice.synthesize('Kuro',1);
  assert.ok(name.length>3000 && name.length<voice.synthesize('K U R O',1).length);
  const samples=await readFile('public/tools/kuro/app.mjs','utf8');
  for(const lang of ['en','ja','zh']) assert.match(samples,new RegExp(`${lang}:\\['[^']*Kuro`));
  const catalog=JSON.parse(await readFile('src/data/site/tools.json','utf8'));
  const item=catalog.tools.find(t=>t.id==='kuro');
  assert.equal(item.name,'让 Kuro 说一句话');
  assert.equal(item.copy.zh.name,item.name);
});

test('Kuro selects named female voices and resets Japanese inflection when switching back',async()=>{
  const {default:load}=await import('@echogarden/espeak-ng-emscripten');
  const {synthVoice}=await import('../public/js/kuro/speech.mjs');
  const engine=await load();
  const voice=new engine.eSpeakNGWorker();
  // Measure periodicity in real voiced frames. Checking the name alone missed
  // eSpeak silently selecting the default voice for a non-empty language field.
  function pitch(lang) {
    const line=lang==='ja'?'こんにちは、Kuroです。きょうは、いいてんきですね。':'Welcome back. I am Kuro. Try a game or explore the tools.';
    const {pcm,hz}=synthVoice(voice,lang,line,1);
    const estimates=[];
    for(let i=0;i+1024<=pcm.length;i+=768) {
      let best=0,lag=0,power=0;
      for(let j=i;j<i+1024;j++) power+=pcm[j]*pcm[j];
      if(power<.1) continue;
      for(let n=68;n<292;n++) {
        let corr=0;
        for(let j=i+n;j<i+1024;j++) corr+=pcm[j]*pcm[j-n];
        if(corr>best) {best=corr;lag=n;}
      }
      if(best>.32*power) estimates.push(hz/lag);
    }
    assert.ok(estimates.length>15);
    return estimates.sort((a,b)=>a-b)[estimates.length>>1];
  }
  const en=pitch('en'), ja=pitch('ja'), again=pitch('en');
  assert.ok(en>175 && en<250 && ja>205 && ja<260 && Math.abs(again-en)<10,JSON.stringify({en,ja,again}));
});

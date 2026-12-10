import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeTable,scoreBox,suggest,unpack} from '../../../public/tools/livecrop/engine.mjs';
import {zipStored} from '../../../public/tools/shared/zip-store.mjs';
import {checkPhoto} from '../../../public/tools/shared/local-photo.mjs';
const buf=readFileSync(new URL('../../../public/tools/livecrop/model-v1-dd37f4e0.bin',import.meta.url));
const model=unpack(Uint8Array.from(buf).buffer),pixels=new Uint8Array(96*96*4);
for(let y=0;y<96;y++)for(let x=0;x<96;x++)for(let i=0;i<4;i++)pixels[(y*96+x)*4+i]=i===3?255:(x*(i+2)+y*(i+5)+((x*y)%(i+9))*7)%256;
test('frozen bytes and Python scores agree, including a subpixel column',()=>{
  assert.equal(createHash('sha256').update(buf).digest('hex'),'dd37f4e06fa6e9fd2fb72117e392dad1a9105d0642e2e8fe6385ff31f27374da');
  const p=JSON.parse(readFileSync(new URL('parity.json',import.meta.url))),table=makeTable(pixels);
  for(const [i,b] of p.boxes.entries())for(const [kind,geo] of [['visual',false],['total',true]])assert.ok(Math.abs(scoreBox(model,table,b,geo)-p[kind][i])<.00002);
  assert.throws(()=>unpack(new ArrayBuffer(80)));assert.throws(()=>makeTable([]));
});
test('finite, deterministic crops stay inside all image shapes',()=>{
  for(const [w,h] of [[1,1],[7,3],[201,800],[6000,4000],[8000,1]])for(const ratio of [0,1,.8,16/9,9/16]){
    const r=suggest(model,pixels,w,h,ratio);assert.deepEqual(r,suggest(model,pixels,w,h,ratio));
    assert.ok(r.choices.length>=1&&r.choices.length<=3&&r.candidates<=100);
    for(const {rect:b,score} of r.choices){assert.ok(Number.isFinite(score));assert.ok(b.x>=0&&b.y>=0&&b.width>=1&&b.height>=1&&b.x+b.width<=w&&b.y+b.height<=h);}
  }
});
test('ZIP enforces entry boundaries and records UTF-8 names',async()=>{
  const entry={name:'溪.png',blob:new Blob(['abc'])};const z=new Uint8Array(await (await zipStored([entry])).arrayBuffer());
  const v=new DataView(z.buffer);assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint16(6,true),2048);assert.equal(v.getUint32(14,true),0x352441c2);
  await assert.rejects(zipStored([entry,entry]));await assert.rejects(zipStored([{...entry,name:'../file'}]));await assert.rejects(zipStored([entry],32));
});
test('header rejects corrupt and oversized files before decoding',async()=>{
  const bytes=new Uint8Array(24),v=new DataView(bytes.buffer);v.setUint32(0,0x89504e47);v.setUint32(4,0x0d0a1a0a);v.setUint32(12,0x49484452);v.setUint32(16,50000);v.setUint32(20,50000);
  await assert.rejects(checkPhoto(new Blob([bytes])),/size/);await assert.rejects(checkPhoto(new Blob(['not an image'])),/type/);
});

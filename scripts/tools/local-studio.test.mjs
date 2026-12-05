import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, restingAngle, buttonLaunch } from '../../docs/tools/kannmu-dial/app/assets/physics.mjs';
import { library, choices, geometry, adjustBoundary, atPointer, hashPack, hashRead, split, TAU } from '../../docs/tools/kannmu-dial/app/assets/core.mjs';
import * as en from '../../docs/tools/kannmu-dial/app/assets/en.mjs';
import * as zh from '../../docs/tools/kannmu-dial/app/assets/zh.mjs';
import { networkFaces, hasPoint, booleanContours, bendEdge, edgePoint, splitEdge } from '../../docs/tools/kannmu-vector/app/assets/geometry.mjs';
import { outlineText } from '../../docs/tools/kannmu-vector/app/assets/outline.mjs';
import { History, SpatialIndex, blank } from '../../docs/tools/kannmu-vector/app/assets/model.mjs';
import { sunPosition } from '../../docs/tools/kannmu-skylight/app/assets/daylight.js';

test('localized wheel decks, paste, fair target angles and Unicode link round-trip', () => {
  for(const lang of [en,zh]) {
    const scenes=library(lang); assert.ok(scenes.length>=12);
    const pool=scenes.find(s=>s.id==='delivery').entries; assert.ok(new Set(pool.map(p=>p.name)).size>=80);
    const picked=choices(pool.map(p=>p.name),8); assert.equal(new Set(picked.map(p=>p.n)).size,8);
    const prev=geometry(picked);adjustBoundary(picked,2,.1);const after=geometry(picked);
    assert.ok(after[1].end>prev[1].end);assert.equal(after.at(-1).end,TAU);
    const doc={v:1,title:'茶 & café',scene:'delivery',items:picked};assert.deepEqual(hashRead(hashPack(doc)),doc);
  }
  assert.deepEqual(split('抹茶、热茶，咖啡\n抹茶,紅茶'),['抹茶','热茶','咖啡','紅茶']);
  const arcs=geometry([1,4,.02,8,2].map((w,n)=>({n,w}))),rack=trackFor(arcs);
  for(let i=0;i<80;i++)for(const dir of [-1,1]){const u=(i+.5)/80,start=.85;const {speed}=buttonLaunch(rack,start,u,dir);
    assert.equal(atPointer(arcs,restingAngle(rack,start,speed)),atPointer(arcs,-u*TAU));}
});
// Synthetic table fixture: a single triangle encoded with short TrueType deltas.
// No fonts are uploaded, downloaded or assumed to be installed in CI.
test('TTF outline uses the text baseline, scale and advances without rasterizing', async () => {
  const table = n=>Buffer.alloc(n);const head=table(54);head.writeUInt16BE(1000,18);
  const maxp=table(6);maxp.writeUInt16BE(2,4);const hhea=table(36);hhea.writeUInt16BE(1,34);
  const hmtx=table(6);hmtx.writeUInt16BE(300,0);const loca=table(6);
  const glyf=table(22);glyf.writeInt16BE(1);glyf.writeUInt16BE(2,10);
  glyf.set([49,51,39,200,100,200],14);loca.writeUInt16BE(glyf.length/2,4);
  const cmap=table(40);cmap.writeUInt16BE(1,2);cmap.writeUInt16BE(3,4);cmap.writeUInt16BE(10,6);cmap.writeUInt32BE(12,8);
  cmap.writeUInt16BE(12,12);cmap.writeUInt32BE(28,16);cmap.writeUInt32BE(1,24);cmap.writeUInt32BE(65,28);cmap.writeUInt32BE(65,32);cmap.writeUInt32BE(1,36);
  const tables=Object.entries({head,maxp,hhea,hmtx,loca,glyf,cmap});let at=12+16*tables.length;const header=table(at);header.writeUInt32BE(65536);header.writeUInt16BE(tables.length,4);
  for(const [i,[name,v]] of tables.entries()){const p=12+16*i;header.write(name,p,4,'ascii');header.writeUInt32BE(at,p+8);header.writeUInt32BE(v.length,p+12);at+=v.length;}
  const file=new Blob([header,...tables.map(x=>x[1])]);const text={id:'copy',type:'text',x:10,y:30,text:'AA',fontSize:100};
  const path=await outlineText(text,file);assert.deepEqual(path.contours.map(c=>c.nodes),[
    [{x:10,y:30},{x:30,y:30},{x:20,y:10}], [{x:40,y:30},{x:60,y:30},{x:50,y:10}]]);
  await assert.rejects(outlineText({...text,text:'B'},file));await assert.rejects(outlineText(text,new Blob(['bad font'])));
});

test('sunlight follows local solar time rather than frame count',()=>{
  const date=new Date(2026,2,20,12);const day=sunPosition(date,0,0,12),night=sunPosition(date,0,0,0);
  assert.ok(day.day>.98&&day.night===0&&night.night>.98);
  assert.ok(sunPosition(date,0,0,9).sun[0]>0 && sunPosition(date,0,0,15).sun[0]<0);
});
test('a diagonal produces two paintable regions; bending and splitting preserve a cubic',()=>{
  const nodes=[['a',0,0],['b',10,0],['c',10,10],['d',0,10]].map(([id,x,y])=>({id,x,y}));
  const net={type:'network',nodes,edges:['ab','bc','cd','da','ac'].map(id=>({id,a:id[0],b:id[1]})),faces:[]};
  assert.equal(networkFaces(net).length,2);bendEdge(net,'ac',.5,{x:4,y:6});const p=edgePoint(net,'ac',.5);
  assert.ok(Math.hypot(p.x-4,p.y-6)<1e-8);const id=splitEdge(net,'ac',.5);
  assert.ok(net.nodes.some(n=>n.id===id));assert.equal(networkFaces(net).length,2);
});
test('non-destructive Boolean areas agree with four truth tables',()=>{
  const shapes=[0,5].map(x=>({type:'rect',x,y:0,width:10,height:10}));const before=JSON.stringify(shapes);
  for(const [op,answers] of Object.entries({union:[true,true,true],intersect:[false,true,false],subtract:[true,false,false],exclude:[true,false,true]})) {
    const c=booleanContours(op,shapes);assert.deepEqual([2,7,12].map(x=>hasPoint(c,{x,y:3})),answers);
  }assert.equal(JSON.stringify(shapes),before);
});
test('undo/redo 220 edits and query a 5000-object spatial index',()=>{
  const orig=blank();const h=new History(orig);for(let i=0;i<220;i++)h.commit({...h.doc,name:`n${i}`},'rename');
  for(let i=0;i<220;i++)assert.ok(h.undo());assert.equal(h.doc,orig);for(let i=0;i<220;i++)assert.ok(h.redo());
  const items=Array.from({length:5000},(_,i)=>{const x=(i%100)*40,y=Math.floor(i/100)*40;return {order:i,b:{x,y,X:x+20,Y:y+20}}});
  const index=new SpatialIndex(items);for(let i=0;i<items.length;i+=17)assert.deepEqual(index.query(items[i].b),[items[i]]);
});

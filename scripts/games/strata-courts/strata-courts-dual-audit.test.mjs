import assert from 'node:assert/strict';
import test from 'node:test';
import {auditCorners,waterFootprint,waterJoin} from '../../../docs/games/strata-courts/dual-audit.js';
import {STATES} from '../../../docs/games/strata-courts/world-native-rules.js';
import {cellIndex} from '../../../docs/games/strata-courts/world-native-grid.js';
const decode=w=>STATES[w],air=STATES[0],blank=()=>new Uint16Array(512);
test('isolated water and cropped pages differ; a bank or a dry vault has no shared water edge',()=>{
  const center=Array(512).fill(air),halo=[],pool=STATES.find(s=>s.wetMask&&s.faces.slice(0,4).every(f=>f===6)),bank=STATES.find(s=>s.wetMask&&s.faces[3]===22),neck=STATES.find(s=>s.section==='cistern_vault');
  assert.ok(waterFootprint(pool));assert.equal(waterFootprint(neck),null);assert.equal(waterJoin(pool,bank,1),false);
  center[cellIndex(7,3,3)]=pool;let report=auditCorners(center,halo,decode);assert.equal(report.boundary.waterNeighbours.unverified,1);
  halo[14]=blank();report=auditCorners(center,halo,decode);assert.equal(report.local.waterNeighbours.mismatches,1);
  halo[14][cellIndex(0,3,3)]=bank.id;assert.equal(auditCorners(center,halo,decode).boundary.waterSeams.mismatches,1);
  halo[14][cellIndex(0,3,3)]=pool.id;report=auditCorners(center,halo,decode);assert.equal(report.boundary.waterNeighbours.mismatches,0);assert.equal(report.boundary.waterSeams.checked,1);
});
test('each resident face is audited once and gravity is counted separately',()=>{
 const center=Array(512).fill(air),halo=Array.from({length:27},blank);let r=auditCorners(center,halo,decode);
 assert.equal(r.local.faces.checked,3*7*8*8);assert.equal(r.boundary.faces.checked,384);assert.equal(r.local.gravity.mismatches,0);
 const block=STATES.find(s=>s.role==='solid');center[cellIndex(3,3,3)]=block;r=auditCorners(center,halo,decode);assert.equal(r.local.gravity.mismatches,1);
});
test('unloaded pages are unverified, never completed from diagonal neighbours',()=>{
 const halo=[];halo[26]=blank();const r=auditCorners(Array(512).fill(air),halo,decode);assert.equal(r.boundary.faces.checked,0);assert.equal(r.boundary.faces.unverified,384);
});
test('an actual flight is checked with its opposite direction across an upper page',()=>{
 const center=Array(512).fill(air),halo=[];halo[22]=blank();const s=STATES.find(s=>s.role==='stair_in_lo'&&s.dir===2);center[cellIndex(3,7,3)]=s;
 assert.equal(auditCorners(center,halo,decode).boundary.stairPairs.mismatches,1);halo[22][cellIndex(3,0,3)]=STATES.find(t=>t.role==='stair_head_lo'&&t.dir===2&&!(t.loadFoot&~s.contactTop)).id;assert.equal(auditCorners(center,halo,decode).boundary.stairPairs.mismatches,0);
});

test('bridge and roof audits follow the chain to a bearing seat, not just its first identical span',()=>{
 const center=Array(512).fill(air),halo=[],bridge=STATES.find(s=>s.section==='bridge'&&s.faces[1]===8),portal=STATES.find(s=>s.faces[3]===9),west=STATES.find(s=>s.faces[1]===9);
 for(let x=2;x<=7;x++)center[cellIndex(x,3,3)]=bridge;center[cellIndex(1,3,3)]=west;
 assert.ok(auditCorners(center,halo,decode).boundary.bridgeAnchors.unverified>0);
 halo[14]=blank();halo[14][cellIndex(0,3,3)]=portal.id;let audit=auditCorners(center,halo,decode);
 assert.equal(audit.boundary.bridgeAnchors.mismatches,0);assert.ok(audit.boundary.bridgeAnchors.checked>=6);
 halo[14][cellIndex(0,3,3)]=air.id;assert.ok(auditCorners(center,halo,decode).boundary.bridgeAnchors.mismatches>=6);
 const span=STATES.find(s=>s.roofSpan===10);center[cellIndex(4,4,4)]=span;
 assert.equal(auditCorners(center,halo,decode).local.roofSeats.mismatches,2);
});
test('an unguarded dry lane beside a floorless upper opening is a ledge mismatch',()=>{
 const center=Array(512).fill(air),halo=[],low=STATES.find(s=>s.role==='corridor'&&s.ports===15),upper=STATES.find(s=>!s.floorMask&&s.faces[3]===26);
 center[cellIndex(4,3,4)]=low;center[cellIndex(5,3,4)]=upper;
 assert.ok(auditCorners(center,halo,decode).local.ledgeGuards.mismatches>0);
});

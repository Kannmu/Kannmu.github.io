import assert from 'node:assert/strict';
import test from 'node:test';
import {auditCorners} from '../../../docs/games/strata-courts/dual-audit.js';
import {STATES} from '../../../docs/games/strata-courts/world-native-rules.js';
import {cellIndex} from '../../../docs/games/strata-courts/world-native-grid.js';
const decode=w=>STATES[w],air=STATES[0],blank=()=>new Uint16Array(512);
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
 assert.equal(auditCorners(center,halo,decode).boundary.stairPairs.mismatches,1);halo[22][cellIndex(3,0,3)]=STATES.find(t=>t.role==='stair_in_hi'&&t.dir===2).id;assert.equal(auditCorners(center,halo,decode).boundary.stairPairs.mismatches,0);
});

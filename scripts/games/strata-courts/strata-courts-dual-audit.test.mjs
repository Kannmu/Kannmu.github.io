import assert from 'node:assert/strict';
import test from 'node:test';
import { auditCorners } from '../../../docs/games/strata-courts/dual-audit.js';
import { cellIndex } from '../../../docs/games/strata-courts/world-native-grid.js';

// Store an asymmetric two-bit checker on *vertices*, then sample its incident
// cells independently. This catches accidental comparisons of mirrored faces.
const vertex=(x,y,z)=>((x*y+z*y+2*x+3*z)^y)&3;
const states=Array.from({length:65536},(_,key)=>({corners:Array.from({length:8},(_,q)=>key>>(2*q)&3)}));
function page(cx,cy,cz){
  return Uint16Array.from({length:512},(_,i)=>{
    let word=0;
    for(let q=0;q<8;q++)word|=vertex(8*cx+(i&7)+(q&1),8*cy+(i>>6)+(q>>2),8*cz+(i>>3&7)+(q>>1&1))<<(2*q);
    return word;
  });
}
const center=Array.from(page(0,0,0),w=>states[w]);
test('all pairs meeting on a face, edge or point agree, each resident pair counted once',()=>{
  const halo=Array.from({length:27},(_,i)=>page(i%3-1,Math.floor(i/9)-1,Math.floor(i/3)%3-1));
  const result=auditCorners(center,halo,w=>states[w]);
  for(const [name,count] of [['faces',3*7*8*8],['edges',6*7*7*8],['vertices',4*7**3]]) {
    assert.deepEqual(result.local[name],{mismatches:0,invalid:0,unverified:0,checked:count});
    assert.equal(result.boundary[name].mismatches,0);
    assert.equal(result.boundary[name].unverified,0);
  }
});
test('a diagonally resident page is audited even with all face neighbors missing',()=>{
  const halo=[];halo[26]=page(1,1,1);halo[26][cellIndex(0,0,0)]^=1;
  const {boundary}=auditCorners(center,halo,w=>states[w]);
  assert.equal(boundary.faces.unverified,384);
  assert.equal(boundary.faces.checked,0);
  assert.equal(boundary.edges.checked,0);
  assert.equal(boundary.vertices.checked,1);
  assert.equal(boundary.vertices.mismatches,1);
});
test('an edge across two district axes is checked for both shared endpoints',()=>{
  const halo=[];halo[17]=page(1,0,1);halo[17][cellIndex(0,4,0)]^=1<<8;
  const {boundary}=auditCorners(center,halo,w=>states[w]);
  assert.equal(boundary.edges.checked,8);
  assert.equal(boundary.edges.mismatches,1);
});

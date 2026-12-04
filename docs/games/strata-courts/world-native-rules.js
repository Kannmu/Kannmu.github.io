import {KIT_MODULES,describe,transformSignature,transformDir,transformPorts,FACE_CORNERS} from './kit-catalog.js';
import {OPPOSITE} from './world-native-grid.js';
export const STATES=[];
const lookup=new Uint16Array(KIT_MODULES.length*8),intern=new Map();
for(const a of KIT_MODULES)for(let mirror=0;mirror<2;mirror++)for(let turn=0;turn<4;turn++){
  const sig=transformSignature(a.signature,turn,mirror),dir=transformDir(0,turn,mirror),s=describe(sig,a.role,dir);
  s.anchorMask=transformPorts(a.anchorMask,turn,mirror);
  const key=sig+':'+s.role+':'+s.anchorMask+':'+s.faces.join('/');let id=intern.get(key);
  if(id===undefined){id=STATES.length;intern.set(key,id);STATES.push({...s,id,variants:[]});}
  STATES[id].variants.push({id:a.id,turn,mirror});lookup[8*a.id+turn+4*mirror]=id;
}
export const stateForAsset=(id,turn=0,mirror=0)=>lookup[8*id+turn+4*(+mirror)];
export const WORDS=Math.ceil(STATES.length/32),bitset=()=>new Uint32Array(WORDS);
export const hasBit=(bits,i)=>Boolean(bits[i>>>5]&(1<<(i&31)));
export const ALL=bitset().fill(0xffffffff);if(STATES.length%32)ALL[WORDS-1]=(2**(STATES.length%32)-1)>>>0;
// At a separator with an unresolved upper storey, only a throat with
// intrinsic headroom can issue an upward demand. A full inner volume can
// propagate the ordinary dry flight against its actual landing instead.
export const OPEN_CEILING=ALL.slice();for(const s of STATES)if(s.role==='stair'&&s.faceCorners[4]===85)OPEN_CEILING[s.id>>>5]&=~(1<<(s.id&31));
// Only a loaded transfer beam needs side bearings. An unloaded air or light
// shaft can continue in any direction, without an artificial courtyard width.
const rows=STATES.map(s=>s.faces.map((f,d)=>{let run=0;if(d<4){const dx=d&1?1:2;for(let i=0;i<4;i++){const q=FACE_CORNERS[d][i],a=s.corners[q],b=s.corners[q^dx];if((a===0||a===3)&&(b===0||b===3))run|=1<<i;}}return {sig:f&255,form:f>>>8,run,seat:!!s.loadFoot,anchor:!!(s.anchorMask&(1<<d)),vault:s.role==='vault'};}));
function accepts(a,b,d){
  if(a.sig!==b.sig)return false;
  if(d>=4)return a.form===b.form;
  return (!a.anchor||b.seat)&&(!b.anchor||a.seat)&&(!a.vault||!b.vault||a.form===b.form);
}
const compiled=[new Uint32Array(WORDS)], rowKey=new Map();
function rowId(bits){const key=bits.join(',');let id=rowKey.get(key);if(id===undefined){id=compiled.length;rowKey.set(key,id);compiled.push(bits);}return id;}
const ids=STATES.map(()=>new Uint16Array(10)),seen=new Map();
const directions=[0,1,2,3,4,5,0,1,2,3];
export const ARC_ROWS=STATES.map((s,i)=>directions.map((d,k)=>{
  const a=rows[i][d],strict=k>=6,key=[k,a.sig,a.form,+a.seat,+a.anchor,+a.vault,strict?a.run:0].join('/');let id=seen.get(key);
  if(id===undefined){const bits=bitset();for(let j=0;j<rows.length;j++){const b=rows[j][OPPOSITE[d]];if(accepts(a,b,d)&&(!strict||!(a.run&b.run)))bits[j>>>5]|=1<<(j&31);}id=rowId(bits);seen.set(key,id);}
  ids[i][k]=id;return compiled[id];
}));
export const COMPAT=ARC_ROWS.map(r=>r.slice(0,6));
export const fits=(a,b,d)=>hasBit(COMPAT[a][d],b);
// Collapse equal interface rows *before* projecting each input byte. The
// lookup gives the canonical representatives of that subset; only their
// compact rows need OR'ing, even when many variants expose an identical face.
export const BYTE_ROWS=directions.map((_,d)=>Array.from({length:Math.ceil(STATES.length/8)},(_,g)=>{
  const row=Uint16Array.from({length:8},(_,k)=>ids[g*8+k]?.[d]??0),rep=Array.from(row,(v,k)=>1<<row.indexOf(v));
  const lut=new Uint8Array(256);for(let n=1;n<256;n++){const l=n&-n;lut[n]=lut[n^l]|rep[31-Math.clz32(l)];}return {row,lut};
}));
export const SPARSE_ROWS=compiled.map(a=>{const out=[];for(let i=0;i<WORDS;i++)if(a[i])out.push(i,a[i]);return Uint32Array.from(out);});
export const RULE_STATS={states:STATES.length,words:WORDS,profiles:seen.size,unionRows:compiled.length,byteTableBytes:directions.length*Math.ceil(STATES.length/8)*272+compiled.length*WORDS*4+SPARSE_ROWS.reduce((n,x)=>n+x.byteLength,0)};
seen.clear();rowKey.clear();

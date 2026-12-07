import {KIT_MODULES,orient,flipH,flipV,isCoupled} from './kit-catalog.js';
import {OPPOSITE} from './world-native-grid.js';
export const STATES=[];
const lookup=new Uint16Array(KIT_MODULES.length*8),intern=new Map();
for(const a of KIT_MODULES)for(let mirror=0;mirror<2;mirror++)for(let turn=0;turn<4;turn++){
  const s=orient(a,turn,mirror),key=[s.name,...s.faces,s.floorMask,s.wetMask,s.walkPorts].join(':' );let id=intern.get(key);
  if(id===undefined){id=STATES.length;intern.set(key,id);STATES.push({...s,id,variants:[]});}
  STATES[id].variants.push({id:a.id,turn,mirror});lookup[8*a.id+turn+4*mirror]=id;
}
export const stateForAsset=(id,turn=0,mirror=0)=>lookup[8*id+turn+4*(+mirror)];
export const WORDS=Math.ceil(STATES.length/32),bitset=()=>new Uint32Array(WORDS);
export const hasBit=(bits,i)=>Boolean(bits[i>>>5]&(1<<(i&31)));
export const ALL=bitset().fill(0xffffffff);if(STATES.length%32)ALL[WORDS-1]=(2**(STATES.length%32)-1)>>>0;
const directions=[0,1,2,3,4,5];
export const SAFE_OUTWARD_MASK=directions.map(d=>{const bits=ALL.slice();for(const s of STATES)if(isCoupled(s.faces[d]))bits[s.id>>>5]&=~(1<<(s.id&31));return bits;});
const base=[[3,4],[1,4,5,6],[2,5,6],[0,3,4],[0,1,3,4,5,6],[1,2,4,5,6],[1,2,4,5,6]];
export function faceFits(a,b,d){if(d>=4)return a===flipV(b);if(a===8||b===8)return a===8&&(b===8||b===9)||b===8&&a===9;
  if(a>=8||b>=8)return a>=10&&a===flipH(b);return base[a].includes(b);}
export const accepts=(a,b,d)=>faceFits(a.faces[d],b.faces[OPPOSITE[d]],d);
const domains=new Array(3072);
export const domainFor=(v,air,solid,sky)=>domains[(((v*16+air)*16+solid)*2)+Number(sky)];
for(let v=0;v<6;v++)for(let air=0;air<16;air++)for(let solid=0;solid<16;solid++)if(!(air&solid))for(let sky=0;sky<2;sky++){
  const bits=bitset();for(const s of STATES){if(s.volume!==v||s.requiresSky&&!sky||v>=2&&s.airMask!==air)continue;
    if(v===2&&s.faces.slice(0,4).some((f,d)=>(solid&1<<d)&&f!==1))continue;
    if(v===3&&s.role==='platform_paved'&&!(s.airMask&air))continue;
    if(v===0&&s.faces.slice(0,4).some((f,d)=>f===8&&(solid&1<<d)||f===12&&((solid|air)&1<<d)))continue;
    bits[s.id>>>5]|=1<<(s.id&31);
  }domains[((v*16+air)*16+solid)*2+sky]=bits;
}
const compiled=[bitset()],rowKey=new Map(),seen=new Map(),ids=STATES.map(()=>new Uint16Array(6));
function rowId(bits){const key=bits.join(',');let id=rowKey.get(key);if(id===undefined){id=compiled.length;rowKey.set(key,id);compiled.push(bits);}return id;}
export const ARC_ROWS=STATES.map((s,i)=>directions.map(d=>{
  const key=d+':'+s.faces[d];let id=seen.get(key);
  if(id===undefined){const bits=bitset();for(const b of STATES)if(accepts(s,b,d))bits[b.id>>>5]|=1<<(b.id&31);id=rowId(bits);seen.set(key,id);}
  ids[i][d]=id;return compiled[id];
}));
export const COMPAT=ARC_ROWS,fits=(a,b,d)=>hasBit(COMPAT[a][d],b);
export const BYTE_ROWS=directions.map(d=>Array.from({length:Math.ceil(STATES.length/8)},(_,g)=>{
  const row=Uint16Array.from({length:8},(_,k)=>ids[g*8+k]?.[d]??0),rep=Array.from(row,(v,k)=>1<<row.indexOf(v));
  const lut=new Uint8Array(256);for(let n=1;n<256;n++){const l=n&-n;lut[n]=lut[n^l]|rep[31-Math.clz32(l)];}return {row,lut};
}));
export const SPARSE_ROWS=compiled.map(a=>{const out=[];for(let i=0;i<WORDS;i++)if(a[i])out.push(i,a[i]);return Uint32Array.from(out);});
export const RULE_STATS={states:STATES.length,words:WORDS,profiles:seen.size,unionRows:compiled.length,byteTableBytes:directions.length*Math.ceil(STATES.length/8)*272+compiled.length*WORDS*4+SPARSE_ROWS.reduce((n,x)=>n+x.byteLength,0)};
seen.clear();rowKey.clear();

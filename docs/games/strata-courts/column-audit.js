import { KIT_MODULES } from './kit-catalog.js';
import { modules, ops, primitives, recipeXZ, inverseWord, COLUMN_CAP, PIER_RADIUS, FILLET, CAPITAL_HEIGHT, BASE_HEIGHT, SHAPE } from './sdf-kit.js';
import { SIZE, TILE, cellBase, cellIndex, coord, tileId, tileTurn, tileMirror, tileMicro } from './world-native-grid.js';

const exact=p=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<Number.MAX_SAFE_INTEGER/(2*TILE));
const recipes=KIT_MODULES.map(({id})=>Array.from(ops.subarray(modules[id*4],modules[id*4]+modules[id*4+1])).filter(op=>primitives[op*8+3]===SHAPE.MONOLITH_PIER));
const at=(land,c)=>land.chunks.get(coord(c[0],c[2],c[1]));
function columnShape(op,word,cell){
  const n=op*8,cy=primitives[n+1],half=primitives[n+5];
  const [x,z]=recipeXZ(primitives[n],primitives[n+2],inverseWord(word));
  const center=[cellBase(cell[0])+x,cellBase(cell[1])+cy,cellBase(cell[2])+z];
  const ends=primitives[n+7],plinth=Boolean(ends&1),capital=Boolean(ends&2);
  return {op,owner:[...cell],center,base:center[1]-half,top:center[1]+half,radius:PIER_RADIUS,
    plinthHalfWidth:plinth?COLUMN_CAP:0,plinthHeight:plinth?BASE_HEIGHT:0,capitalHeight:capital?CAPITAL_HEIGHT:0,
    capitalRadius:capital?Math.sqrt(PIER_RADIUS**2+2*PIER_RADIUS*.55*.19):PIER_RADIUS,fillet:capital?FILLET:0};
}
// All profile dimensions come from the shape actually uploaded. A signed
// owner cell is enough to inspect it: there is no four-page assembly to infer.
export function auditColumn(land,cell){
  if(!exact(cell))throw new RangeError('Expected an exact dual cell [gx,gy,gz]');
  const chunk=cell.map(n=>Math.floor(n/SIZE)),p=at(land,chunk),local=cell.map(n=>n&7);
  const word=p?.tiles[cellIndex(...local)]??null,id=word==null?-1:tileId(word);
  const a=KIT_MODULES[id],valid=word===0||word!==null&&word>0&&id>0&&!!a;
  const columns=!valid?[]:recipes[id].map(op=>columnShape(op,word,cell));
  return {cell:[...cell],vertex:[...cell],world:cell.map(n=>n*TILE),chunk,packedWord:word,
    asset:!a||!word?null:{id,name:a.name,role:a.role,turn:tileTurn(word),mirror:tileMirror(word),micro:tileMicro(word)},
    coverage:valid?'verified':'unknown',status:!valid?'unverified':columns.length?'complete':'no-column',
    residency:!p?'missing':p.detail?'detail':p.skyline?'skyline':'outline',columns};
}
export function nearbyColumns(land,cell,{vertex,position,limit=8}={}){
  const selected=exact(vertex)?auditColumn(land,vertex):null;
  if(!exact(cell))return {selected,nearby:[]};
  const point=Array.isArray(position)&&position.length===3&&position.every(Number.isFinite)?position:cell.map(n=>n*TILE);
  const list=[];
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
    const r=auditColumn(land,[cell[0]+dx,cell[1],cell[2]+dz]);if(!r.columns.length)continue;
    const d=Math.min(...r.columns.map(c=>Math.hypot(c.center[0]-point[0],c.center[2]-point[2])));
    list.push({r,d});
  }
  list.sort((a,b)=>a.d-b.d);return {selected:selected??list[0]?.r??null,nearby:list.slice(0,Math.max(0,Math.min(limit,16))).map(e=>e.r)};
}
export function scanColumns(land,district,{limit=8}={}){
  const c=Array.isArray(district)?district:[district.cx,district.cy??0,district.cz],p=at(land,c);
  const byStatus={complete:0,unverified:0,'no-column':0},result={district:[...c],status:p?'resident':'missing',total:0,byStatus,examples:[]};
  if(!p)return result;
  for(let j=0;j<p.tiles.length;j++){
    const w=p.tiles[j];if(!w||!recipes[tileId(w)]?.length)continue;
    const cell=[c[0]*SIZE+(j&7),c[1]*SIZE+(j>>6),c[2]*SIZE+((j>>3)&7)],r=auditColumn(land,cell);
    result.total+=r.columns.length;byStatus.complete+=r.columns.length;
    if(result.examples.length<Math.min(24,limit))result.examples.push(r);
  }
  return result;
}

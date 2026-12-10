import test from 'node:test';
import assert from 'node:assert/strict';
import { auditColumn,nearbyColumns,scanColumns } from '../../../public/games/strata-courts/column-audit.js';
import { KIT_MODULES } from '../../../public/games/strata-courts/kit-catalog.js';
import { primitiveDistance,recipeXZ,primitives,modules,ops } from '../../../public/games/strata-courts/sdf-kit.js';
import { cellBase,cellIndex,coord,packTile,SIZE } from '../../../public/games/strata-courts/world-native-grid.js';
const asset=KIT_MODULES.find(a=>a.role==='cistern_pier_base'),cap=KIT_MODULES.find(a=>a.role==='cistern_pier_cap');
function page(cell,word){const c=cell.map(n=>Math.floor(n/SIZE)),tiles=new Uint16Array(512);tiles[cellIndex(...cell.map(n=>n&7))]=word;
  return {chunks:new Map([[coord(c[0],c[2],c[1]),{cx:c[0],cy:c[1],cz:c[2],tiles,detail:true}]])};}
test('only sparse bearing recipes own a pier; the complete D4 word carries a single centre through the stack',()=>{
  const cell=[-8,-1,8];let featured=0;
  for(const a of KIT_MODULES){const opsFor=ops.subarray(modules[a.id*4],modules[a.id*4]+modules[a.id*4+1]);assert.equal([...opsFor].filter(n=>primitives[n*8+3]===3).length,a.pier?1:0);featured+=Number(a.pier);}
  assert.ok(featured>0&&featured<KIT_MODULES.length/10);
  for(let turn=0;turn<4;turn++)for(let mirror=0;mirror<2;mirror++){
    const w=packTile(asset.id,turn,3,mirror),land=page(cell,w),report=auditColumn(land,cell),[c]=report.columns;
    assert.equal(report.status,'complete');assert.equal(report.coverage,'verified');assert.deepEqual(report.world,[-32,-4,32]);assert.equal(report.columns.length,1);
    assert.equal(c.radius,.42);assert.equal(c.plinthHalfWidth,.58);assert.equal(c.capitalHeight,0);assert.equal(c.top,cellBase(-1)+4);
    const upper=[cell[0],cell[1]+1,cell[2]],top=auditColumn(page(upper,packTile(cap.id,turn,3,mirror)),upper).columns[0];
    assert.equal(c.center[0],top.center[0]);assert.equal(c.center[2],top.center[2]);assert.equal(c.top,top.base);assert.equal(top.plinthHeight,0);
    assert.equal(top.capitalHeight,.26);assert.ok(top.capitalRadius>.5);
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,probe=r=>{const [x,z]=recipeXZ(c.center[0]-cellBase(cell[0])+Math.cos(a)*r,c.center[2]-cellBase(cell[2])+Math.sin(a)*r,w);
        return primitiveDistance(c.op,x,1,z);};assert.ok(probe(.419)<0&&probe(.421)>0);
    }
    assert.deepEqual(nearbyColumns(land,cell,{vertex:cell}).selected,report);assert.equal(scanColumns(land,report.chunk).total,1);assert.equal(land.chunks.size,1);
  }
});
test('empty, invalid and unstreamed owners never borrow profiles from a neighboring ring slot',()=>{
  const cell=[0,0,0];assert.equal(auditColumn(page(cell,0),cell).status,'no-column');for(const w of [1,1023])assert.equal(auditColumn(page(cell,w),cell).status,'unverified');
  const land=page(cell,packTile(asset.id));const missing=auditColumn(land,[-1,0,0]);assert.equal(missing.packedWord,null);assert.equal(missing.status,'unverified');
  assert.deepEqual(missing.columns,[]);assert.throws(()=>auditColumn(land,[.5,0,0]),RangeError);
});

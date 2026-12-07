import test from 'node:test';
import assert from 'node:assert/strict';
import { auditColumn, nearbyColumns, scanColumns } from '../../../docs/games/strata-courts/column-audit.js';
import { KIT_MODULES,KIT_DECK } from '../../../docs/games/strata-courts/kit-catalog.js';
import { distance,modules,primitives,ops } from '../../../docs/games/strata-courts/sdf-kit.js';
import { cellBase, cellIndex, coord, packTile, SIZE } from '../../../docs/games/strata-courts/world-native-grid.js';
const asset=KIT_MODULES.find(a=>a.floorMask===15&&!a.wetMask&&Array.from(ops.slice(modules[a.id*4],modules[a.id*4]+modules[a.id*4+1])).some(op=>primitives[op*8+3]===3));
function page(cell,word){const c=cell.map(n=>Math.floor(n/SIZE)),tiles=new Uint16Array(512);tiles[cellIndex(...cell.map(n=>n&7))]=word;
  return {chunks:new Map([[coord(c[0],c[2],c[1]),{cx:c[0],cy:c[1],cz:c[2],tiles,detail:true}]])};}
test('one signed owner reports each complete shaft without touching any adjacent district',()=>{
  const cell=[-8,-1,8];
  for(let turn=0;turn<4;turn++)for(let mirror=0;mirror<2;mirror++){
    const w=packTile(asset.id,turn,3,mirror),land=page(cell,w),report=auditColumn(land,cell);
    assert.equal(report.status,'complete');assert.equal(report.coverage,'verified');assert.deepEqual(report.world,[-32,-4,32]);
    assert.equal(report.columns.length,1);assert.deepEqual(report.asset.turn,turn);assert.equal(report.asset.mirror,mirror);
    for(const c of report.columns){assert.deepEqual(c.owner,cell);assert.ok(Math.abs(c.radius-.218)<1e-6);assert.ok(Math.abs(c.base+6-KIT_DECK)<1e-5&&Math.abs(c.top+6-3.78)<1e-5);
      const x=c.center[0]-cellBase(cell[0]),z=c.center[2]-cellBase(cell[2]);
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8,probe=r=>distance(w,x+Math.cos(a)*r,1,z+Math.sin(a)*r);
        assert.ok(probe(c.radius-.003)<0&&probe(c.radius+.003)>0);
      }
    }
    const sampled=nearbyColumns(land,cell,{vertex:cell});assert.deepEqual(sampled.selected,report);
    const scan=scanColumns(land,report.chunk);assert.equal(scan.total,1);assert.equal(scan.byStatus.complete,1);
    assert.equal(land.chunks.size,1);
  }
});
test('empty, invalid and unstreamed owners never borrow profiles from a neighboring ring slot',()=>{
  const cell=[0,0,0];assert.equal(auditColumn(page(cell,0),cell).status,'no-column');
  for(const w of [1,1023])assert.equal(auditColumn(page(cell,w),cell).status,'unverified');
  const land=page(cell,packTile(asset.id));const missing=auditColumn(land,[-1,0,0]);
  assert.equal(missing.packedWord,null);assert.equal(missing.status,'unverified');assert.deepEqual(missing.columns,[]);
  assert.throws(()=>auditColumn(land,[.5,0,0]),RangeError);
});

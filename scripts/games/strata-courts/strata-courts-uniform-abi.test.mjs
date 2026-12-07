import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {specializeShapeRows} from '../../../docs/games/strata-courts/sdf-gpu.js';
import {primitives} from '../../../docs/games/strata-courts/sdf-kit.js';

test('renderer specializes only the exact immutable two-vec4 shape ABI; fixtures keep storage',async()=>{
  const scene=await readFile(new URL('../../../docs/games/strata-courts/sdf-scene.wgsl',import.meta.url),'utf8');
  const bytes=primitives.byteLength, rows=bytes/32;assert.ok(bytes<=16384,'Strata immutable table fits the conservative limits tier');
  const specialized=specializeShapeRows(scene,bytes,16384);
  assert.ok(scene.includes('var<storage,read> shapes:array<Shape>;'));
  assert.ok(specialized.includes(`var<uniform> shapes:array<Shape,${rows}>;`));
  // Production WGSL compression changes private symbols and removes layout whitespace.
  const packed='struct BA{c:vec4f,h:vec4f}@group(0)@binding(2)var<storage,read> AC:array<BA>;';
  assert.ok(specializeShapeRows(packed,bytes,16384).endsWith(`var<uniform> AC:array<BA,${rows}>;`));
  for(const sample of [packed+packed,packed.replace('binding(2)','binding(3)'),packed.replace('h:vec4f','h:vec3f'),packed.replace('read>','read_write>')]){
    assert.equal(specializeShapeRows(sample,bytes,16384),sample);
  }
  assert.equal(specializeShapeRows(packed,bytes,bytes-1),packed);
  for(const n of [0,31,NaN])assert.equal(specializeShapeRows(packed,n,65536),packed);
});

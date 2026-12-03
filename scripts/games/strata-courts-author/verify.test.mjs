import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { DoubleSide, Ray, Triangle, Vector3 } from 'three';
import { decodeKitAtlas, combineKitAtlases, unpackKitMeshes } from '../../../docs/games/strata-courts/kit-assets.js';
import { kitNavigation, stairTreads, turnPoint, LANDING_END } from '../../../docs/games/strata-courts/kit-navigation.js';
import { geometryQueries } from './field.mjs';

const read=name=>readFile(new URL(`../../../docs/games/strata-courts/assets/architecture.${name}`,import.meta.url));
const view=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),file=await read('fkm'),h=new Uint32Array(view(file.subarray(0,20)));
const preview=decodeKitAtlas(view(gunzipSync(file.subarray(20,20+h[2])))),detail=decodeKitAtlas(view(gunzipSync(file.subarray(20+h[2],20+h[2]+h[3]))));
const atlas=combineKitAtlases(preview,detail),{modules}=unpackKitMeshes(atlas),field=gunzipSync(await read('fks'));
const values=new Int8Array(view(field)),distance=(id,x,y,z)=>values[32768*id+x+32*(y+32*z)]*(2/127);
const vec=(x,y,z)=>new Vector3(x,y,z);
const ray=(bvh,origin,dir,far=Infinity)=>bvh.raycastFirst(new Ray(origin,dir),DoubleSide,0,far);

test('preview uploads the identical LOD2 drawn by the full atlas for every module',async()=>{
  const p=preview,f=atlas;
  for(const a of modules){
    const offset=12*a.id, slot=Array.from(p.lods.subarray(offset,offset+4));
    for(const level of [1,2])assert.deepEqual(Array.from(p.lods.subarray(offset+4*level,offset+4*level+4)),slot);
    const full=f.lods.subarray(offset+8,offset+12);
    assert.deepEqual(slot.slice(1),Array.from(full.subarray(1)));
    for(let page=0;page<slot[1]+slot[2];page++){
      const p0=(slot[0]+page)*2,f0=(full[0]+page)*2,n=p.pages[p0+1];
      assert.equal(n,f.pages[f0+1]);assert.ok(n>0&&n<=64*3&&n%3===0);
      for(let j=0;j<n;j++){
        const pv=p.indices[p.pages[p0]+j]*2,fv=f.indices[f.pages[f0]+j]*2;
        for(let k=0;k<2;k++)assert.equal(p.vertices[pv+k],f.vertices[fv+k]);
      }
    }
  }
});

test('meshlet boxes and geometric normal cones conservatively bound every packed triangle',()=>{
  const a=atlas;
  const u=vec(),v=vec(),w=vec();
  for(let i=0;i<a.pages.length/2;i++){
    const offset=a.pages[2*i],size=a.pages[2*i+1],b=8*i,c=4*i;
    assert.equal(a.pageBounds[b+3],size/3);
    for(let j=offset;j<offset+size;j+=3){
      const vertices=[u,v,w];
      for(let k=0;k<3;k++){
        const s=a.indices[j+k]*2,lo=a.vertices[s],hi=a.vertices[s+1],p=[lo&65535,lo>>>16,hi&65535].map(q=>Math.fround(q*4/65535));vertices[k].fromArray(p);
        for(let d=0;d<3;d++) assert.ok(p[d]>=a.pageBounds[b+d]&&p[d]<=a.pageBounds[b+4+d]);
      }
      const normal=v.sub(u).cross(w.sub(u)).normalize();
      assert.ok(normal.x*a.normalCones[c]+normal.y*a.normalCones[c+1]+normal.z*a.normalCones[c+2]>=a.normalCones[c+3]-1e-7);
    }
  }
});

test('terminal lookouts stop the player at the sill but leave the sight line open',()=>{
  for(const a of modules.filter(m=>m.lookout))for(const g of a.lods){
    const tree=geometryQueries(g);
    assert.ok(ray(tree,vec(2.011,.39,3.55),vec(0,0,1),.5));
    assert.ok(!ray(tree,vec(2.011,1.90,3.55),vec(0,0,1),.5));
  }
});

// A watertight oriented solid has one forward and one reverse half-edge per welded edge.
test('all published LODs are closed, oriented, indexed and confined to their 4 m cell',()=>{
  assert.ok(modules.length>=80&&modules.length<=150);
  assert.equal(modules[0].role,'air');
  for(const a of modules.slice(1)) for(const [l,g] of a.lods.entries()) {
    const name=`${a.name} LOD${l}`, vertices=new Map(),edges=new Map(), representative=[];
    for(let i=0;i<g.material.length;i++){
      const p=Array.from(g.position.subarray(3*i,3*i+3));
      assert.ok(p.every(v=>Number.isFinite(v)&&v>=-1e-6&&v<=4.000001),`${name} outside cell: ${p}`);
      assert.ok([0,1,4].includes(g.material[i]));
      const key=p.join(',');if(!vertices.has(key))vertices.set(key,vertices.size);
      representative.push(vertices.get(key));
    }
    let volume=0;
    const p=[vec(),vec(),vec()],cross=vec();
    for(let i=0;i<g.index.length;i+=3){
      const ids=Array.from(g.index.subarray(i,i+3));
      ids.forEach((v,k)=>p[k].fromArray(g.position,3*v));
      const t=ids.map(v=>representative[v]);assert.ok(new Set(t).size===3,`${name} collapsed face ${i/3}`);
      volume+=p[0].dot(cross.crossVectors(p[1],p[2]))/6;
      for(let j=0;j<3;j++){
        const x=t[j],y=t[(j+1)%3], k=`${Math.min(x,y)},${Math.max(x,y)}`;
        let e=edges.get(k); if(!e)edges.set(k,e=[0,0]); e[+(x>y)]++;
      }
    }
    assert.ok(volume>.01,`${name} inverted volume ${volume}`);
    for(const [k,e] of edges)assert.deepEqual(e,[1,1],`${name} non-manifold edge ${k}: ${e}`);
  }
});

test('decorated gallery and terrace keep the complete deck top and underside at two triangles',()=>{
  for(const a of modules.filter(m=>m.role==='gallery'||m.role==='terrace'))for(const g of a.lods){
    const area=[0,0],count=[0,0];
    for(let i=0;i<g.index.length;i+=3){
      const p=Array.from(g.index.subarray(i,i+3),v=>vec().fromArray(g.position,3*v));
      const level=p.every(q=>q.y===0)?0:p.every(q=>Math.abs(q.y-.25)<.00004)?1:-1;
      if(level<0)continue;const normal=p[1].sub(p[0]).cross(p[2].sub(p[0]));if((level?1:-1)*normal.y<=0)continue;
      area[level]+=Math.abs(normal.y)*.5;count[level]++;
    }assert.deepEqual(count,[2,2],a.name);assert.deepEqual(area,[16,16],a.name);
  }
});

test('all advertised bearing and footing patches touch the published mesh in every LOD',()=>{
  for(const a of modules.slice(1)) for(const [l,g] of a.lods.entries()) {
    const tree=geometryQueries(g);
    for(let i=0;i<16;i++) for(const top of [true,false]) {
      if(!((top?a.contactTop:a.loadFoot) & 1<<i)) continue;
      const x=(i%4)+.5,z=(i>>2)+.5;
      const h=ray(tree,vec(x,top?4.05:-.05,z),vec(0,top?-1:1,0),.051);
      assert.ok(h,`${a.name}/${l}: no ${top?'top contact':'load foot'} at ${x},${z}`);
    }
  }
});

test('all declared walk ports have literal body clearance; inactive faces stop a walker',()=>{
  for(const a of modules.filter(m=>m.ports && !['stair','landing'].includes(m.role)&&!m.role.startsWith('flight-')))for(const [l,g] of a.lods.entries()){
    const bvh=geometryQueries(g);
    for(let d=0;d<4;d++){
      const open=Boolean(a.ports & 1<<d);
      for(const u of [1.73,2.01,2.27]){
        const [x,z]=turnPoint(u,-.04,d),[tx,tz]=turnPoint(u,1.98,d),dir=vec(tx-x,0,tz-z).normalize();
        for(const y of [.44,1.08,2.08]) {
          const hit=ray(bvh,vec(x,y,z),dir,1.99);
          if(open)assert.ok(!hit,`${a.name}/${l}: obstructed port ${d} at ${u},${y}`);
          else if(y===.44 && !['bridge','water'].includes(a.role))assert.ok(hit,`${a.name}/${l}: missing parapet/wall ${d}`);
        }
      }
    }
  }
});

test('every tread, landing return, and traversable deck matches its navigation surface',()=>{
  for(const a of modules.filter(a=>a.ports)){
    const tree=geometryQueries(a.lods[0]), query=kitNavigation(a.id), fs=query.floors;
    for(let i=0;i<fs.length;i+=7){
      const [x0,z0,x1,z1,y]=fs.subarray(i,i+5);
      const x=(x0+x1)/2+.002,z=(z0+z1)/2+.003;
      const receiver=new Ray(vec(x,y+.08,z),vec(0,-1,0));
      const hit=tree.raycast(receiver,DoubleSide,0,.12).filter(h=>a.lods[0].material[h.face.a]!==1).sort((a,b)=>a.distance-b.distance)[0];
      assert.ok(hit && Math.abs(hit.point.y-y)<.00004,`${a.name}: floor ${i/7} missing under ${x},${z} at ${y}`);
    }
    if(a.role==='stair'){
      const ts=stairTreads();assert.equal(fs.length/7,ts.length);
      assert.ok(ts.slice(1).every((t,i)=>t.y-ts[i].y<.31));
      for(const {z0,z1,y} of ts){
        const z=(z0+z1)/2;
        const bottom=ray(tree,vec(2,-.01,z),vec(0,1,0));
        assert.ok(bottom && Math.abs(bottom.point.y-Math.max(0,(4-z)/(4-LANDING_END)*3.75-.31))<.0001,`${a.name} discontinuous soffit ${z}: ${bottom?.point.y}`);
        assert.ok(!ray(tree,vec(2,y+.001,z),vec(0,1,0),1.81),`${a.name} blocked overhead at ${z}`);
      }
    }
    if(a.role==='landing')assert.ok(!ray(tree,vec(2,2,2),vec(0,-1,0),2),`${a.name} slab over stair void`);
  }
});

test('handed clerestories reflect the actual well and all 32 cubed field samples',()=>{
  const left=modules.find(a=>a.hand==='left'),right=modules.find(a=>a.hand==='right');
  assert.equal(left.ports,right.ports);
  for(const [l,g] of left.lods.entries()){
    const a=geometryQueries(g),b=geometryQueries(right.lods[l]);
    assert.ok(!ray(a,vec(1.43,3.31,1.37),vec(0,1,0),1));
    assert.ok(ray(b,vec(1.43,3.31,1.37),vec(0,1,0),1));
    assert.ok(!ray(b,vec(2.57,3.31,1.37),vec(0,1,0),1));
  }
  for(let z=0;z<32;z++)for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    assert.ok(Math.abs(distance(left.id,x,y,z)-distance(right.id,31-x,y,z))<=2/127);
  }
});

test('dome has a real intrados; enclosed and open stairwells have cut-through landings and solid rails',()=>{
  for(const g of modules.find(a=>a.role==='roof'&&a.style===3).lods){
    const tree=geometryQueries(g);
    const inner=ray(tree,vec(2.013,-.1,2.01),vec(0,1,0)),outer=ray(tree,vec(2.013,3,2.01),vec(0,-1,0));
    assert.ok(inner.point.y>1.92 && outer.point.y-inner.point.y>.16 && outer.point.y-inner.point.y<.26);
  }
  for(const a of modules.filter(m=>m.role==='landing'))for(const g of a.lods){
    const tree=geometryQueries(g);
    const ceiling=ray(tree,vec(2.011,1.2,2.03),vec(0,1,0));
    assert.equal(Boolean(ceiling),a.style%2===0);
    const side=ray(tree,vec(-.02,.52,1.83),vec(1,0,0),.34);
    assert.equal(Boolean(side),a.style%2===0);
    const guard=tree.raycast(new Ray(vec(.05,.62,.43),vec(1,0,0)),DoubleSide,0,1.2).map(h=>h.point.x).sort((a,b)=>a-b);
    assert.ok(guard.some((x,i)=>i>0&&x-guard[i-1]>.10&&x-guard[i-1]<.24));
  }
});

test('water branches have a continuous top surface and matching bank at every socket',()=>{
  for(const a of modules.filter(a=>a.role==='water')){
    const bvh=geometryQueries(a.lods[0]);
    for(let d=0;d<4;d++){
      const [x,z]=turnPoint(2.013,.003,d),h=ray(bvh,vec(x,2,z),vec(0,-1,0));
      assert.ok(h); const mat=a.lods[0].material[h.face.a];
      if(a.water & 1<<d){
        assert.equal(mat,1);assert.ok(Math.abs(h.point.y-.29)<4e-5);
        const hits=bvh.raycast(new Ray(vec(x,.28,z),vec(0,-1,0)),DoubleSide,0,.3);
        const bed=hits.filter(hit=>a.lods[0].material[hit.face.a]===0).sort((a,b)=>a.distance-b.distance)[0];
        assert.ok(bed&&Math.abs(bed.point.y-.04)<4e-5,`${a.name}: no optical bed under water socket ${d}`);
      }
      else {assert.equal(mat,0);assert.ok(Math.abs(h.point.y-.30)<4e-5);}
    }
  }
});

test('intersecting capital and roof beam sample as one solid rather than a parity cavity',()=>{
  const a=modules.find(a=>a.role==='court');
  // (.387,3.871,.387) is inside both the NW capital and the horizontal beam.
  assert.ok(distance(a.id,3,30,3)<-.06);
});

test('all signed-byte samples obey the saturated Lipschitz distance bound',()=>{
  for(const a of modules){
    const offset=a.id*32768;
    for(let i=0;i<32768;i++){
      const v=values[offset+i];assert.ok(Number.isFinite(v));
      if(!a.id){assert.equal(v,127);continue;}
      if((i&31)!==0)assert.ok(Math.abs(v-values[offset+i-1])<=9,`${a.name}: x discontinuity ${i}`);
      if(((i>>5)&31)!==0)assert.ok(Math.abs(v-values[offset+i-32])<=9,`${a.name}: y discontinuity ${i}`);
      if(i>=1024)assert.ok(Math.abs(v-values[offset+i-1024])<=9,`${a.name}: z discontinuity ${i}`);
    }
  }
});

test('R8 signed samples agree with brute-force closest triangles and oblique parity on the physical union',async()=>{
  const {model}=await import('./model.mjs'),{finishMesh}=await import('./quantize.mjs');
  assert.equal(field.byteLength,modules.length*32**3);
  const tri=new Triangle(),nearest=vec(),intersection=vec(),direction=vec(.82,.43,.371).normalize();
  let probes=0,neg=0,pos=0;
  for(const a of modules.slice(1)){
    const split=['hall','room','arcade','gallery','terrace','court','bridge','vault-bay'].includes(a.role);
    const g=split?finishMesh(model(a,0,true)):a.lods[0];let state=123459+a.id*17;
    for(let n=0;n<64;n++){
      const coords=Array.from({length:3},()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state>>>27;});
      const point=vec(...coords.map(x=>x*4/31)),r=new Ray(point,direction);
      let best=Infinity, crossings=0;
      for(let i=0;i<g.index.length;i+=3){
        tri.a.fromArray(g.position,3*g.index[i]);tri.b.fromArray(g.position,3*g.index[i+1]);tri.c.fromArray(g.position,3*g.index[i+2]);
        best=Math.min(best,tri.closestPointToPoint(point,nearest).distanceToSquared(point));
        if(r.intersectTriangle(tri.a,tri.b,tri.c,false,intersection))crossings++;
      }
      const expected=Math.min(2,Math.sqrt(best))*(crossings%2?-1:1),actual=distance(a.id,...coords);
      assert.ok(Math.abs(expected-actual)<=1/127+1e-5,`${a.name} ${coords}: field ${actual} vs exact ${expected}`);
      neg+=actual<0;pos+=actual>0;probes++;
    }
  }
  assert.ok(neg>800&&pos>800);console.log(`Independent MDF probes: ${probes} (${neg} inside, ${pos} outside)`);
});

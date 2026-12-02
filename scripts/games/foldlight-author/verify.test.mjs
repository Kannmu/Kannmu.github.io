import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { DoubleSide, Ray, Triangle, Vector3 } from 'three';
import { decodeKitAtlas, decodeKitMeshes } from '../../../docs/games/foldlight/kit-assets.js';
import { kitNavigation, stairTreads, turnPoint, LANDING_END } from '../../../docs/games/foldlight/kit-navigation.js';
import { geometryQueries } from './field.mjs';

const read=async name=>gunzipSync(await readFile(new URL(`../../../docs/games/foldlight/assets/architecture.${name}`,import.meta.url)));
const geom=await read('fkm'), field=await read('fks');
const {modules}=decodeKitMeshes(geom.buffer.slice(geom.byteOffset,geom.byteOffset+geom.byteLength));
const fields=new DataView(field.buffer,field.byteOffset,field.byteLength);
const distance=(id,x,y,z)=>fields.getFloat16(2*(32768*id+x+32*(y+32*z)),true);
const vec=(x,y,z)=>new Vector3(x,y,z);
const ray=(bvh,origin,dir,far=Infinity)=>bvh.raycastFirst(new Ray(origin,dir),DoubleSide,0,far);

test('preview uploads the identical LOD2 drawn by the full atlas for every module',async()=>{
  const preview=await readFile(new URL('../../../docs/games/foldlight/assets/architecture-preview.fkm',import.meta.url));
  const decoded=gunzipSync(preview),view=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  const p=decodeKitAtlas(view(decoded)),f=decodeKitAtlas(view(geom));
  for(const a of modules){
    const offset=12*a.id, slot=Array.from(p.lods.subarray(offset,offset+4));
    for(const level of [1,2])assert.deepEqual(Array.from(p.lods.subarray(offset+4*level,offset+4*level+4)),slot);
    const full=f.lods.subarray(offset+8,offset+12);
    assert.deepEqual(slot.slice(1),Array.from(full.subarray(1)));
    for(let page=0;page<slot[1]+slot[2];page++){
      const p0=(slot[0]+page)*2,f0=(full[0]+page)*2,n=p.pages[p0+1];
      assert.equal(n,f.pages[f0+1]);assert.ok(n>0&&n<=64*3&&n%3===0);
      for(let j=0;j<n;j++){
        const pv=p.indices[p.pages[p0]+j]*4,fv=f.indices[f.pages[f0]+j]*4;
        for(let k=0;k<4;k++)assert.equal(p.vertices[pv+k],f.vertices[fv+k]);
      }
    }
  }
});

test('meshlet boxes and geometric normal cones conservatively bound every packed triangle',()=>{
  const a=decodeKitAtlas(geom.buffer.slice(geom.byteOffset,geom.byteOffset+geom.byteLength));
  const p=new Float32Array(a.vertices.buffer,a.vertices.byteOffset,a.vertices.length),u=vec(),v=vec(),w=vec();
  for(let i=0;i<a.pages.length/2;i++){
    const offset=a.pages[2*i],size=a.pages[2*i+1],b=8*i,c=4*i;
    assert.equal(a.pageBounds[b+3],size/3);
    for(let j=offset;j<offset+size;j+=3){
      const vertices=[u,v,w];
      for(let k=0;k<3;k++){
        const s=a.indices[j+k]*4;vertices[k].fromArray(p,s);
        for(let d=0;d<3;d++) assert.ok(p[s+d]>=a.pageBounds[b+d]&&p[s+d]<=a.pageBounds[b+4+d]);
      }
      const normal=v.sub(u).cross(w.sub(u)).normalize();
      assert.ok(normal.x*a.normalCones[c]+normal.y*a.normalCones[c+1]+normal.z*a.normalCones[c+2]>=a.normalCones[c+3]-1e-7);
    }
  }
});

test('every opaque certificate is an outward source triangle or the exact convex union of two',()=>{
  const atlas=decodeKitAtlas(geom.buffer.slice(geom.byteOffset,geom.byteOffset+geom.byteLength));
  const {occluderRanges:r,occluderPatches:p}=atlas;
  const key=(a,b,c)=>[`${a};${b};${c}`,`${b};${c};${a}`,`${c};${a};${b}`].sort()[0];
  let used=0,quads=0;
  for(const a of modules)for(const [level,g] of a.lods.entries()){
    const slot=(a.id*3+level)*2,begin=r[slot],count=r[slot+1];
    assert.equal(begin,used);assert.ok(count<=48);if(a.id)assert.ok(count>0);
    const pts=Array.from(g.material,(_,i)=>g.position.subarray(3*i,3*i+3).join(',')),source=new Set();
    for(let i=0;i<g.index.length;i+=3){
      const x=g.index[i],y=g.index[i+1],z=g.index[i+2];
      if(!g.material[x]&&!g.material[y]&&!g.material[z])source.add(key(pts[x],pts[y],pts[z]));
    }
    for(let patch=begin;patch<begin+count;patch++){
      const off=16*patch,n=p[off+3],v=[0,1,2,3].map(i=>Array.from(p.subarray(off+4*i,off+4*i+3)));
      assert.ok(n===3||n===4);assert.ok(source.has(key(v[0],v[1],v[2])));
      if(n===3)assert.deepEqual(v[0],v[3]);
      else{
        assert.ok(source.has(key(v[0],v[2],v[3])));
        assert.ok([0,1,2].some(d=>v.every(pt=>pt[d]===v[0][d])));
        const turns=v.map((_,i)=>{
          const a=vec(...v[i]),b=vec(...v[(i+1)%4]),c=vec(...v[(i+2)%4]);
          return b.sub(a).cross(c.sub(a));
        });
        assert.ok(turns.every(n=>n.dot(turns[0])>0));quads++;
      }
      used++;
    }
  }
  assert.equal(16*used,p.length);assert.ok(quads>0);console.log(`Exact occluder certificates: ${used}, including ${quads} convex quads`);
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
  for(const a of modules.filter(m=>m.ports && !['stair','landing'].includes(m.role)))for(const [l,g] of a.lods.entries()){
    const bvh=geometryQueries(g);
    for(let d=0;d<4;d++){
      const open=Boolean(a.ports & 1<<d);
      for(const u of [1.73,2.01,2.27]){
        const [x,z]=turnPoint(u,-.04,d),[tx,tz]=turnPoint(u,1.98,d),dir=vec(tx-x,0,tz-z).normalize();
        for(const y of [.44,1.08,2.08]) {
          const hit=ray(bvh,vec(x,y,z),dir,1.99);
          if(open)assert.ok(!hit,`${a.name}/${l}: obstructed port ${d} at ${u},${y}`);
          else if(y===.44 && a.role!=='bridge')assert.ok(hit,`${a.name}/${l}: missing parapet/wall ${d}`);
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
      const hit=ray(tree,vec(x,y+.08,z),vec(0,-1,0),.12);
      assert.ok(hit && Math.abs(hit.point.y-y)<.00001,`${a.name}: floor ${i/7} missing under ${x},${z} at ${y}`);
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
    assert.ok(Math.abs(distance(left.id,x,y,z)-distance(right.id,31-x,y,z))<=.001);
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
      if(a.water & 1<<d){assert.equal(mat,1);assert.ok(Math.abs(h.point.y-.29)<1e-5);}
      else {assert.equal(mat,0);assert.ok(h.point.y>.45);}
    }
  }
});

test('all half-float samples are finite Lipschitz distances in metres',()=>{
  const values=new Float16Array(fields.buffer,fields.byteOffset,fields.byteLength/2);
  for(const a of modules){
    const offset=a.id*32768;
    for(let i=0;i<32768;i++){
      const v=values[offset+i];assert.ok(Number.isFinite(v));
      if(!a.id){assert.equal(v,65504);continue;}
      if((i&31)!==0)assert.ok(Math.abs(v-values[offset+i-1])<=.127,`${a.name}: x discontinuity ${i}`);
      if(((i>>5)&31)!==0)assert.ok(Math.abs(v-values[offset+i-32])<=.127,`${a.name}: y discontinuity ${i}`);
      if(i>=1024)assert.ok(Math.abs(v-values[offset+i-1024])<=.127,`${a.name}: z discontinuity ${i}`);
    }
  }
});

test('binary16 values agree with independent brute-force triangle distance and oblique parity',()=>{
  assert.equal(field.byteLength,modules.length*32**3*2);
  const tri=new Triangle(),nearest=vec(),intersection=vec(),direction=vec(.82,.43,.371).normalize();
  let probes=0,neg=0,pos=0;
  for(const a of modules.slice(1)){
    const g=a.lods[0];let state=123459+a.id*17;
    for(let n=0;n<64;n++){
      const coords=Array.from({length:3},()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state>>>27;});
      const point=vec(...coords.map(x=>(x+.5)/8)),r=new Ray(point,direction);
      let best=Infinity, crossings=0;
      for(let i=0;i<g.index.length;i+=3){
        tri.a.fromArray(g.position,3*g.index[i]);tri.b.fromArray(g.position,3*g.index[i+1]);tri.c.fromArray(g.position,3*g.index[i+2]);
        best=Math.min(best,tri.closestPointToPoint(point,nearest).distanceToSquared(point));
        if(r.intersectTriangle(tri.a,tri.b,tri.c,false,intersection))crossings++;
      }
      const expected=Math.sqrt(best)*(crossings%2?-1:1),actual=distance(a.id,...coords);
      assert.ok(Math.abs(expected-actual)<=.001*Math.max(1,Math.abs(expected)),`${a.name} ${coords}: field ${actual} vs exact ${expected}`);
      neg+=actual<0;pos+=actual>0;probes++;
    }
  }
  assert.ok(neg>800&&pos>800);console.log(`Independent MDF probes: ${probes} (${neg} inside, ${pos} outside)`);
});

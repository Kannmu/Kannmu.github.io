import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {walkSurface} from '../../../public/games/skyrim-interiors/walk.mjs';
import {navmesh} from '../../../public/games/shared/navmesh.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const name of ['WhiterunBanneredMare','WhiterunDragonsreach','BleakFallsBarrow02']){
  const read=path=>readFileSync(new URL('../../../public/games/skyrim-interiors/'+name+'/'+path,import.meta.url));
  const meta=JSON.parse(read('metadata.json')), mesh=read('collision.glb');
  const {foot,surface,yaw,pitch}=walkSurface(Uint8Array.from(mesh).buffer,meta);
  const {triangles}=surface;
  test(name+' matches the delivered scene and eye pose',()=>{
    const data=read('scene.spz');
    assert.equal(hash(data),meta.sha256);
    assert.equal(hash(mesh),meta.collisionSHA256);
    assert.ok(data.length+mesh.length+read('metadata.json').length<25_000_000);
    assert.ok(Math.abs(foot.y+meta.eyeHeight-meta.spawn[1][3])<.00001);
    assert.ok(Math.abs(-Math.sin(pitch)-meta.spawn[1][2])<1e-7);
    assert.ok(Math.abs(Math.cos(pitch)*Math.sin(yaw)-meta.spawn[0][2])<1e-7);
  });
  test(name+' all shared edges reachable and traversable',()=>{
    const queue=new Set([foot.face]);
    for(const face of queue){
      const tri=triangles[face];
      for(const [j,e] of tri.links.entries()){
        if(e.next===-1)continue;
        queue.add(e.next);
        const [a,b]=[tri.points[j],tri.points[(j+1)%3]];
        const x=(a[0]+b[0])/2, z=(a[2]+b[2])/2;
        const from=tri.points[(j+2)%3];
        const to=triangles[e.next].points.find(p=>Math.abs(e.weight(p[0],p[2]))>.000001);
        const dx=to[0]-from[0], dz=to[2]-from[2];
        const k=.00001;
        const p={face,x:x-k*dx,z:z-k*dz,y:tri.height(x-k*dx,z-k*dz)};
        surface.move(p,2*k*dx,2*k*dz);
        assert.equal(p.face,e.next,face+' -> '+e.next);
      }
    }
    assert.equal(queue.size,meta.triangles);
  });
  test(name+' foot stays on surface during wall slides, steps and reversal',()=>{
    const p={...foot};
    const angle=yaw+(name==='BleakFallsBarrow02'?-Math.PI/4:name==='WhiterunBanneredMare'?25*Math.PI/180:0);
    const initial=p.y;
    let high=p.y,low=p.y;
    for(let i=0;i<3000;i++){
      const a=i<520?angle:i<1020?angle+Math.PI:angle+Math.floor(i/33)*1.73;
      const before=p.y;
      surface.move(p,-Math.sin(a)*.04,-Math.cos(a)*.04);
      const tri=triangles[p.face];
      assert.ok(tri.contains(p.x,p.z));
      assert.ok(Math.abs(p.y-tri.height(p.x,p.z))<.00001);
      assert.ok(Math.abs(p.y-before)<=meta.maxClimb);
      if(i<520){high=Math.max(high,p.y);low=Math.min(low,p.y);}
    }
    assert.ok(high-low>(name==='WhiterunDragonsreach'?2.8:name==='BleakFallsBarrow02'?1:.12),String(high-initial));
  });
}
test('overlapping disconnected levels and a narrow gap never act as portals',()=>{
  const mesh=navmesh([0,0,0,1,0,0,0,0,1, 0,.1,0,3,.1,0,0,.1,3, 1.01,0,0,3,0,0,1.01,0,3],
    [0,1,2,3,4,5,6,7,8],.325);
  const p=mesh.locate(.1,0,.1);
  mesh.move(p,3,0);
  assert.equal(p.face,0);
  assert.equal(p.y,0);
  assert.ok(p.x<=1.00001);
  mesh.move(p,-.5,.1);
  assert.ok(p.x<.6);
});

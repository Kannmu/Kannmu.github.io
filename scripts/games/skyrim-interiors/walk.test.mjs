import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {walkSurface,jumpMotion} from '../../../public/games/skyrim-interiors/walk.mjs';
import {navmesh} from '../../../public/games/shared/navmesh.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const name of ['WhiterunBanneredMare','WhiterunDragonsreach','BleakFallsBarrow02']){
  const read=path=>readFileSync(new URL('../../../public/games/skyrim-interiors/'+name+'/'+path,import.meta.url));
  const meta=JSON.parse(read('metadata.json')), mesh=read('collision.glb');
  const {foot,surface,yaw,pitch}=walkSurface(Uint8Array.from(mesh).buffer,meta);
  const {triangles}=surface;
  test(name+' matches the delivered scene and eye pose',()=>{
    const files=readdirSync(new URL('../../../public/games/skyrim-interiors/'+name+'/',import.meta.url));
    const expected=['metadata.json','collision.glb','light.bin','preview0.bin','music.ogg',
      ...Array.from({length:meta.detail.pieces},(_,i)=>'detail'+i+'.bin'),
      ...Array.from({length:meta.tiles},(_,i)=>'tile'+i+'.bin')];
    assert.deepEqual(files.sort(),expected.sort());
    assert.equal(meta.detail.pieces,Math.ceil(meta.detail.count/524288));
    assert.equal(read('music.ogg').toString('ascii',0,4),'OggS');
    assert.equal(hash(mesh),meta.collisionSHA256);
    const bytes=list=>list.reduce((sum,f)=>sum+read(f).length,0);
    const shared=new URL('../../../public/games/skyrim-interiors/',import.meta.url);
    const common=['app.mjs','walk.mjs','renderer.mjs','sort.mjs','shade.mjs','order.wasm','game.css',
      'poster.webp','../shared/navigation.js','../shared/navmesh.mjs'].reduce((n,f)=>n+readFileSync(new URL(f,shared)).length,0);
    assert.ok(common+bytes(files)<=64_000_000);
    assert.ok(common+bytes(files.filter(f=>!/^detail|^tile|music/.test(f)))<=4_000_000);
    assert.ok(Math.abs(foot.y+meta.eyeHeight-meta.spawn[1][3])<.00001);
    assert.ok(Math.abs(-Math.sin(pitch)-meta.spawn[1][2])<1e-7);
    assert.ok(Math.abs(Math.cos(pitch)*Math.sin(yaw)-meta.spawn[0][2])<1e-7);
  });
  const flights={
    WhiterunBanneredMare:[[-5.03,1,-1.5,0,-5.1,3.5]],
    WhiterunDragonsreach:[[-5.49,-4.5,-8,0,-14,3.3],[-5.4,-1,-34,0,-5,.8],[3.6,-.2,-41,0,-17,6.2]],
    BleakFallsBarrow02:[[-87.25,3.5,.92,-5.1,-2.36,.65],[-92.35,4.15,-1.44,-7.4,-1.42,2.4],
      [-99.75,6.8,-2.86,-3.5,3.46,.8]]
  }[name];
  test(name+' ascends and descends each flight without jumping',()=>{
    for(const [x,y,z,dx,dz,rise] of flights)for(const offset of [-.24,-.12,0,.12,.24]){
      const p=surface.locate(x+offset,y,z),start={...p};
      const count=Math.ceil(Math.hypot(dx,dz)/.037);
      for(const direction of [1,-1]){
        for(let i=0;i<count;i++)surface.move(p,direction*dx/count,direction*dz/count);
        if(direction===1){
          assert.ok(p.y-start.y>rise,JSON.stringify({start,p,rise}));
          assert.ok(Math.hypot(p.x-start.x-dx,p.z-start.z-dz)<.3);
        }else{
          assert.ok(Math.hypot(p.x-start.x,p.z-start.z,p.y-start.y)<.3);
        }
      }
    }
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

test('jump has a single apex, ignores midair impulses and lands on the new floor',()=>{
  for(const rate of [20,60,120]){
    const foot={y:2},jump=jumpMotion(foot);
    jump.launch();
    let apex=2;
    for(let i=0;i<rate;i++){
      if(i===Math.floor(rate/4)){jump.launch();foot.y+=.22;}
      jump.advance(1/rate);
      apex=Math.max(apex,jump.y);
    }
    assert.ok(Math.abs(apex-2.586)<.01);
    assert.equal(jump.y,foot.y);
    jump.launch();
    jump.advance(1/rate);
    assert.ok(jump.y>foot.y);
  }
});

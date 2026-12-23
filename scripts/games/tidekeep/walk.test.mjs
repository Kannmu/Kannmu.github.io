import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { layeredFloor } from '../../../public/games/shared/layered-floor.mjs';

const file=name=>readFileSync(new URL('../../../public/games/tidekeep/'+name,import.meta.url));
const data=Uint8Array.from(gunzipSync(file('ground.bin'))).buffer;
const {sample,move}=layeredFloor(data);
const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} != ${b}`);

test('walk continuously from the quay over the causeway, stairs and vestibule, and back',()=>{
  const feet=[.22,-97.25,6];
  const path=[[.22,-40,6],[.22,-14,12.84],[7,-14,12.84],[7,1,12.84],[.22,1,12.84],[.22,24,12.84]];
  for (const [x,y,z] of [...path,...path.slice(0,-1).reverse(),[.22,-97.25,6]]) {
    const dx=x-feet[0],dy=y-feet[1],steps=Math.ceil(Math.hypot(dx,dy)/.044);
    for(let i=0;i<steps;i++) {
      const last=feet[2];
      move(feet,dx/steps,dy/steps);
      assert.ok(Math.abs(last-feet[2])<=.261);
    }
    close(feet[0],x);close(feet[1],y);close(feet[2],z);
  }
});

test('a diagonal sweep follows the parapet and cannot jump a blocked cell',()=>{
  const feet=[0,-88,6];
  move(feet,11,4);
  assert.ok(feet[0]>=1&&feet[0]<1.5);
  close(feet[1],-84);
  assert.equal(sample(2,-84,6),undefined);
  assert.equal(sample(0,-84,9),undefined);
  const court=[0,-14,12.84];
  move(court,0,20);
  assert.ok(court[1]<-11);
});

test('all five halls and the north terrace are step-connected from spawn',()=>{
  const [width,height,ox,oy]=new Int32Array(data,0,4);
  const count=width*height;
  const visited=new Uint8Array(count*3), queue=new Int32Array(count*3);
  const levels=new Uint16Array(data,20);
  const at=(x,y)=>3*(Math.round(y*10+oy)*width+Math.round(x*10+ox));
  let head=0,tail=1;
  queue[0]=at(0,-97);visited[queue[0]]=1;
  while(head<tail){
    const id=queue[head++], x=Math.floor(id/3)%width, y=Math.floor(id/(width*3));
    for(const d of [1,-1,width,-width]){
      const u=x+(Math.abs(d)===1?d:0),v=y+(Math.abs(d)===1?0:Math.sign(d));
      if(u<0||u>=width||v<0||v>=height)continue;
      const first=(v*width+u)*3;
      for(let next=first;next<first+3&&levels[next];next++){
        if(visited[next]||Math.abs(levels[next]-levels[id])>26)continue;
        visited[next]=1;queue[tail++]=next;
      }
    }
  }
  for(const [x,y] of [[0,24],[-48,35],[-58,79],[-5.2,80],[43,94],[2,131]]){
    const id=at(x,y);
    assert.ok(visited[id],`Disconnected floor at ${x},${y}`);
  }
  assert.ok(tail>600000);
});

test('mesh, material banks and section ranges agree',()=>{
  const {vertices,batches,palette}=JSON.parse(file('island.json'));
  assert.equal(gunzipSync(file('island.bin')).length,vertices*12);
  assert.equal(palette.length,31);
  let count=0;
  for(const b of batches){
    assert.equal(b[0],count);
    count+=b[1];
    assert.equal(b[1]%3,0);
    assert.ok(b[5]>0);
  }
  assert.equal(count,vertices);
});
